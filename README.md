# DirectClip — Direct-Token Notion & Obsidian Web Clipper

> **Zero middleman server. Zero OAuth login loops. Direct to Notion REST API & Local Obsidian Markdown.**

DirectClip is a lightweight Chrome Extension (Manifest V3) built for power users who want clean article clipping, X/Twitter thread capture, and web highlighting without handing OAuth access over to a third-party SaaS backend.

- **Chrome Web Store (Live!):** [Install DirectClip on Chrome Web Store](https://chromewebstore.google.com/detail/jeohohhcjpeabonfojebpmjfkhplnell)
- **Homepage:** `https://linrol.github.io/direct-notion-clipper/`
- **Privacy Policy:** `https://linrol.github.io/direct-notion-clipper/privacy.html`

---

## Key Features

### Free Tier
- **Direct Notion REST API Client (`src/lib/notion.ts`)**: Paste your own official Notion Internal Integration Token (`ntn_...` or `secret_...`) saved strictly in `chrome.storage.local`. All requests go straight from the extension's MV3 background service worker to `https://api.notion.com/v1/` (zero CORS issues, zero proxy server).
- **Dynamic Database Schema Discovery**: Automatically discovers shared Notion databases (`POST /v1/search`) and inspects real properties (`title`, `url`, `select`, `multi_select`, `date`, `rich_text`, `checkbox`, `number`) so you can dynamically map clipped metadata in the UI.
- **Long-Article-Safe Notion Blocks**: Converts cleaned articles into real Notion blocks (headings, paragraphs with inline formatting, bulleted/numbered lists, quotes, fenced code blocks, callouts, bookmarks, images, dividers) with strict **2,000-char rich-text chunking** and **100-block batch appending**.
- **Obsidian Local Markdown Clipper (`src/lib/obsidian.ts`)**: Generates clean `.md` files with YAML frontmatter, supports direct `.md` download, `obsidian://new` URI launch, and one-click Copy Markdown.
- **Clean Article Extraction & On-Page Highlighter**: Powered by `@mozilla/readability` + `turndown`, plus a Shadow DOM floating "Highlight" pill and right-click context menu.
- **1 Notion Database Template** included free.

### Pro Tier (`$15` Lifetime via Creem License Key)
- **Unlimited Notion Database Templates**
- **Web Highlights Sync** (automatically attached as Notion callout blocks & Obsidian `> [!quote]` callouts)
- **X / Twitter Thread Clipper** (captures full multi-tweet threads with images)
- **Custom Obsidian YAML Frontmatter Templates** (`{{title}}`, `{{url}}`, `{{author}}`, `{{clipped_at}}`, `{{tags_yaml}}`, etc.)
- **Batch Multi-Tab Clip** (clip multiple open tabs to Notion or Obsidian in one click)

---

## Quick Start: Build & Load Unpacked

### Prerequisites
- Node.js 20+ and npm
- Google Chrome / Arc / Brave / Edge (Chromium MV3)

### 1. Install & Build
```bash
npm install
npm run typecheck
npm run build
```

This produces a production-ready MV3 bundle in `dist/` containing `manifest.json`, `popup.html`, `options.html`, `background.js`, `content.js`, and icons.

### 2. Load into Chrome (`Load Unpacked`)
1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the `dist/` directory inside this repo.
4. Pin **DirectClip** to your Chrome toolbar.

---

## Step-by-Step: Creating Your Notion Internal Integration Token

DirectClip never asks you to sign into a third-party SaaS account. Setup takes ~60 seconds:

1. Go to **[notion.so/profile/integrations](https://www.notion.so/profile/integrations)**.
2. Click **+ New integration**.
3. Give it a name (e.g., `DirectClip`), choose your Workspace, and keep **Type = Internal**.
4. Under **Capabilities**, make sure **Read content**, **Update content**, and **Insert content** are checked, then click **Save**.
5. Copy the **Internal Integration Secret** (starts with `ntn_` or `secret_`).
6. **Important — Share Your Database(s):** Open the Notion Database you want to clip into → click `•••` (top-right) → **Connections** → **Connect to** → select **DirectClip**.
7. Open **DirectClip Settings** → paste your token → click **Verify & Discover Databases**.
8. Click any discovered database to map its properties (`Title`, `URL`, `Tags`, `Author`, `Date`, `Select`, `Checkbox`, etc.) and save your template!

---

## Testing Pro Features Locally

Open the DirectClip popup → **Pro** tab (or Settings → **Pro License**) and activate the built-in local QA test key:

```text
DEV-PRO-CLIP-2026
```

This unlocks all Pro features locally without making external network calls.

### Production Creem License Verification
Production license activation & validation is wired in [`src/config.ts`](src/config.ts) and [`src/lib/creem.ts`](src/lib/creem.ts) to call your Cloudflare Worker proxy from the MV3 background service worker:

- `POST https://mac-license.linrol.workers.dev/activate` (`{ key, instance_name }`)
- `POST https://mac-license.linrol.workers.dev/validate` (`{ key, instance_id }`)

Before shipping to Chrome Web Store:
1. Create your DirectClip `$15` lifetime product in Creem.
2. Paste its Creem Product ID into `APP_CONFIG.CREEM.EXPECTED_PRODUCT_ID` in `src/config.ts` so license keys from your other Creem apps (e.g. SwaprTrans) cannot cross-unlock DirectClip.
3. Update `APP_CONFIG.CREEM.CHECKOUT_URL` in `src/config.ts` with your live Creem checkout link.

---

## Project Structure

```text
├── public/
│   ├── manifest.json          # Chrome Extension Manifest V3
│   └── icons/                 # Crisp 16, 48, 128 PNG icons
├── scripts/
│   ├── build.mjs              # Deterministic Vite MV3 multi-target bundler
│   └── generate-icons.py      # Supersampled icon generator
├── src/
│   ├── config.ts              # Notion API version, Creem proxy URL, EXPECTED_PRODUCT_ID, dev key
│   ├── types/index.ts         # Shared TypeScript models
│   ├── lib/
│   │   ├── notion.ts          # Direct Notion REST API v1 client + 2000-char block chunker
│   │   ├── obsidian.ts        # Obsidian Markdown + YAML frontmatter + obsidian://new URI
│   │   ├── creem.ts           # Creem proxy activate/validate/deactivate + product guard
│   │   ├── storage.ts         # Typed chrome.storage.local wrapper
│   │   └── messaging.ts       # Typed runtime/tab messaging
│   ├── content/
│   │   ├── extractor.ts       # Readability + Turndown extractor + X/Twitter thread extractor
│   │   ├── highlighter.ts     # Shadow DOM floating Highlight pill + DOM marker persistence
│   │   └── index.ts           # Content script entrypoint
│   ├── background/index.ts    # MV3 service worker (CORS-free Notion/Creem calls, batch clip, context menu)
│   ├── popup/                 # Popup React UI (Clip, Highlights, Batch Tabs, Pro)
│   └── options/               # Options React UI (Token Setup, Dynamic Schema Mapper, Obsidian, License)
├── LAUNCH_KIT.md              # Bilingual Chrome Web Store ASO, Privacy Policy, Creem & Reddit drafts
└── README.md
```
