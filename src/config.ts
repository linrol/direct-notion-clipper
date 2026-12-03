/**
 * DirectClip central configuration.
 *
 * Zero-middleman architecture:
 * - Notion API calls go directly from your browser's MV3 background worker
 *   to https://api.notion.com/v1 using your own Internal Integration Token.
 * - Creem License Key activation/validation calls https://api.creem.io/v1
 *   (or your optional Cloudflare Worker proxy if you keep the Creem API key server-side).
 */

export const APP_CONFIG = {
  APP_NAME: 'DirectClip',
  APP_VERSION: '1.0.0',

  // Official Notion REST API configuration
  NOTION_API_BASE: 'https://api.notion.com/v1',
  NOTION_API_VERSION: '2022-06-28',
  NOTION_MAX_TEXT_CHUNK: 2000,
  NOTION_MAX_BLOCKS_PER_REQUEST: 100,

  // Free tier limits
  FREE_MAX_DATABASE_TEMPLATES: 1,

  // Creem Monetization Configuration ($15 Lifetime Pro)
  CREEM: {
    /**
     * Live Cloudflare Worker proxy holding the Creem API key safely server-side.
     * Endpoints:
     *   POST ${CREEM_PROXY_BASE_URL}/activate   { key, instance_name }
     *   POST ${CREEM_PROXY_BASE_URL}/validate   { key, instance_id }
     *   POST ${CREEM_PROXY_BASE_URL}/deactivate { key, instance_id }
     */
    CREEM_PROXY_BASE_URL: 'https://mac-license.linrol.workers.dev',
    /**
     * Optional product ID guard so license keys from other Creem apps
     * (e.g. SwaprTrans) cannot cross-unlock DirectClip.
     * Paste your DirectClip Creem product ID (e.g. "prod_xxx") before publishing.
     * Leave empty ("") while testing before creating the Creem product.
     */
    EXPECTED_PRODUCT_ID: 'prod_17wnTflO8mzaFtF876CKot',
    /**
     * Live Creem checkout link ($15 Lifetime Pro).
     */
    CHECKOUT_URL: 'https://www.creem.io/product/prod_17wnTflO8mzaFtF876CKot',
    HOMEPAGE_URL: 'https://linrol.github.io/direct-notion-clipper/',
    PRICE_LABEL: '$15 lifetime',
    /**
     * Clearly labeled local development / QA test key.
     * Unlocks all Pro features locally without making external network calls.
     */
    DEV_TEST_LICENSE_KEY: 'DEV-PRO-CLIP-2026',
  },

  // Default Obsidian YAML frontmatter template
  DEFAULT_OBSIDIAN_FRONTMATTER: `---
title: "{{title}}"
source: "{{url}}"
author: "{{author}}"
clipped_at: "{{clipped_at}}"
tags:
{{tags_yaml}}
---`,

  STORAGE_KEYS: {
    SETTINGS: 'directclip_settings_v1',
    TEMPLATES: 'directclip_templates_v1',
    HIGHLIGHTS: 'directclip_highlights_v1',
    LICENSE: 'directclip_license_v1',
    RECENT_CLIPS: 'directclip_recent_clips_v1',
  },
} as const;
