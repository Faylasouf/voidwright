# Lighting, Shadows & 2D Textures

> Module: `gfx` · Parent: [INDEX](INDEX.md) · Read this when: you work on Sun/Point/Spot lighting, true emissive lamp illumination, configurable shadow maps, procedural or imported 2D textures, or the upgraded lit shader

This document covers the E2 Pro Studio rendering upgrades built on top of the base entity renderer ([entities-lighting.md](entities-lighting.md)) while preserving Voidwright's WebGL2-only, zero-allocation-per-frame, and phone-first budget contracts ([perf-budgets.md](perf-budgets.md)).

---

## Multi-Light System (`engine/gfx/lighting.js`)

Replaces the v1 single-point-light assumption with a unified, fixed-capacity light packer supporting up to **8 active scene lights** (hard limit per [validation-limits.md](../world/validation-limits.md); recommended `<= 4` on mobile):

- **Light types:**
  - **Sun (`directional`):** Infinite-distance directional light defined by normalized direction (or azimuth/elevation), RGB color, and intensity; drives the primary shadow map when shadows are enabled.
  - **Point (`point`):** Omnidirectional local light with camera-relative position, RGB color, intensity, and smooth distance attenuation / range falloff.
  - **Spot (`spot`):** Positional cone light with direction, inner/outer cutoff cosines, range attenuation, color, and intensity.
- **True Emissive Lamp Illumination:**
  - Entities with emissive materials flagged as true lamps (e.g., `emissiveLamp: true` or lamp component) are automatically collected during light gathering and promoted into available Point light slots using their world transform, emissive color, and configured intensity/range.
  - Emissive lamps therefore cast real diffuse illumination onto neighboring geometry rather than only glowing visually.
  - Explicit scene lights take deterministic priority; promoted emissive lamps fill remaining slots up to the 8-light cap (sorted by proximity to the camera or priority when oversubscribed).
- **Zero-allocation packing:**
  - All light uniforms (positions/directions in camera-relative coordinates, colors/intensities, ranges, spot cosines, and light types) are written into preallocated `Float32Array` / `Int32Array` scratch buffers once per frame.

---

## Configurable Shadow Maps (`engine/gfx/shadows.js`)

Adds single-cascade directional shadow mapping for the primary Sun light with explicit quality-tier scaling and artist controls:

- **Shadow pass & FBO:**
  - Renders shadow-casting opaque geometry from the Sun's orthographic light-space frustum into a `DEPTH_COMPONENT` / depth texture framebuffer (`WebGLFramebuffer`) using a minimal depth-only pass before the main lit pass.
  - Light-space orthographic bounds frame the active focus volume around the camera/scene origin using preallocated `mat4` scratch buffers (zero per-frame allocations).
- **Configurable parameters:**
  - **Enabled / Quality tier:** Automatically scales with the quality governor ([quality-governor.md](quality-governor.md)) or editor override (`off` on `low` tier, `512`–`1024` on `medium`, `1024`–`2048` on `high`).
  - **Intensity (`shadowIntensity`):** Blends shadow darkening (`0.0` = no shadow, `1.0` = full shadow darkness) so scenes retain readable ambient fill.
  - **Bias & Normal Offset:** Configurable depth bias to prevent shadow acne without introducing Peter-Panning.
  - **PCF Softness (`pcfRadius` / `pcfSamples`):** Supports hard 1-tap lookup on constrained tiers and configurable PCF (Percentage-Closer Filtering, e.g., 3x3 / 5-tap kernel) for soft shadow edges on medium/high tiers.
- **Context loss & disposal:**
  - Shadow FBO and depth texture are cleanly destroyed on world swap or WebGL context loss and lazily recreated on restore ([backend-context.md](backend-context.md)).

---

## 2D Texture Registry (`engine/gfx/textures.js`)

Provides a self-contained WebGL2 2D texture cache supporting both built-in procedural textures and imported image assets (such as embedded glTF base-color textures):

- **Fallback texture:** Always allocates a 1x1 opaque white (`#ffffff`) fallback texture so untextured materials sample cleanly without shader branching or unbound texture warnings.
- **Procedural generators:** Deterministic CPU pixel generators (e.g., checker, grid, brick/panel, noise/albedo grain) using `engine/core/prng.js` — zero external image fetches.
- **Imported 2D textures:** Uploads decoded `ImageBitmap`, `HTMLImageElement`, `HTMLCanvasElement`, or raw `Uint8Array` RGBA buffers extracted from `.glb`/`.gltf` or user files.
- **Sampling & memory discipline:**
  - Configures wrap modes (`REPEAT` / `CLAMP_TO_EDGE`), linear filtering, and mipmaps when supported.
  - Tracks estimated GPU byte footprint per texture against the `48 MB` combined texture + buffer budget in [perf-budgets.md](perf-budgets.md).
  - Supports explicit `deleteTexture(id)` and `disposeAll()` for leak-free world swaps.

---

## Upgraded Lit Shader (`engine/gfx/shaders/lit.js`)

Extends the GLSL ES 3.00 `LIT_VERTEX_SHADER` and `LIT_FRAGMENT_SHADER` while staying backward-compatible with untextured and emissive entities:

- **Vertex attributes & varyings:**
  - `layout(location = 0) in vec3 aPosition`
  - `layout(location = 1) in vec3 aNormal`
  - `layout(location = 2) in vec2 aUv` (with UV tiling/offset support; defaults safely when omitted)
  - Passes `vWorldNormal`, `vRelPos`, `vUv`, and `vLightSpacePos` (for directional shadow lookup) to the fragment shader.
- **Fragment shading pipeline:**
  - **Albedo:** Samples `uBaseColorMap` at transformed `vUv` and multiplies by `uBaseColor` (the 1x1 white fallback keeps untextured draws identical to `uBaseColor`).
  - **Emissive mode (`uEmissive > 0.5`):** Renders self-lit core + Fresnel corona glow (and when flagged as a true emissive lamp, its paired Point light illuminates surrounding lit surfaces).
  - **Multi-light loop:** Iterates up to `uLightCount` (`<= 8`) evaluating Sun directional, Point, and Spot contributions (Lambert diffuse + energy-conserving distance/cone attenuation) plus sky ambient and atmospheric Fresnel rim glow.
  - **Shadow attenuation:** Applies the directional shadow factor (with configurable PCF and `uShadowIntensity`) to the Sun light's direct contribution while preserving ambient and local Point/Spot lighting inside shadowed regions.

---

## Invariants & Required Tests

- **Layer boundary:** `engine/gfx/lighting.js`, `engine/gfx/shadows.js`, `engine/gfx/textures.js`, and `engine/gfx/shaders/lit.js` depend only on `core`, `math`, and `scene`; never import `editor`, `app`, `input`, or `web`.
- **Zero allocations per frame:** Light-buffer packing, frustum/light-space matrix updates, and texture binds must not allocate arrays or objects in the render loop.
- **Tests:** Unit tests in `tests/gfx/` verify light-slot capping (`<= 8`), emissive lamp promotion, spot/point attenuation math, shadow light-space matrix generation and quality-tier resolution scaling, procedural texture buffer generation, and shader source uniform/attribute contracts.
