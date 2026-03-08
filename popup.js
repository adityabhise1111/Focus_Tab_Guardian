// ============================================================
// Focus Tab Guardian — Popup Script
// ============================================================

'use strict';

// ── DOM references ──────────────────────────────────────────
const focusToggle  = document.getElementById('focus-toggle');
const focusStatus  = document.getElementById('focus-status');
const focusListEl  = document.getElementById('focus-list');
const addTabBtn    = document.getElementById('add-tab-btn');
const removeTabBtn = document.getElementById('remove-tab-btn');
const timerInput   = document.getElementById('timer-input');
const saveTimerBtn = document.getElementById('save-timer-btn');
const statusBar    = document.getElementById('status-bar');

// ── Init ────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  const data = await chrome.storage.local.get(['focusEnabled', 'focusList', 'timerDuration']);

  focusToggle.checked = !!data.focusEnabled;
  updateStatusLabel(!!data.focusEnabled);

  const secs = typeof data.timerDuration === 'number' ? data.timerDuration : 300;
  timerInput.value = Math.round(secs / 60);

  renderFocusList(data.focusList || []);

  // ── Event listeners ───────────────────────────────────────

  focusToggle.addEventListener('change', async () => {
    const enabled = focusToggle.checked;
    await chrome.storage.local.set({ focusEnabled: enabled });
    updateStatusLabel(enabled);
    showStatus(
      enabled ? 'Focus Mode enabled.' : 'Focus Mode disabled.',
      enabled ? 'success' : 'info'
    );
  });

  // Add current tab's domain to the focus list
  addTabBtn.addEventListener('click', async () => {
    let tab;
    try {
      [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    } catch {
      showStatus('Could not read the current tab.', 'error');
      return;
    }

    if (!tab || !tab.url) {
      showStatus('Cannot add this tab.', 'error');
      return;
    }

    const url = tab.url;
    if (url.startsWith('chrome://') || url.startsWith('chrome-extension://') || url.startsWith('edge://')) {
      showStatus('Cannot add internal browser pages.', 'error');
      return;
    }

    let domain = '';
    try {
      domain = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    } catch {
      showStatus('Invalid URL.', 'error');
      return;
    }

    const stored    = await chrome.storage.local.get(['focusList']);
    const focusList = stored.focusList || [];

    // Prevent duplicates (match by domain OR exact URL)
    const exists = focusList.some(e => e.domain === domain || e.url === url);
    if (exists) {
      showStatus(`"${domain}" is already in your focus list.`, 'info');
      return;
    }

    const newEntry = {
      url:     url,
      domain:  domain,
      title:   tab.title ? truncate(tab.title, 48) : domain,
      addedAt: Date.now()
    };

    const updated = [...focusList, newEntry];
    await chrome.storage.local.set({ focusList: updated });
    renderFocusList(updated);
    showStatus(`Added: ${domain}`, 'success');
  });

  // Remove the current tab's domain from the focus list
  removeTabBtn.addEventListener('click', async () => {
    let tab;
    try {
      [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    } catch {
      showStatus('Could not read the current tab.', 'error');
      return;
    }

    if (!tab || !tab.url) {
      showStatus('Cannot identify the current tab.', 'error');
      return;
    }

    let domain = '';
    try {
      domain = new URL(tab.url).hostname.replace(/^www\./, '').toLowerCase();
    } catch {
      showStatus('Invalid URL.', 'error');
      return;
    }

    const stored    = await chrome.storage.local.get(['focusList']);
    const focusList = stored.focusList || [];
    const filtered  = focusList.filter(e => e.domain !== domain && e.url !== tab.url);

    if (filtered.length === focusList.length) {
      showStatus(`"${domain}" is not in your focus list.`, 'info');
      return;
    }

    await chrome.storage.local.set({ focusList: filtered });
    renderFocusList(filtered);
    showStatus(`Removed: ${domain}`, 'success');
  });

  // Save distraction timer duration
  saveTimerBtn.addEventListener('click', async () => {
    const mins = parseInt(timerInput.value, 10);
    if (isNaN(mins) || mins < 1 || mins > 120) {
      showStatus('Enter a value between 1 and 120 minutes.', 'error');
      return;
    }
    await chrome.storage.local.set({ timerDuration: mins * 60 });
    showStatus(`Timer set to ${mins} minute${mins !== 1 ? 's' : ''}.`, 'success');
  });
});

// ── Render helpers ──────────────────────────────────────────

function renderFocusList(list) {
  focusListEl.innerHTML = '';

  if (!list || list.length === 0) {
    const li = document.createElement('li');
    li.className   = 'empty-state';
    li.textContent = 'No focus tabs added yet.';
    focusListEl.appendChild(li);
    return;
  }

  list.forEach((entry, index) => {
    const li = document.createElement('li');
    li.className = 'focus-item';

    // Favicon via Google S2 service
    const favicon = document.createElement('img');
    favicon.src    = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(entry.domain)}&sz=16`;
    favicon.width  = 16;
    favicon.height = 16;
    favicon.className = 'favicon';
    favicon.alt    = '';
    favicon.onerror = () => { favicon.style.display = 'none'; };

    const info = document.createElement('div');
    info.className = 'focus-item-info';

    const domainEl = document.createElement('span');
    domainEl.className   = 'focus-item-domain';
    domainEl.textContent = entry.domain || entry.url;

    const titleEl = document.createElement('span');
    titleEl.className   = 'focus-item-title';
    titleEl.textContent = entry.title || entry.url;
    titleEl.title       = entry.url; // full URL on hover

    info.appendChild(domainEl);
    info.appendChild(titleEl);

    const removeBtn = document.createElement('button');
    removeBtn.className   = 'remove-btn';
    removeBtn.innerHTML   = '&times;';
    removeBtn.title       = `Remove ${entry.domain}`;
    removeBtn.setAttribute('aria-label', `Remove ${entry.domain} from focus list`);
    removeBtn.addEventListener('click', async () => {
      const stored  = await chrome.storage.local.get(['focusList']);
      const updated = (stored.focusList || []).filter((_, i) => i !== index);
      await chrome.storage.local.set({ focusList: updated });
      renderFocusList(updated);
      showStatus(`Removed: ${entry.domain}`, 'success');
    });

    li.appendChild(favicon);
    li.appendChild(info);
    li.appendChild(removeBtn);
    focusListEl.appendChild(li);
  });
}

function updateStatusLabel(enabled) {
  focusStatus.textContent = enabled ? 'Protecting your focus ✓' : 'Disabled';
  focusStatus.className   = 'toggle-sublabel' + (enabled ? ' active' : '');
}

let _statusTimeout = null;
function showStatus(message, type = 'info') {
  statusBar.textContent = message;
  statusBar.className   = `status-bar visible status-${type}`;
  clearTimeout(_statusTimeout);
  _statusTimeout = setTimeout(() => {
    statusBar.className = 'status-bar';
  }, 2800);
}

function truncate(str, max) {
  return str.length > max ? str.slice(0, max) + '…' : str;
}
