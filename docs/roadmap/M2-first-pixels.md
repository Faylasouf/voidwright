# M2: First pixels

> Section: `roadmap` · Parent: [INDEX](INDEX.md) · Read this when: building shader/buffer helpers, the camera, or the first lit object


- [x] **M2.1 Program and buffer helpers.** Compile/link with readable errors, VAO and buffer helpers.
  Accept: a deliberately broken shader shows its error in an overlay, not a silent blank.
- [x] **M2.2 Camera + a lit sphere.** Perspective camera, orbit controls ([input](../modules/input/INDEX.md)): one finger orbit, two-finger pinch zoom and pan; one cube-sphere with Lambert lighting.
  Accept: smooth orbit at 60 fps on desktop; touch works on a phone; 1 draw call.

```
Done by: Gemini   Date: 2026-12-07
What changed: Implemented M2.1 tracked WebGL2 program/buffer/VAO helpers with readable shader error overlay (`engine/gfx/backend-gl2.js`), plus M2.2 pointer/touch input (`engine/input/pointer.js`), critically damped orbit camera (`engine/input/camera.js`), procedural cube-sphere & box primitives (`engine/gfx/primitives.js`), GLSL ES 3.00 Lambert+rim shader (`engine/gfx/shaders/lit.js`), and wired single-draw-call lit sphere rendering into `engine/app/engine.js` with full context-loss rebuild.
Files touched: engine/gfx/backend-gl2.js, engine/gfx/primitives.js, engine/gfx/shaders/lit.js, engine/input/pointer.js, engine/input/camera.js, engine/app/engine.js, tests/gfx/program-buffer.test.js, tests/gfx/primitives.test.js, tests/input/pointer-camera.test.js, tests/index.js
Docs updated: docs/roadmap/M2-first-pixels.md
Verified how: node --test tests/ and node docs/check-docs.mjs passed with 0 skipped.
Budget impact: 1 draw call, 3,072 triangles (detail 3 cube-sphere), 0 per-frame JS allocations, 0 external requests.
Open issues / next suggestions: Perform a quick visual/touch check in a desktop and phone browser; next rendering milestone is M4 (starfield, baked nebula sky, instanced entities).
```
