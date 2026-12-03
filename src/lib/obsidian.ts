import { APP_CONFIG } from '../config';
import type { ExtractedPageContent, ObsidianSettings, PageHighlight } from '../types';

export function sanitizeObsidianFilename(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|#^\[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 110);
  return cleaned || `DirectClip-${new Date().toISOString().slice(0, 10)}`;
}

function escapeYamlString(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ').trim();
}

export interface ObsidianClipOptions {
  overrideTitle?: string;
  tags?: string[];
  includeHighlights?: boolean;
  includeContent?: boolean;
  customNotes?: string;
  allowCustomFrontmatter?: boolean;
}

export function renderObsidianFrontmatter(
  page: ExtractedPageContent,
  settings: ObsidianSettings,
  options: ObsidianClipOptions
): string {
  const title = options.overrideTitle?.trim() || page.title || 'Untitled Clip';
  const clippedAt = new Date().toISOString();
  const mergedTags = Array.from(
    new Set(
      [...(settings.defaultTags || []), ...(options.tags || [])]
        .map((t) => t.trim().replace(/^#/, '').replace(/\s+/g, '-'))
        .filter(Boolean)
    )
  );

  const tagsYaml =
    mergedTags.length > 0 ? mergedTags.map((t) => `  - ${t}`).join('\n') : '  - clippings';
  const tagsInline = `[${mergedTags.map((t) => `"${escapeYamlString(t)}"`).join(', ')}]`;

  const template =
    options.allowCustomFrontmatter &&
    settings.useCustomFrontmatter &&
    settings.customFrontmatterTemplate.trim()
      ? settings.customFrontmatterTemplate
      : APP_CONFIG.DEFAULT_OBSIDIAN_FRONTMATTER;

  const vars: Record<string, string> = {
    title: escapeYamlString(title),
    url: escapeYamlString(page.url),
    source: escapeYamlString(page.url),
    author: escapeYamlString(page.author || 'Unknown'),
    site: escapeYamlString(page.siteName || ''),
    excerpt: escapeYamlString(page.excerpt || ''),
    clipped_at: clippedAt,
    date: clippedAt.slice(0, 10),
    published_at: escapeYamlString(page.publishedTime || ''),
    tags_yaml: tagsYaml,
    tags_inline: tagsInline,
    content_type: page.contentType,
    highlights_count: String(page.highlights.length),
  };

  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    return key in vars ? vars[key] : '';
  });
}

function renderHighlightsMarkdown(highlights: PageHighlight[]): string {
  if (!highlights.length) return '';

  const lines: string[] = [`## Highlights (${highlights.length})`, ''];
  for (const hl of highlights) {
    const quoted = hl.text
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
    lines.push(`> [!quote] Highlight`);
    lines.push(quoted);
    if (hl.note?.trim()) {
      lines.push(`> `);
      lines.push(`> **Note:** ${hl.note.trim()}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function buildObsidianMarkdown(
  page: ExtractedPageContent,
  settings: ObsidianSettings,
  options: ObsidianClipOptions = {}
): { filename: string; markdown: string } {
  const title = options.overrideTitle?.trim() || page.title || 'Untitled Clip';
  const filename = `${sanitizeObsidianFilename(title)}.md`;
  const frontmatter = renderObsidianFrontmatter(page, settings, options);

  const sections: string[] = [frontmatter, '', `# ${title}`, ''];

  const metaBits: string[] = [];
  if (page.author) metaBits.push(`**Author:** ${page.author}`);
  if (page.siteName) metaBits.push(`**Source:** [${page.siteName}](${page.url})`);
  else metaBits.push(`**Source:** ${page.url}`);
  sections.push(metaBits.join(' · '), '');

  if (options.customNotes?.trim()) {
    sections.push('> [!note] Clipping Notes');
    for (const line of options.customNotes.trim().split('\n')) {
      sections.push(`> ${line}`);
    }
    sections.push('');
  }

  if (options.includeHighlights && page.highlights.length > 0) {
    sections.push(renderHighlightsMarkdown(page.highlights));
  }

  if (options.includeContent !== false && page.contentMarkdown.trim()) {
    sections.push('---', '', page.contentMarkdown.trim(), '');
  }

  return {
    filename,
    markdown: sections.join('\n'),
  };
}

export interface ObsidianUriResult {
  uri: string;
  truncated: boolean;
}

/**
 * Generates an `obsidian://new` URI.
 * Note: OS URL handlers typically cap URIs around ~16-32KB. We safely cap
 * content at 12,000 encoded chars and signal `truncated` so the UI can notify
 * the user or offer direct `.md` download for very long articles.
 */
export function buildObsidianUri(
  vaultName: string,
  folderPath: string,
  filename: string,
  markdown: string
): ObsidianUriResult {
  const cleanFolder = folderPath.replace(/^\/+|\/+$/g, '');
  const baseName = filename.replace(/\.md$/i, '');
  const filePath = cleanFolder ? `${cleanFolder}/${baseName}` : baseName;

  const params = new URLSearchParams();
  if (vaultName.trim()) {
    params.set('vault', vaultName.trim());
  }
  params.set('file', filePath);

  const MAX_URI_CONTENT = 10000;
  let content = markdown;
  let truncated = false;
  if (content.length > MAX_URI_CONTENT) {
    content =
      content.slice(0, MAX_URI_CONTENT) +
      '\n\n> [!warning] Content truncated due to OS URI length limit. Use "Download .md" in DirectClip for the full article.\n';
    truncated = true;
  }
  params.set('content', content);

  return {
    uri: `obsidian://new?${params.toString()}`,
    truncated,
  };
}
