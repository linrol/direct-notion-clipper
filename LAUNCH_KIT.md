# DirectClip — Go-To-Market & Launch Kit (EN + 中文)

Reference URLs:
- **Homepage:** `https://clip.linrol.eu.org`
- **Privacy Policy:** `https://clip.linrol.eu.org/privacy`
- **License Proxy:** `https://mac-license.linrol.workers.dev`

---

## 1. Chrome Web Store ASO Listing

### English Listing

- **Extension Name (max 75 chars):**
  `DirectClip — Direct-Token Notion & Obsidian Web Clipper`
- **Short Description (max 132 chars):**
  `Clip articles, X threads & web highlights directly to Notion API or Obsidian Markdown. Zero middleman server, zero login loops.`
- **Category:** `Productivity`
- **Primary Keywords:** `notion web clipper`, `obsidian web clipper`, `direct notion api`, `save to notion`, `markdown clipper`, `twitter thread clipper`, `web highlighter`

**Full Description (EN):**
```text
Tired of Notion web clippers that constantly log you out, charge $8/month subscriptions, or route your private workspace through third-party servers?

Meet DirectClip — the privacy-first, direct-token web clipper for Notion & Obsidian.

⚡ ZERO MIDDLEMAN SERVER, ZERO LOGIN LOOPS
Paste your own official Notion Internal Integration Token once. Your token stays strictly inside your browser's local storage, and DirectClip talks directly to https://api.notion.com/v1. No middleman backend. No broken OAuth sessions.

🗂️ DYNAMIC NOTION DATABASE SCHEMA MAPPER
DirectClip automatically discovers your shared Notion databases and reads every real property (Title, URL, Select, Multi-Select, Date, Rich Text, Checkbox, Number). Map clipped fields to your exact Notion workflow and save reusable templates.

🧱 LONG-ARTICLE-SAFE NOTION BLOCKS
Powered by Mozilla Readability, DirectClip strips ads and clutter and converts articles into native Notion blocks — headings, bold/italic/code inline formatting, lists, quotes, fenced code blocks, images, bookmarks, and callouts — with automatic 2,000-character chunking and 100-block batching so even 20,000-word essays never fail.

💎 OBSIDIAN LOCAL MARKDOWN CLIPPER
Prefer local-first Markdown? Generate clean .md files with YAML frontmatter (title, source, author, clipped_at, tags) and export via direct .md download, obsidian://new URI launch, or one-click clipboard copy.

✨ BUILT-IN WEB HIGHLIGHTER
Select text on any webpage and click the subtle floating "Highlight" pill (or right-click) to mark passages in Amber, Violet, or Emerald. Highlights persist per page and sync directly into a dedicated "Highlights" callout section in Notion & Obsidian.

🐦 X / TWITTER POST & THREAD CLIPPER
Cleanly extract posts and full multi-tweet threads (including images) straight into your second brain.

---
FREE FOREVER:
• Direct-token Notion clipping (1 Database Template)
• Obsidian .md download, obsidian://new URI & copy
• Clean article extraction & on-page highlighting

PRO ($15 ONE-TIME LIFETIME — NO SUBSCRIPTION):
• Unlimited Notion Database Templates
• Automatic Web Highlights Sync to Notion & Obsidian
• Full X / Twitter Thread Clipper
• Custom Obsidian YAML Frontmatter Templates ({{variables}})
• Batch Multi-Tab Clip

Privacy Policy: https://clip.linrol.eu.org/privacy
Homepage & Setup Guide: https://clip.linrol.eu.org
```

---

### 中文商店上架文案（Chrome Web Store / Edge Add-ons）

- **扩展名称：**
  `DirectClip — 直连 API 的 Notion & Obsidian 网页剪藏`
- **简短描述（132 字内）：**
  `无需中转服务器、永不掉登录！用自己的 Notion Token 直连官方 API 或导出 Obsidian Markdown，支持划词高亮与 X 推文串剪藏。`

**详细介绍（中文）：**
```text
受够了普通 Notion 剪藏插件反复要求重新登录、订阅制按月收费、还要把整个工作区权限交给第三方中转服务器吗？

DirectClip 是一款专为注重隐私与效率的 Notion & Obsidian 重度用户打造的「直连式」网页剪藏工具。

⚡ 零中转服务器，彻底告别 OAuth 掉登录
只需粘贴你自己的 Notion 官方 Internal Integration Token，凭证仅保存在本地浏览器 `chrome.storage.local`，所有请求由浏览器直接发往 `https://api.notion.com/v1`，不经过任何第三方服务器。

🗂️ 自动识别 Notion 数据库字段，自由映射模板
自动发现你授权给 Integration 的所有 Notion Database，实时读取 Title、URL、Select、Multi-Select、Date、Rich Text、Checkbox 等真实字段结构，自由配置字段映射并保存为模板。

🧱 原生 Notion 块转换 + 超长文章自动分片
基于 Mozilla Readability 去除广告与导航栏，将正文转换为原生 Notion Blocks（标题、列表、引用、代码块、图片、书签、Callout），自动按 Notion 官方 2000 字符上限切分、每 100 块分批追加，万字长文也不会报错失败。

💎 Obsidian 本地 Markdown 双栖支持
一键生成带规范 YAML Frontmatter 的 `.md` 文件，支持直接下载 `.md`、通过 `obsidian://new` 协议直达指定 Vault，或一键复制 Markdown。

✨ 轻量网页划词高亮
在任意网页选中文字即可点击悬浮「Highlight」胶囊（或右键菜单）进行高亮标记，剪藏时自动汇总为「Highlights」区块写入 Notion / Obsidian。

🐦 X (Twitter) 帖子与长推文串（Thread）专享提取
在 x.com 自动识别完整推文串与配图，告别手动逐条复制。

---
定价透明（买断制，绝无订阅）：
• 免费版：直连 Notion 剪藏（1 个数据库模板）、Obsidian 导出、纯净正文提取、本地网页划词
• Pro 买断版（$15 一次付费终身使用）：无限 Notion 数据库模板、划词高亮自动同步、X 完整 Thread 剪藏、自定义 Obsidian YAML 模板、多标签页批量剪藏

官网与配置教程：https://clip.linrol.eu.org
隐私政策：https://clip.linrol.eu.org/privacy
```

---

## 2. Privacy Policy Template (Host at `https://clip.linrol.eu.org/privacy`)

```markdown
# Privacy Policy for DirectClip

**Effective Date:** December 2026  
**Website:** https://clip.linrol.eu.org  
**Contact:** support@linrol.eu.org

## 1. Zero-Middleman Architecture
DirectClip is designed to operate locally inside your browser without a central backend storing your clipped content or Notion credentials.

## 2. Data Stored Locally on Your Device
DirectClip stores the following data strictly in Chrome's local extension storage (`chrome.storage.local`) on your device:
- Your Notion Internal Integration Token (`ntn_...` / `secret_...`)
- Your saved Notion Database field-mapping templates and Obsidian preferences
- Your local web highlights (URL, highlighted text, timestamp)
- Your optional Pro license key and activation status

We **never** transmit your Notion Integration Token, clipped web pages, or web highlights to any developer-owned server.

## 3. Direct External Network Requests
DirectClip only communicates directly with two external services when initiated by you:
1. **Notion Official API (`https://api.notion.com/v1/*`)**: Used exclusively when you verify your token, discover your shared databases, or clip a page to Notion.
2. **License Verification Proxy (`https://mac-license.linrol.workers.dev/*`)**: Used exclusively when you activate, validate, or deactivate a DirectClip Pro license key issued by Creem. Only the license key and browser instance identifier are transmitted.

## 4. Permissions Justification
- `storage`: Persist settings, templates, and page highlights locally.
- `activeTab` / `tabs` / `scripting`: Extract the active tab's article content (or selected tabs during Batch Clip) when you trigger a clip.
- `contextMenus`: Provide the "Highlight selection with DirectClip" right-click option.
- `downloads`: Save exported Obsidian `.md` files to your computer.

## 5. Third-Party Services & Analytics
DirectClip contains **zero** analytics trackers, telemetry scripts, or third-party advertising SDKs.

## 6. Changes & Contact
If you have questions about this Privacy Policy, email support@linrol.eu.org or visit https://clip.linrol.eu.org.
```

---

## 3. Creem Monetization Setup Steps (Wired to `mac-license.linrol.workers.dev`)

Your extension is already wired to your live Cloudflare Worker proxy at `https://mac-license.linrol.workers.dev`:
- `POST https://mac-license.linrol.workers.dev/activate` with `{ key, instance_name }`
- `POST https://mac-license.linrol.workers.dev/validate` with `{ key, instance_id }`
- `POST https://mac-license.linrol.workers.dev/deactivate` with `{ key, instance_id }` (graceful fallback if not enabled)

### Pre-Launch Checklist (5 minutes)
1. **Create Creem Product**:
   - Log into [Creem Dashboard](https://www.creem.io/dashboard) → **Products** → **Create Product**.
   - Name: `DirectClip Pro (Lifetime)`
   - Billing Type: **One-time payment** — Price: **$15.00 USD**
   - Enable **License Keys** (recommended activation limit: `3` or `5` devices per customer).
2. **Copy Product ID & Checkout URL**:
   - Copy the Creem Product ID (e.g., `prod_xxxxxxxxxxxx`) and Checkout URL.
3. **Update `src/config.ts`**:
   - Set `APP_CONFIG.CREEM.EXPECTED_PRODUCT_ID = 'prod_xxxxxxxxxxxx'`
     - **Why this matters:** Because `mac-license.linrol.workers.dev` is shared across your Creem apps (such as SwaprTrans), setting `EXPECTED_PRODUCT_ID` ensures a SwaprTrans key cannot unlock DirectClip Pro!
   - Set `APP_CONFIG.CREEM.CHECKOUT_URL = 'https://www.creem.io/payment/prod_xxxxxxxxxxxx'`.
   - *(Optional before final store upload)* Keep or remove `DEV_TEST_LICENSE_KEY` (`DEV-PRO-CLIP-2026`) depending on whether you want a reviewer test key during Chrome Web Store review.
4. **Verify Proxy Response Shape**:
   - Confirm `mac-license.linrol.workers.dev/activate` and `/validate` return Creem's JSON response including `status` (`"active"`), `instance.id`, and `product_id` (or `product.id`).
5. **Rebuild & Package for Chrome Web Store**:
   ```bash
   npm run verify
   cd dist && zip -r ../directclip-v1.0.0.zip .
   ```

---

## 4. Reddit Launch Drafts

### Draft A — `r/Notion`

**Title:** I built a direct-token Notion Web Clipper (zero middleman server, zero OAuth login loops, real database schema mapping)

**Body:**
```markdown
Hey r/Notion!

I got frustrated with two things about existing Notion web clippers:
1. Random OAuth logouts right when you want to quickly clip something.
2. Routing my entire Notion workspace permissions through a third-party server (and paying a monthly subscription for it).

So I built **DirectClip** — a Chrome extension that talks **directly** from your browser's MV3 background worker to `https://api.notion.com/v1/` using your own official Notion Internal Integration Token (`ntn_...`).

**What it does:**
- **Zero middleman server:** Your token stays strictly in `chrome.storage.local`. You only share the specific databases you want with your integration.
- **Dynamic Database Schema Mapper:** Calls `/v1/search` to discover your shared databases and inspects every real property (`Title`, `URL`, `Select`, `Multi-Select`, `Date`, `Rich Text`, `Checkbox`, `Number`) so you can map fields dynamically.
- **Long-article safe:** Uses Readability to strip ads/navbars and converts articles into native Notion blocks (headings, inline formatting, fenced code blocks, quotes, images, bookmarks) with proper 2,000-char chunking and 100-block pagination.
- **Built-in Web Highlighter:** Select text on any webpage, click the subtle floating Highlight pill, and attach all your highlights as Notion callout blocks at the top of the clipped page.
- **X / Twitter Thread extractor + Obsidian `.md` fallback** if you also keep local Markdown notes.

The core clipper (1 Notion Database template + Obsidian `.md` export + local highlighting) is **free forever**. There's an optional **$15 one-time Pro license** (no subscription) for unlimited DB templates, highlights sync, X thread clipping, and batch multi-tab clipping.

Link & 60-second token setup guide: https://clip.linrol.eu.org

Would love honest feedback from folks here — especially around any Notion property types or edge-case websites you clip often!
```

---

### Draft B — `r/ObsidianMD`

**Title:** Built a lightweight local-first Web Clipper for Obsidian (custom YAML frontmatter, obsidian:// URI + .md download, built-in web highlighter & X thread capture)

**Body:**
```markdown
Hi r/ObsidianMD!

I've been juggling an Obsidian vault for long-term notes and Notion for a couple of team databases, and wanted a single fast Chrome clipper that respects local-first workflows without needing a cloud account.

I just shipped **DirectClip** (Chrome MV3):

- **Clean Markdown + YAML Frontmatter:** Powered by Readability + Turndown, generating clean `.md` with `title`, `source`, `author`, `clipped_at`, and `tags` (plus customizable `{{variable}}` frontmatter templates).
- **3 Export Modes:** Direct `.md` download, `obsidian://new` URI (with vault & folder path support + automatic warning if an article exceeds OS URI limits), or one-click Copy Markdown.
- **Built-in Web Highlighter:** Highlight passages in Amber/Violet/Emerald on any webpage using a tiny Shadow DOM pill; highlights are automatically formatted as Obsidian `> [!quote]` callouts under a `## Highlights` section.
- **X / Twitter Thread Clipper:** Extracts multi-tweet threads and images into clean Markdown sections.
- **Bonus:** Also clips directly to the official Notion API via your own token (zero middleman server) if you use both tools.

Core Obsidian clipping + `.md` export + `obsidian://` URI is completely free. Optional $15 lifetime upgrade unlocks custom YAML frontmatter templates, highlights auto-sync, full X thread clipping, and batch multi-tab clipping.

Check it out here: https://clip.linrol.eu.org

Curious what frontmatter variables or callout formats you all rely on most in your vaults — happy to add more template tokens!
```
