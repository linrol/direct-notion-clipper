import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Highlighter,
  Layers,
  Loader2,
  Lock,
  Send,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { APP_CONFIG } from '../config';
import { hasProFeature, PRO_FEATURES, type CreemActionResult } from '../lib/creem';
import { sendToBackground, sendToTab } from '../lib/messaging';
import { buildObsidianMarkdown, buildObsidianUri } from '../lib/obsidian';
import {
  addRecentClip,
  getLicenseState,
  getSettings,
  getTemplates,
  saveSettings,
} from '../lib/storage';
import type {
  ClipDestination,
  ClipToNotionResponse,
  DatabaseTemplate,
  ExtractedPageContent,
  LicenseState,
  OpenTabInfo,
  PageHighlight,
  UserSettings,
} from '../types';

type PopupTab = 'clip' | 'highlights' | 'batch' | 'pro';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<PopupTab>('clip');
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [templates, setTemplates] = useState<DatabaseTemplate[]>([]);
  const [license, setLicense] = useState<LicenseState>({
    isPro: false,
    licenseKey: '',
    status: 'free',
  });

  const [currentTabId, setCurrentTabId] = useState<number | null>(null);
  const [page, setPage] = useState<ExtractedPageContent | null>(null);
  const [extracting, setExtracting] = useState(true);
  const [extractError, setExtractError] = useState('');

  // Clip form state
  const [destination, setDestination] = useState<ClipDestination>('notion');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [title, setTitle] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [customNotes, setCustomNotes] = useState('');
  const [includeContent, setIncludeContent] = useState(true);
  const [includeHighlights, setIncludeHighlights] = useState(true);

  // Action feedback
  const [clipping, setClipping] = useState(false);
  const [clipSuccess, setClipSuccess] = useState<{
    message: string;
    url?: string;
  } | null>(null);
  const [clipError, setClipError] = useState('');
  const [copiedMd, setCopiedMd] = useState(false);

  // Batch tab state
  const [openTabs, setOpenTabs] = useState<OpenTabInfo[]>([]);
  const [selectedTabIds, setSelectedTabIds] = useState<number[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchResults, setBatchResults] = useState<
    Array<{ tabId: number; title: string; ok: boolean; url?: string; error?: string }>
  >([]);

  // License activation state
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseBusy, setLicenseBusy] = useState(false);
  const [licenseNotice, setLicenseNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const isPro = hasProFeature(license, 'highlights_sync');

  const loadAll = async () => {
    setExtracting(true);
    setExtractError('');

    const [loadedSettings, loadedTemplates, loadedLicense] = await Promise.all([
      getSettings(),
      getTemplates(),
      getLicenseState(),
    ]);

    setSettings(loadedSettings);
    setTemplates(loadedTemplates);
    setLicense(loadedLicense);
    setDestination(loadedSettings.defaultDestination);
    setLicenseInput(loadedLicense.licenseKey || '');

    const initialTplId =
      loadedSettings.activeTemplateId &&
      loadedTemplates.some((t) => t.id === loadedSettings.activeTemplateId)
        ? loadedSettings.activeTemplateId
        : loadedTemplates[0]?.id || '';
    setSelectedTemplateId(initialTplId);

    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!active?.id || !active.url || !/^https?:\/\//i.test(active.url)) {
      setExtractError('Open any http:// or https:// webpage to clip with DirectClip.');
      setExtracting(false);
      return;
    }

    setCurrentTabId(active.id);
    const canFullThread = hasProFeature(loadedLicense, 'twitter_thread');

    try {
      const res = await sendToTab<{
        ok: boolean;
        data?: ExtractedPageContent;
        error?: string;
      }>(active.id, {
        type: 'EXTRACT_PAGE',
        includeFullThread: canFullThread,
      });

      if (res?.ok && res.data) {
        setPage(res.data);
        setTitle(res.data.title);
      } else {
        setExtractError(res?.error || 'Could not extract content from this page.');
      }
    } catch (err) {
      setExtractError(
        err instanceof Error
          ? err.message
          : 'Unable to access this page (restricted Chrome URL or protected tab).'
      );
    } finally {
      setExtracting(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    if (activeTab === 'batch') {
      void sendToBackground<{ ok: boolean; tabs?: OpenTabInfo[] }>({
        type: 'GET_OPEN_TABS',
      }).then((res) => {
        if (res?.ok && res.tabs) {
          setOpenTabs(res.tabs);
          setSelectedTabIds(res.tabs.slice(0, 5).map((t) => t.id));
        }
      });
    }
  }, [activeTab]);

  const parsedTags = tagsInput
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const handleDestinationChange = async (next: ClipDestination) => {
    setDestination(next);
    setClipSuccess(null);
    setClipError('');
    await saveSettings({ defaultDestination: next });
  };

  const handleToggleHighlighter = async () => {
    if (!settings) return;
    const nextEnabled = !settings.highlighterEnabled;
    const updated = await saveSettings({ highlighterEnabled: nextEnabled });
    setSettings(updated);
    if (currentTabId) {
      sendToTab(currentTabId, {
        type: 'SET_HIGHLIGHTER_ENABLED',
        enabled: nextEnabled,
      }).catch(() => undefined);
    }
  };

  const handleClipToNotion = async () => {
    if (!page || !selectedTemplateId) return;
    setClipping(true);
    setClipError('');
    setClipSuccess(null);

    try {
      const res = await sendToBackground<ClipToNotionResponse>({
        type: 'NOTION_CLIP_PAGE',
        payload: {
          templateId: selectedTemplateId,
          page,
          overrideTitle: title,
          tags: parsedTags,
          includeContent,
          includeHighlights: isPro && includeHighlights,
          customNotes,
        },
      });

      if (res.ok) {
        setClipSuccess({
          message: `Clipped to Notion (${res.blocksCreated || 0} blocks created).`,
          url: res.pageUrl,
        });
      } else {
        setClipError(res.error || 'Failed to clip page to Notion.');
      }
    } catch (err) {
      setClipError(err instanceof Error ? err.message : 'Unexpected error clipping to Notion.');
    } finally {
      setClipping(false);
    }
  };

  const buildCurrentObsidianExport = () => {
    if (!page || !settings) return null;
    return buildObsidianMarkdown(page, settings.obsidian, {
      overrideTitle: title,
      tags: parsedTags,
      includeContent,
      includeHighlights: isPro && includeHighlights,
      customNotes,
      allowCustomFrontmatter: hasProFeature(license, 'custom_frontmatter'),
    });
  };

  const handleObsidianDownload = async () => {
    const exported = buildCurrentObsidianExport();
    if (!exported || !page) return;
    setClipping(true);
    setClipError('');
    setClipSuccess(null);

    try {
      const res = await sendToBackground<{ ok: boolean; error?: string }>({
        type: 'OBSIDIAN_DOWNLOAD_MD',
        filename: exported.filename,
        markdown: exported.markdown,
      });
      if (res.ok) {
        await addRecentClip({
          id: `clip_${Date.now()}`,
          title: title || page.title,
          sourceUrl: page.url,
          destination: 'obsidian',
          obsidianFileName: exported.filename,
          clippedAt: new Date().toISOString(),
        });
        setClipSuccess({ message: `Downloaded ${exported.filename}` });
      } else {
        setClipError(res.error || 'Download failed.');
      }
    } finally {
      setClipping(false);
    }
  };

  const handleObsidianOpenUri = async () => {
    const exported = buildCurrentObsidianExport();
    if (!exported || !settings || !page) return;
    setClipError('');
    const { uri, truncated } = buildObsidianUri(
      settings.obsidian.vaultName,
      settings.obsidian.folderPath,
      exported.filename,
      exported.markdown
    );
    chrome.tabs.create({ url: uri });
    await addRecentClip({
      id: `clip_${Date.now()}`,
      title: title || page.title,
      sourceUrl: page.url,
      destination: 'obsidian',
      obsidianFileName: exported.filename,
      clippedAt: new Date().toISOString(),
    });
    setClipSuccess({
      message: truncated
        ? 'Launched Obsidian URI (long article truncated by OS URI limit — use Download .md for full text).'
        : `Launched Obsidian URI for "${exported.filename}"`,
    });
  };

  const handleCopyMarkdown = async () => {
    const exported = buildCurrentObsidianExport();
    if (!exported) return;
    await navigator.clipboard.writeText(exported.markdown);
    setCopiedMd(true);
    window.setTimeout(() => setCopiedMd(false), 1800);
  };

  const handleRemoveHighlight = async (hl: PageHighlight) => {
    if (!currentTabId || !page) return;
    const res = await sendToTab<{ ok: boolean; highlights?: PageHighlight[] }>(currentTabId, {
      type: 'REMOVE_HIGHLIGHT',
      highlightId: hl.id,
    });
    if (res?.ok) {
      setPage({
        ...page,
        highlights: res.highlights || page.highlights.filter((item) => item.id !== hl.id),
      });
    }
  };

  const handleClearHighlights = async () => {
    if (!currentTabId || !page) return;
    await sendToTab(currentTabId, { type: 'CLEAR_PAGE_HIGHLIGHTS' });
    setPage({ ...page, highlights: [] });
  };

  const handleBatchClip = async () => {
    if (!isPro || selectedTabIds.length === 0) return;
    setBatchRunning(true);
    setBatchResults([]);
    try {
      const res = await sendToBackground<{
        ok: boolean;
        error?: string;
        results?: Array<{
          tabId: number;
          title: string;
          ok: boolean;
          url?: string;
          error?: string;
        }>;
      }>({
        type: 'BATCH_CLIP_TABS',
        tabIds: selectedTabIds,
        destination,
        templateId: selectedTemplateId,
        tags: parsedTags,
        includeHighlights,
      });

      if (res.ok && res.results) {
        setBatchResults(res.results);
      } else {
        setBatchResults([
          { tabId: 0, title: 'Batch Error', ok: false, error: res.error || 'Failed' },
        ]);
      }
    } finally {
      setBatchRunning(false);
    }
  };

  const handleActivateLicense = async () => {
    setLicenseBusy(true);
    setLicenseNotice(null);
    try {
      const res = await sendToBackground<CreemActionResult>({
        type: 'CREEM_ACTIVATE',
        licenseKey: licenseInput,
      });
      setLicense(res.license);
      setLicenseNotice({ ok: res.ok, text: res.message });
      if (res.ok) {
        // Re-extract current tab if on X thread so full thread is unlocked immediately
        void loadAll();
      }
    } finally {
      setLicenseBusy(false);
    }
  };

  const handleDeactivateLicense = async () => {
    setLicenseBusy(true);
    try {
      const res = await sendToBackground<CreemActionResult>({ type: 'CREEM_DEACTIVATE' });
      setLicense(res.license);
      setLicenseInput('');
      setLicenseNotice({ ok: true, text: res.message });
    } finally {
      setLicenseBusy(false);
    }
  };

  const openOptions = () => {
    chrome.runtime.openOptionsPage();
  };

  const highlightCount = page?.highlights.length || 0;
  const threadTweetCount = page?.tweets?.length || 0;

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div className="brand">
          <img src="icons/icon48.png" alt="DirectClip" className="brand-icon" />
          <span className="brand-title">DirectClip</span>
          <span className={`badge ${isPro ? 'badge-pro' : 'badge-free'}`}>
            {license.isDevKey ? 'DEV PRO' : isPro ? 'PRO' : 'FREE'}
          </span>
        </div>
        <div className="header-actions">
          <button
            className={`icon-btn ${settings?.highlighterEnabled ? 'active' : ''}`}
            onClick={handleToggleHighlighter}
            title="Toggle floating Web Highlighter pill"
          >
            <Highlighter size={13} />
            <span>{settings?.highlighterEnabled ? 'On' : 'Off'}</span>
          </button>
          <button className="icon-btn" onClick={openOptions} title="Open DirectClip Settings">
            <Settings size={14} />
          </button>
        </div>
      </header>

      {/* Tabs */}
      <nav className="tabs">
        <button
          className={`tab-btn ${activeTab === 'clip' ? 'active' : ''}`}
          onClick={() => setActiveTab('clip')}
        >
          <FileText size={13} />
          Clip
        </button>
        <button
          className={`tab-btn ${activeTab === 'highlights' ? 'active' : ''}`}
          onClick={() => setActiveTab('highlights')}
        >
          <Highlighter size={13} />
          Marks
          {highlightCount > 0 && <span className="tab-count">{highlightCount}</span>}
        </button>
        <button
          className={`tab-btn ${activeTab === 'batch' ? 'active' : ''}`}
          onClick={() => setActiveTab('batch')}
        >
          <Layers size={13} />
          Batch
        </button>
        <button
          className={`tab-btn ${activeTab === 'pro' ? 'active' : ''}`}
          onClick={() => setActiveTab('pro')}
        >
          <Crown size={13} />
          {isPro ? 'License' : 'Pro'}
        </button>
      </nav>

      {/* Main Content */}
      <main className="content">
        {activeTab === 'clip' && (
          <>
            {/* Destination Switcher */}
            <div className="dest-switch">
              <button
                className={`dest-btn ${destination === 'notion' ? 'active' : ''}`}
                onClick={() => handleDestinationChange('notion')}
              >
                <span>⚡</span> Notion Direct API
              </button>
              <button
                className={`dest-btn ${destination === 'obsidian' ? 'active' : ''}`}
                onClick={() => handleDestinationChange('obsidian')}
              >
                <span>💎</span> Obsidian .md
              </button>
            </div>

            {extracting ? (
              <div className="card" style={{ alignItems: 'center', padding: '26px 12px' }}>
                <Loader2 size={20} className="spin" />
                <span className="muted">Extracting clean article & highlights…</span>
              </div>
            ) : extractError ? (
              <div className="alert alert-error">{extractError}</div>
            ) : (
              page && (
                <>
                  {/* Extracted Preview Metadata */}
                  <div className="card">
                    <div className="meta-row">
                      <span className="pill accent">
                        {page.contentType === 'twitter_thread'
                          ? `X Thread (${threadTweetCount} posts)`
                          : page.contentType === 'twitter_post'
                            ? 'X Post'
                            : 'Article'}
                      </span>
                      <span className="pill">{page.siteName}</span>
                      <span className="pill">{page.wordCount} words</span>
                      {highlightCount > 0 && (
                        <span className="pill amber">✦ {highlightCount} highlights</span>
                      )}
                    </div>

                    {page.contentType === 'twitter_thread' && !isPro && threadTweetCount > 1 && (
                      <div className="alert alert-info">
                        <span>
                          Detected a <strong>{threadTweetCount}-tweet X thread</strong>. Free tier
                          clips the focal post only.
                        </span>
                        <button className="link-btn" onClick={() => setActiveTab('pro')}>
                          Unlock full X Thread Clipper with Pro →
                        </button>
                      </div>
                    )}

                    <div className="field">
                      <label className="field-label">Title</label>
                      <input
                        className="input"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>

                    {destination === 'notion' && (
                      <div className="field">
                        <div className="field-label">
                          <span>Notion Database Template</span>
                          <button className="link-btn" onClick={openOptions}>
                            Manage Templates
                          </button>
                        </div>
                        {!settings?.notionToken || templates.length === 0 ? (
                          <div className="alert alert-info">
                            <span>
                              {!settings?.notionToken
                                ? 'Paste your Notion Internal Integration Token to clip directly to Notion (zero middleman server).'
                                : 'Create your first Notion Database mapping template in Settings.'}
                            </span>
                            <button className="btn btn-primary" onClick={openOptions}>
                              Configure Notion Direct Token →
                            </button>
                          </div>
                        ) : (
                          <select
                            className="select"
                            value={selectedTemplateId}
                            onChange={(e) => {
                              setSelectedTemplateId(e.target.value);
                              void saveSettings({ activeTemplateId: e.target.value });
                            }}
                          >
                            {templates.map((tpl) => (
                              <option key={tpl.id} value={tpl.id}>
                                {tpl.databaseIcon ? `${tpl.databaseIcon} ` : ''}
                                {tpl.name} ({tpl.databaseTitle})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}

                    <div className="field">
                      <label className="field-label">Tags (comma-separated)</label>
                      <input
                        className="input"
                        placeholder="ai, reading, research"
                        value={tagsInput}
                        onChange={(e) => setTagsInput(e.target.value)}
                      />
                    </div>

                    <div className="field">
                      <label className="field-label">Quick Note (optional)</label>
                      <textarea
                        className="textarea"
                        rows={2}
                        placeholder="Key takeaway or why you clipped this…"
                        value={customNotes}
                        onChange={(e) => setCustomNotes(e.target.value)}
                      />
                    </div>

                    <div className="checkbox-row">
                      <label className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={includeContent}
                          onChange={(e) => setIncludeContent(e.target.checked)}
                        />
                        Include cleaned article body
                      </label>
                    </div>

                    <div className="checkbox-row">
                      <label className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={isPro && includeHighlights}
                          disabled={!isPro}
                          onChange={(e) => setIncludeHighlights(e.target.checked)}
                        />
                        Attach Web Highlights ({highlightCount})
                      </label>
                      {!isPro && (
                        <button
                          className="pro-lock-tag"
                          onClick={() => setActiveTab('pro')}
                          title="Upgrade to Pro to sync Web Highlights"
                        >
                          <Lock size={9} style={{ marginRight: 3, verticalAlign: 'middle' }} />
                          PRO
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Destination Action Buttons */}
                  {destination === 'notion' ? (
                    <button
                      className="btn btn-primary"
                      disabled={clipping || !settings?.notionToken || !selectedTemplateId}
                      onClick={handleClipToNotion}
                    >
                      {clipping ? (
                        <>
                          <Loader2 size={14} className="spin" /> Clipping directly to Notion API…
                        </>
                      ) : (
                        <>
                          <Send size={14} /> Clip to Notion
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="btn-row-3">
                      <button
                        className="btn btn-primary"
                        disabled={clipping}
                        onClick={handleObsidianDownload}
                      >
                        <Download size={13} /> .md File
                      </button>
                      <button className="btn btn-secondary" onClick={handleObsidianOpenUri}>
                        <ExternalLink size={13} /> Obsidian
                      </button>
                      <button className="btn btn-secondary" onClick={handleCopyMarkdown}>
                        {copiedMd ? <Check size={13} /> : <Copy size={13} />}
                        {copiedMd ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  )}

                  {clipSuccess && (
                    <div className="alert alert-success">
                      <span>✓ {clipSuccess.message}</span>
                      {clipSuccess.url && (
                        <a
                          href={clipSuccess.url}
                          target="_blank"
                          rel="noreferrer"
                          className="link-btn"
                          style={{ color: '#6ee7b7' }}
                        >
                          Open in Notion <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  )}

                  {clipError && <div className="alert alert-error">{clipError}</div>}
                </>
              )
            )}
          </>
        )}

        {activeTab === 'highlights' && (
          <div className="card">
            <div className="field-label">
              <span>Page Highlights ({highlightCount})</span>
              {highlightCount > 0 && (
                <button className="link-btn" onClick={handleClearHighlights}>
                  Clear All
                </button>
              )}
            </div>

            {!isPro && (
              <div className="alert alert-info">
                <span>
                  You can highlight freely on any page. Syncing highlights into Notion callouts &
                  Obsidian quotes is a <strong>Pro</strong> feature.
                </span>
                <button className="link-btn" onClick={() => setActiveTab('pro')}>
                  Unlock Highlights Sync ({APP_CONFIG.CREEM.PRICE_LABEL}) →
                </button>
              </div>
            )}

            {highlightCount === 0 ? (
              <p className="muted" style={{ padding: '12px 0' }}>
                No highlights on this page yet. Select any text on the page and click the floating{' '}
                <strong>✦ Highlight</strong> pill (or right-click →{' '}
                <em>Highlight selection with DirectClip</em>).
              </p>
            ) : (
              page?.highlights.map((hl) => (
                <div key={hl.id} className={`hl-item ${hl.color}`}>
                  <div className="hl-text">“{hl.text}”</div>
                  <div className="hl-footer">
                    <span>{new Date(hl.createdAt).toLocaleTimeString()}</span>
                    <button
                      className="link-btn"
                      style={{ color: '#fca5a5' }}
                      onClick={() => handleRemoveHighlight(hl)}
                    >
                      <Trash2 size={11} /> Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'batch' && (
          <div className="card">
            <div className="field-label">
              <span>Batch Multi-Tab Clip ({selectedTabIds.length} selected)</span>
              <button
                className="link-btn"
                onClick={() =>
                  setSelectedTabIds(
                    selectedTabIds.length === openTabs.length ? [] : openTabs.map((t) => t.id)
                  )
                }
              >
                {selectedTabIds.length === openTabs.length ? 'Deselect All' : 'Select All'}
              </button>
            </div>

            {!isPro && (
              <div className="alert alert-info">
                <span>
                  <strong>Pro Feature:</strong> Clip multiple research tabs to Notion or Obsidian in
                  one click.
                </span>
                <button className="link-btn" onClick={() => setActiveTab('pro')}>
                  Unlock Batch Clip ({APP_CONFIG.CREEM.PRICE_LABEL}) →
                </button>
              </div>
            )}

            <div className="dest-switch">
              <button
                className={`dest-btn ${destination === 'notion' ? 'active' : ''}`}
                onClick={() => setDestination('notion')}
              >
                Notion
              </button>
              <button
                className={`dest-btn ${destination === 'obsidian' ? 'active' : ''}`}
                onClick={() => setDestination('obsidian')}
              >
                Obsidian .md
              </button>
            </div>

            <div className="tab-list">
              {openTabs.map((tab) => {
                const checked = selectedTabIds.includes(tab.id);
                let host = '';
                try {
                  host = new URL(tab.url).hostname.replace(/^www\./, '');
                } catch {
                  host = tab.url;
                }
                return (
                  <label key={tab.id} className="tab-item">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setSelectedTabIds((prev) =>
                          checked ? prev.filter((id) => id !== tab.id) : [...prev, tab.id]
                        );
                      }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="tab-item-title">{tab.title}</div>
                      <div className="tab-item-host">{host}</div>
                    </div>
                  </label>
                );
              })}
            </div>

            <button
              className="btn btn-primary"
              disabled={!isPro || batchRunning || selectedTabIds.length === 0}
              onClick={handleBatchClip}
            >
              {batchRunning ? (
                <>
                  <Loader2 size={14} className="spin" /> Clipping {selectedTabIds.length} tabs…
                </>
              ) : (
                <>
                  <Layers size={14} /> Clip {selectedTabIds.length} Tabs to{' '}
                  {destination === 'notion' ? 'Notion' : 'Obsidian'}
                </>
              )}
            </button>

            {batchResults.length > 0 && (
              <div className="card" style={{ background: 'var(--bg)' }}>
                {batchResults.map((r, i) => (
                  <div
                    key={`${r.tabId}_${i}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 11.5,
                      color: r.ok ? '#a7f3d0' : '#fca5a5',
                    }}
                  >
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: 260,
                      }}
                    >
                      {r.ok ? '✓' : '✕'} {r.title}
                    </span>
                    {r.ok && r.url && r.url.startsWith('http') ? (
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className="link-btn"
                        style={{ color: '#6ee7b7' }}
                      >
                        Open
                      </a>
                    ) : (
                      <span>{r.ok ? 'Saved' : r.error}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'pro' && (
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={15} color="#c084fc" />
                <strong>DirectClip Pro — {APP_CONFIG.CREEM.PRICE_LABEL}</strong>
              </div>
              <span className={`badge ${isPro ? 'badge-pro' : 'badge-free'}`}>
                {isPro ? 'ACTIVE' : 'FREE TIER'}
              </span>
            </div>

            <ul className="pro-list">
              {Object.values(PRO_FEATURES).map((feat) => (
                <li key={feat.label}>
                  <Check size={13} color="#a78bfa" style={{ marginTop: 2, flexShrink: 0 }} />
                  <span>
                    <strong>{feat.label}</strong> —{' '}
                    <span className="muted">{feat.description}</span>
                  </span>
                </li>
              ))}
            </ul>

            {!isPro && (
              <a
                href={APP_CONFIG.CREEM.CHECKOUT_URL}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary"
                style={{ textDecoration: 'none' }}
              >
                <Crown size={14} /> Get Pro License ({APP_CONFIG.CREEM.PRICE_LABEL})
              </a>
            )}

            <div className="field" style={{ marginTop: 4 }}>
              <div className="field-label">
                <span>Creem License Key</span>
                {!isPro && (
                  <button
                    className="link-btn"
                    onClick={() => setLicenseInput(APP_CONFIG.CREEM.DEV_TEST_LICENSE_KEY)}
                    title="Fill local development test key"
                  >
                    Use Dev Key
                  </button>
                )}
              </div>
              <input
                className="input"
                placeholder="CREEM-XXXX-XXXX-XXXX"
                value={licenseInput}
                onChange={(e) => setLicenseInput(e.target.value)}
                disabled={isPro}
              />
              <span className="muted" style={{ fontSize: 10.5 }}>
                Local QA / dev test key: <code>{APP_CONFIG.CREEM.DEV_TEST_LICENSE_KEY}</code>
              </span>
            </div>

            {isPro ? (
              <div className="btn-row">
                <button className="btn btn-secondary" onClick={openOptions}>
                  License Details
                </button>
                <button
                  className="btn btn-danger"
                  disabled={licenseBusy}
                  onClick={handleDeactivateLicense}
                >
                  Deactivate
                </button>
              </div>
            ) : (
              <button
                className="btn btn-secondary"
                disabled={licenseBusy || !licenseInput.trim()}
                onClick={handleActivateLicense}
              >
                {licenseBusy ? <Loader2 size={14} className="spin" /> : 'Activate License Key'}
              </button>
            )}

            {licenseNotice && (
              <div className={`alert ${licenseNotice.ok ? 'alert-success' : 'alert-error'}`}>
                {licenseNotice.text}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
