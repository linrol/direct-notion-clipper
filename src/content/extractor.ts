import { Readability } from '@mozilla/readability';
import TurndownService from 'turndown';
import { getHighlightsForUrl, normalizeUrl } from '../lib/storage';
import type { ExtractedPageContent, ExtractedTweet } from '../types';

function resolveAbsoluteUrl(raw: string | null | undefined, baseUrl: string): string {
  if (!raw) return '';
  try {
    const resolved = new URL(raw, baseUrl);
    if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
      return resolved.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function getMetaContent(doc: Document, selectors: string[]): string {
  for (const selector of selectors) {
    const el = doc.querySelector(selector);
    const val = el?.getAttribute('content') || el?.textContent;
    if (val && val.trim()) return val.trim();
  }
  return '';
}

function createTurndownService(baseUrl: string): TurndownService {
  const td = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    strongDelimiter: '**',
  });

  td.remove(['script', 'style', 'noscript', 'iframe', 'button', 'nav', 'aside']);
  td.remove((node) => node.nodeName.toUpperCase() === 'SVG');

  // Preserve language class on fenced code blocks
  td.addRule('fencedCodeWithLang', {
    filter: (node) =>
      node.nodeName === 'PRE' &&
      Boolean(node.firstChild && node.firstChild.nodeName === 'CODE'),
    replacement: (_content, node) => {
      const codeNode = node.firstChild as HTMLElement;
      const className = codeNode.getAttribute('class') || '';
      const langMatch = className.match(/(?:language-|lang-)([a-zA-Z0-9_+#-]+)/);
      const lang = langMatch ? langMatch[1] : '';
      const codeText = (codeNode.textContent || '').replace(/\n+$/, '');
      return `\n\n\`\`\`${lang}\n${codeText}\n\`\`\`\n\n`;
    },
  });

  // Resolve relative image URLs to absolute https URLs
  td.addRule('absoluteImages', {
    filter: 'img',
    replacement: (_content, node) => {
      const el = node as HTMLImageElement;
      const src =
        el.getAttribute('src') ||
        el.getAttribute('data-src') ||
        el.getAttribute('data-original') ||
        '';
      const abs = resolveAbsoluteUrl(src, baseUrl);
      if (!abs || abs.startsWith('data:')) return '';
      const alt = (el.getAttribute('alt') || '').replace(/[\[\]]/g, '').trim();
      return `\n\n![${alt}](${abs})\n\n`;
    },
  });

  // Resolve relative links cleanly
  td.addRule('absoluteLinks', {
    filter: (node) => node.nodeName === 'A' && Boolean((node as HTMLAnchorElement).getAttribute('href')),
    replacement: (content, node) => {
      const el = node as HTMLAnchorElement;
      const text = content.trim();
      const abs = resolveAbsoluteUrl(el.getAttribute('href'), baseUrl);
      if (!text) return '';
      if (!abs) return text;
      return `[${text}](${abs})`;
    },
  });

  return td;
}

function isTwitterHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'x.com' ||
    host === 'www.x.com' ||
    host === 'twitter.com' ||
    host === 'www.twitter.com' ||
    host === 'mobile.twitter.com'
  );
}

function extractTweetTextWithEmojis(node: Element | null): string {
  if (!node) return '';
  const clone = node.cloneNode(true) as Element;
  // Convert inline Twitter emoji <img alt="🔥"> into real Unicode text
  clone.querySelectorAll('img[alt]').forEach((img) => {
    const alt = img.getAttribute('alt') || '';
    img.replaceWith(document.createTextNode(alt));
  });
  return (clone.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

function extractTweetElement(article: Element, baseUrl: string): ExtractedTweet | null {
  const userContainer = article.querySelector('[data-testid="User-Name"]');
  let authorName = '';
  let authorHandle = '';

  if (userContainer) {
    const spans = Array.from(userContainer.querySelectorAll('span'))
      .map((s) => (s.textContent || '').trim())
      .filter(Boolean);
    authorName = spans[0] || '';
    const handleSpan = spans.find((s) => s.startsWith('@'));
    authorHandle = handleSpan || '';
  }

  const textEl = article.querySelector('[data-testid="tweetText"]');
  const text = extractTweetTextWithEmojis(textEl);

  // Extract media images inside tweet
  const images: string[] = [];
  article.querySelectorAll('[data-testid="tweetPhoto"] img').forEach((img) => {
    const src = resolveAbsoluteUrl(img.getAttribute('src'), baseUrl);
    if (src && !images.includes(src)) {
      images.push(src);
    }
  });

  const timeEl = article.querySelector('time');
  const timestamp = timeEl?.getAttribute('datetime') || undefined;
  const statusAnchor = timeEl?.closest('a') as HTMLAnchorElement | null;
  const tweetUrl = statusAnchor ? resolveAbsoluteUrl(statusAnchor.getAttribute('href'), baseUrl) : undefined;
  const idMatch = tweetUrl?.match(/\/status\/(\d+)/);

  if (!text && images.length === 0) return null;

  return {
    id: idMatch ? idMatch[1] : undefined,
    authorName: authorName || 'X User',
    authorHandle: authorHandle || '',
    timestamp,
    text,
    images,
    url: tweetUrl,
  };
}

function extractTwitterContent(
  url: string,
  includeFullThread: boolean
): Omit<ExtractedPageContent, 'highlights'> | null {
  const articles = Array.from(document.querySelectorAll('article[data-testid="tweet"]'));
  if (articles.length === 0) return null;

  const parsedTweets = articles
    .map((el) => extractTweetElement(el, url))
    .filter((t): t is ExtractedTweet => Boolean(t));

  if (parsedTweets.length === 0) return null;

  // Identify focal tweet by URL status ID if present
  const statusIdMatch = url.match(/\/status\/(\d+)/);
  const focalIndex = statusIdMatch
    ? Math.max(
        0,
        parsedTweets.findIndex((t) => t.id === statusIdMatch[1])
      )
    : 0;

  const primaryTweet = parsedTweets[focalIndex] || parsedTweets[0];
  const primaryHandle = primaryTweet.authorHandle.toLowerCase();

  // Gather full thread by same author (contiguous/chronological tweets from focal author)
  const sameAuthorTweets = primaryHandle
    ? parsedTweets.filter((t) => t.authorHandle.toLowerCase() === primaryHandle)
    : [primaryTweet];

  const isMultiTweetThread = sameAuthorTweets.length > 1;
  const tweetsToRender =
    includeFullThread && isMultiTweetThread ? sameAuthorTweets : [primaryTweet];

  const mdSections: string[] = [];
  tweetsToRender.forEach((tweet, idx) => {
    if (tweetsToRender.length > 1) {
      mdSections.push(`### ${idx + 1}/${tweetsToRender.length}`);
    }
    if (tweet.text) {
      mdSections.push(tweet.text);
    }
    for (const imgUrl of tweet.images) {
      mdSections.push(`![Tweet media](${imgUrl})`);
    }
    if (idx < tweetsToRender.length - 1) {
      mdSections.push('---');
    }
  });

  const contentMarkdown = mdSections.join('\n\n');
  const firstSentence = primaryTweet.text.split('\n')[0].slice(0, 90);
  const authorLabel = primaryTweet.authorHandle
    ? `${primaryTweet.authorName} (${primaryTweet.authorHandle})`
    : primaryTweet.authorName;

  const title = isMultiTweetThread
    ? `Thread by ${authorLabel}: ${firstSentence}`
    : `${authorLabel} on X: ${firstSentence}`;

  const wordCount = contentMarkdown.split(/\s+/).filter(Boolean).length;

  return {
    url,
    normalizedUrl: normalizeUrl(url),
    title,
    author: authorLabel,
    siteName: 'X (Twitter)',
    excerpt: primaryTweet.text.slice(0, 260),
    publishedTime: primaryTweet.timestamp || '',
    leadImage: primaryTweet.images[0],
    contentHtml: '',
    contentMarkdown,
    wordCount,
    contentType: isMultiTweetThread ? 'twitter_thread' : 'twitter_post',
    tweets: sameAuthorTweets,
  };
}

export async function extractCurrentPage(
  options: { includeFullThread?: boolean } = {}
): Promise<ExtractedPageContent> {
  const url = window.location.href;
  const normalizedUrl = normalizeUrl(url);
  const highlights = await getHighlightsForUrl(url);

  // 1. Dedicated X / Twitter post & thread extractor
  if (isTwitterHost(window.location.hostname)) {
    const twitterResult = extractTwitterContent(url, options.includeFullThread !== false);
    if (twitterResult) {
      return {
        ...twitterResult,
        highlights,
      };
    }
  }

  // 2. Clean Readability + Turndown article extractor
  const docClone = document.cloneNode(true) as Document;
  // Remove DirectClip UI host from clone
  docClone.getElementById('directclip-highlighter-root')?.remove();
  // Unwrap DirectClip highlight marks so markdown stays clean
  docClone.querySelectorAll('mark.directclip-hl').forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
  });

  const reader = new Readability(docClone, { charThreshold: 120 });
  const article = reader.parse();

  const metaTitle =
    getMetaContent(document, [
      'meta[property="og:title"]',
      'meta[name="twitter:title"]',
    ]) || document.title;

  const title = (article?.title || metaTitle || 'Untitled Page').trim();
  const author = (
    article?.byline ||
    getMetaContent(document, [
      'meta[name="author"]',
      'meta[property="article:author"]',
      'meta[name="twitter:creator"]',
    ]) ||
    ''
  ).trim();

  const siteName = (
    article?.siteName ||
    getMetaContent(document, ['meta[property="og:site_name"]']) ||
    window.location.hostname.replace(/^www\./, '')
  ).trim();

  const excerpt = (
    article?.excerpt ||
    getMetaContent(document, [
      'meta[name="description"]',
      'meta[property="og:description"]',
    ]) ||
    ''
  ).trim();

  const publishedTime = (
    article?.publishedTime ||
    getMetaContent(document, [
      'meta[property="article:published_time"]',
      'meta[name="publish-date"]',
      'meta[name="date"]',
    ]) ||
    document.querySelector('time[datetime]')?.getAttribute('datetime') ||
    ''
  ).trim();

  const leadImageRaw = getMetaContent(document, [
    'meta[property="og:image"]',
    'meta[name="twitter:image"]',
  ]);
  const leadImage = resolveAbsoluteUrl(leadImageRaw, url) || undefined;

  const td = createTurndownService(url);
  let contentHtml = article?.content || '';
  let contentMarkdown = '';

  if (contentHtml) {
    contentMarkdown = td.turndown(contentHtml);
  } else {
    // Graceful fallback when Readability cannot parse a non-article page (e.g., docs/SPAs)
    const fallbackEl =
      document.querySelector('main') ||
      document.querySelector('article') ||
      document.body;
    const fallbackClone = fallbackEl.cloneNode(true) as HTMLElement;
    fallbackClone.querySelectorAll('script, style, nav, footer, aside, #directclip-highlighter-root').forEach((n) => n.remove());
    contentHtml = fallbackClone.innerHTML;
    contentMarkdown = td.turndown(fallbackHtmlSanitize(contentHtml));
  }

  contentMarkdown = contentMarkdown.replace(/\n{3,}/g, '\n\n').trim();
  const wordCount = contentMarkdown.split(/\s+/).filter(Boolean).length;

  return {
    url,
    normalizedUrl,
    title,
    author,
    siteName,
    excerpt,
    publishedTime,
    leadImage,
    contentHtml,
    contentMarkdown,
    wordCount,
    contentType: 'article',
    highlights,
  };
}

function fallbackHtmlSanitize(html: string): string {
  // Trim massive DOM pages in fallback mode to keep extraction instant
  return html.length > 250_000 ? html.slice(0, 250_000) : html;
}
