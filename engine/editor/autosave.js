/**
 * Quota-safe working-copy autosave and crash-recovery helper for the Voidwright editor.
 */

const DEFAULT_KEY = 'voidwright.editor.autosave.v1';

function resolveStorage(custom) {
  if (custom === null) return null;
  if (custom && typeof custom.getItem === 'function' && typeof custom.setItem === 'function') return custom;
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage;
  } catch (_) { /* ignore */ }
  return null;
}

export function createAutosave({ storage, key = DEFAULT_KEY } = {}) {
  const store = resolveStorage(storage);

  return {
    save(worldSpec) {
      if (!store) return false;
      try {
        store.setItem(key, JSON.stringify({ savedAt: Date.now(), world: worldSpec }));
        return true;
      } catch (_) {
        return false; // QuotaExceededError or SecurityError handled cleanly
      }
    },
    load() {
      if (!store) return null;
      try {
        const raw = store.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && parsed.world ? parsed.world : null;
      } catch (_) {
        return null;
      }
    },
    hasRecovery() {
      if (!store) return false;
      try {
        return Boolean(store.getItem(key));
      } catch (_) {
        return false;
      }
    },
    clear() {
      if (!store) return false;
      try {
        store.removeItem(key);
        return true;
      } catch (_) {
        return false;
      }
    },
  };
}
