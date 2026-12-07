import assert from 'node:assert/strict';
import test from 'node:test';

import { createAmbientScape } from '../../engine/audio/ambient.js';
import { createAudioContext } from '../../engine/audio/context.js';
import { createAudioMixer } from '../../engine/audio/mixer.js';
import { computeSpatialGainPan } from '../../engine/audio/spatial.js';
import { createSoundSynth } from '../../engine/audio/synth.js';

function createMockAudioParam(initial = 0) {
  return {
    value: initial,
    setValueAtTime(v) { this.value = v; },
    linearRampToValueAtTime(v) { this.value = v; },
    exponentialRampToValueAtTime(v) { this.value = v; },
  };
}

class MockAudioContext {
  constructor() {
    this.state = 'suspended';
    this.currentTime = 0;
    this.sampleRate = 44100;
    this.destination = { id: 'dest' };
    this.createdNodes = 0;
  }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
  async close() { this.state = 'closed'; }
  createGain() {
    this.createdNodes += 1;
    return { gain: createMockAudioParam(1), connect() {}, disconnect() {} };
  }
  createOscillator() {
    this.createdNodes += 1;
    return { type: 'sine', frequency: createMockAudioParam(440), connect() {}, disconnect() {}, start() {}, stop() {} };
  }
  createBiquadFilter() {
    this.createdNodes += 1;
    return { type: 'lowpass', frequency: createMockAudioParam(350), Q: createMockAudioParam(1), connect() {}, disconnect() {} };
  }
  createStereoPanner() {
    this.createdNodes += 1;
    return { pan: createMockAudioParam(0), connect() {}, disconnect() {} };
  }
  createBuffer(_ch, frames) {
    const data = new Float32Array(frames);
    return { getChannelData: () => data };
  }
  createBufferSource() {
    this.createdNodes += 1;
    return { buffer: null, connect() {}, disconnect() {}, start() {}, stop() {} };
  }
}

test('audio context degrades silently to noop without Web Audio and unlocks lazily when supported', async () => {
  const noop = createAudioContext(null);
  assert.equal(noop.isNoop(), true);
  assert.equal(await noop.unlock(), false);

  const ctx = createAudioContext(MockAudioContext);
  assert.equal(ctx.getState(), 'uninitialized');
  assert.equal(await ctx.unlock(), true);
  assert.equal(ctx.isUnlocked(), true);
});

test('mixer manages buses, muting, and guarded storage persistence', async () => {
  const store = new Map();
  const mockStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const ctx = createAudioContext(MockAudioContext);
  await ctx.unlock();

  const mixer = createAudioMixer(ctx, { storage: mockStorage, storageKey: 'test.mixer' });
  mixer.setVolume('sfx', 0.4);
  mixer.setMuted(true);
  assert.equal(mixer.getVolume('sfx'), 0.4);
  assert.equal(mixer.isMuted(), true);
  assert.equal(mixer.getBusNode('master').gain.value, 0);

  const mixer2 = createAudioMixer(ctx, { storage: mockStorage, storageKey: 'test.mixer' });
  assert.equal(mixer2.getVolume('sfx'), 0.4);
  assert.equal(mixer2.isMuted(), true);
});

test('spatial attenuation and stereo panning compute accurate gain and pan with zero allocations', () => {
  const out = new Float32Array(2);
  // Source directly to the right (+X) at distance 10, refDist 2 -> gain = 0.2, pan = +1
  computeSpatialGainPan(out, 0, 0, 0, 1, 0, 10, 0, 0, 2, 100);
  assert.ok(Math.abs(out[0] - 0.2) < 1e-5);
  assert.ok(Math.abs(out[1] - 1.0) < 1e-5);

  // Source directly to the left (-X) at distance 1 -> gain = 1.0, pan = -1
  computeSpatialGainPan(out, 0, 0, 0, 1, 0, -1, 0, 0, 2, 100);
  assert.ok(Math.abs(out[0] - 1.0) < 1e-5);
  assert.ok(Math.abs(out[1] + 1.0) < 1e-5);
});

test('procedural synth and ambient soundscapes trigger cleanly on unlocked mock context', async () => {
  const ctx = createAudioContext(MockAudioContext);
  await ctx.unlock();
  const mixer = createAudioMixer(ctx, { storage: null });
  const synth = createSoundSynth(ctx, mixer, { seed: 42 });

  assert.equal(synth.playClick(), true);
  assert.equal(synth.playPickup({ pan: -0.5 }), true);
  assert.equal(synth.playLaser(), true);
  assert.equal(synth.playExplosion(), true);
  assert.equal(synth.playThrusterPulse(), true);

  const ambient = createAmbientScape(ctx, mixer);
  assert.equal(ambient.start('ocean'), true);
  assert.equal(ambient.getActivePreset(), 'ocean');
  ambient.stop();
  assert.equal(ambient.getActivePreset(), null);
});
