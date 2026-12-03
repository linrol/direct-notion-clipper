import {
  activateCreemLicense,
  deactivateCreemLicense,
  hasProFeature,
  validateCreemLicense,
} from '../lib/creem';
import {
  createNotionPageFromClip,
  getNotionDatabase,
  searchNotionDatabases,
  verifyNotionToken,
} from '../lib/notion';
import { buildObsidianMarkdown } from '../lib/obsidian';
import {
  addRecentClip,
  getLicenseState,
  getSettings,
  getTemplates,
} from '../lib/storage';
import type {
  BackgroundMessage,
  ExtractedPageContent,
  OpenTabInfo,
} from '../types';

const CONTEXT_MENU_HIGHLIGHT_ID = 'directclip-highlight-selection';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_HIGHLIGHT_ID,
      title: 'Highlight selection with DirectClip',
      contexts: ['selection'],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === CONTEXT_MENU_HIGHLIGHT_ID && tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'HIGHLIGHT_SELECTION_FROM_MENU' }).catch(() => {
      // Fallback inject if needed
      chrome.scripting
        .executeScript({ target: { tabId: tab.id! }, files: ['content.js'] })
        .then(() =>
          chrome.tabs.sendMessage(tab.id!, { type: 'HIGHLIGHT_SELECTION_FROM_MENU' })
        )
        .catch(() => undefined);
    });
  }
});

async function downloadMarkdownFile(filename: string, markdown: string): Promise<number> {
  // MV3 service workers do not have URL.createObjectURL; encode as UTF-8 data URL safely
  const dataUrl = `data:text/markdown;charset=utf-8,${encodeURIComponent(markdown)}`;
  return chrome.downloads.download({
    url: dataUrl,
    filename,
    saveAs: false,
  });
}

async function extractTabContent(
  tabId: number,
  includeFullThread: boolean
): Promise<ExtractedPageContent> {
  try {
    const res = (await chrome.tabs.sendMessage(tabId, {
      type: 'EXTRACT_PAGE',
      includeFullThread,
    })) as { ok: boolean; data?: ExtractedPageContent; error?: string };
    if (res?.ok && res.data) return res.data;
    throw new Error(res?.error || 'Could not extract tab');
  } catch {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    const res = (await chrome.tabs.sendMessage(tabId, {
      type: 'EXTRACT_PAGE',
      includeFullThread,
    })) as { ok: boolean; data?: ExtractedPageContent; error?: string };
    if (res?.ok && res.data) return res.data;
    throw new Error(res?.error || 'Extraction failed after script injection');
  }
}

async function handleMessage(message: BackgroundMessage): Promise<unknown> {
  switch (message.type) {
    case 'NOTION_VERIFY_TOKEN': {
      try {
        const identity = await verifyNotionToken(message.token);
        return { ok: true, identity };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to verify Notion token',
        };
      }
    }

    case 'NOTION_LIST_DATABASES': {
      try {
        const settings = await getSettings();
        const token = message.token || settings.notionToken;
        const databases = await searchNotionDatabases(token);
        return { ok: true, databases };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to list Notion databases',
        };
      }
    }

    case 'NOTION_GET_DATABASE': {
      try {
        const settings = await getSettings();
        const token = message.token || settings.notionToken;
        const database = await getNotionDatabase(token, message.databaseId);
        return { ok: true, database };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to fetch database schema',
        };
      }
    }

    case 'NOTION_CLIP_PAGE': {
      const settings = await getSettings();
      const templates = await getTemplates();
      const license = await getLicenseState();
      const template = templates.find((t) => t.id === message.payload.templateId);

      if (!settings.notionToken.trim()) {
        return { ok: false, error: 'Missing Notion Integration Token. Add it in Settings.' };
      }
      if (!template) {
        return { ok: false, error: 'Selected Notion Database template not found.' };
      }

      const canSyncHighlights = hasProFeature(license, 'highlights_sync');
      const result = await createNotionPageFromClip(
        settings.notionToken,
        template,
        message.payload.page,
        {
          overrideTitle: message.payload.overrideTitle,
          tags: message.payload.tags,
          includeHighlights: Boolean(message.payload.includeHighlights && canSyncHighlights),
          includeContent: message.payload.includeContent,
          customNotes: message.payload.customNotes,
        }
      );

      if (result.ok) {
        await addRecentClip({
          id: `clip_${Date.now()}`,
          title: message.payload.overrideTitle || message.payload.page.title,
          sourceUrl: message.payload.page.url,
          destination: 'notion',
          notionPageUrl: result.pageUrl,
          clippedAt: new Date().toISOString(),
        });
      }

      return result;
    }

    case 'OBSIDIAN_DOWNLOAD_MD': {
      try {
        const downloadId = await downloadMarkdownFile(message.filename, message.markdown);
        return { ok: true, downloadId };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to download Markdown file',
        };
      }
    }

    case 'CREEM_ACTIVATE': {
      return activateCreemLicense(message.licenseKey);
    }

    case 'CREEM_VALIDATE': {
      return validateCreemLicense();
    }

    case 'CREEM_DEACTIVATE': {
      return deactivateCreemLicense();
    }

    case 'GET_OPEN_TABS': {
      const tabs = await chrome.tabs.query({ currentWindow: true });
      const clippable: OpenTabInfo[] = tabs
        .filter((t) => Boolean(t.id && t.url && /^https?:\/\//i.test(t.url)))
        .map((t) => ({
          id: t.id!,
          title: t.title || t.url || 'Untitled Tab',
          url: t.url!,
          favIconUrl: t.favIconUrl,
          active: Boolean(t.active),
        }));
      return { ok: true, tabs: clippable };
    }

    case 'BATCH_CLIP_TABS': {
      const license = await getLicenseState();
      if (!hasProFeature(license, 'batch_clip')) {
        return {
          ok: false,
          error: 'Batch Multi-Tab Clip requires DirectClip Pro ($15 lifetime).',
        };
      }

      const settings = await getSettings();
      const templates = await getTemplates();
      const template = templates.find((t) => t.id === message.templateId);

      if (message.destination === 'notion' && (!settings.notionToken || !template)) {
        return {
          ok: false,
          error: 'Configure your Notion token and select a Database template first.',
        };
      }

      const results: Array<{
        tabId: number;
        title: string;
        ok: boolean;
        url?: string;
        error?: string;
      }> = [];

      for (const tabId of message.tabIds) {
        try {
          const page = await extractTabContent(tabId, true);
          if (message.destination === 'notion' && template) {
            const clipRes = await createNotionPageFromClip(settings.notionToken, template, page, {
              tags: message.tags,
              includeHighlights: Boolean(message.includeHighlights),
              includeContent: template.includeContent,
            });
            results.push({
              tabId,
              title: page.title,
              ok: clipRes.ok,
              url: clipRes.pageUrl,
              error: clipRes.error,
            });
            if (clipRes.ok) {
              await addRecentClip({
                id: `clip_${Date.now()}_${tabId}`,
                title: page.title,
                sourceUrl: page.url,
                destination: 'notion',
                notionPageUrl: clipRes.pageUrl,
                clippedAt: new Date().toISOString(),
              });
            }
          } else {
            const { filename, markdown } = buildObsidianMarkdown(page, settings.obsidian, {
              tags: message.tags,
              includeHighlights: Boolean(message.includeHighlights),
              includeContent: true,
              allowCustomFrontmatter: true,
            });
            await downloadMarkdownFile(filename, markdown);
            results.push({
              tabId,
              title: page.title,
              ok: true,
              url: filename,
            });
            await addRecentClip({
              id: `clip_${Date.now()}_${tabId}`,
              title: page.title,
              sourceUrl: page.url,
              destination: 'obsidian',
              obsidianFileName: filename,
              clippedAt: new Date().toISOString(),
            });
          }
        } catch (err) {
          results.push({
            tabId,
            title: `Tab #${tabId}`,
            ok: false,
            error: err instanceof Error ? err.message : 'Failed to clip tab',
          });
        }
      }

      return { ok: true, results };
    }
  }
}

chrome.runtime.onMessage.addListener((message: BackgroundMessage, _sender, sendResponse) => {
  handleMessage(message)
    .then((res) => sendResponse(res))
    .catch((err) =>
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : 'Unexpected background error',
      })
    );
  return true;
});
