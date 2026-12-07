# Particles, bloom-lite post and instancing

> Module: `gfx` · Parent: [INDEX](INDEX.md) · Read this when: you work on GPU particle emitters, high-tier bloom post-processing, or per-instance batching

- **Particle pool (`engine/gfx/particles.js`, `engine/gfx/shaders/particles.js`):** Fixed-capacity SoA particle system using `engine/core/prng.js`, packing `[x, y, z, r, g, b, size, alpha]` into a preallocated `Float32Array` for single-draw additive point rendering.
- **Bloom-lite (`engine/gfx/post.js`, `engine/gfx/shaders/bloom.js`):** High-tier-only bright-pass, separable blur, and additive composite pipeline; automatically skipped on low and medium tiers.
- **Instancing (`engine/gfx/instancing.js`):** Zero-allocation per-instance matrix + RGBA colour batch packer (`createInstanceBatch`).
