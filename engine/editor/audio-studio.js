/**
 * @fileoverview Editor Audio Studio Controller for previewing procedural SFX,
 * ambient soundscapes, and imported custom audio clips, managing mixer bus
 * volumes/mute state, importing/removing custom audio clips, and inspecting scene audio emitters.
 */

import { createAudioContext } from '../audio/context.js';
import { createAudioMixer } from '../audio/mixer.js';
import { createSoundSynth } from '../audio/synth.js';
import { createAmbientScape } from '../audio/ambient.js';
import { LIMITS } from '../world/validate.js';

/**
 * Valid mixer buses supported by the Audio Studio.
 * @type {readonly ['master', 'sfx', 'music', 'ambient']}
 */
export const AUDIO_BUSES = Object.freeze(['master', 'sfx', 'music', 'ambient']);

const VALID_BUS_SET = new Set(AUDIO_BUSES);

const DATA_AUDIO_URI_RE = /^data:(audio\/[a-zA-Z0-9.+-]+)(?:;[^,]*)?,[\s\S]+$/;
const SUPPORTED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/ogg',
  'audio/webm',
]);

/**
 * Built-in catalog of procedural SFX and Ambient clips available in the Editor Audio Studio.
 * Every clip exposes both `name` and `label` so UI buttons always render crisp labels.
 * @type {readonly Array<{ id: string, name: string, label: string, category: 'sfx' | 'ambient', description: string }>}
 */
export const AUDIO_CLIP_CATALOG = Object.freeze([
  Object.freeze({ id: 'chime', name: 'Chime', label: 'Chime', category: 'sfx', description: 'Bright crystalline notification chime' }),
  Object.freeze({ id: 'laser', name: 'Laser', label: 'Laser', category: 'sfx', description: 'Descending sawtooth energy pulse' }),
  Object.freeze({ id: 'thrust', name: 'Thrust', label: 'Thrust', category: 'sfx', description: 'Bandpass-filtered thruster burst' }),
  Object.freeze({ id: 'impact', name: 'Impact', label: 'Impact', category: 'sfx', description: 'Short low-frequency collision thud' }),
  Object.freeze({ id: 'explosion', name: 'Explosion', label: 'Explosion', category: 'sfx', description: 'Heavy filtered noise detonation' }),
  Object.freeze({ id: 'ui-click', name: 'UI Click', label: 'UI Click', category: 'sfx', description: 'Crisp interface button click' }),
  Object.freeze({ id: 'pickup', name: 'Pickup', label: 'Pickup', category: 'sfx', description: 'Ascending arpeggio collectible tone' }),
  Object.freeze({ id: 'space-drone', name: 'Space Drone', label: 'Space Drone', category: 'ambient', description: 'Deep galactic harmonic drone' }),
  Object.freeze({ id: 'nebula-chimes', name: 'Nebula Chimes', label: 'Nebula Chimes', category: 'ambient', description: 'Warm atmospheric nebula resonance' }),
]);

const CLIP_MAP = new Map(AUDIO_CLIP_CATALOG.map((clip) => [clip.id, clip]));

function clamp01(value) {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function generateUniqueAudioClipId(existingIds) {
  let index = 1;
  while (existingIds.has(`audio-${index}`) || CLIP_MAP.has(`audio-${index}`)) {
    index += 1;
  }
  return `audio-${index}`;
}

function countAudioClipUsage(worldSpec, clipId) {
  const entities = Array.isArray(worldSpec?.entities) ? worldSpec.entities : [];
  let count = 0;
  for (let i = 0; i < entities.length; i += 1) {
    const ent = entities[i];
    if (ent && ent.audio && typeof ent.audio === 'object' && ent.audio.clip === clipId) {
      count += 1;
    }
  }
  return count;
}

function decodeDataUriToArrayBuffer(dataUri) {
  const commaIdx = dataUri.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUri.slice(0, commaIdx);
  const payload = dataUri.slice(commaIdx + 1);
  if (/;base64/i.test(header)) {
    if (typeof globalThis.atob === 'function') {
      const bin = globalThis.atob(payload);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes.buffer;
    }
    if (typeof globalThis.Buffer === 'function') {
      const buf = globalThis.Buffer.from(payload, 'base64');
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    }
    return null;
  }
  const decoded = decodeURIComponent(payload);
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i += 1) {
    bytes[i] = decoded.charCodeAt(i) & 0xff;
  }
  return bytes.buffer;
}

/**
 * Validates and imports a custom audio clip (`data:audio/` URI for mp3/wav/ogg/webm)
 * into `worldSpec.audioClips`. Never mutates the input `worldSpec`.
 *
 * @param {object} worldSpec
 * @param {{
 *   id?: string,
 *   name?: string,
 *   mimeType?: string,
 *   dataUri: string,
 *   durationSec?: number,
 * }} [spec]
 * @returns {{ ok: boolean, worldSpec: object, clip: object | null, error: string | null }}
 */
export function importAudioClip(
  worldSpec,
  { id, name, mimeType, dataUri, durationSec = 0 } = {},
) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { ok: false, worldSpec, clip: null, error: 'worldSpec must be an object' };
  }
  if (typeof dataUri !== 'string') {
    return { ok: false, worldSpec, clip: null, error: 'dataUri must be a data:audio/ URI string' };
  }
  const trimmedUri = dataUri.trim();
  const match = DATA_AUDIO_URI_RE.exec(trimmedUri);
  if (!match) {
    return { ok: false, worldSpec, clip: null, error: 'dataUri must be a valid data:audio/ URI' };
  }

  const uriMime = match[1].toLowerCase();
  if (!SUPPORTED_AUDIO_MIMES.has(uriMime)) {
    return {
      ok: false,
      worldSpec,
      clip: null,
      error: `Unsupported audio URI MIME type "${uriMime}" (supported: mp3, wav, ogg, webm)`,
    };
  }

  const resolvedMime = mimeType !== undefined && mimeType !== null && mimeType !== ''
    ? String(mimeType).trim().toLowerCase()
    : (uriMime || 'audio/mpeg');

  if (!SUPPORTED_AUDIO_MIMES.has(resolvedMime)) {
    return {
      ok: false,
      worldSpec,
      clip: null,
      error: `Unsupported audio mimeType "${resolvedMime}" (supported: mp3, wav, ogg, webm)`,
    };
  }

  if (typeof durationSec !== 'number' || !Number.isFinite(durationSec) || durationSec < 0) {
    return {
      ok: false,
      worldSpec,
      clip: null,
      error: 'durationSec must be a non-negative finite number',
    };
  }

  const existing = Array.isArray(worldSpec.audioClips) ? worldSpec.audioClips : [];
  const existingIds = new Set(existing.map((c) => c?.id).filter((v) => typeof v === 'string'));

  let resolvedId;
  if (id === undefined || id === null || id === '') {
    resolvedId = generateUniqueAudioClipId(existingIds);
  } else {
    if (typeof id !== 'string' || id.trim().length === 0) {
      return { ok: false, worldSpec, clip: null, error: 'Audio clip id must be a non-empty string' };
    }
    resolvedId = id.trim();
    if (resolvedId.length > LIMITS.maxStringLength) {
      return {
        ok: false,
        worldSpec,
        clip: null,
        error: `Audio clip id exceeds max length (${LIMITS.maxStringLength})`,
      };
    }
    if (CLIP_MAP.has(resolvedId)) {
      return {
        ok: false,
        worldSpec,
        clip: null,
        error: `Audio clip id "${resolvedId}" is reserved for a built-in clip`,
      };
    }
    if (existingIds.has(resolvedId)) {
      return {
        ok: false,
        worldSpec,
        clip: null,
        error: `Duplicate audio clip id "${resolvedId}"`,
      };
    }
  }

  const resolvedName = typeof name === 'string' && name.trim().length > 0
    ? name.trim().slice(0, LIMITS.maxStringLength)
    : resolvedId;

  const clip = {
    id: resolvedId,
    name: resolvedName,
    label: resolvedName,
    category: 'custom',
    source: 'imported',
    mimeType: resolvedMime,
    dataUri: trimmedUri,
    durationSec,
  };

  const nextWorld = structuredClone(worldSpec);
  if (!Array.isArray(nextWorld.audioClips)) nextWorld.audioClips = [];
  nextWorld.audioClips.push(clip);

  return { ok: true, worldSpec: nextWorld, clip: { ...clip }, error: null };
}

/**
 * Removes an imported custom audio clip from `worldSpec.audioClips`.
 * Blocks deletion if the clip is built-in or currently attached to any entity's `entity.audio.clip`.
 * Never mutates the input `worldSpec`.
 *
 * @param {object} worldSpec
 * @param {string} clipId
 * @returns {{ ok: boolean, worldSpec: object, clipId?: string, usageCount?: number, error: string | null }}
 */
export function removeAudioClip(worldSpec, clipId) {
  if (!worldSpec || typeof worldSpec !== 'object') {
    return { ok: false, worldSpec, error: 'worldSpec must be an object' };
  }
  if (typeof clipId !== 'string' || clipId.length === 0) {
    return { ok: false, worldSpec, error: 'clipId must be a non-empty string' };
  }
  if (CLIP_MAP.has(clipId)) {
    return {
      ok: false,
      worldSpec,
      error: `Cannot delete built-in audio clip "${clipId}"`,
    };
  }

  const existing = Array.isArray(worldSpec.audioClips) ? worldSpec.audioClips : [];
  const idx = existing.findIndex((c) => c && c.id === clipId);
  if (idx === -1) {
    return { ok: false, worldSpec, error: `Audio clip "${clipId}" not found` };
  }

  const usageCount = countAudioClipUsage(worldSpec, clipId);
  if (usageCount > 0) {
    return {
      ok: false,
      worldSpec,
      usageCount,
      error: `Cannot delete audio clip "${clipId}": attached to ${usageCount} ${usageCount === 1 ? 'entity' : 'entities'}`,
    };
  }

  const nextWorld = structuredClone(worldSpec);
  nextWorld.audioClips = nextWorld.audioClips.filter((c) => !c || c.id !== clipId);
  return { ok: true, worldSpec: nextWorld, clipId, error: null };
}

/**
 * Combines built-in procedural audio clips with imported custom clips from `worldSpec.audioClips`,
 * optionally filtered by category (`'all' | 'sfx' | 'ambient' | 'custom'`).
 *
 * @param {object | null | undefined} worldSpec
 * @param {'all' | 'sfx' | 'ambient' | 'custom'} [category='all']
 * @returns {Array<{
 *   id: string,
 *   name: string,
 *   label: string,
 *   category: string,
 *   source: 'builtin' | 'imported',
 *   description?: string,
 *   mimeType?: string,
 *   dataUri?: string,
 *   durationSec?: number,
 * }>}
 */
export function listAllClips(worldSpec, category = 'all') {
  const combined = AUDIO_CLIP_CATALOG.map((clip) => ({
    ...clip,
    source: 'builtin',
  }));

  const customClips = Array.isArray(worldSpec?.audioClips) ? worldSpec.audioClips : [];
  for (let i = 0; i < customClips.length; i += 1) {
    const entry = customClips[i];
    if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string') continue;
    if (CLIP_MAP.has(entry.id)) continue;
    const resolvedName = typeof entry.name === 'string' && entry.name.length > 0
      ? entry.name
      : (typeof entry.label === 'string' && entry.label.length > 0 ? entry.label : entry.id);
    combined.push({
      ...entry,
      name: resolvedName,
      label: typeof entry.label === 'string' && entry.label.length > 0 ? entry.label : resolvedName,
      category: typeof entry.category === 'string' && entry.category.length > 0 ? entry.category : 'custom',
      source: entry.source || 'imported',
    });
  }

  if (!category || category === 'all') {
    return combined;
  }
  return combined.filter((clip) => clip.category === category);
}

/**
 * Lists all entities in a world specification that contain an `audio` emitter component.
 *
 * @param {object} worldSpec
 * @returns {Array<{ entityId: string, name: string, position: number[], audio: object }>}
 */
export function listSceneAudioEmitters(worldSpec) {
  if (!worldSpec || typeof worldSpec !== 'object' || !Array.isArray(worldSpec.entities)) {
    return [];
  }
  const emitters = [];
  for (let i = 0; i < worldSpec.entities.length; i += 1) {
    const ent = worldSpec.entities[i];
    if (!ent || typeof ent !== 'object') continue;
    if (!ent.audio || typeof ent.audio !== 'object' || Array.isArray(ent.audio)) continue;
    emitters.push({
      entityId: typeof ent.id === 'string' ? ent.id : '',
      name: typeof ent.name === 'string' && ent.name.length > 0 ? ent.name : (typeof ent.id === 'string' ? ent.id : ''),
      position: Array.isArray(ent.position) && ent.position.length >= 3
        ? [ent.position[0], ent.position[1], ent.position[2]]
        : [0, 0, 0],
      audio: { ...ent.audio },
    });
  }
  return emitters;
}

/**
 * Creates an Editor Audio Studio controller backed by Voidwright's Web Audio modules
 * or injected test doubles.
 *
 * @param {{
 *   audioContext?: object,
 *   mixer?: object,
 *   synth?: object,
 *   ambient?: object,
 * }} [deps]
 */
export function createAudioStudio({ audioContext, mixer, synth, ambient } = {}) {
  const ctx = audioContext ?? createAudioContext();
  const mix = mixer ?? createAudioMixer(ctx, { storage: null });
  const sfx = synth ?? createSoundSynth(ctx, mix);
  const amb = ambient ?? createAmbientScape(ctx, mix);

  const busVolumes = {
    master: 0.8,
    sfx: 0.8,
    music: 0.7,
    ambient: 0.5,
  };

  if (mix && typeof mix.getVolume === 'function') {
    for (const bus of AUDIO_BUSES) {
      const initial = mix.getVolume(bus);
      if (typeof initial === 'number' && Number.isFinite(initial)) {
        if (bus !== 'music' || initial > 0) {
          busVolumes[bus] = clamp01(initial);
        }
      }
    }
  }

  let muted = Boolean(mix && typeof mix.isMuted === 'function' ? mix.isMuted() : false);
  let ambientPlaying = Boolean(amb && typeof amb.getActivePreset === 'function' && amb.getActivePreset());
  let activeAmbientClip = null;

  function unlockLazily() {
    if (!ctx || typeof ctx.unlock !== 'function') return;
    try {
      const result = ctx.unlock();
      if (result && typeof result.catch === 'function') {
        result.catch(() => {});
      }
    } catch (_) {
      /* ignore unlock failures in headless environments */
    }
  }

  function resolveRawAudioContext() {
    if (!ctx) return null;
    if (typeof ctx.getRawContext === 'function') {
      const raw = ctx.getRawContext();
      if (raw && typeof raw.decodeAudioData === 'function') return raw;
    }
    if (typeof ctx.decodeAudioData === 'function') {
      return ctx;
    }
    return null;
  }

  function previewCustomClip(customClip) {
    if (typeof customClip.dataUri !== 'string' || !DATA_AUDIO_URI_RE.test(customClip.dataUri.trim())) {
      return {
        ok: false,
        clipId: customClip.id,
        category: customClip.category || 'custom',
        error: `Custom audio clip "${customClip.id}" has an invalid dataUri`,
      };
    }

    unlockLazily();

    const rawCtx = resolveRawAudioContext();
    if (rawCtx && typeof rawCtx.decodeAudioData === 'function' && typeof rawCtx.createBufferSource === 'function') {
      try {
        const buffer = decodeDataUriToArrayBuffer(customClip.dataUri.trim());
        if (buffer) {
          const playBuffer = (audioBuffer) => {
            if (!audioBuffer) return;
            const source = rawCtx.createBufferSource();
            source.buffer = audioBuffer;
            const dest = (mix && typeof mix.getBusNode === 'function' && mix.getBusNode('sfx'))
              || rawCtx.destination;
            if (dest && typeof source.connect === 'function') {
              source.connect(dest);
            }
            if (typeof source.start === 'function') {
              source.start(0);
            }
          };
          const decoded = rawCtx.decodeAudioData(buffer, playBuffer, () => {});
          if (decoded && typeof decoded.then === 'function') {
            decoded.then(playBuffer).catch(() => {});
          }
          return {
            ok: true,
            clipId: customClip.id,
            category: customClip.category || 'custom',
            source: 'imported',
            backend: 'webaudio',
          };
        }
      } catch (_) {
        /* fall through to HTMLAudioElement or noop */
      }
    }

    if (typeof globalThis !== 'undefined' && typeof globalThis.Audio === 'function') {
      try {
        const audioEl = new globalThis.Audio(customClip.dataUri.trim());
        const effectiveVol = isMuted() ? 0 : clamp01(getBusVolume('master') * getBusVolume('sfx'));
        if ('volume' in audioEl) {
          audioEl.volume = effectiveVol;
        }
        if (typeof audioEl.play === 'function') {
          const playPromise = audioEl.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {});
          }
        }
        return {
          ok: true,
          clipId: customClip.id,
          category: customClip.category || 'custom',
          source: 'imported',
          backend: 'html-audio',
        };
      } catch (_) {
        /* fall through to noop */
      }
    }

    return {
      ok: true,
      clipId: customClip.id,
      category: customClip.category || 'custom',
      source: 'imported',
      backend: 'noop',
    };
  }

  /**
   * Lists audio clips from the built-in catalog, optionally filtered by category.
   *
   * @param {'all' | 'sfx' | 'ambient'} [category='all']
   * @returns {Array<{ id: string, name: string, label: string, category: 'sfx' | 'ambient', description: string }>}
   */
  function listClips(category = 'all') {
    if (!category || category === 'all') {
      return AUDIO_CLIP_CATALOG.map((clip) => ({ ...clip }));
    }
    if (category !== 'sfx' && category !== 'ambient') {
      return [];
    }
    return AUDIO_CLIP_CATALOG
      .filter((clip) => clip.category === category)
      .map((clip) => ({ ...clip }));
  }

  /**
   * Lazily unlocks audio and previews a built-in SFX/Ambient clip or an imported custom clip
   * from `worldSpec.audioClips`.
   *
   * @param {string} clipId
   * @param {object | null} [worldSpec=null]
   * @returns {{ ok: boolean, clipId: string, category?: string, source?: string, backend?: string, error?: string }}
   */
  function previewClip(clipId, worldSpec = null) {
    const clip = CLIP_MAP.get(clipId);
    if (!clip) {
      if (worldSpec && typeof worldSpec === 'object' && Array.isArray(worldSpec.audioClips)) {
        const customClip = worldSpec.audioClips.find((c) => c && c.id === clipId);
        if (customClip) {
          return previewCustomClip(customClip);
        }
      }
      return { ok: false, clipId, error: `Unknown audio clip "${clipId}"` };
    }

    unlockLazily();

    if (clip.category === 'ambient') {
      if (!amb || typeof amb.start !== 'function') {
        return { ok: false, clipId, error: 'Ambient soundscape engine is unavailable' };
      }
      const preset = clipId === 'nebula-chimes' ? 'sunset' : 'galaxy';
      const started = amb.start(preset);
      if (started === false) {
        ambientPlaying = false;
        activeAmbientClip = null;
        return { ok: false, clipId, category: 'ambient', error: 'Audio context is unavailable' };
      }
      ambientPlaying = true;
      activeAmbientClip = clipId;
      return { ok: true, clipId, category: 'ambient' };
    }

    if (!sfx) {
      return { ok: false, clipId, error: 'Sound synthesizer is unavailable' };
    }

    let played;
    switch (clipId) {
      case 'chime':
        played = typeof sfx.playChime === 'function'
          ? sfx.playChime()
          : (typeof sfx.playPickup === 'function' ? sfx.playPickup({ pitch: 1.5, gain: 0.9 }) : false);
        break;
      case 'laser':
        played = typeof sfx.playLaser === 'function' ? sfx.playLaser() : false;
        break;
      case 'thrust':
        played = typeof sfx.playThrusterPulse === 'function' ? sfx.playThrusterPulse() : false;
        break;
      case 'impact':
        played = typeof sfx.playImpact === 'function'
          ? sfx.playImpact()
          : (typeof sfx.playExplosion === 'function' ? sfx.playExplosion({ gain: 0.55 }) : false);
        break;
      case 'explosion':
        played = typeof sfx.playExplosion === 'function' ? sfx.playExplosion() : false;
        break;
      case 'ui-click':
        played = typeof sfx.playClick === 'function' ? sfx.playClick() : false;
        break;
      case 'pickup':
        played = typeof sfx.playPickup === 'function' ? sfx.playPickup() : false;
        break;
      default:
        played = false;
    }

    if (played === false) {
      return { ok: false, clipId, category: 'sfx', error: 'Audio context is unavailable' };
    }
    return { ok: true, clipId, category: 'sfx' };
  }

  /**
   * Stops any currently playing ambient soundscape.
   *
   * @returns {{ ok: boolean }}
   */
  function stopAmbient() {
    if (amb && typeof amb.stop === 'function') {
      amb.stop();
    }
    ambientPlaying = false;
    activeAmbientClip = null;
    return { ok: true };
  }

  /**
   * Returns true if an ambient soundscape is currently active.
   *
   * @returns {boolean}
   */
  function isAmbientPlaying() {
    if (amb && typeof amb.getActivePreset === 'function') {
      const active = amb.getActivePreset();
      if (active !== undefined) {
        return active !== null && active !== false;
      }
    }
    return ambientPlaying;
  }

  /**
   * Sets a mixer bus volume (`master | sfx | music | ambient`) clamped to `[0, 1]`.
   *
   * @param {'master' | 'sfx' | 'music' | 'ambient'} bus
   * @param {number} value
   * @returns {boolean}
   */
  function setBusVolume(bus, value) {
    if (!VALID_BUS_SET.has(bus) || typeof value !== 'number' || !Number.isFinite(value)) {
      return false;
    }
    const clamped = clamp01(value);
    busVolumes[bus] = clamped;
    if (mix && typeof mix.setVolume === 'function') {
      mix.setVolume(bus, clamped);
    }
    return true;
  }

  /**
   * Returns the current volume for the specified bus (`0..1`), or `0` for unknown buses.
   *
   * @param {'master' | 'sfx' | 'music' | 'ambient'} bus
   * @returns {number}
   */
  function getBusVolume(bus) {
    if (!VALID_BUS_SET.has(bus)) return 0;
    if (bus !== 'music' && mix && typeof mix.getVolume === 'function') {
      const value = mix.getVolume(bus);
      if (typeof value === 'number' && Number.isFinite(value)) {
        return clamp01(value);
      }
    }
    return busVolumes[bus];
  }

  /**
   * Toggles master mute state and returns the new muted boolean.
   *
   * @returns {boolean}
   */
  function toggleMute() {
    muted = !isMuted();
    if (mix && typeof mix.setMuted === 'function') {
      mix.setMuted(muted);
    }
    return muted;
  }

  /**
   * Returns whether audio output is currently muted.
   *
   * @returns {boolean}
   */
  function isMuted() {
    if (mix && typeof mix.isMuted === 'function') {
      const value = mix.isMuted();
      if (typeof value === 'boolean') return value;
    }
    return muted;
  }

  /**
   * Returns a snapshot of all mixer bus volumes, mute state, and ambient playback status.
   *
   * @returns {{
   *   master: number,
   *   sfx: number,
   *   music: number,
   *   ambient: number,
   *   muted: boolean,
   *   ambientPlaying: boolean,
   *   activeAmbientClip: string | null,
   * }}
   */
  function getMixerState() {
    return {
      master: getBusVolume('master'),
      sfx: getBusVolume('sfx'),
      music: getBusVolume('music'),
      ambient: getBusVolume('ambient'),
      muted: isMuted(),
      ambientPlaying: isAmbientPlaying(),
      activeAmbientClip: isAmbientPlaying() ? activeAmbientClip : null,
    };
  }

  return {
    listClips,
    listAllClips,
    importAudioClip,
    removeAudioClip,
    previewClip,
    stopAmbient,
    isAmbientPlaying,
    setBusVolume,
    getBusVolume,
    toggleMute,
    isMuted,
    getMixerState,
    listSceneAudioEmitters,
  };
}
