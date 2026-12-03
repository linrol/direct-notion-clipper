import { APP_CONFIG } from '../config';
import type {
  DatabaseTemplate,
  LicenseState,
  PageHighlight,
  RecentClipRecord,
  UserSettings,
} from '../types';

export function normalizeUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.hash = '';
    const trackingParams = [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_term',
      'utm_content',
      'fbclid',
      'gclid',
      'ref',
      'ref_src',
      's',
      't',
    ];
    for (const p of trackingParams) {
      parsed.searchParams.delete(p);
    }
    const normalized = parsed.toString();
    return normalized.endsWith('/') ? normalized.slice(0, -1) : normalized;
  } catch {
    return rawUrl.split('#')[0];
  }
}

export const DEFAULT_SETTINGS: UserSettings = {
  notionToken: '',
  defaultDestination: 'notion',
  highlighterEnabled: true,
  obsidian: {
    vaultName: '',
    folderPath: 'Clippings',
    defaultTags: ['clippings'],
    includeHighlights: true,
    useCustomFrontmatter: false,
    customFrontmatterTemplate: APP_CONFIG.DEFAULT_OBSIDIAN_FRONTMATTER,
  },
};

export const DEFAULT_LICENSE: LicenseState = {
  isPro: false,
  licenseKey: '',
  status: 'free',
};

async function getRaw<T>(key: string, fallback: T): Promise<T> {
  const result = await chrome.storage.local.get(key);
  if (result[key] === undefined) return fallback;
  return result[key] as T;
}

async function setRaw<T>(key: string, value: T): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}

export async function getSettings(): Promise<UserSettings> {
  const stored = await getRaw<Partial<UserSettings>>(APP_CONFIG.STORAGE_KEYS.SETTINGS, {});
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    obsidian: {
      ...DEFAULT_SETTINGS.obsidian,
      ...(stored.obsidian || {}),
    },
  };
}

export async function saveSettings(partial: Partial<UserSettings>): Promise<UserSettings> {
  const current = await getSettings();
  const next: UserSettings = {
    ...current,
    ...partial,
    obsidian: {
      ...current.obsidian,
      ...(partial.obsidian || {}),
    },
  };
  await setRaw(APP_CONFIG.STORAGE_KEYS.SETTINGS, next);
  return next;
}

export async function getTemplates(): Promise<DatabaseTemplate[]> {
  return getRaw<DatabaseTemplate[]>(APP_CONFIG.STORAGE_KEYS.TEMPLATES, []);
}

export async function saveTemplates(templates: DatabaseTemplate[]): Promise<void> {
  await setRaw(APP_CONFIG.STORAGE_KEYS.TEMPLATES, templates);
}

export async function upsertTemplate(template: DatabaseTemplate): Promise<DatabaseTemplate[]> {
  const existing = await getTemplates();
  const idx = existing.findIndex((t) => t.id === template.id);
  const next = [...existing];
  if (idx >= 0) {
    next[idx] = { ...template, updatedAt: new Date().toISOString() };
  } else {
    next.push(template);
  }
  await saveTemplates(next);
  return next;
}

export async function deleteTemplate(templateId: string): Promise<DatabaseTemplate[]> {
  const existing = await getTemplates();
  const next = existing.filter((t) => t.id !== templateId);
  await saveTemplates(next);
  return next;
}

type HighlightMap = Record<string, PageHighlight[]>;

export async function getHighlightsForUrl(rawUrl: string): Promise<PageHighlight[]> {
  const key = normalizeUrl(rawUrl);
  const all = await getRaw<HighlightMap>(APP_CONFIG.STORAGE_KEYS.HIGHLIGHTS, {});
  return all[key] || [];
}

export async function addHighlight(highlight: PageHighlight): Promise<PageHighlight[]> {
  const all = await getRaw<HighlightMap>(APP_CONFIG.STORAGE_KEYS.HIGHLIGHTS, {});
  const key = highlight.normalizedUrl || normalizeUrl(highlight.url);
  const list = all[key] || [];
  const nextList = [...list, { ...highlight, normalizedUrl: key }];
  all[key] = nextList;
  await setRaw(APP_CONFIG.STORAGE_KEYS.HIGHLIGHTS, all);
  return nextList;
}

export async function removeHighlight(rawUrl: string, highlightId: string): Promise<PageHighlight[]> {
  const all = await getRaw<HighlightMap>(APP_CONFIG.STORAGE_KEYS.HIGHLIGHTS, {});
  const key = normalizeUrl(rawUrl);
  const nextList = (all[key] || []).filter((h) => h.id !== highlightId);
  if (nextList.length === 0) {
    delete all[key];
  } else {
    all[key] = nextList;
  }
  await setRaw(APP_CONFIG.STORAGE_KEYS.HIGHLIGHTS, all);
  return nextList;
}

export async function clearHighlightsForUrl(rawUrl: string): Promise<void> {
  const all = await getRaw<HighlightMap>(APP_CONFIG.STORAGE_KEYS.HIGHLIGHTS, {});
  const key = normalizeUrl(rawUrl);
  delete all[key];
  await setRaw(APP_CONFIG.STORAGE_KEYS.HIGHLIGHTS, all);
}

export async function getLicenseState(): Promise<LicenseState> {
  const stored = await getRaw<Partial<LicenseState>>(APP_CONFIG.STORAGE_KEYS.LICENSE, {});
  return { ...DEFAULT_LICENSE, ...stored };
}

export async function saveLicenseState(state: LicenseState): Promise<void> {
  await setRaw(APP_CONFIG.STORAGE_KEYS.LICENSE, state);
}

export async function getRecentClips(): Promise<RecentClipRecord[]> {
  return getRaw<RecentClipRecord[]>(APP_CONFIG.STORAGE_KEYS.RECENT_CLIPS, []);
}

export async function addRecentClip(clip: RecentClipRecord): Promise<RecentClipRecord[]> {
  const current = await getRecentClips();
  const next = [clip, ...current].slice(0, 20);
  await setRaw(APP_CONFIG.STORAGE_KEYS.RECENT_CLIPS, next);
  return next;
}
