import React, { useEffect, useState } from 'react';
import {
  Check,
  Crown,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  History,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { APP_CONFIG } from '../config';
import { hasProFeature, PRO_FEATURES, type CreemActionResult } from '../lib/creem';
import { sendToBackground } from '../lib/messaging';
import {
  buildDefaultMappings,
  isValidNotionTokenFormat,
  type NotionBotIdentity,
} from '../lib/notion';
import {
  deleteTemplate,
  getLicenseState,
  getRecentClips,
  getSettings,
  getTemplates,
  saveSettings,
  upsertTemplate,
} from '../lib/storage';
import type {
  ClipFieldSource,
  DatabaseTemplate,
  LicenseState,
  NotionDatabaseSchema,
  NotionPropertyType,
  PropertyFieldMapping,
  RecentClipRecord,
  UserSettings,
} from '../types';

type Section = 'notion' | 'obsidian' | 'license' | 'history';

const SOURCE_OPTIONS_BY_TYPE: Record<
  NotionPropertyType,
  Array<{ value: ClipFieldSource; label: string }>
> = {
  title: [
    { value: 'title', label: 'Page Title' },
    { value: 'staticText', label: 'Static Text' },
  ],
  url: [
    { value: 'url', label: 'Page URL' },
    { value: 'none', label: 'Ignore' },
  ],
  rich_text: [
    { value: 'none', label: 'Ignore' },
    { value: 'author', label: 'Author / Handle' },
    { value: 'excerpt', label: 'Article Excerpt' },
    { value: 'siteName', label: 'Site Name' },
    { value: 'url', label: 'Page URL (Text)' },
    { value: 'tags', label: 'Tags (Comma-separated)' },
    { value: 'contentType', label: 'Content Type' },
    { value: 'staticText', label: 'Static Text' },
  ],
  select: [
    { value: 'none', label: 'Ignore' },
    { value: 'contentType', label: 'Content Type (Article / X Thread)' },
    { value: 'siteName', label: 'Site Name' },
    { value: 'staticSelect', label: 'Fixed Select Option' },
  ],
  multi_select: [
    { value: 'none', label: 'Ignore' },
    { value: 'tags', label: 'Clip Tags' },
    { value: 'staticText', label: 'Fixed Options (comma-separated)' },
  ],
  date: [
    { value: 'none', label: 'Ignore' },
    { value: 'clippedAt', label: 'Clipped Timestamp (Now)' },
    { value: 'publishedTime', label: 'Article Published Date' },
  ],
  checkbox: [
    { value: 'none', label: 'Ignore' },
    { value: 'staticCheckbox', label: 'Fixed Checkbox Value' },
  ],
  number: [
    { value: 'none', label: 'Ignore' },
    { value: 'highlightCount', label: 'Web Highlights Count' },
    { value: 'staticText', label: 'Fixed Number' },
  ],
  unsupported: [{ value: 'none', label: 'Unsupported by Notion API' }],
};

const FRONTMATTER_VARS = [
  '{{title}}',
  '{{url}}',
  '{{author}}',
  '{{site}}',
  '{{clipped_at}}',
  '{{date}}',
  '{{published_at}}',
  '{{tags_yaml}}',
  '{{tags_inline}}',
  '{{excerpt}}',
  '{{content_type}}',
  '{{highlights_count}}',
];

export const OptionsApp: React.FC = () => {
  const [section, setSection] = useState<Section>('notion');
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [templates, setTemplates] = useState<DatabaseTemplate[]>([]);
  const [license, setLicense] = useState<LicenseState>({
    isPro: false,
    licenseKey: '',
    status: 'free',
  });
  const [recentClips, setRecentClips] = useState<RecentClipRecord[]>([]);

  // Notion setup state
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [notionStatus, setNotionStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [databases, setDatabases] = useState<NotionDatabaseSchema[]>([]);

  // Template editor state
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [selectedSchema, setSelectedSchema] = useState<NotionDatabaseSchema | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplDefaultTags, setTplDefaultTags] = useState('');
  const [tplIncludeContent, setTplIncludeContent] = useState(true);
  const [tplIncludeHighlights, setTplIncludeHighlights] = useState(true);
  const [tplMappings, setTplMappings] = useState<PropertyFieldMapping[]>([]);
  const [tplStatus, setTplStatus] = useState<{ ok: boolean; text: string } | null>(null);

  // Obsidian settings state
  const [obsidianSaved, setObsidianSaved] = useState('');

  // License state
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseBusy, setLicenseBusy] = useState(false);
  const [licenseNotice, setLicenseNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const isPro = hasProFeature(license, 'unlimited_templates');

  useEffect(() => {
    void (async () => {
      const [s, t, l, r] = await Promise.all([
        getSettings(),
        getTemplates(),
        getLicenseState(),
        getRecentClips(),
      ]);
      setSettings(s);
      setTokenInput(s.notionToken || '');
      setTemplates(t);
      setLicense(l);
      setLicenseInput(l.licenseKey || '');
      setRecentClips(r);

      if (s.notionToken) {
        void discoverDatabases(s.notionToken, true);
      }
    })();
  }, []);

  const discoverDatabases = async (token: string, silent = false) => {
    setVerifying(true);
    if (!silent) setNotionStatus(null);
    try {
      const verifyRes = await sendToBackground<{
        ok: boolean;
        identity?: NotionBotIdentity;
        error?: string;
      }>({ type: 'NOTION_VERIFY_TOKEN', token });

      if (!verifyRes.ok || !verifyRes.identity) {
        setNotionStatus({
          ok: false,
          text: verifyRes.error || 'Could not verify Notion Integration Token.',
        });
        return;
      }

      const updated = await saveSettings({
        notionToken: token.trim(),
        notionBotName: verifyRes.identity.name,
        notionWorkspaceName: verifyRes.identity.workspaceName,
      });
      setSettings(updated);

      const dbRes = await sendToBackground<{
        ok: boolean;
        databases?: NotionDatabaseSchema[];
        error?: string;
      }>({ type: 'NOTION_LIST_DATABASES', token: token.trim() });

      if (dbRes.ok && dbRes.databases) {
        setDatabases(dbRes.databases);
        if (!silent) {
          setNotionStatus({
            ok: true,
            text:
              dbRes.databases.length > 0
                ? `Connected as "${verifyRes.identity.name}"${verifyRes.identity.workspaceName ? ` (${verifyRes.identity.workspaceName})` : ''}. Discovered ${dbRes.databases.length} database(s).`
                : `Connected as "${verifyRes.identity.name}", but 0 databases were shared yet. Open a Notion Database → "..." → Connections → Connect your integration.`,
          });
        }
      } else if (!silent) {
        setNotionStatus({
          ok: false,
          text: dbRes.error || 'Token verified, but failed to list databases.',
        });
      }
    } finally {
      setVerifying(false);
    }
  };

  const startNewTemplateForDatabase = (schema: NotionDatabaseSchema) => {
    setTplStatus(null);
    if (!isPro && templates.length >= APP_CONFIG.FREE_MAX_DATABASE_TEMPLATES) {
      setTplStatus({
        ok: false,
        text: `Free tier includes ${APP_CONFIG.FREE_MAX_DATABASE_TEMPLATES} Notion Database template. Upgrade to Pro ($15 lifetime) for unlimited templates, or edit your existing template below.`,
      });
      return;
    }
    setEditingTemplateId(null);
    setSelectedSchema(schema);
    setTplName(schema.title);
    setTplDefaultTags('');
    setTplIncludeContent(true);
    setTplIncludeHighlights(true);
    setTplMappings(buildDefaultMappings(schema));
  };

  const startEditTemplate = async (tpl: DatabaseTemplate) => {
    setTplStatus(null);
    setEditingTemplateId(tpl.id);
    setTplName(tpl.name);
    setTplDefaultTags(tpl.defaultTags.join(', '));
    setTplIncludeContent(tpl.includeContent);
    setTplIncludeHighlights(tpl.includeHighlights);
    setTplMappings(tpl.mappings);

    const cached = databases.find((d) => d.id === tpl.databaseId);
    if (cached) {
      setSelectedSchema(cached);
    } else if (settings?.notionToken) {
      const res = await sendToBackground<{
        ok: boolean;
        database?: NotionDatabaseSchema;
      }>({ type: 'NOTION_GET_DATABASE', databaseId: tpl.databaseId });
      if (res.ok && res.database) {
        setSelectedSchema(res.database);
      }
    }
  };

  const updateMapping = (propName: string, patch: Partial<PropertyFieldMapping>) => {
    setTplMappings((prev) =>
      prev.map((m) => (m.propertyName === propName ? { ...m, ...patch } : m))
    );
  };

  const handleSaveTemplate = async () => {
    if (!selectedSchema) return;

    if (
      !editingTemplateId &&
      !isPro &&
      templates.length >= APP_CONFIG.FREE_MAX_DATABASE_TEMPLATES
    ) {
      setTplStatus({
        ok: false,
        text: 'Free tier limit reached (1 template). Upgrade to Pro for unlimited templates.',
      });
      return;
    }

    const now = new Date().toISOString();
    const tpl: DatabaseTemplate = {
      id: editingTemplateId || `tpl_${Date.now()}`,
      name: tplName.trim() || selectedSchema.title,
      databaseId: selectedSchema.id,
      databaseTitle: selectedSchema.title,
      databaseIcon: selectedSchema.icon,
      mappings: tplMappings,
      includeContent: tplIncludeContent,
      includeHighlights: tplIncludeHighlights,
      defaultTags: tplDefaultTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      createdAt: now,
      updatedAt: now,
    };

    const nextTemplates = await upsertTemplate(tpl);
    setTemplates(nextTemplates);
    if (!settings?.activeTemplateId) {
      const updated = await saveSettings({ activeTemplateId: tpl.id });
      setSettings(updated);
    }
    setEditingTemplateId(tpl.id);
    setTplStatus({ ok: true, text: `Saved template "${tpl.name}"!` });
  };

  const handleDeleteTemplate = async (id: string) => {
    const next = await deleteTemplate(id);
    setTemplates(next);
    if (editingTemplateId === id) {
      setEditingTemplateId(null);
      setSelectedSchema(null);
    }
  };

  const handleSaveObsidianSettings = async () => {
    if (!settings) return;
    const saved = await saveSettings({
      highlighterEnabled: settings.highlighterEnabled,
      obsidian: settings.obsidian,
    });
    setSettings(saved);
    setObsidianSaved('Obsidian & Highlighter preferences saved!');
    window.setTimeout(() => setObsidianSaved(''), 2500);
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
    } finally {
      setLicenseBusy(false);
    }
  };

  const handleValidateLicense = async () => {
    setLicenseBusy(true);
    setLicenseNotice(null);
    try {
      const res = await sendToBackground<CreemActionResult>({ type: 'CREEM_VALIDATE' });
      setLicense(res.license);
      setLicenseNotice({ ok: res.ok, text: res.message });
    } finally {
      setLicenseBusy(false);
    }
  };

  const handleDeactivateLicense = async () => {
    setLicenseBusy(true);
    setLicenseNotice(null);
    try {
      const res = await sendToBackground<CreemActionResult>({ type: 'CREEM_DEACTIVATE' });
      setLicense(res.license);
      setLicenseInput('');
      setLicenseNotice({ ok: true, text: res.message });
    } finally {
      setLicenseBusy(false);
    }
  };

  return (
    <div className="layout">
      {/* Header */}
      <header className="topbar">
        <div className="brand">
          <img src="icons/icon128.png" alt="DirectClip" />
          <div>
            <h1>DirectClip Settings</h1>
            <p>Direct-Token Notion API & Obsidian Markdown Web Clipper — Zero Middleman Server</p>
          </div>
        </div>
        <span className={`badge ${isPro ? 'badge-pro' : 'badge-free'}`}>
          {license.isDevKey ? 'DEV PRO ACTIVE' : isPro ? 'PRO LIFETIME' : 'FREE TIER'}
        </span>
      </header>

      {/* Section Navigation */}
      <nav className="nav-pills">
        <button
          className={`nav-pill ${section === 'notion' ? 'active' : ''}`}
          onClick={() => setSection('notion')}
        >
          <Database size={15} /> Notion Direct API & Templates
        </button>
        <button
          className={`nav-pill ${section === 'obsidian' ? 'active' : ''}`}
          onClick={() => setSection('obsidian')}
        >
          <FileCode2 size={15} /> Obsidian & Highlighter
        </button>
        <button
          className={`nav-pill ${section === 'license' ? 'active' : ''}`}
          onClick={() => setSection('license')}
        >
          <Crown size={15} /> Pro License (Creem)
        </button>
        <button
          className={`nav-pill ${section === 'history' ? 'active' : ''}`}
          onClick={() => setSection('history')}
        >
          <History size={15} /> Recent Clips ({recentClips.length})
        </button>
      </nav>

      {/* SECTION 1: NOTION DIRECT TOKEN + SCHEMA MAPPER */}
      {section === 'notion' && (
        <>
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <KeyRound size={17} color="#a78bfa" /> 1. Notion Internal Integration Token
                </h2>
                <p className="card-subtitle">
                  Create a token at{' '}
                  <a
                    href="https://www.notion.so/profile/integrations"
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: '#c4b5fd' }}
                  >
                    notion.so/profile/integrations
                  </a>{' '}
                  and share your target database(s) with that integration.
                </p>
              </div>
              {settings?.notionBotName && (
                <span className="badge badge-pro">✓ {settings.notionBotName}</span>
              )}
            </div>

            <div className="privacy-banner">
              <ShieldCheck size={18} style={{ flexShrink: 0 }} />
              <span>
                <strong>Zero Middleman Server:</strong> Your token stays strictly inside{' '}
                <code>chrome.storage.local</code> on this device. DirectClip talks directly to{' '}
                <code>https://api.notion.com/v1/</code> from your browser&apos;s MV3 background
                worker — no OAuth login loops, no third-party relay servers.
              </span>
            </div>

            <div className="field">
              <label>Notion Integration Secret (`ntn_...` or `secret_...`)</label>
              <div className="input-row">
                <input
                  className="input"
                  type={showToken ? 'text' : 'password'}
                  placeholder="ntn_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                />
                <button
                  className="btn btn-secondary"
                  onClick={() => setShowToken((s) => !s)}
                  title={showToken ? 'Hide token' : 'Show token'}
                >
                  {showToken ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
                <button
                  className="btn btn-primary"
                  disabled={verifying || !tokenInput.trim()}
                  onClick={() => discoverDatabases(tokenInput)}
                >
                  {verifying ? (
                    <>
                      <Loader2 size={14} className="spin" /> Discovering…
                    </>
                  ) : (
                    <>
                      <RefreshCw size={14} /> Verify & Discover Databases
                    </>
                  )}
                </button>
              </div>
              {tokenInput.trim() && !isValidNotionTokenFormat(tokenInput) && (
                <span className="muted" style={{ color: '#fbbf24' }}>
                  Tip: Official Notion Internal Integration tokens usually start with{' '}
                  <code>ntn_</code> or <code>secret_</code>.
                </span>
              )}
            </div>

            {notionStatus && (
              <div className={`alert ${notionStatus.ok ? 'alert-success' : 'alert-error'}`}>
                {notionStatus.text}
              </div>
            )}
          </section>

          {/* Discovered Databases */}
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  <Database size={17} color="#a78bfa" /> 2. Discovered Notion Databases (
                  {databases.length})
                </h2>
                <p className="card-subtitle">
                  Click any database to inspect its live schema and build a dynamic field-mapping
                  template.
                </p>
              </div>
              {settings?.notionToken && (
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={verifying}
                  onClick={() => discoverDatabases(settings.notionToken)}
                >
                  <RefreshCw size={13} /> Refresh Schema
                </button>
              )}
            </div>

            {databases.length === 0 ? (
              <p className="muted">
                No databases loaded yet. Paste your Notion token above and click{' '}
                <strong>Verify &amp; Discover Databases</strong>.
              </p>
            ) : (
              <div className="db-grid">
                {databases.map((db) => (
                  <button
                    key={db.id}
                    className={`db-card ${selectedSchema?.id === db.id ? 'selected' : ''}`}
                    onClick={() => startNewTemplateForDatabase(db)}
                  >
                    <div style={{ fontWeight: 700, fontSize: 14 }}>
                      {db.icon ? `${db.icon} ` : '🗂️ '}
                      {db.title}
                    </div>
                    <div className="muted" style={{ fontSize: 11.5 }}>
                      {db.properties.length} properties detected
                    </div>
                    <div style={{ fontSize: 11.5, color: '#c4b5fd', marginTop: 4 }}>
                      <Plus size={12} style={{ verticalAlign: 'middle' }} /> Map this database
                    </div>
                  </button>
                ))}
              </div>
            )}

            {tplStatus && !selectedSchema && (
              <div className={`alert ${tplStatus.ok ? 'alert-success' : 'alert-error'}`}>
                {tplStatus.text}
              </div>
            )}
          </section>

          {/* Dynamic Field Mapper */}
          {selectedSchema && (
            <section className="card" style={{ borderColor: 'var(--border-accent)' }}>
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    Dynamic Property Mapping — {selectedSchema.icon || '🗂️'} {selectedSchema.title}
                  </h2>
                  <p className="card-subtitle">
                    Map clipped metadata dynamically to your database&apos;s real Notion schema.
                  </p>
                </div>
                <button
                  className="btn btn-primary"
                  onClick={handleSaveTemplate}
                >
                  <Save size={14} /> {editingTemplateId ? 'Update Template' : 'Save Template'}
                </button>
              </div>

              <div className="grid-2">
                <div className="field">
                  <label>Template Name</label>
                  <input
                    className="input"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="Reading List, Tech Research, X Bookmarks…"
                  />
                </div>
                <div className="field">
                  <label>Default Tags (comma-separated)</label>
                  <input
                    className="input"
                    value={tplDefaultTags}
                    onChange={(e) => setTplDefaultTags(e.target.value)}
                    placeholder="web-clip, inbox"
                  />
                </div>
              </div>

              <table className="mapping-table">
                <thead>
                  <tr>
                    <th>Notion Property</th>
                    <th>Schema Type</th>
                    <th>Mapped Clip Field</th>
                    <th>Static / Default Value</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedSchema.properties.map((prop) => {
                    const mapping = tplMappings.find((m) => m.propertyName === prop.name) || {
                      propertyName: prop.name,
                      propertyType: prop.type,
                      source: 'none' as ClipFieldSource,
                    };
                    const choices = SOURCE_OPTIONS_BY_TYPE[prop.type] || [
                      { value: 'none', label: 'Ignore' },
                    ];

                    return (
                      <tr key={prop.id}>
                        <td style={{ fontWeight: 600 }}>{prop.name}</td>
                        <td>
                          <span className="type-pill">{prop.rawType}</span>
                        </td>
                        <td>
                          <select
                            className="select"
                            disabled={prop.type === 'unsupported'}
                            value={mapping.source}
                            onChange={(e) =>
                              updateMapping(prop.name, {
                                source: e.target.value as ClipFieldSource,
                              })
                            }
                          >
                            {choices.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          {mapping.source === 'staticSelect' && prop.options && prop.options.length > 0 ? (
                            <select
                              className="select"
                              value={mapping.staticValue || ''}
                              onChange={(e) =>
                                updateMapping(prop.name, { staticValue: e.target.value })
                              }
                            >
                              <option value="">Choose Notion option…</option>
                              {prop.options.map((opt) => (
                                <option key={opt.name} value={opt.name}>
                                  {opt.name}
                                </option>
                              ))}
                            </select>
                          ) : mapping.source === 'staticText' || mapping.source === 'staticSelect' ? (
                            <input
                              className="input"
                              placeholder="Enter value…"
                              value={mapping.staticValue || ''}
                              onChange={(e) =>
                                updateMapping(prop.name, { staticValue: e.target.value })
                              }
                            />
                          ) : mapping.source === 'staticCheckbox' ? (
                            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <input
                                type="checkbox"
                                checked={Boolean(mapping.staticBoolean)}
                                onChange={(e) =>
                                  updateMapping(prop.name, { staticBoolean: e.target.checked })
                                }
                              />
                              <span>{mapping.staticBoolean ? 'Checked' : 'Unchecked'}</span>
                            </label>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {tplStatus && (
                <div className={`alert ${tplStatus.ok ? 'alert-success' : 'alert-error'}`}>
                  {tplStatus.text}
                </div>
              )}
            </section>
          )}

          {/* Saved Templates List */}
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  Saved Database Templates ({templates.length}
                  {!isPro ? ` / ${APP_CONFIG.FREE_MAX_DATABASE_TEMPLATES} Free` : ' • Unlimited Pro'})
                </h2>
                <p className="card-subtitle">
                  Switch between saved templates directly inside the DirectClip popup.
                </p>
              </div>
            </div>

            {templates.length === 0 ? (
              <p className="muted">No templates saved yet. Select a discovered database above.</p>
            ) : (
              templates.map((tpl) => (
                <div key={tpl.id} className="tpl-item">
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {tpl.databaseIcon ? `${tpl.databaseIcon} ` : '🗂️ '}
                      {tpl.name}
                    </div>
                    <div className="muted">
                      Database: {tpl.databaseTitle} ·{' '}
                      {tpl.mappings.filter((m) => m.source !== 'none').length} mapped fields
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => startEditTemplate(tpl)}
                    >
                      Edit Mapping
                    </button>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDeleteTemplate(tpl.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        </>
      )}

      {/* SECTION 2: OBSIDIAN & HIGHLIGHTER */}
      {section === 'obsidian' && settings && (
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <FileCode2 size={17} color="#a78bfa" /> Obsidian Local Markdown &amp; Web Highlighter
              </h2>
              <p className="card-subtitle">
                Configure <code>obsidian://new</code> vault target, default folder, YAML frontmatter,
                and the floating Web Highlighter pill.
              </p>
            </div>
            <button className="btn btn-primary" onClick={handleSaveObsidianSettings}>
              <Save size={14} /> Save Preferences
            </button>
          </div>

          <div className="grid-2">
            <div className="field">
              <label>Obsidian Vault Name (optional — leave blank for last active vault)</label>
              <input
                className="input"
                placeholder="SecondBrain"
                value={settings.obsidian.vaultName}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    obsidian: { ...settings.obsidian, vaultName: e.target.value },
                  })
                }
              />
            </div>

            <div className="field">
              <label>Default Folder Path (used in obsidian:// URI)</label>
              <input
                className="input"
                placeholder="Clippings"
                value={settings.obsidian.folderPath}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    obsidian: { ...settings.obsidian, folderPath: e.target.value },
                  })
                }
              />
            </div>
          </div>

          <div className="field">
            <label>Default Obsidian Tags (comma-separated)</label>
            <input
              className="input"
              placeholder="clippings, reading"
              value={settings.obsidian.defaultTags.join(', ')}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  obsidian: {
                    ...settings.obsidian,
                    defaultTags: e.target.value
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean),
                  },
                })
              }
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={settings.highlighterEnabled}
              onChange={(e) =>
                setSettings({ ...settings, highlighterEnabled: e.target.checked })
              }
            />
            <span>Enable subtle floating &ldquo;✦ Highlight&rdquo; pill when selecting text on webpages</span>
          </label>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border)' }} />

          <div className="field">
            <label>
              <span>
                Custom YAML Frontmatter Template{' '}
                {!isPro && <span className="badge badge-pro" style={{ marginLeft: 6 }}>PRO</span>}
              </span>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setSettings({
                    ...settings,
                    obsidian: {
                      ...settings.obsidian,
                      customFrontmatterTemplate: APP_CONFIG.DEFAULT_OBSIDIAN_FRONTMATTER,
                    },
                  })
                }
              >
                Reset Default
              </button>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                disabled={!isPro}
                checked={isPro && settings.obsidian.useCustomFrontmatter}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    obsidian: { ...settings.obsidian, useCustomFrontmatter: e.target.checked },
                  })
                }
              />
              <span>Use custom YAML frontmatter template when clipping to Obsidian</span>
            </label>

            <div className="chip-row">
              {FRONTMATTER_VARS.map((v) => (
                <button
                  key={v}
                  className="chip"
                  disabled={!isPro}
                  onClick={() =>
                    setSettings({
                      ...settings,
                      obsidian: {
                        ...settings.obsidian,
                        customFrontmatterTemplate:
                          settings.obsidian.customFrontmatterTemplate + `\n# ${v}`,
                      },
                    })
                  }
                >
                  {v}
                </button>
              ))}
            </div>

            <textarea
              className="textarea code"
              disabled={!isPro}
              value={settings.obsidian.customFrontmatterTemplate}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  obsidian: {
                    ...settings.obsidian,
                    customFrontmatterTemplate: e.target.value,
                  },
                })
              }
            />
          </div>

          {obsidianSaved && <div className="alert alert-success">{obsidianSaved}</div>}
        </section>
      )}

      {/* SECTION 3: CREEM PRO LICENSE */}
      {section === 'license' && (
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Crown size={17} color="#c084fc" /> DirectClip Pro ({APP_CONFIG.CREEM.PRICE_LABEL})
              </h2>
              <p className="card-subtitle">
                One-time payment via Creem — verified via{' '}
                <code>{APP_CONFIG.CREEM.CREEM_PROXY_BASE_URL}</code>.
              </p>
            </div>
            {!isPro && (
              <a
                href={APP_CONFIG.CREEM.CHECKOUT_URL}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary"
                style={{ textDecoration: 'none' }}
              >
                Buy Pro ({APP_CONFIG.CREEM.PRICE_LABEL}) <ExternalLink size={14} />
              </a>
            )}
          </div>

          <div className="grid-2">
            <div className="card" style={{ background: 'var(--bg)' }}>
              <strong>Free Tier</strong>
              <ul style={{ paddingLeft: 18, fontSize: 13, color: 'var(--muted)' }}>
                <li>1 Notion Database template</li>
                <li>Direct-Token Notion API clipping (zero middleman)</li>
                <li>Obsidian `.md` download &amp; `obsidian://new` URI</li>
                <li>On-page Web Highlighter (local markers)</li>
              </ul>
            </div>
            <div className="card" style={{ background: 'var(--bg)', borderColor: 'var(--border-accent)' }}>
              <strong>Pro Tier ({APP_CONFIG.CREEM.PRICE_LABEL})</strong>
              <ul style={{ paddingLeft: 18, fontSize: 13, color: '#e5e7eb' }}>
                {Object.values(PRO_FEATURES).map((f) => (
                  <li key={f.label}>
                    <Check size={12} color="#a78bfa" style={{ marginRight: 4 }} />
                    {f.label}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="field">
            <label>
              <span>Creem License Key</span>
              {!isPro && (
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => setLicenseInput(APP_CONFIG.CREEM.DEV_TEST_LICENSE_KEY)}
                >
                  Fill Local Dev Test Key ({APP_CONFIG.CREEM.DEV_TEST_LICENSE_KEY})
                </button>
              )}
            </label>
            <div className="input-row">
              <input
                className="input"
                placeholder="Enter your Creem license key…"
                value={licenseInput}
                onChange={(e) => setLicenseInput(e.target.value)}
                disabled={isPro}
              />
              {!isPro ? (
                <button
                  className="btn btn-primary"
                  disabled={licenseBusy || !licenseInput.trim()}
                  onClick={handleActivateLicense}
                >
                  {licenseBusy ? <Loader2 size={14} className="spin" /> : 'Activate'}
                </button>
              ) : (
                <>
                  <button
                    className="btn btn-secondary"
                    disabled={licenseBusy}
                    onClick={handleValidateLicense}
                  >
                    Re-validate
                  </button>
                  <button
                    className="btn btn-danger"
                    disabled={licenseBusy}
                    onClick={handleDeactivateLicense}
                  >
                    Deactivate
                  </button>
                </>
              )}
            </div>
          </div>

          {isPro && (
            <div className="alert alert-success">
              <strong>Status:</strong> {license.status}{' '}
              {license.isDevKey ? '(Local Development Test Key)' : ''} ·{' '}
              <strong>Activated:</strong>{' '}
              {license.activatedAt ? new Date(license.activatedAt).toLocaleString() : 'Now'}
              {license.instanceId && (
                <>
                  {' '}
                  · <strong>Instance:</strong> <code>{license.instanceId}</code>
                </>
              )}
            </div>
          )}

          {licenseNotice && (
            <div className={`alert ${licenseNotice.ok ? 'alert-success' : 'alert-error'}`}>
              {licenseNotice.text}
            </div>
          )}
        </section>
      )}

      {/* SECTION 4: RECENT CLIPS */}
      {section === 'history' && (
        <section className="card">
          <h2 className="card-title">
            <History size={17} color="#a78bfa" /> Recent Clips (Stored Locally)
          </h2>
          {recentClips.length === 0 ? (
            <p className="muted">No clips recorded yet.</p>
          ) : (
            recentClips.map((clip) => (
              <div key={clip.id} className="tpl-item">
                <div>
                  <div style={{ fontWeight: 600 }}>{clip.title}</div>
                  <div className="muted">
                    {clip.destination === 'notion' ? '⚡ Notion' : '💎 Obsidian'} ·{' '}
                    {new Date(clip.clippedAt).toLocaleString()}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  {clip.notionPageUrl && (
                    <a
                      href={clip.notionPageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-secondary btn-sm"
                      style={{ textDecoration: 'none' }}
                    >
                      Open Notion <ExternalLink size={12} />
                    </a>
                  )}
                  <a
                    href={clip.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary btn-sm"
                    style={{ textDecoration: 'none' }}
                  >
                    Source
                  </a>
                </div>
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
};
