# M0: Skeleton and math

> Section: `roadmap` · Parent: [INDEX](INDEX.md) · Read this when: starting the project or the math/core layers


- [x] **M0.1 Repo skeleton.** Folders per [MASTER](../../MASTER.md) tree, `package.json` with `"type":"module"` and **no dependencies**, `tools/serve.js` static server.
  Accept: `node tools/serve.js` serves `web/index.html` (blank page); `node --test tests/` runs.
- [x] **M0.2 Core utils.** `prng.js`, `assert.js`, `timing.js` ([core](../modules/core/INDEX.md)).
  Accept: PRNG gives identical sequences for a fixed seed (hard-coded expected values); no `Math.random` in `engine/`.
- [x] **M0.3 Math.** vec3, mat4, quat, aabb, frustum ([math](../modules/math/INDEX.md)), allocation-free.
  Accept: tests for every function including edge cases; no function allocates.

```
Done by: GitHub Copilot   Date: 2026-12-07
What changed: Added the M0.1 repository layout, built-in-only static server, blank dark page, and one trivial Node test.
Files touched: package.json, tools/serve.js, web/index.html, tests/index.js, engine/{core,math,world,scene,gfx,input,app}/.gitkeep, worlds/.gitkeep
Docs updated: docs/modules/tools/serve-inspect.md, docs/modules/web/self-hosting.md, docs/roadmap/M0-skeleton-math.md
Verified how: node --test tests/ and npm test pass; node tools/serve.js served the page at http://127.0.0.1:8080; browser confirmed the title, #05020f background, empty body, and no subresource requests.
Budget impact: 0 draw calls, 0 triangles, 0 frame work, and 0 external requests.
Open issues / next suggestions: none
```

```
Done by: GitHub Copilot   Date: 2026-12-07
What changed: Implemented the documented vec3, quaternion, mat4, AABB, and frustum APIs with output-first signatures and alias-safe scalar operations. Recorded the Euler order and other previously unspecified conventions in the math docs.
Files touched: engine/math/vec3.js, engine/math/quat.js, engine/math/mat4.js, engine/math/aabb.js, engine/math/frustum.js, tests/index.js, tests/math/vec3.test.js, tests/math/quat.test.js, tests/math/mat4.test.js, tests/math/aabb-frustum.test.js, tests/math/no-math-random.test.js
Docs updated: docs/modules/math/vec-quat.md, docs/modules/math/mat4.md, docs/modules/math/aabb-frustum.md, docs/roadmap/M0-skeleton-math.md
Verified how: node --test tests/ (27 passed); node docs/check-docs.mjs (passed after final updates); Math.random scan passed; allocation-pattern audit found no matches in engine/math.
Budget impact: Math functions allocate no per-call storage; no rendering costs introduced.
Open issues / next suggestions: none
```

```
Done by: GitHub Copilot   Date: 2026-12-07
What changed: Added splitmix32-seeded xoshiro128**, boundary assertions, monotonic timing, and a preallocated moving average with focused core tests.
Files touched: engine/core/prng.js, engine/core/assert.js, engine/core/timing.js, tests/index.js, tests/core/prng.test.js, tests/core/assert.test.js, tests/core/timing.test.js, tests/core/no-math-random.test.js
Docs updated: docs/modules/core/prng.md, docs/modules/core/assert-timing.md, docs/roadmap/M0-skeleton-math.md
Verified how: node --test tests/ (13 passed); node docs/check-docs.mjs (passed after final updates); source scan confirms no Math.random in engine/.
Budget impact: RingAverage.add uses preallocated storage (8 bytes per capacity slot) and allocates no per-sample storage; no rendering costs introduced.
Open issues / next suggestions: none
```
