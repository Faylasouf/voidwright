# Baked nebula sky

> Module: `gfx` · Parent: [INDEX](INDEX.md) · Read this when: you touch the background look or its cost


Live fractal noise per pixel per frame is too expensive on phones (ADR 0006). Instead:
1. At load **and on context restore**, render the noise shader once into a cubemap (256 per face; 192 on low tier).
2. The sky pass is then one cubemap sample per pixel.
3. Drift is done by rotating the sampling direction, never by re-baking.

Look: very dark base colour (`sky.baseColor`), purple and magenta cloud bands from `sky.nebula.colors`, controlled by `density` and `scale`. Noise is value-noise fbm, 5 octaves (fewer on low tier). The bake must be deterministic from `sky.seed`.

Budget: sky pass under 0.5 ms on a mid-range phone.
