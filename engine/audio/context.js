/**
 * @fileoverview Lazy, user-gesture-unlocked Web Audio context wrapper.
 * Degrades cleanly to a silent no-op backend in Node or when Web Audio is unavailable.
 */

const GESTURE_EVENTS = Object.freeze(['pointerdown', 'keydown', 'touchstart', 'click']);

function resolveConstructor(AudioContextCtor) {
  if (AudioContextCtor === null || AudioContextCtor === false) return null;
  if (typeof AudioContextCtor === 'function') return AudioContextCtor;
  try {
    if (typeof globalThis !== 'undefined') {
      const ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (typeof ctor === 'function') return ctor;
    }
  } catch (_) { /* ignore */ }
  return null;
}

export function createAudioContext(AudioContextCtor) {
  const Ctor = resolveConstructor(AudioContextCtor);
  let rawCtx = null;
  let failed = Ctor === null;
  let unlocked = false;
  let closed = false;
  const unlockListeners = new Set();

  function notifyListeners() {
    if (!rawCtx) return;
    for (const listener of unlockListeners) {
      try { listener(rawCtx); } catch (_) { /* ignore */ }
    }
  }

  function ensureRawContext() {
    if (failed || closed) return null;
    if (rawCtx) return rawCtx;
    try {
      rawCtx = new Ctor();
      if (rawCtx && rawCtx.state === 'running') unlocked = true;
      notifyListeners();
      return rawCtx;
    } catch (_) {
      failed = true;
      rawCtx = null;
      return null;
    }
  }

  async function unlock() {
    const ctx = ensureRawContext();
    if (!ctx) return false;
    if (ctx.state === 'running') { unlocked = true; return true; }
    if (typeof ctx.resume === 'function') {
      try { await ctx.resume(); } catch (_) { return false; }
    }
    unlocked = ctx.state === 'running' || ctx.state === undefined;
    if (unlocked) notifyListeners();
    return unlocked;
  }

  function onUnlock(listener) {
    if (typeof listener !== 'function') return () => {};
    unlockListeners.add(listener);
    if (rawCtx) { try { listener(rawCtx); } catch (_) { /* ignore */ } }
    return () => { unlockListeners.delete(listener); };
  }

  function bindUserGesture(target) {
    let eventTarget = target;
    if (eventTarget === undefined) {
      try { eventTarget = typeof globalThis !== 'undefined' ? (globalThis.window || globalThis.document || null) : null; } catch (_) { eventTarget = null; }
    }
    if (!eventTarget || typeof eventTarget.addEventListener !== 'function') return () => {};
    let active = true;
    const unbind = () => {
      if (!active) return;
      active = false;
      for (let i = 0; i < GESTURE_EVENTS.length; i += 1) {
        try { eventTarget.removeEventListener(GESTURE_EVENTS[i], onGesture); } catch (_) { /* ignore */ }
      }
    };
    const onGesture = () => { unbind(); unlock(); };
    for (let i = 0; i < GESTURE_EVENTS.length; i += 1) {
      try { eventTarget.addEventListener(GESTURE_EVENTS[i], onGesture, { once: true, passive: true }); } catch (_) { /* ignore */ }
    }
    return unbind;
  }

  async function suspend() {
    if (!rawCtx || typeof rawCtx.suspend !== 'function') return;
    try { await rawCtx.suspend(); } catch (_) { /* ignore */ }
  }

  async function close() {
    closed = true;
    unlocked = false;
    unlockListeners.clear();
    if (!rawCtx) return;
    const ctx = rawCtx;
    rawCtx = null;
    if (typeof ctx.close === 'function') {
      try { await ctx.close(); } catch (_) { /* ignore */ }
    }
  }

  return {
    isSupported: () => !failed && !closed,
    isNoop: () => failed,
    isUnlocked: () => Boolean(rawCtx && (unlocked || rawCtx.state === 'running')),
    getState: () => (failed ? 'noop' : closed ? 'closed' : !rawCtx ? 'uninitialized' : rawCtx.state || 'running'),
    getCurrentTime: () => (rawCtx && typeof rawCtx.currentTime === 'number' ? rawCtx.currentTime : 0),
    getSampleRate: () => (rawCtx && typeof rawCtx.sampleRate === 'number' ? rawCtx.sampleRate : 44100),
    getRawContext: () => rawCtx,
    unlock,
    onUnlock,
    bindUserGesture,
    suspend,
    close,
  };
}
