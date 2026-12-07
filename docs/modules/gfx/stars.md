# Starfield

> Module: `gfx` · Parent: [INDEX](INDEX.md) · Read this when: you change star generation or drawing


- Generated from `stars.seed` with the engine PRNG, so every device gets the identical sky.
- Positions on a spherical shell between `minRadius` and `maxRadius`; colour from the palette; per-star size jitter; one `Float32Array` uploaded once.
- One draw call (`gl.POINTS`). The vertex shader clamps `gl_PointSize` to a safe range (phones cap point size).
- Twinkle: cheap sine on a per-star phase in the vertex shader; no CPU work.
- Tier scaling: low draws 40% of stars, medium 70%, high 100% (draw a prefix of the buffer; stars are pre-shuffled).
