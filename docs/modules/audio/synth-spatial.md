# Procedural synth, mixer and spatial sound

> Module: `audio` · Parent: [INDEX](INDEX.md) · Read this when: you add or modify procedural sound effects, mixer buses, spatial panning, or ambient soundscapes

- **Context (`engine/audio/context.js`):** Lazy Web Audio context unlocked on first user gesture; degrades silently to a no-op backend in Node or restricted browsers.
- **Mixer (`engine/audio/mixer.js`):** Master, SFX, and Ambient gain buses with mute toggle and guarded `localStorage` volume persistence.
- **Procedural SFX (`engine/audio/synth.js`):** Oscillator + PRNG-noise synthesis (`playClick`, `playPickup`, `playLaser`, `playExplosion`, `playThrusterPulse`) using `engine/core/prng.js`.
- **Spatial (`engine/audio/spatial.js`):** Allocation-free 3D distance attenuation and stereo pan calculation writing `[gain, pan]` into `Float32Array(2)`.
- **Ambient (`engine/audio/ambient.js`):** Procedural soundscapes (`galaxy`, `sunset`, `ocean`) matching the bundled worlds.
