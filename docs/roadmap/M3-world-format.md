# M3: World format v1 (data layer)

> Section: `roadmap` · Parent: [INDEX](INDEX.md) · Read this when: building validation, the home world source, or the runtime scene


- [x] **M3.1 Schema + validator** ([world](../modules/world/INDEX.md)). Accept: every bad-case test in [validation-limits](../modules/world/validation-limits.md) passes.
- [x] **M3.2 Home world source.** `worlds/home-nebula.world.json`: sun, 3 planets, ringed giant, 4 shards, purple sky, 6,000 stars. Accept: validates cleanly; matches the UX reference prototype.
- [x] **M3.3 Scene build** ([scene](../modules/scene/INDEX.md)). Validated world to runtime SoA scene; behaviours `spin`, `orbit`, `bob` allocation-free. Accept: stepping N times in Node gives deterministic transforms (hard-coded expected values).

```
Done by: Gemini   Date: 2026-12-07
What changed: Implemented M3.1 pure-data world validator (`engine/world/validate.js`), M3.2 bundled starter world (`worlds/home-nebula.world.json`), and M3.3 fixed-capacity SoA runtime scene (`engine/scene/scene.js`), allocation-free declarative behaviours (`engine/scene/behaviours.js`), and frustum culling (`engine/scene/culling.js`).
Files touched: engine/world/validate.js, worlds/home-nebula.world.json, engine/scene/scene.js, engine/scene/behaviours.js, engine/scene/culling.js, tests/world/validate.test.js, tests/scene/scene-behaviours.test.js, tests/index.js
Docs updated: docs/roadmap/M3-world-format.md
Verified how: node --test tests/ and node docs/check-docs.mjs passed with 0 skipped; verified deterministic 60-step spin/orbit/bob outputs, parent-before-child ordering, 1e7-unit 64-bit camera-relative precision, and all hostile-file validator limits.
Budget impact: 0 per-frame JS allocations in stepScene/stepBehaviours/cullScene; home-nebula starter world has 10 entities, 1 point light, 6,000 stars, and 0 validation warnings.
Open issues / next suggestions: Next milestone is M4 (starfield, baked nebula cubemap sky, instanced entity renderer).
```
