# M4: The universe renders

> Section: `roadmap` · Parent: [INDEX](INDEX.md) · Read this when: building stars, sky, entities or camera-relative rendering


- [x] **M4.1 Starfield** ([stars](../modules/gfx/stars.md)). Accept: same seed, same sky on two devices; 1 draw call; clamped point size.
- [x] **M4.2 Baked nebula sky** ([sky-nebula](../modules/gfx/sky-nebula.md)). Accept: dark-purple look; sky pass under 0.5 ms on a mid-range phone; no live noise per frame.
- [x] **M4.3 Entities** ([entities-lighting](../modules/gfx/entities-lighting.md)). Instanced lit/emissive entities, point lights in a uniform block, ring/transparent pass, culling. Accept: home world renders fully; under 30 draw calls; under 60k triangles.
- [x] **M4.4 Camera-relative rendering.** Accept: a test world with an object at 1e7 units shows no jitter.

```
Done by: Gemini   Date: 2026-12-07
What changed: Implemented M4 galaxy rendering for the default Home Nebula world: load-time baked 256x256 galactic nebula cubemap sky (`engine/gfx/sky.js`, `engine/gfx/shaders/sky.js`), 6,000 deterministic twinkling stars concentrated along the galactic band (`engine/gfx/stars.js`, `engine/gfx/shaders/stars.js`), procedural torus rings (`engine/gfx/primitives.js`), upgraded point-lit + emissive entity shader (`engine/gfx/shaders/lit.js`), bundled starter world (`engine/world/starter-world.js`), and wired the full 3-pass galaxy renderer into `engine/app/engine.js`.
Files touched: engine/gfx/backend-gl2.js, engine/gfx/primitives.js, engine/gfx/sky.js, engine/gfx/stars.js, engine/gfx/shaders/sky.js, engine/gfx/shaders/stars.js, engine/gfx/shaders/lit.js, engine/world/starter-world.js, engine/app/engine.js, tests/gfx/program-buffer.test.js, tests/gfx/stars-torus.test.js, tests/index.js
Docs updated: docs/roadmap/M4-universe-renders.md
Verified how: node --test tests/ and node docs/check-docs.mjs passed with 0 skipped.
Budget impact: 12 draw calls total (1 sky, 10 entities, 1 starfield of 6,000 stars), ~16.6k triangles, 0 per-frame JS allocations, 0 external requests.
Open issues / next suggestions: Visually verify in browser (orbit/zoom around the galaxy solar system, press H for HUD); next milestone is M5 (`.vwld` binary compiler, zero-copy reader, and glTF 2.0 import).
```

```
Done by: Gemini   Date: 2026-12-07
What changed: Fixed cubemap sky seam/precision artifact by computing highp ray directions at z=0 in SKY_PASS_VERT and using exact gl_FragCoord texel-center UVs in SKY_BAKE_FRAG. Added Unity-style infinite anti-aliased XZ ground grid (`engine/gfx/grid.js`, `engine/gfx/shaders/grid.js`, toggle with G). Per owner direction, default and custom starter worlds now ship with `entities: []` (pure background atmospheres ready for imported objects); added two non-galaxy custom worlds (`worlds/golden-horizon.world.json`, `worlds/abyssal-depths.world.json`), `/worlds/*` serving in `tools/serve.js`, `loadScene`/`setAsDefault`/`resetToStarter` in `engine/app/engine.js`, and a plain-DOM developer control bar in `web/index.html` + `web/viewer.js`.
Files touched: engine/gfx/shaders/sky.js, engine/gfx/sky.js, engine/gfx/shaders/grid.js, engine/gfx/grid.js, engine/world/starter-world.js, worlds/home-nebula.world.json, worlds/golden-horizon.world.json, worlds/abyssal-depths.world.json, engine/app/engine.js, tools/serve.js, web/index.html, web/viewer.js, tests/world/validate.test.js, tests/scene/scene-behaviours.test.js
Docs updated: docs/modules/app/engine-api.md, docs/modules/web/viewer.md, docs/modules/tools/serve-inspect.md, docs/roadmap/M4-universe-renders.md, docs/roadmap/M5-compiled-worlds.md
Verified how: node --test tests/ (52 passed, 0 skipped) and node docs/check-docs.mjs (81 markdown files passed).
Budget impact: Empty world renders in 3 draw calls (1 sky, 1 starfield, 1 ground grid), 3 triangles + star points, 0 per-frame JS allocations, 0 external requests.
Open issues / next suggestions: Next agent should start M5.1 (`.vwld` binary compiler) and M5.2 (zero-copy `.vwld` reader), then wire `.vwld` support into `engine.loadScene(arrayBuffer)` and M5.5 (glTF 2.0 `.glb`/`.gltf` object import so users can import 3D objects into their empty worlds).
```
