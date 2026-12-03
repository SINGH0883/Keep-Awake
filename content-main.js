(() => {
  'use strict';

  let enabled = false;
  let idleTimer = null;
  const SYNC_EVENT = '__ka_state_sync__';

  const docProto = Document.prototype;
  const origHiddenDesc = Object.getOwnPropertyDescriptor(docProto, 'hidden');
  const origVisibilityDesc = Object.getOwnPropertyDescriptor(docProto, 'visibilityState');
  const origWebkitHiddenDesc = Object.getOwnPropertyDescriptor(docProto, 'webkitHidden');
  const origWebkitVisibilityDesc = Object.getOwnPropertyDescriptor(docProto, 'webkitVisibilityState');
  const origHasFocus = docProto.hasFocus;
  const origRAF = window.requestAnimationFrame.bind(window);
  const origCAF = window.cancelAnimationFrame.bind(window);

  const rafFallbackTimers = new Map();
  let nextSyntheticRafId = -1;

  function isNativelyHidden() {
    try {
      return Boolean(origHiddenDesc && origHiddenDesc.get && origHiddenDesc.get.call(document));
    } catch (_) {
      return false;
    }
  }

  function defineGetter(target, prop, getter) {
    try {
      Object.defineProperty(target, prop, {
        configurable: true,
        enumerable: true,
        get: getter
      });
    } catch (_) {
      // Ignore non-configurable properties
    }
  }

  defineGetter(docProto, 'hidden', function () {
    if (!enabled && origHiddenDesc && origHiddenDesc.get) {
      return origHiddenDesc.get.call(this);
    }
    return false;
  });

  defineGetter(docProto, 'visibilityState', function () {
    if (!enabled && origVisibilityDesc && origVisibilityDesc.get) {
      return origVisibilityDesc.get.call(this);
    }
    return 'visible';
  });

  if (origWebkitHiddenDesc) {
    defineGetter(docProto, 'webkitHidden', function () {
      if (!enabled && origWebkitHiddenDesc.get) {
        return origWebkitHiddenDesc.get.call(this);
      }
      return false;
    });
  }

  if (origWebkitVisibilityDesc) {
    defineGetter(docProto, 'webkitVisibilityState', function () {
      if (!enabled && origWebkitVisibilityDesc.get) {
        return origWebkitVisibilityDesc.get.call(this);
      }
      return 'visible';
    });
  }

  if (typeof origHasFocus === 'function') {
    try {
      Object.defineProperty(docProto, 'hasFocus', {
        configurable: true,
        writable: true,
        value: function hasFocus() {
          if (!enabled) {
            return origHasFocus.call(this);
          }
          return true;
        }
      });
    } catch (_) {
      // Ignore if non-configurable
    }
  }

  try {
    window.requestAnimationFrame = function requestAnimationFrame(callback) {
      if (enabled && isNativelyHidden() && typeof callback === 'function') {
        const syntheticId = nextSyntheticRafId--;
        const timerId = setTimeout(() => {
          rafFallbackTimers.delete(syntheticId);
          callback(performance.now());
        }, 16);
        rafFallbackTimers.set(syntheticId, timerId);
        return syntheticId;
      }
      return origRAF(callback);
    };

    window.cancelAnimationFrame = function cancelAnimationFrame(id) {
      if (rafFallbackTimers.has(id)) {
        clearTimeout(rafFallbackTimers.get(id));
        rafFallbackTimers.delete(id);
        return;
      }
      origCAF(id);
    };
  } catch (_) {
    // Ignore if non-writable
  }

  function blockVisibilityEvent(event) {
    if (!enabled) return;
    event.stopImmediatePropagation();
  }

  function blockWindowBlurEvent(event) {
    if (!enabled) return;
    if (event.target === window || event.target === document) {
      event.stopImmediatePropagation();
    }
  }

  function blockViewportMouseLeave(event) {
    if (!enabled) return;
    if (
      event.target === window ||
      event.target === document ||
      event.target === document.documentElement
    ) {
      if (!event.relatedTarget) {
        event.stopImmediatePropagation();
      }
    }
  }

  function dispatchIdlePulse() {
    if (!enabled) return;
    try {
      document.dispatchEvent(
        new PointerEvent('pointermove', {
          bubbles: true,
          cancelable: true,
          clientX: 1,
          clientY: 1,
          pointerType: 'mouse'
        })
      );
    } catch (_) {
      // PointerEvent may not be supported in all contexts
    }
    try {
      document.dispatchEvent(
        new MouseEvent('mousemove', {
          bubbles: true,
          cancelable: true,
          clientX: 1,
          clientY: 1
        })
      );
    } catch (_) {
      // Ignore dispatch errors
    }
  }

  function syncIdleTimer() {
    if (idleTimer !== null) {
      clearInterval(idleTimer);
      idleTimer = null;
    }
    if (enabled) {
      idleTimer = setInterval(dispatchIdlePulse, 20000);
    }
  }

  const lifecycleEvents = [
    'visibilitychange',
    'webkitvisibilitychange',
    'mozvisibilitychange',
    'freeze'
  ];

  for (const evt of lifecycleEvents) {
    window.addEventListener(evt, blockVisibilityEvent, true);
    document.addEventListener(evt, blockVisibilityEvent, true);
  }

  window.addEventListener('blur', blockWindowBlurEvent, true);
  window.addEventListener('focusout', blockWindowBlurEvent, true);
  document.addEventListener('blur', blockWindowBlurEvent, true);
  document.addEventListener('focusout', blockWindowBlurEvent, true);

  window.addEventListener('mouseleave', blockViewportMouseLeave, true);
  document.addEventListener('mouseleave', blockViewportMouseLeave, true);
  document.addEventListener('mouseout', blockViewportMouseLeave, true);

  window.addEventListener(
    SYNC_EVENT,
    (event) => {
      if (event && event.detail && typeof event.detail.enabled === 'boolean') {
        enabled = event.detail.enabled;
        syncIdleTimer();
      }
    },
    true
  );
})();
