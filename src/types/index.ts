export type ClipDestination = 'notion' | 'obsidian';

export type NotionPropertyType =
  | 'title'
  | 'url'
  | 'select'
  | 'multi_select'
  | 'date'
  | 'rich_text'
  | 'checkbox'
  | 'number'
  | 'unsupported';

export interface NotionPropertyOption {
  id?: string;
  name: string;
  color?: string;
}

export interface NotionPropertySchema {
  id: string;
  name: string;
  type: NotionPropertyType;
  rawType: string;
  options?: NotionPropertyOption[];
}

export interface NotionDatabaseSchema {
  id: string;
  title: string;
  icon?: string;
  url: string;
  lastEditedTime: string;
  properties: NotionPropertySchema[];
}

export type ClipFieldSource =
  | 'none'
  | 'title'
  | 'url'
  | 'author'
  | 'siteName'
  | 'excerpt'
  | 'clippedAt'
  | 'publishedTime'
  | 'tags'
  | 'contentType'
  | 'highlightCount'
  | 'staticText'
  | 'staticSelect'
  | 'staticCheckbox';

export interface PropertyFieldMapping {
  propertyName: string;
  propertyType: NotionPropertyType;
  source: ClipFieldSource;
  staticValue?: string;
  staticBoolean?: boolean;
}

export interface DatabaseTemplate {
  id: string;
  name: string;
  databaseId: string;
  databaseTitle: string;
  databaseIcon?: string;
  mappings: PropertyFieldMapping[];
  includeContent: boolean;
  includeHighlights: boolean;
  defaultTags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PageHighlight {
  id: string;
  url: string;
  normalizedUrl: string;
  text: string;
  note?: string;
  color: 'amber' | 'violet' | 'emerald';
  createdAt: string;
}

export interface ExtractedTweet {
  id?: string;
  authorName: string;
  authorHandle: string;
  timestamp?: string;
  text: string;
  images: string[];
  url?: string;
  quotedText?: string;
}

export interface ExtractedPageContent {
  url: string;
  normalizedUrl: string;
  title: string;
  author: string;
  siteName: string;
  excerpt: string;
  publishedTime: string;
  leadImage?: string;
  contentHtml: string;
  contentMarkdown: string;
  wordCount: number;
  contentType: 'article' | 'twitter_post' | 'twitter_thread';
  tweets?: ExtractedTweet[];
  highlights: PageHighlight[];
}

export interface ObsidianSettings {
  vaultName: string;
  folderPath: string;
  defaultTags: string[];
  includeHighlights: boolean;
  useCustomFrontmatter: boolean;
  customFrontmatterTemplate: string;
}

export interface UserSettings {
  notionToken: string;
  notionWorkspaceName?: string;
  notionBotName?: string;
  defaultDestination: ClipDestination;
  activeTemplateId?: string;
  highlighterEnabled: boolean;
  obsidian: ObsidianSettings;
}

export interface LicenseState {
  isPro: boolean;
  licenseKey: string;
  instanceId?: string;
  instanceName?: string;
  status: 'free' | 'active' | 'dev_active' | 'expired' | 'disabled' | 'invalid';
  activatedAt?: string;
  lastValidatedAt?: string;
  customerEmail?: string;
  isDevKey?: boolean;
}

export type ProFeature =
  | 'unlimited_templates'
  | 'highlights_sync'
  | 'twitter_thread'
  | 'custom_frontmatter'
  | 'batch_clip';

export interface RecentClipRecord {
  id: string;
  title: string;
  sourceUrl: string;
  destination: ClipDestination;
  notionPageUrl?: string;
  obsidianFileName?: string;
  clippedAt: string;
}

export interface OpenTabInfo {
  id: number;
  title: string;
  url: string;
  favIconUrl?: string;
  active: boolean;
}

export interface ClipToNotionRequest {
  templateId: string;
  page: ExtractedPageContent;
  overrideTitle?: string;
  tags?: string[];
  includeHighlights?: boolean;
  includeContent?: boolean;
  customNotes?: string;
}

export interface ClipToNotionResponse {
  ok: boolean;
  pageId?: string;
  pageUrl?: string;
  blocksCreated?: number;
  error?: string;
}

export type BackgroundMessage =
  | { type: 'NOTION_VERIFY_TOKEN'; token: string }
  | { type: 'NOTION_LIST_DATABASES'; token?: string }
  | { type: 'NOTION_GET_DATABASE'; databaseId: string; token?: string }
  | { type: 'NOTION_CLIP_PAGE'; payload: ClipToNotionRequest }
  | { type: 'CREEM_ACTIVATE'; licenseKey: string }
  | { type: 'CREEM_VALIDATE' }
  | { type: 'CREEM_DEACTIVATE' }
  | { type: 'OBSIDIAN_DOWNLOAD_MD'; filename: string; markdown: string }
  | { type: 'BATCH_CLIP_TABS'; tabIds: number[]; destination: ClipDestination; templateId?: string; tags?: string[]; includeHighlights?: boolean }
  | { type: 'GET_OPEN_TABS' };

export type ContentMessage =
  | { type: 'EXTRACT_PAGE'; includeFullThread?: boolean }
  | { type: 'GET_HIGHLIGHTS' }
  | { type: 'HIGHLIGHT_SELECTION_FROM_MENU' }
  | { type: 'REMOVE_HIGHLIGHT'; highlightId: string }
  | { type: 'CLEAR_PAGE_HIGHLIGHTS' }
  | { type: 'SET_HIGHLIGHTER_ENABLED'; enabled: boolean };
