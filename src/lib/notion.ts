import { APP_CONFIG } from '../config';
import type {
  ClipToNotionResponse,
  DatabaseTemplate,
  ExtractedPageContent,
  NotionDatabaseSchema,
  NotionPropertyOption,
  NotionPropertySchema,
  NotionPropertyType,
  PageHighlight,
  PropertyFieldMapping,
} from '../types';

const NOTION_SUPPORTED_CODE_LANGS = new Set([
  'abap', 'arduino', 'bash', 'basic', 'c', 'clojure', 'coffeescript', 'c++', 'c#',
  'css', 'dart', 'diff', 'docker', 'elixir', 'elm', 'erlang', 'flow', 'fortran',
  'f#', 'gherkin', 'glsl', 'go', 'graphql', 'groovy', 'haskell', 'html', 'java',
  'javascript', 'json', 'julia', 'kotlin', 'latex', 'less', 'lisp', 'livescript',
  'lua', 'makefile', 'markdown', 'markup', 'matlab', 'mermaid', 'nix', 'objective-c',
  'ocaml', 'pascal', 'perl', 'php', 'plain text', 'powershell', 'prolog', 'protobuf',
  'python', 'r', 'reason', 'ruby', 'rust', 'sass', 'scala', 'scheme', 'scss',
  'shell', 'solidity', 'sql', 'swift', 'typescript', 'vb.net', 'verilog', 'vhdl',
  'visual basic', 'webassembly', 'xml', 'yaml', 'java/c/c++/c#',
]);

const CODE_LANG_ALIASES: Record<string, string> = {
  js: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  rb: 'ruby',
  sh: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  cpp: 'c++',
  cs: 'c#',
  csharp: 'c#',
  md: 'markdown',
  dockerfile: 'docker',
  rs: 'rust',
  kt: 'kotlin',
  txt: 'plain text',
  text: 'plain text',
};

function normalizeNotionCodeLanguage(rawLang: string): string {
  const cleaned = rawLang.trim().toLowerCase();
  if (!cleaned) return 'plain text';
  if (NOTION_SUPPORTED_CODE_LANGS.has(cleaned)) return cleaned;
  if (CODE_LANG_ALIASES[cleaned]) return CODE_LANG_ALIASES[cleaned];
  return 'plain text';
}

export function isValidNotionTokenFormat(token: string): boolean {
  const trimmed = token.trim();
  return trimmed.startsWith('ntn_') || trimmed.startsWith('secret_');
}

function getNotionHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token.trim()}`,
    'Notion-Version': APP_CONFIG.NOTION_API_VERSION,
    'Content-Type': 'application/json',
  };
}

async function notionFetch<T>(
  token: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new Error('Notion Integration Token is empty. Paste your token in Settings first.');
  }

  const response = await fetch(`${APP_CONFIG.NOTION_API_BASE}${path}`, {
    ...init,
    headers: {
      ...getNotionHeaders(cleanToken),
      ...(init.headers || {}),
    },
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const errJson = (await response.json()) as { message?: string; code?: string };
      if (errJson.message) {
        detail = `${errJson.code ? `[${errJson.code}] ` : ''}${errJson.message}`;
      }
    } catch {
      // fallback to status text
    }
    throw new Error(`Notion API error: ${detail}`);
  }

  return (await response.json()) as T;
}

export interface NotionBotIdentity {
  id: string;
  name: string;
  workspaceName?: string;
}

export async function verifyNotionToken(token: string): Promise<NotionBotIdentity> {
  const data = await notionFetch<{
    id: string;
    name?: string;
    bot?: { workspace_name?: string };
  }>(token, '/users/me', { method: 'GET' });

  return {
    id: data.id,
    name: data.name || 'Notion Integration',
    workspaceName: data.bot?.workspace_name,
  };
}

interface RawNotionProperty {
  id: string;
  type: string;
  select?: { options?: NotionPropertyOption[] };
  multi_select?: { options?: NotionPropertyOption[] };
}

interface RawNotionDatabase {
  id: string;
  url: string;
  last_edited_time: string;
  title?: Array<{ plain_text?: string }>;
  icon?: { type: string; emoji?: string };
  properties?: Record<string, RawNotionProperty>;
}

const SUPPORTED_PROP_TYPES = new Set<NotionPropertyType>([
  'title',
  'url',
  'select',
  'multi_select',
  'date',
  'rich_text',
  'checkbox',
  'number',
]);

function parseDatabaseSchema(raw: RawNotionDatabase): NotionDatabaseSchema {
  const title = (raw.title || [])
    .map((t) => t.plain_text || '')
    .join('')
    .trim() || 'Untitled Database';

  const properties: NotionPropertySchema[] = Object.entries(raw.properties || {}).map(
    ([name, prop]) => {
      const mappedType: NotionPropertyType = SUPPORTED_PROP_TYPES.has(
        prop.type as NotionPropertyType
      )
        ? (prop.type as NotionPropertyType)
        : 'unsupported';

      const options =
        prop.type === 'select'
          ? prop.select?.options
          : prop.type === 'multi_select'
            ? prop.multi_select?.options
            : undefined;

      return {
        id: prop.id,
        name,
        type: mappedType,
        rawType: prop.type,
        options,
      };
    }
  );

  // Put title property first for cleaner UI ergonomics
  properties.sort((a, b) => {
    if (a.type === 'title' && b.type !== 'title') return -1;
    if (b.type === 'title' && a.type !== 'title') return 1;
    return a.name.localeCompare(b.name);
  });

  return {
    id: raw.id,
    title,
    icon: raw.icon?.type === 'emoji' ? raw.icon.emoji : undefined,
    url: raw.url,
    lastEditedTime: raw.last_edited_time,
    properties,
  };
}

export async function searchNotionDatabases(token: string): Promise<NotionDatabaseSchema[]> {
  const data = await notionFetch<{ results: RawNotionDatabase[] }>(token, '/search', {
    method: 'POST',
    body: JSON.stringify({
      filter: {
        value: 'database',
        property: 'object',
      },
      sort: {
        direction: 'descending',
        timestamp: 'last_edited_time',
      },
      page_size: 50,
    }),
  });

  return (data.results || []).map(parseDatabaseSchema);
}

export async function getNotionDatabase(
  token: string,
  databaseId: string
): Promise<NotionDatabaseSchema> {
  const raw = await notionFetch<RawNotionDatabase>(token, `/databases/${databaseId}`, {
    method: 'GET',
  });
  return parseDatabaseSchema(raw);
}

export function buildDefaultMappings(schema: NotionDatabaseSchema): PropertyFieldMapping[] {
  return schema.properties
    .filter((p) => p.type !== 'unsupported')
    .map((prop): PropertyFieldMapping => {
      const lower = prop.name.toLowerCase();

      if (prop.type === 'title') {
        return { propertyName: prop.name, propertyType: prop.type, source: 'title' };
      }

      if (prop.type === 'url') {
        return { propertyName: prop.name, propertyType: prop.type, source: 'url' };
      }

      if (prop.type === 'multi_select') {
        if (lower.includes('tag') || lower.includes('topic') || lower.includes('label')) {
          return { propertyName: prop.name, propertyType: prop.type, source: 'tags' };
        }
        return { propertyName: prop.name, propertyType: prop.type, source: 'none' };
      }

      if (prop.type === 'select') {
        if (lower.includes('type') || lower.includes('format') || lower.includes('kind')) {
          return { propertyName: prop.name, propertyType: prop.type, source: 'contentType' };
        }
        if (lower.includes('source') || lower.includes('site') || lower.includes('domain')) {
          return { propertyName: prop.name, propertyType: prop.type, source: 'siteName' };
        }
        return { propertyName: prop.name, propertyType: prop.type, source: 'none' };
      }

      if (prop.type === 'date') {
        if (lower.includes('publish')) {
          return { propertyName: prop.name, propertyType: prop.type, source: 'publishedTime' };
        }
        return { propertyName: prop.name, propertyType: prop.type, source: 'clippedAt' };
      }

      if (prop.type === 'rich_text') {
        if (lower.includes('author') || lower.includes('creator') || lower.includes('by')) {
          return { propertyName: prop.name, propertyType: prop.type, source: 'author' };
        }
        if (lower.includes('summary') || lower.includes('excerpt') || lower.includes('description') || lower.includes('note')) {
          return { propertyName: prop.name, propertyType: prop.type, source: 'excerpt' };
        }
        if (lower.includes('site') || lower.includes('source') || lower.includes('domain')) {
          return { propertyName: prop.name, propertyType: prop.type, source: 'siteName' };
        }
        return { propertyName: prop.name, propertyType: prop.type, source: 'none' };
      }

      if (prop.type === 'number') {
        if (lower.includes('highlight')) {
          return { propertyName: prop.name, propertyType: prop.type, source: 'highlightCount' };
        }
        return { propertyName: prop.name, propertyType: prop.type, source: 'none' };
      }

      if (prop.type === 'checkbox') {
        return {
          propertyName: prop.name,
          propertyType: prop.type,
          source: 'none',
          staticBoolean: false,
        };
      }

      return { propertyName: prop.name, propertyType: prop.type, source: 'none' };
    });
}

// ============================================================================
// Chunking & Rich Text Conversion (Strict Notion API 2000-char compliance)
// ============================================================================

export function chunkText(text: string, maxLength = APP_CONFIG.NOTION_MAX_TEXT_CHUNK): string[] {
  if (!text) return [];
  if (text.length <= maxLength) return [text];

  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    let end = Math.min(cursor + maxLength, text.length);
    // Try to break gracefully on whitespace/newline when not at the end
    if (end < text.length) {
      const lastNewline = text.lastIndexOf('\n', end);
      const lastSpace = text.lastIndexOf(' ', end);
      const splitAt = Math.max(lastNewline, lastSpace);
      if (splitAt > cursor + Math.floor(maxLength * 0.6)) {
        end = splitAt + 1;
      }
    }
    chunks.push(text.slice(cursor, end));
    cursor = end;
  }
  return chunks;
}

export interface NotionRichText {
  type: 'text';
  text: {
    content: string;
    link?: { url: string } | null;
  };
  annotations?: {
    bold?: boolean;
    italic?: boolean;
    strikethrough?: boolean;
    underline?: boolean;
    code?: boolean;
    color?: string;
  };
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function pushRichTextChunks(
  target: NotionRichText[],
  content: string,
  annotations?: NotionRichText['annotations'],
  linkUrl?: string
): void {
  if (!content) return;
  const safeLink = linkUrl && isSafeHttpUrl(linkUrl) ? { url: linkUrl } : undefined;
  for (const part of chunkText(content, APP_CONFIG.NOTION_MAX_TEXT_CHUNK)) {
    const item: NotionRichText = {
      type: 'text',
      text: safeLink ? { content: part, link: safeLink } : { content: part },
    };
    if (annotations && Object.values(annotations).some(Boolean)) {
      item.annotations = annotations;
    }
    target.push(item);
  }
}

/**
 * Parses inline markdown (links, inline code, bold, italic, strikethrough)
 * into Notion rich_text objects, strictly chunked to <= 2000 chars each.
 */
export function parseInlineMarkdownToRichText(line: string): NotionRichText[] {
  const result: NotionRichText[] = [];
  // Match order: link [text](url), inline code `code`, bold **text**, strike ~~text~~, italic *text*
  const tokenRegex =
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|~~([^~]+)~~|\*([^*]+)\*/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      pushRichTextChunks(result, line.slice(lastIndex, match.index));
    }

    if (match[1] && match[2]) {
      pushRichTextChunks(result, match[1], undefined, match[2]);
    } else if (match[3]) {
      pushRichTextChunks(result, match[3], { code: true });
    } else if (match[4]) {
      pushRichTextChunks(result, match[4], { bold: true });
    } else if (match[5]) {
      pushRichTextChunks(result, match[5], { strikethrough: true });
    } else if (match[6]) {
      pushRichTextChunks(result, match[6], { italic: true });
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    pushRichTextChunks(result, line.slice(lastIndex));
  }

  if (result.length === 0) {
    pushRichTextChunks(result, line);
  }

  return result;
}

export type NotionBlock = Record<string, unknown>;

function makeRichTextBlocks(
  blockType: 'paragraph' | 'quote' | 'bulleted_list_item' | 'numbered_list_item' | 'heading_1' | 'heading_2' | 'heading_3',
  richText: NotionRichText[]
): NotionBlock[] {
  // Notion limits rich_text array to 100 items per block
  const blocks: NotionBlock[] = [];
  for (let i = 0; i < richText.length; i += 100) {
    const slice = richText.slice(i, i + 100);
    blocks.push({
      object: 'block',
      type: blockType,
      [blockType]: {
        rich_text: slice,
      },
    });
  }
  return blocks;
}

export function makeCalloutBlock(
  text: string,
  emoji = '💡',
  color = 'gray_background'
): NotionBlock {
  const richText: NotionRichText[] = [];
  pushRichTextChunks(richText, text);
  return {
    object: 'block',
    type: 'callout',
    callout: {
      icon: { type: 'emoji', emoji },
      color,
      rich_text: richText.slice(0, 100),
    },
  };
}

export function makeBookmarkBlock(url: string): NotionBlock | null {
  if (!isSafeHttpUrl(url)) return null;
  return {
    object: 'block',
    type: 'bookmark',
    bookmark: { url },
  };
}

export function makeImageBlock(url: string): NotionBlock | null {
  if (!isSafeHttpUrl(url)) return null;
  return {
    object: 'block',
    type: 'image',
    image: {
      type: 'external',
      external: { url },
    },
  };
}

/**
 * Converts cleaned Markdown into Notion API block objects:
 * headings, paragraphs, bulleted/numbered lists, quotes, code blocks,
 * dividers, images, bookmarks, and callouts — with full 2000-char chunking.
 */
export function markdownToNotionBlocks(markdown: string): NotionBlock[] {
  const blocks: NotionBlock[] = [];
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block ```lang
    if (trimmed.startsWith('```')) {
      const lang = normalizeNotionCodeLanguage(trimmed.slice(3));
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // consume closing ```

      const codeBody = codeLines.join('\n');
      const codeChunks = chunkText(codeBody || ' ', APP_CONFIG.NOTION_MAX_TEXT_CHUNK);
      // Split into multiple code blocks only if > 100 chunks (200k chars)
      for (let c = 0; c < codeChunks.length; c += 100) {
        blocks.push({
          object: 'block',
          type: 'code',
          code: {
            language: lang,
            rich_text: codeChunks.slice(c, c + 100).map((chunk) => ({
              type: 'text',
              text: { content: chunk },
            })),
          },
        });
      }
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ object: 'block', type: 'divider', divider: {} });
      i++;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const blockType =
        level === 1 ? 'heading_1' : level === 2 ? 'heading_2' : 'heading_3';
      blocks.push(...makeRichTextBlocks(blockType, parseInlineMarkdownToRichText(headingMatch[2])));
      i++;
      continue;
    }

    // Standalone image: ![alt](https://...)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)$/);
    if (imgMatch) {
      const imgBlock = makeImageBlock(imgMatch[2]);
      if (imgBlock) blocks.push(imgBlock);
      i++;
      continue;
    }

    // Standalone bare URL -> bookmark block
    if (/^https?:\/\/\S+$/.test(trimmed) && isSafeHttpUrl(trimmed)) {
      const bm = makeBookmarkBlock(trimmed);
      if (bm) blocks.push(bm);
      i++;
      continue;
    }

    // Blockquote / Obsidian callout (> [!type])
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const firstLine = quoteLines[0] || '';
      const calloutMatch = firstLine.match(/^\[!(\w+)\]\s*(.*)$/);
      if (calloutMatch) {
        const bodyText = [calloutMatch[2], ...quoteLines.slice(1)]
          .filter(Boolean)
          .join('\n')
          .trim();
        blocks.push(makeCalloutBlock(bodyText || calloutMatch[1], '📌', 'purple_background'));
      } else {
        const combined = quoteLines.join('\n').trim();
        if (combined) {
          blocks.push(...makeRichTextBlocks('quote', parseInlineMarkdownToRichText(combined)));
        }
      }
      continue;
    }

    // Bulleted list item
    const bulletMatch = trimmed.match(/^[-*+]\s+(.+)$/);
    if (bulletMatch) {
      blocks.push(
        ...makeRichTextBlocks('bulleted_list_item', parseInlineMarkdownToRichText(bulletMatch[1]))
      );
      i++;
      continue;
    }

    // Numbered list item
    const numMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (numMatch) {
      blocks.push(
        ...makeRichTextBlocks('numbered_list_item', parseInlineMarkdownToRichText(numMatch[1]))
      );
      i++;
      continue;
    }

    // Regular paragraph — gather consecutive plain lines
    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith('#') ||
        next.startsWith('```') ||
        next.startsWith('>') ||
        /^[-*+]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        /^!\[.*\]\(https?:\/\//.test(next) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(next)
      ) {
        break;
      }
      paraLines.push(next);
      i++;
    }

    const paragraphText = paraLines.join(' ').trim();
    if (paragraphText) {
      blocks.push(
        ...makeRichTextBlocks('paragraph', parseInlineMarkdownToRichText(paragraphText))
      );
    }
  }

  return blocks;
}

export function buildHighlightsNotionBlocks(highlights: PageHighlight[]): NotionBlock[] {
  if (!highlights.length) return [];

  const colorMap: Record<PageHighlight['color'], { emoji: string; notionColor: string }> = {
    amber: { emoji: '✨', notionColor: 'yellow_background' },
    violet: { emoji: '💜', notionColor: 'purple_background' },
    emerald: { emoji: '🌿', notionColor: 'green_background' },
  };

  const blocks: NotionBlock[] = [
    {
      object: 'block',
      type: 'heading_2',
      heading_2: {
        rich_text: [{ type: 'text', text: { content: `Highlights (${highlights.length})` } }],
      },
    },
  ];

  for (const hl of highlights) {
    const style = colorMap[hl.color] || colorMap.amber;
    const text = hl.note ? `${hl.text}\n\nNote: ${hl.note}` : hl.text;
    blocks.push(makeCalloutBlock(text, style.emoji, style.notionColor));
  }

  blocks.push({ object: 'block', type: 'divider', divider: {} });
  return blocks;
}

function resolveFieldValue(
  source: PropertyFieldMapping['source'],
  page: ExtractedPageContent,
  tags: string[],
  overrideTitle?: string,
  staticValue?: string
): string {
  switch (source) {
    case 'title':
      return overrideTitle?.trim() || page.title || 'Untitled Clip';
    case 'url':
      return page.url;
    case 'author':
      return page.author || '';
    case 'siteName':
      return page.siteName || '';
    case 'excerpt':
      return page.excerpt || '';
    case 'clippedAt':
      return new Date().toISOString();
    case 'publishedTime':
      return page.publishedTime || new Date().toISOString();
    case 'tags':
      return tags.join(', ');
    case 'contentType':
      if (page.contentType === 'twitter_thread') return 'X Thread';
      if (page.contentType === 'twitter_post') return 'X Post';
      return 'Article';
    case 'highlightCount':
      return String(page.highlights.length);
    case 'staticText':
    case 'staticSelect':
      return staticValue || '';
    default:
      return '';
  }
}

export function buildNotionProperties(
  template: DatabaseTemplate,
  page: ExtractedPageContent,
  options: { overrideTitle?: string; tags?: string[] }
): Record<string, unknown> {
  const mergedTags = Array.from(
    new Set(
      [...(template.defaultTags || []), ...(options.tags || [])]
        .map((t) => t.replace(/,/g, '').trim())
        .filter(Boolean)
    )
  );

  const props: Record<string, unknown> = {};
  let hasTitle = false;

  for (const mapping of template.mappings) {
    if (mapping.source === 'none') continue;
    const rawValue = resolveFieldValue(
      mapping.source,
      page,
      mergedTags,
      options.overrideTitle,
      mapping.staticValue
    );

    switch (mapping.propertyType) {
      case 'title': {
        hasTitle = true;
        const titleText = rawValue || options.overrideTitle || page.title || 'Untitled Clip';
        props[mapping.propertyName] = {
          title: chunkText(titleText, APP_CONFIG.NOTION_MAX_TEXT_CHUNK).map((part) => ({
            type: 'text',
            text: { content: part },
          })),
        };
        break;
      }

      case 'url': {
        if (isSafeHttpUrl(rawValue)) {
          props[mapping.propertyName] = { url: rawValue };
        }
        break;
      }

      case 'rich_text': {
        if (rawValue) {
          props[mapping.propertyName] = {
            rich_text: chunkText(rawValue, APP_CONFIG.NOTION_MAX_TEXT_CHUNK)
              .slice(0, 100)
              .map((part) => ({
                type: 'text',
                text: { content: part },
              })),
          };
        }
        break;
      }

      case 'select': {
        const cleanOption = rawValue.replace(/,/g, '').trim();
        if (cleanOption) {
          props[mapping.propertyName] = { select: { name: cleanOption.slice(0, 100) } };
        }
        break;
      }

      case 'multi_select': {
        const items =
          mapping.source === 'tags'
            ? mergedTags
            : rawValue
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
        if (items.length > 0) {
          props[mapping.propertyName] = {
            multi_select: items.slice(0, 25).map((name) => ({ name: name.slice(0, 100) })),
          };
        }
        break;
      }

      case 'date': {
        const parsedDate = Date.parse(rawValue);
        const isoDate = Number.isNaN(parsedDate)
          ? new Date().toISOString()
          : new Date(parsedDate).toISOString();
        props[mapping.propertyName] = { date: { start: isoDate } };
        break;
      }

      case 'checkbox': {
        props[mapping.propertyName] = {
          checkbox: Boolean(mapping.staticBoolean),
        };
        break;
      }

      case 'number': {
        const num = Number(rawValue);
        if (!Number.isNaN(num)) {
          props[mapping.propertyName] = { number: num };
        }
        break;
      }
    }
  }

  // Fallback: ensure a title property is always populated
  if (!hasTitle) {
    const titleMapping = template.mappings.find((m) => m.propertyType === 'title');
    if (titleMapping) {
      props[titleMapping.propertyName] = {
        title: [
          {
            type: 'text',
            text: { content: (options.overrideTitle || page.title || 'Untitled Clip').slice(0, 2000) },
          },
        ],
      };
    }
  }

  return props;
}

export async function createNotionPageFromClip(
  token: string,
  template: DatabaseTemplate,
  page: ExtractedPageContent,
  options: {
    overrideTitle?: string;
    tags?: string[];
    includeHighlights?: boolean;
    includeContent?: boolean;
    customNotes?: string;
  }
): Promise<ClipToNotionResponse> {
  try {
    const properties = buildNotionProperties(template, page, {
      overrideTitle: options.overrideTitle,
      tags: options.tags,
    });

    const allBlocks: NotionBlock[] = [];

    // Source bookmark at top of page
    const sourceBookmark = makeBookmarkBlock(page.url);
    if (sourceBookmark) {
      allBlocks.push(sourceBookmark);
    }

    // Optional user note callout
    if (options.customNotes?.trim()) {
      allBlocks.push(makeCalloutBlock(options.customNotes.trim(), '📝', 'blue_background'));
    }

    // Optional Highlights section (Pro synced highlights)
    if (options.includeHighlights && page.highlights.length > 0) {
      allBlocks.push(...buildHighlightsNotionBlocks(page.highlights));
    }

    // Main article / X thread content blocks
    if (options.includeContent !== false && page.contentMarkdown.trim()) {
      allBlocks.push(...markdownToNotionBlocks(page.contentMarkdown));
    }

    const initialChunk = allBlocks.slice(0, APP_CONFIG.NOTION_MAX_BLOCKS_PER_REQUEST);
    const remainingBlocks = allBlocks.slice(APP_CONFIG.NOTION_MAX_BLOCKS_PER_REQUEST);

    const createPayload: Record<string, unknown> = {
      parent: { database_id: template.databaseId },
      properties,
      children: initialChunk,
    };

    if (page.leadImage && isSafeHttpUrl(page.leadImage)) {
      createPayload.cover = {
        type: 'external',
        external: { url: page.leadImage },
      };
    }

    const created = await notionFetch<{ id: string; url: string }>(token, '/pages', {
      method: 'POST',
      body: JSON.stringify(createPayload),
    });

    // Append remaining blocks in chunks of 100 so long articles never fail
    for (let i = 0; i < remainingBlocks.length; i += APP_CONFIG.NOTION_MAX_BLOCKS_PER_REQUEST) {
      const batch = remainingBlocks.slice(i, i + APP_CONFIG.NOTION_MAX_BLOCKS_PER_REQUEST);
      await notionFetch(token, `/blocks/${created.id}/children`, {
        method: 'PATCH',
        body: JSON.stringify({ children: batch }),
      });
    }

    return {
      ok: true,
      pageId: created.id,
      pageUrl: created.url,
      blocksCreated: allBlocks.length,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unknown error while clipping to Notion',
    };
  }
}
