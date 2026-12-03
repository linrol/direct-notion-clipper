import type { BackgroundMessage, ContentMessage } from '../types';

export async function sendToBackground<T = unknown>(message: BackgroundMessage): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

export async function sendToTab<T = unknown>(
  tabId: number,
  message: ContentMessage
): Promise<T> {
  try {
    return (await chrome.tabs.sendMessage(tabId, message)) as T;
  } catch {
    // If content script wasn't loaded on an already-open tab, inject it dynamically and retry
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });
    return (await chrome.tabs.sendMessage(tabId, message)) as T;
  }
}
