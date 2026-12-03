'use strict';

const siteToggle = document.getElementById('siteToggle');
const siteRow = document.getElementById('siteRow');
const siteHostEl = document.getElementById('siteHost');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const addSiteForm = document.getElementById('addSiteForm');
const siteInput = document.getElementById('siteInput');
const addSiteBtn = document.getElementById('addSiteBtn');
const siteListEl = document.getElementById('siteList');
const emptyMsg = document.getElementById('emptyMsg');

let currentHost = '';
let currentTabId = null;

function normalizeHost(raw) {
  const trimmed = String(raw || '').trim().toLowerCase();
  if (!trimmed) return '';
  try {
    const withProto = trimmed.includes('://') ? trimmed : 'https://' + trimmed;
    const url = new URL(withProto);
    return url.hostname.replace(/^\.+|\.+$/g, '');
  } catch (_) {
    return trimmed.split('/')[0].split(':')[0].replace(/^\.+|\.+$/g, '');
  }
}

function isHostMatched(hostname, targetHost) {
  if (!hostname || !targetHost) return false;
  const target = String(targetHost).toLowerCase().trim();
  return Boolean(target) && (hostname === target || hostname.endsWith('.' + target));
}

function renderState(activeHost, activeTabId) {
  const hasLockedOther =
    Boolean(activeHost) &&
    activeTabId !== null &&
    currentTabId !== activeTabId;

  const activeHere =
    Boolean(currentHost) &&
    currentTabId !== null &&
    currentTabId === activeTabId &&
    isHostMatched(currentHost, activeHost);

  statusDot.classList.toggle('inactive', !activeHere);
  if (activeHere) {
    statusText.textContent = 'Active on This Window';
  } else if (activeHost) {
    statusText.textContent = `Locked: ${activeHost}`;
  } else {
    statusText.textContent = 'No Active Window';
  }

  siteToggle.checked = activeHere;

  if (!currentHost) {
    siteHostEl.textContent = 'Not a web page';
    siteRow.classList.add('disabled');
  } else if (hasLockedOther) {
    siteHostEl.textContent = `Turn off ${activeHost} first`;
    siteRow.classList.add('disabled');
  } else {
    siteHostEl.textContent = currentHost;
    siteRow.classList.remove('disabled');
  }

  const formLocked = Boolean(activeHost);
  siteInput.disabled = formLocked;
  addSiteBtn.disabled = formLocked;
  addSiteForm.style.opacity = formLocked ? '0.45' : '1';
  addSiteForm.style.pointerEvents = formLocked ? 'none' : 'auto';

  siteListEl.innerHTML = '';
  if (!activeHost) {
    emptyMsg.style.display = 'block';
  } else {
    emptyMsg.style.display = 'none';
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = activeHost;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'remove-btn';
    btn.title = 'Turn off & clear active site';
    btn.textContent = '×';
    btn.addEventListener('click', clearActiveSite);

    li.appendChild(span);
    li.appendChild(btn);
    siteListEl.appendChild(li);
  }
}

function setActiveSite(host, tabId) {
  const clean = normalizeHost(host);
  if (!clean) return;
  chrome.storage.local.get(['activeHost', 'activeTabId'], (existing) => {
    if (existing.activeHost) return;
    const nextTabId =
      typeof tabId === 'number'
        ? tabId
        : isHostMatched(currentHost, clean)
          ? currentTabId
          : null;

    chrome.storage.local.set({ activeHost: clean, activeTabId: nextTabId }, () => {
      chrome.storage.local.get(['activeHost', 'activeTabId'], (data) => {
        renderState(data.activeHost || '', data.activeTabId ?? null);
      });
    });
  });
}

function clearActiveSite() {
  chrome.storage.local.set({ activeHost: '', activeTabId: null }, () => {
    renderState('', null);
  });
}

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const tab = tabs && tabs[0];
  if (tab) {
    currentTabId = typeof tab.id === 'number' ? tab.id : null;
    if (tab.url) {
      try {
        const url = new URL(tab.url);
        if (url.protocol === 'http:' || url.protocol === 'https:') {
          currentHost = url.hostname.toLowerCase();
        }
      } catch (_) {
        currentHost = '';
      }
    }
  }

  chrome.storage.local.get(['activeHost', 'activeTabId'], (data) => {
    renderState(data.activeHost || '', data.activeTabId ?? null);
  });
});

siteToggle.addEventListener('change', () => {
  if (!currentHost || currentTabId === null) return;
  if (siteToggle.checked) {
    setActiveSite(currentHost, currentTabId);
  } else {
    clearActiveSite();
  }
});

addSiteForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = siteInput.value;
  if (!val.trim()) return;
  setActiveSite(val, null);
  siteInput.value = '';
});
