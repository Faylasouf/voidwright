# Module: audio

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** Zero-dependency procedural Web Audio synthesizer, mixer buses, spatial attenuation, and ambient soundscapes.

**Owns (code):** `engine/audio/*`

**Depends on:** `core`

**Must never:** load external audio files from other origins; use `Math.random()`; throw when Web Audio is unavailable

**Milestones touching this module:** Post-M10 / G1

## Child docs (read only what your task needs)

| Doc | Read when |
|---|---|
| [synth-spatial.md](synth-spatial.md) | you add or modify procedural sound effects, mixer buses, spatial panning, or ambient soundscapes |

## Related modules

- [app](../app/INDEX.md)
- [core](../core/INDEX.md)

## Before you finish

1. Update the child doc(s) you changed. If you add or remove a doc, update the table above.
2. Run `node docs/check-docs.mjs` (must pass).
3. Write a handoff note: [HANDOFF-TEMPLATE](../../process/HANDOFF-TEMPLATE.md).
