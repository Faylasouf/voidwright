/**
 * @fileoverview Master, SFX, and Ambient gain bus controller with guarded localStorage persistence.
 */

const VALID_BUSES = Object.freeze(['master', 'sfx', 'ambient']);
const DEFAULT_STORAGE_KEY = 'voidwright.audio.mixer.v1';

function clamp01(v) { return v <= 0 ? 0 : v >= 1 ? 1 : v; }

function resolveStorage(customStorage) {
  if (customStorage === null) return null;
  if (customStorage && typeof customStorage.getItem === 'function') return customStorage;
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage;
  } catch (_) { /* ignore */ }
  return null;
}

function getRawCtx(audioCtx) {
  if (!audioCtx) return null;
  if (typeof audioCtx.getRawContext === 'function') return audioCtx.getRawContext();
  if (typeof audioCtx.createGain === 'function') return audioCtx;
  return null;
}

export function createAudioMixer(audioCtx, options = {}) {
  const storageKey = options.storageKey || DEFAULT_STORAGE_KEY;
  const storage = resolveStorage(options.storage);
  const volumes = { master: 0.8, sfx: 0.8, ambient: 0.5 };
  let muted = false;
  const nodes = { master: null, sfx: null, ambient: null };
  let boundCtx = null;

  if (storage) {
    try {
      const raw = storage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        for (const bus of VALID_BUSES) {
          if (typeof parsed[bus] === 'number' && Number.isFinite(parsed[bus])) volumes[bus] = clamp01(parsed[bus]);
        }
        if (typeof parsed.muted === 'boolean') muted = parsed.muted;
      }
    } catch (_) { /* ignore */ }
  }

  function persist() {
    if (!storage) return;
    try {
      storage.setItem(storageKey, JSON.stringify({ ...volumes, muted }));
    } catch (_) { /* ignore */ }
  }

  function syncNodes() {
    const raw = getRawCtx(audioCtx);
    if (!raw) return;
    if (raw !== boundCtx) {
      boundCtx = raw;
      nodes.master = raw.createGain();
      nodes.sfx = raw.createGain();
      nodes.ambient = raw.createGain();
      nodes.sfx.connect(nodes.master);
      nodes.ambient.connect(nodes.master);
      if (raw.destination) nodes.master.connect(raw.destination);
    }
    const masterGain = muted ? 0 : volumes.master;
    nodes.master.gain.value = masterGain;
    nodes.sfx.gain.value = volumes.sfx;
    nodes.ambient.gain.value = volumes.ambient;
  }

  const unsub = audioCtx && typeof audioCtx.onUnlock === 'function' ? audioCtx.onUnlock(() => syncNodes()) : () => {};
  syncNodes();

  return {
    setVolume(bus, v) {
      if (!VALID_BUSES.includes(bus) || !Number.isFinite(v)) return false;
      volumes[bus] = clamp01(v);
      syncNodes();
      persist();
      return true;
    },
    getVolume(bus) {
      return VALID_BUSES.includes(bus) ? volumes[bus] : 0;
    },
    setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      syncNodes();
      persist();
    },
    isMuted: () => muted,
    getBusNode(bus) {
      syncNodes();
      return VALID_BUSES.includes(bus) ? nodes[bus] : null;
    },
    dispose() {
      unsub();
      nodes.master = null;
      nodes.sfx = null;
      nodes.ambient = null;
      boundCtx = null;
    },
  };
}
