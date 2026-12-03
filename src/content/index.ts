import { getHighlightsForUrl } from '../lib/storage';
import type { ContentMessage } from '../types';
import { extractCurrentPage } from './extractor';
import {
  clearAllPageHighlights,
  commitSelectionHighlight,
  deleteHighlightById,
  initHighlighter,
  setHighlighterEnabled,
} from './highlighter';

// Prevent double initialization if dynamically re-injected
const GUARD_KEY = '__DIRECTCLIP_CONTENT_INITIALIZED__';
const win = window as unknown as Record<string, boolean>;

if (!win[GUARD_KEY]) {
  win[GUARD_KEY] = true;

  void initHighlighter();

  chrome.runtime.onMessage.addListener(
    (message: ContentMessage, _sender, sendResponse) => {
      switch (message.type) {
        case 'EXTRACT_PAGE': {
          extractCurrentPage({ includeFullThread: message.includeFullThread })
            .then((data) => sendResponse({ ok: true, data }))
            .catch((err) =>
              sendResponse({
                ok: false,
                error: err instanceof Error ? err.message : 'Failed to extract page content',
              })
            );
          return true;
        }

        case 'GET_HIGHLIGHTS': {
          getHighlightsForUrl(window.location.href)
            .then((highlights) => sendResponse({ ok: true, highlights }))
            .catch(() => sendResponse({ ok: false, highlights: [] }));
          return true;
        }

        case 'HIGHLIGHT_SELECTION_FROM_MENU': {
          commitSelectionHighlight('amber')
            .then((highlight) => sendResponse({ ok: Boolean(highlight), highlight }))
            .catch(() => sendResponse({ ok: false }));
          return true;
        }

        case 'REMOVE_HIGHLIGHT': {
          deleteHighlightById(message.highlightId)
            .then((highlights) => sendResponse({ ok: true, highlights }))
            .catch(() => sendResponse({ ok: false }));
          return true;
        }

        case 'CLEAR_PAGE_HIGHLIGHTS': {
          clearAllPageHighlights()
            .then(() => sendResponse({ ok: true }))
            .catch(() => sendResponse({ ok: false }));
          return true;
        }

        case 'SET_HIGHLIGHTER_ENABLED': {
          setHighlighterEnabled(message.enabled);
          sendResponse({ ok: true });
          return false;
        }
      }
      return false;
    }
  );
}
