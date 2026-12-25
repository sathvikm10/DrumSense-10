/**
 * DrumSense Chrome Extension — Manifest V3 Background Service Worker
 * Handles Side Panel opening, keyboard commands, and badge hit count.
 */

const TRANSCRIPT_STORAGE_KEY = 'drumsense_ext_transcript_v1';

async function updateBadgeFromStorage() {
  try {
    const data = await chrome.storage.local.get(TRANSCRIPT_STORAGE_KEY);
    const list = Array.isArray(data[TRANSCRIPT_STORAGE_KEY]) ? data[TRANSCRIPT_STORAGE_KEY] : [];
    const count = list.length;
    await chrome.action.setBadgeText({ text: count > 0 ? (count > 99 ? '99+' : String(count)) : '' });
    await chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
    if (chrome.action.setBadgeTextColor) {
      await chrome.action.setBadgeTextColor({ color: '#020617' });
    }
  } catch {
    // Ignore badge errors in restricted contexts
  }
}

chrome.runtime.onInstalled.addListener(() => {
  updateBadgeFromStorage();
});

chrome.runtime.onStartup.addListener(() => {
  updateBadgeFromStorage();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes[TRANSCRIPT_STORAGE_KEY]) {
    updateBadgeFromStorage();
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'open-side-panel') {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab && tab.windowId && chrome.sidePanel && chrome.sidePanel.open) {
        await chrome.sidePanel.open({ windowId: tab.windowId });
      }
    } catch {
      // Fallback: open sidepanel in a standalone tab
      chrome.tabs.create({ url: chrome.runtime.getURL('sidepanel.html') });
    }
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === 'DRUMSENSE_OPEN_MIC_PERMISSION') {
    chrome.tabs.create({ url: chrome.runtime.getURL('mic-permission.html') });
    sendResponse({ ok: true });
    return true;
  }
  if (message && message.type === 'DRUMSENSE_OPEN_SIDE_PANEL') {
    (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && tab.windowId && chrome.sidePanel && chrome.sidePanel.open) {
          await chrome.sidePanel.open({ windowId: tab.windowId });
          sendResponse({ ok: true });
          return;
        }
      } catch {
        // Fallback below
      }
      chrome.tabs.create({ url: chrome.runtime.getURL('sidepanel.html') });
      sendResponse({ ok: true, fallback: true });
    })();
    return true;
  }
  return false;
});
