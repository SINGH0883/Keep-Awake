'use strict';

function isHostMatched(hostname, targetHost) {
  if (!hostname || !targetHost) return false;
  const cleanHost = hostname.toLowerCase();
  const target = String(targetHost).toLowerCase().trim();
  return Boolean(target) && (cleanHost === target || cleanHost.endsWith('.' + target));
}

function getHostname(urlStr) {
  if (!urlStr) return '';
  try {
    const url = new URL(urlStr);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return url.hostname.toLowerCase();
    }
  } catch (_) {
    return '';
  }
  return '';
}

function applyPowerState(active) {
  if (!chrome.power) return;
  chrome.power.releaseKeepAwake();
  if (active) {
    chrome.power.requestKeepAwake('system');
  }
}

function isTabEnabled(tab, activeHost, activeTabId) {
  if (!tab || typeof tab.id !== 'number' || !activeHost) return false;
  const host = getHostname(tab.url);
  if (!isHostMatched(host, activeHost)) return false;
  return tab.id === activeTabId;
}

function updateSingleTab(tab, activeHost, activeTabId) {
  if (!tab || typeof tab.id !== 'number') return;
  const enabled = isTabEnabled(tab, activeHost, activeTabId);
  const desiredAutoDiscardable = !enabled;

  if (tab.autoDiscardable !== desiredAutoDiscardable) {
    chrome.tabs.update(tab.id, { autoDiscardable: desiredAutoDiscardable }, () => {
      void chrome.runtime.lastError;
    });
  }

  chrome.tabs.sendMessage(tab.id, { type: 'STATE_UPDATE', enabled }, () => {
    void chrome.runtime.lastError;
  });
}

function syncAll() {
  chrome.storage.local.get(['activeHost', 'activeTabId'], (data) => {
    if (chrome.runtime.lastError) return;
    const activeHost = typeof data.activeHost === 'string' ? data.activeHost : '';
    let activeTabId = typeof data.activeTabId === 'number' ? data.activeTabId : null;

    chrome.tabs.query({}, (tabs) => {
      if (chrome.runtime.lastError || !Array.isArray(tabs)) return;

      // If activeHost is set but no valid activeTabId points to a matching tab, pick at most 1 matching tab
      if (activeHost) {
        const currentMatch = tabs.find(
          (t) => t.id === activeTabId && isHostMatched(getHostname(t.url), activeHost)
        );
        if (!currentMatch) {
          const fallback =
            tabs.find((t) => t.active && isHostMatched(getHostname(t.url), activeHost)) ||
            tabs.find((t) => isHostMatched(getHostname(t.url), activeHost));
          activeTabId = fallback ? fallback.id : null;
          chrome.storage.local.set({ activeTabId });
        }
      } else if (activeTabId !== null) {
        activeTabId = null;
        chrome.storage.local.set({ activeTabId: null });
      }

      applyPowerState(Boolean(activeHost && activeTabId !== null));

      tabs.forEach((tab) => {
        updateSingleTab(tab, activeHost, activeTabId);
      });
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['activeHost', 'activeTabId'], (data) => {
    const defaults = {};
    if (typeof data.activeHost !== 'string') defaults.activeHost = '';
    if (typeof data.activeTabId !== 'number' && data.activeTabId !== null) {
      defaults.activeTabId = null;
    }
    if (Object.keys(defaults).length > 0) {
      chrome.storage.local.set(defaults, syncAll);
    } else {
      syncAll();
    }
  });
});

chrome.runtime.onStartup.addListener(syncAll);

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!changeInfo.url && changeInfo.status !== 'complete') return;
  chrome.storage.local.get(['activeHost', 'activeTabId'], (data) => {
    if (chrome.runtime.lastError) return;
    const activeHost = typeof data.activeHost === 'string' ? data.activeHost : '';
    const activeTabId = typeof data.activeTabId === 'number' ? data.activeTabId : null;
    if (activeHost && activeTabId === null && isHostMatched(getHostname(tab.url), activeHost)) {
      chrome.storage.local.set({ activeTabId: tab.id });
      return;
    }
    updateSingleTab(tab, activeHost, activeTabId);
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.local.get(['activeTabId'], (data) => {
    if (chrome.runtime.lastError) return;
    if (data.activeTabId === tabId) {
      chrome.storage.local.set({ activeTabId: null });
    }
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== 'GET_STATE') return false;
  chrome.storage.local.get(['activeHost', 'activeTabId'], (data) => {
    if (chrome.runtime.lastError) {
      sendResponse({ enabled: false });
      return;
    }
    const activeHost = typeof data.activeHost === 'string' ? data.activeHost : '';
    const activeTabId = typeof data.activeTabId === 'number' ? data.activeTabId : null;
    sendResponse({ enabled: isTabEnabled(sender.tab, activeHost, activeTabId) });
  });
  return true;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.activeHost || changes.activeTabId) {
    syncAll();
  }
});

syncAll();
