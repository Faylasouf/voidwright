/**
 * @fileoverview Procedural ambient soundscape controller matching the bundled worlds
 * ('galaxy', 'sunset', 'ocean') with zero external audio files.
 */

const PRESETS = Object.freeze({
  galaxy: Object.freeze({ baseFreq: 55, harmonicFreq: 82.41, cutoffHz: 220, gain: 0.18 }),
  sunset: Object.freeze({ baseFreq: 110, harmonicFreq: 164.81, cutoffHz: 420, gain: 0.14 }),
  ocean: Object.freeze({ baseFreq: 65.41, harmonicFreq: 98.0, cutoffHz: 180, gain: 0.20 }),
});

export function createAmbientScape(audioCtx, mixer = null) {
  let activePreset = null;
  let nodes = [];

  function stop() {
    for (const n of nodes) {
      try { if (typeof n.stop === 'function') n.stop(); } catch (_) { /* ignore */ }
      try { if (typeof n.disconnect === 'function') n.disconnect(); } catch (_) { /* ignore */ }
    }
    nodes = [];
    activePreset = null;
  }

  function start(preset = 'galaxy') {
    const spec = PRESETS[preset] || PRESETS.galaxy;
    const raw = audioCtx && typeof audioCtx.getRawContext === 'function' ? audioCtx.getRawContext() : audioCtx;
    if (!raw || typeof raw.createOscillator !== 'function') return false;

    stop();
    const dest = (mixer && typeof mixer.getBusNode === 'function' && mixer.getBusNode('ambient')) || raw.destination;
    if (!dest) return false;

    const filter = raw.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = spec.cutoffHz;

    const gain = raw.createGain();
    gain.gain.value = spec.gain;

    const oscA = raw.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = spec.baseFreq;

    const oscB = raw.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = spec.harmonicFreq;

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    const t = raw.currentTime || 0;
    oscA.start(t);
    oscB.start(t);

    nodes = [oscA, oscB, filter, gain];
    activePreset = preset in PRESETS ? preset : 'galaxy';
    return true;
  }

  return {
    start,
    stop,
    getActivePreset: () => activePreset,
  };
}
