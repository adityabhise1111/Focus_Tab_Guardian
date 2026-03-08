// ============================================================
// Focus Tab Guardian — Background Service Worker (MV3)
// ============================================================

'use strict';

// ---- In-memory state (resets on SW restart; persisted fields restored from storage) ----
let distractionTimer    = null;   // setTimeout handle
let distractionStart    = null;   // Date.now() when distraction began
let isDistractionActive = false;  // guard: prevent double-triggering
let lastFocusTabId      = null;   // last tab that was in the focus list

// ================================================================
// Utility helpers
// ================================================================

function extractDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Returns true if `url` matches any entry in the focusList.
 * Matching rules:
 *   • domain entry  → any URL whose hostname ends with the stored domain
 *   • url entry     → any URL that starts with the stored URL
 */
function isTabInFocusList(url, focusList) {
  if (!url || !Array.isArray(focusList) || focusList.length === 0) return false;
  const tabDomain = extractDomain(url);
  for (const entry of focusList) {
    if (entry.domain) {
      const d = entry.domain.replace(/^www\./, '').toLowerCase();
      if (tabDomain === d || tabDomain.endsWith('.' + d)) return true;
    }
    if (entry.url && url.startsWith(entry.url)) return true;
  }
  return false;
}

function isInternalUrl(url) {
  if (!url) return true;
  return (
    url === 'about:blank' ||
    url.startsWith('chrome://') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('edge://') ||
    url.startsWith('about:') ||
    url.startsWith('data:')
  );
}

// ================================================================
// Distraction timer
// ================================================================

function startDistractionTimer(seconds) {
  clearDistractionTimer();
  distractionStart = Date.now();
  distractionTimer = setTimeout(() => {
    const mins = Math.round((Date.now() - distractionStart) / 60000);
    chrome.notifications.create('ftg-reminder', {
      type:     'basic',
      iconUrl:  'icons/icon48.png',
      title:    'Focus Reminder',
      message:  `You have been on a distraction tab for ${mins} minute${mins !== 1 ? 's' : ''}.`,
      priority: 2
    });
    // Reset timer state — keep isDistractionActive=true so we don't re-trigger until user returns
    distractionTimer = null;
    distractionStart = null;
  }, seconds * 1000);
}

function clearDistractionTimer() {
  if (distractionTimer !== null) {
    clearTimeout(distractionTimer);
    distractionTimer = null;
  }
  distractionStart    = null;
  isDistractionActive = false;
}

// ================================================================
// Core tab-change handler
// ================================================================

async function handleTabChange(tabId) {
  let data;
  try {
    data = await chrome.storage.local.get(['focusEnabled', 'focusList', 'timerDuration', 'lastFocusTabId']);
  } catch {
    return;
  }

  if (!data.focusEnabled || !Array.isArray(data.focusList) || data.focusList.length === 0) {
    return;
  }

  // Restore lastFocusTabId after service-worker restart
  if (lastFocusTabId === null && data.lastFocusTabId) {
    lastFocusTabId = data.lastFocusTabId;
  }

  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch {
    return; // tab was already closed
  }

  const url = tab.url || tab.pendingUrl || '';

  // Skip Chrome internal / extension pages (content scripts can't run there)
  if (isInternalUrl(url)) return;

  // Check if the active window is actually focused (ignore background window updates)
  try {
    const win = await chrome.windows.get(tab.windowId);
    if (!win.focused) return;
  } catch {
    return;
  }

  const isFocused = isTabInFocusList(url, data.focusList);

  if (isFocused) {
    // ---- Returned to a focus tab: clear distraction state ----
    clearDistractionTimer();
    lastFocusTabId = tabId;
    chrome.storage.local.set({ lastFocusTabId: tabId });
  } else {
    // ---- On a non-focus tab ----
    // Only trigger the first time we leave focus (guard against rapid-fire events)
    if (!isDistractionActive) {
      isDistractionActive = true; // set immediately to block re-entrant calls

      // Attempt to show in-page overlay via content script
      try {
        await chrome.tabs.sendMessage(tabId, {
          type:          'SHOW_WARNING',
          lastFocusTabId: lastFocusTabId
        });
      } catch {
        // Content script not yet ready (page still loading) — no overlay, notification will fire
      }

      const timerSecs = (typeof data.timerDuration === 'number' && data.timerDuration > 0)
        ? data.timerDuration
        : 300;
      startDistractionTimer(timerSecs);
    }
  }
}

// ================================================================
// Chrome event listeners
// ================================================================

// Set up defaults on first install
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['focusEnabled', 'timerDuration', 'focusList'], (existing) => {
    const defaults = {};
    if (existing.focusEnabled  === undefined) defaults.focusEnabled  = false;
    if (existing.timerDuration === undefined) defaults.timerDuration = 300;   // 5 minutes
    if (!Array.isArray(existing.focusList))   defaults.focusList     = [];
    if (Object.keys(defaults).length > 0) {
      chrome.storage.local.set(defaults);
    }
  });
});

// Restore persisted lastFocusTabId when browser starts
chrome.runtime.onStartup.addListener(async () => {
  const data = await chrome.storage.local.get(['lastFocusTabId']);
  if (data.lastFocusTabId) lastFocusTabId = data.lastFocusTabId;
});

// Tab switch (user clicks a different tab)
chrome.tabs.onActivated.addListener((activeInfo) => {
  handleTabChange(activeInfo.tabId);
});

// Window focus change (user switches browser windows)
chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) return;
  chrome.tabs.query({ active: true, windowId }, (tabs) => {
    if (tabs && tabs.length > 0) handleTabChange(tabs[0].id);
  });
});

// URL change within an already-active tab (navigation / refresh)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // Only care about finishing loads in the active tab
  if (changeInfo.status === 'complete' && tab.active) {
    handleTabChange(tabId);
  }
});

// Clean up stored lastFocusTabId when that tab is closed
chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === lastFocusTabId) {
    lastFocusTabId = null;
    chrome.storage.local.remove('lastFocusTabId');
  }
});

// ================================================================
// Messages from content script / popup
// ================================================================

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

  // User clicked "Return to Focus Tab" in the overlay
  if (message.type === 'RETURN_TO_FOCUS') {
    if (lastFocusTabId !== null) {
      chrome.tabs.get(lastFocusTabId, (tab) => {
        if (chrome.runtime.lastError || !tab) {
          lastFocusTabId = null;
          chrome.storage.local.remove('lastFocusTabId');
          sendResponse({ success: false, reason: 'Focus tab no longer exists.' });
          return;
        }
        // Bring window to front then activate the tab
        chrome.windows.update(tab.windowId, { focused: true }, () => {
          chrome.tabs.update(lastFocusTabId, { active: true });
        });
        clearDistractionTimer();
        sendResponse({ success: true });
      });
      return true; // keep channel open for async response
    } else {
      sendResponse({ success: false, reason: 'No focus tab recorded yet.' });
    }
  }

  // User clicked "Continue Anyway" — timer already running, nothing extra needed
  if (message.type === 'CONTINUE_ANYWAY') {
    sendResponse({ success: true });
  }
});
