/**
 * @fileoverview Dependency-free deterministic procedural Web Audio SFX synthesizer.
 */

import { createPrng } from '../core/prng.js';

const DEFAULT_SEED = 0x564f4944;

function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }

function resolveRawContext(audioCtx) {
  if (!audioCtx) return null;
  if (typeof audioCtx.getRawContext === 'function') return audioCtx.getRawContext();
  if (typeof audioCtx.createOscillator === 'function') return audioCtx;
  return null;
}

export function createSoundSynth(audioCtx, mixer = null, options = {}) {
  const seed = Number.isFinite(options.seed) ? (options.seed >>> 0) : DEFAULT_SEED;
  let cachedNoiseBuffer = null;
  let cachedNoiseCtx = null;

  function getOrCreateNoiseBuffer(rawCtx) {
    if (!rawCtx || typeof rawCtx.createBuffer !== 'function') return null;
    if (cachedNoiseBuffer && cachedNoiseCtx === rawCtx) return cachedNoiseBuffer;
    const sr = rawCtx.sampleRate > 0 ? rawCtx.sampleRate : 44100;
    const frames = Math.max(1, Math.floor(sr));
    const buffer = rawCtx.createBuffer(1, frames, sr);
    const ch = buffer.getChannelData(0);
    const prng = createPrng(seed);
    for (let i = 0; i < frames; i += 1) ch[i] = prng.nextFloat() * 2 - 1;
    cachedNoiseBuffer = buffer;
    cachedNoiseCtx = rawCtx;
    return buffer;
  }

  function getDest(rawCtx, pan = 0) {
    const dest = (mixer && typeof mixer.getBusNode === 'function' && mixer.getBusNode('sfx')) || rawCtx.destination || null;
    if (!dest) return null;
    if (pan !== 0 && typeof rawCtx.createStereoPanner === 'function') {
      const p = rawCtx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      p.connect(dest);
      return p;
    }
    return dest;
  }

  function playClick(opts = {}) {
    const raw = resolveRawContext(audioCtx);
    if (!raw) return false;
    const target = getDest(raw, opts.pan || 0);
    if (!target) return false;
    const t = raw.currentTime || 0;
    const osc = raw.createOscillator();
    const env = raw.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920 * clamp(opts.pitch ?? 1, 0.25, 4), t);
    osc.frequency.exponentialRampToValueAtTime(380 * clamp(opts.pitch ?? 1, 0.25, 4), t + 0.035);
    env.gain.setValueAtTime(Math.max(0.0001, clamp(opts.gain ?? 1, 0, 2) * 0.25), t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    osc.connect(env); env.connect(target);
    osc.start(t); osc.stop(t + 0.045);
    return true;
  }

  function playPickup(opts = {}) {
    const raw = resolveRawContext(audioCtx);
    if (!raw) return false;
    const target = getDest(raw, opts.pan || 0);
    if (!target) return false;
    const t = raw.currentTime || 0;
    const p = clamp(opts.pitch ?? 1, 0.25, 4);
    const osc = raw.createOscillator();
    const env = raw.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25 * p, t);
    osc.frequency.setValueAtTime(783.99 * p, t + 0.055);
    osc.frequency.setValueAtTime(1046.5 * p, t + 0.11);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(Math.max(0.0001, clamp(opts.gain ?? 1, 0, 2) * 0.22), t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(env); env.connect(target);
    osc.start(t); osc.stop(t + 0.23);
    return true;
  }

  function playLaser(opts = {}) {
    const raw = resolveRawContext(audioCtx);
    if (!raw) return false;
    const target = getDest(raw, opts.pan || 0);
    if (!target) return false;
    const t = raw.currentTime || 0;
    const p = clamp(opts.pitch ?? 1, 0.25, 4);
    const osc = raw.createOscillator();
    const filter = raw.createBiquadFilter();
    const env = raw.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1280 * p, t);
    osc.frequency.exponentialRampToValueAtTime(160 * p, t + 0.16);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2800 * p, t);
    filter.frequency.exponentialRampToValueAtTime(420 * p, t + 0.16);
    env.gain.setValueAtTime(Math.max(0.0001, clamp(opts.gain ?? 1, 0, 2) * 0.2), t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    osc.connect(filter); filter.connect(env); env.connect(target);
    osc.start(t); osc.stop(t + 0.18);
    return true;
  }

  function playExplosion(opts = {}) {
    const raw = resolveRawContext(audioCtx);
    if (!raw) return false;
    const target = getDest(raw, opts.pan || 0);
    const buf = getOrCreateNoiseBuffer(raw);
    if (!target || !buf) return false;
    const t = raw.currentTime || 0;
    const noise = raw.createBufferSource();
    const filter = raw.createBiquadFilter();
    const env = raw.createGain();
    noise.buffer = buf;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, t);
    filter.frequency.exponentialRampToValueAtTime(85, t + 0.55);
    env.gain.setValueAtTime(Math.max(0.0001, clamp(opts.gain ?? 1, 0, 2) * 0.45), t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);
    noise.connect(filter); filter.connect(env); env.connect(target);
    noise.start(t); noise.stop(t + 0.6);
    return true;
  }

  function playThrusterPulse(opts = {}) {
    const raw = resolveRawContext(audioCtx);
    if (!raw) return false;
    const target = getDest(raw, opts.pan || 0);
    const buf = getOrCreateNoiseBuffer(raw);
    if (!target || !buf) return false;
    const t = raw.currentTime || 0;
    const noise = raw.createBufferSource();
    const filter = raw.createBiquadFilter();
    const env = raw.createGain();
    noise.buffer = buf;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(240, t);
    filter.frequency.linearRampToValueAtTime(520, t + 0.08);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(Math.max(0.0001, clamp(opts.gain ?? 1, 0, 2) * 0.25), t + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    noise.connect(filter); filter.connect(env); env.connect(target);
    noise.start(t); noise.stop(t + 0.25);
    return true;
  }

  return {
    playClick,
    playPickup,
    playLaser,
    playExplosion,
    playThrusterPulse,
    getNoiseBuffer: () => { const r = resolveRawContext(audioCtx); return r ? getOrCreateNoiseBuffer(r) : null; },
    dispose: () => { cachedNoiseBuffer = null; cachedNoiseCtx = null; },
  };
}
