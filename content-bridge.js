(() => {
  'use strict';

  const SYNC_EVENT = '__ka_state_sync__';

  function dispatchState(enabled) {
    window.dispatchEvent(
      new CustomEvent(SYNC_EVENT, {
        detail: { enabled: Boolean(enabled) }
      })
    );
  }

  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
    if (chrome.runtime.lastError || !response) return;
    dispatchState(response.enabled);
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message && message.type === 'STATE_UPDATE') {
      dispatchState(message.enabled);
    }
  });
})();
