# Entities, instancing and lighting

> Module: `gfx` · Parent: [INDEX](INDEX.md) · Read this when: you draw planets, rings, shards, or change lighting


- Primitives are generated once per `(kind, detail)` and shared; spheres are cube-spheres with `u16` indices.
- Per-instance buffer: model matrix (camera-relative translation computed in 64-bit on the CPU) plus colour.
- Lighting: up to 4 point lights in a uniform block; Lambert diffuse; soft ambient from the sky colour; cheap rim glow for atmosphere. **No shadows in v1.**
- Materials v1: `lit` and `emissive`. No textures in v1; the look comes from shaders. (A custom compressed texture container is a backlog item.)
