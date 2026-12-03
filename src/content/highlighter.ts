import {
  addHighlight,
  clearHighlightsForUrl,
  getHighlightsForUrl,
  getSettings,
  normalizeUrl,
  removeHighlight,
} from '../lib/storage';
import type { PageHighlight } from '../types';

const STYLE_ID = 'directclip-highlighter-styles';
const ROOT_ID = 'directclip-highlighter-root';

let enabled = true;
let activeRange: Range | null = null;
let selectedText = '';
let shadowRoot: ShadowRoot | null = null;
let pillEl: HTMLDivElement | null = null;
let toastEl: HTMLDivElement | null = null;
let removePopoverEl: HTMLDivElement | null = null;
let activeRemoveId: string | null = null;
let toastTimer: number | null = null;

function injectPageStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    mark.directclip-hl {
      border-radius: 3px;
      padding: 0 2px;
      cursor: pointer;
      transition: filter 0.15s ease;
      color: inherit;
    }
    mark.directclip-hl:hover {
      filter: brightness(0.92);
    }
    mark.directclip-hl[data-dc-color="amber"] {
      background: rgba(251, 191, 36, 0.38);
      border-bottom: 2px solid rgba(217, 119, 6, 0.65);
    }
    mark.directclip-hl[data-dc-color="violet"] {
      background: rgba(167, 139, 250, 0.34);
      border-bottom: 2px solid rgba(124, 58, 237, 0.65);
    }
    mark.directclip-hl[data-dc-color="emerald"] {
      background: rgba(52, 211, 153, 0.32);
      border-bottom: 2px solid rgba(5, 150, 105, 0.65);
    }
  `;
  document.head.appendChild(style);
}

function ensureShadowUi(): void {
  if (shadowRoot && document.getElementById(ROOT_ID)) return;

  const host = document.createElement('div');
  host.id = ROOT_ID;
  host.style.position = 'fixed';
  host.style.top = '0';
  host.style.left = '0';
  host.style.width = '0';
  host.style.height = '0';
  host.style.zIndex = '2147483647';
  document.documentElement.appendChild(host);

  shadowRoot = host.attachShadow({ mode: 'closed' });

  const sheet = document.createElement('style');
  sheet.textContent = `
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif; }
    .dc-pill {
      position: fixed;
      display: none;
      align-items: center;
      gap: 6px;
      background: #14141d;
      color: #f8fafc;
      border: 1px solid rgba(139, 92, 246, 0.45);
      border-radius: 999px;
      padding: 5px 8px 5px 10px;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.35);
      font-size: 12px;
      font-weight: 600;
      user-select: none;
      transform: translate(-50%, -100%);
      animation: dcPop 0.12s ease-out;
    }
    .dc-pill.visible { display: flex; }
    @keyframes dcPop {
      from { opacity: 0; transform: translate(-50%, -88%) scale(0.95); }
      to { opacity: 1; transform: translate(-50%, -100%) scale(1); }
    }
    .dc-btn {
      all: unset;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 6px;
      border-radius: 999px;
      color: #f8fafc;
      transition: background 0.12s ease;
    }
    .dc-btn:hover { background: rgba(255, 255, 255, 0.12); }
    .dc-dots {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding-left: 4px;
      border-left: 1px solid rgba(255, 255, 255, 0.14);
    }
    .dc-dot {
      all: unset;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      cursor: pointer;
      border: 1.5px solid rgba(255, 255, 255, 0.7);
      transition: transform 0.12s ease;
    }
    .dc-dot:hover { transform: scale(1.18); }
    .dc-dot.amber { background: #fbbf24; }
    .dc-dot.violet { background: #a78bfa; }
    .dc-dot.emerald { background: #34d399; }
    .dc-remove-pop {
      position: fixed;
      display: none;
      align-items: center;
      gap: 6px;
      background: #14141d;
      color: #f8fafc;
      border: 1px solid rgba(239, 68, 68, 0.45);
      border-radius: 8px;
      padding: 5px 10px;
      box-shadow: 0 8px 20px rgba(0,0,0,0.3);
      font-size: 12px;
      transform: translate(-50%, -100%);
    }
    .dc-remove-pop.visible { display: flex; }
    .dc-remove-btn {
      all: unset;
      cursor: pointer;
      color: #fca5a5;
      font-weight: 600;
      padding: 2px 4px;
    }
    .dc-remove-btn:hover { color: #fecaca; text-decoration: underline; }
    .dc-toast {
      position: fixed;
      bottom: 20px;
      right: 20px;
      display: none;
      background: #14141d;
      color: #f8fafc;
      border: 1px solid rgba(139, 92, 246, 0.5);
      border-radius: 10px;
      padding: 9px 14px;
      font-size: 12px;
      font-weight: 500;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35);
    }
    .dc-toast.visible { display: block; }
  `;

  pillEl = document.createElement('div');
  pillEl.className = 'dc-pill';
  pillEl.innerHTML = `
    <button class="dc-btn" data-color="amber" title="Highlight selection with DirectClip">
      <span>✦</span><span>Highlight</span>
    </button>
    <span class="dc-dots">
      <button class="dc-dot amber" data-color="amber" title="Amber highlight"></button>
      <button class="dc-dot violet" data-color="violet" title="Violet highlight"></button>
      <button class="dc-dot emerald" data-color="emerald" title="Emerald highlight"></button>
    </span>
  `;

  pillEl.addEventListener('mousedown', (e) => {
    // Keep browser selection intact on click
    e.preventDefault();
    e.stopPropagation();
  });

  pillEl.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-color]');
    if (!target) return;
    const color = (target.dataset.color as PageHighlight['color']) || 'amber';
    void commitSelectionHighlight(color);
  });

  removePopoverEl = document.createElement('div');
  removePopoverEl.className = 'dc-remove-pop';
  removePopoverEl.innerHTML = `
    <span>DirectClip Highlight</span>
    <button class="dc-remove-btn" id="dc-remove-hl">Remove</button>
  `;
  removePopoverEl.addEventListener('mousedown', (e) => e.stopPropagation());
  removePopoverEl.querySelector('#dc-remove-hl')?.addEventListener('click', () => {
    if (activeRemoveId) {
      void deleteHighlightById(activeRemoveId);
    }
    hideRemovePopover();
  });

  toastEl = document.createElement('div');
  toastEl.className = 'dc-toast';

  shadowRoot.appendChild(sheet);
  shadowRoot.appendChild(pillEl);
  shadowRoot.appendChild(removePopoverEl);
  shadowRoot.appendChild(toastEl);
}

function showToast(msg: string): void {
  ensureShadowUi();
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('visible');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl?.classList.remove('visible');
  }, 2200);
}

function hidePill(): void {
  pillEl?.classList.remove('visible');
}

function hideRemovePopover(): void {
  removePopoverEl?.classList.remove('visible');
  activeRemoveId = null;
}

function wrapRangeSafely(range: Range, highlightId: string, color: PageHighlight['color']): boolean {
  try {
    const mark = document.createElement('mark');
    mark.className = 'directclip-hl';
    mark.dataset.dcId = highlightId;
    mark.dataset.dcColor = color;
    mark.title = 'DirectClip highlight (click to remove)';
    range.surroundContents(mark);
    return true;
  } catch {
    // Multi-element selection fallback: extract and wrap individual text nodes or highlight first text node
    try {
      const textNodes: Text[] = [];
      const walker = document.createTreeWalker(
        range.commonAncestorContainer,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode: (node) => {
            if (!node.nodeValue?.trim()) return NodeFilter.FILTER_REJECT;
            return range.intersectsNode(node)
              ? NodeFilter.FILTER_ACCEPT
              : NodeFilter.FILTER_REJECT;
          },
        }
      );

      let current = walker.nextNode();
      while (current) {
        textNodes.push(current as Text);
        current = walker.nextNode();
      }

      if (textNodes.length === 0) return false;

      for (const textNode of textNodes) {
        const subRange = document.createRange();
        const start = textNode === range.startContainer ? range.startOffset : 0;
        const end = textNode === range.endContainer ? range.endOffset : textNode.length;
        if (end <= start) continue;
        subRange.setStart(textNode, start);
        subRange.setEnd(textNode, end);
        const mark = document.createElement('mark');
        mark.className = 'directclip-hl';
        mark.dataset.dcId = highlightId;
        mark.dataset.dcColor = color;
        mark.title = 'DirectClip highlight (click to remove)';
        subRange.surroundContents(mark);
      }
      return true;
    } catch {
      return false;
    }
  }
}

export async function commitSelectionHighlight(
  color: PageHighlight['color'] = 'amber'
): Promise<PageHighlight | null> {
  const selection = window.getSelection();
  let text = selectedText;
  let range = activeRange;

  if (!text && selection && !selection.isCollapsed) {
    text = selection.toString().trim();
    if (selection.rangeCount > 0) {
      range = selection.getRangeAt(0).cloneRange();
    }
  }

  if (!text || text.length < 2) {
    hidePill();
    return null;
  }

  const hl: PageHighlight = {
    id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    url: window.location.href,
    normalizedUrl: normalizeUrl(window.location.href),
    text,
    color,
    createdAt: new Date().toISOString(),
  };

  if (range) {
    wrapRangeSafely(range, hl.id, color);
  }

  selection?.removeAllRanges();
  activeRange = null;
  selectedText = '';
  hidePill();

  const updated = await addHighlight(hl);
  showToast(`✦ Highlight saved (${updated.length} on this page)`);
  return hl;
}

function unwrapMarksById(highlightId: string): void {
  document.querySelectorAll(`mark.directclip-hl[data-dc-id="${highlightId}"]`).forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
    parent.normalize();
  });
}

export async function deleteHighlightById(highlightId: string): Promise<PageHighlight[]> {
  unwrapMarksById(highlightId);
  const remaining = await removeHighlight(window.location.href, highlightId);
  showToast('Highlight removed');
  return remaining;
}

export async function clearAllPageHighlights(): Promise<void> {
  document.querySelectorAll('mark.directclip-hl').forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
    parent.normalize();
  });
  await clearHighlightsForUrl(window.location.href);
  showToast('All page highlights cleared');
}

function restoreHighlightInDom(hl: PageHighlight): void {
  if (!hl.text || hl.text.length < 3) return;
  if (document.querySelector(`mark.directclip-hl[data-dc-id="${hl.id}"]`)) return;

  const target = hl.text.trim();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      const tag = parent.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'MARK') {
        return NodeFilter.FILTER_REJECT;
      }
      if (node.nodeValue && node.nodeValue.includes(target)) {
        return NodeFilter.FILTER_ACCEPT;
      }
      return NodeFilter.FILTER_SKIP;
    },
  });

  const matchNode = walker.nextNode() as Text | null;
  if (!matchNode || !matchNode.nodeValue) return;

  const idx = matchNode.nodeValue.indexOf(target);
  if (idx < 0) return;

  const range = document.createRange();
  range.setStart(matchNode, idx);
  range.setEnd(matchNode, idx + target.length);
  wrapRangeSafely(range, hl.id, hl.color);
}

function handleSelectionCheck(): void {
  if (!enabled) {
    hidePill();
    return;
  }

  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    hidePill();
    return;
  }

  // Do not pop up inside editable inputs/textareas
  const anchorEl =
    selection.anchorNode instanceof Element
      ? selection.anchorNode
      : selection.anchorNode?.parentElement;
  if (
    anchorEl &&
    (anchorEl.closest('input, textarea, [contenteditable="true"]') ||
      anchorEl.closest(`#${ROOT_ID}`))
  ) {
    hidePill();
    return;
  }

  const text = selection.toString().trim();
  if (text.length < 3 || text.length > 4000) {
    hidePill();
    return;
  }

  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    hidePill();
    return;
  }

  ensureShadowUi();
  if (!pillEl) return;

  selectedText = text;
  activeRange = range.cloneRange();

  const x = Math.min(Math.max(rect.left + rect.width / 2, 110), window.innerWidth - 110);
  const y = Math.max(rect.top - 10, 44);
  pillEl.style.left = `${x}px`;
  pillEl.style.top = `${y}px`;
  pillEl.classList.add('visible');
}

export function setHighlighterEnabled(value: boolean): void {
  enabled = value;
  if (!enabled) hidePill();
}

export async function initHighlighter(): Promise<void> {
  injectPageStyles();
  ensureShadowUi();

  try {
    const settings = await getSettings();
    enabled = settings.highlighterEnabled;
  } catch {
    enabled = true;
  }

  // Restore saved highlights on this URL
  try {
    const saved = await getHighlightsForUrl(window.location.href);
    for (const hl of saved) {
      restoreHighlightInDom(hl);
    }
  } catch {
    // Non-fatal
  }

  document.addEventListener('mouseup', () => {
    window.setTimeout(handleSelectionCheck, 20);
  });

  document.addEventListener('keyup', (e) => {
    if (e.key === 'Shift' || e.key.startsWith('Arrow')) {
      window.setTimeout(handleSelectionCheck, 20);
    }
  });

  document.addEventListener('mousedown', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (!target.closest('mark.directclip-hl')) {
      hideRemovePopover();
    }
    hidePill();
  });

  document.addEventListener('click', (e) => {
    const mark = (e.target as HTMLElement | null)?.closest<HTMLElement>('mark.directclip-hl');
    if (!mark || !mark.dataset.dcId) return;

    ensureShadowUi();
    if (!removePopoverEl) return;

    const rect = mark.getBoundingClientRect();
    activeRemoveId = mark.dataset.dcId;
    removePopoverEl.style.left = `${Math.min(Math.max(rect.left + rect.width / 2, 95), window.innerWidth - 95)}px`;
    removePopoverEl.style.top = `${Math.max(rect.top - 8, 40)}px`;
    removePopoverEl.classList.add('visible');
  });

  window.addEventListener('scroll', () => {
    hidePill();
    hideRemovePopover();
  }, { passive: true });
}
