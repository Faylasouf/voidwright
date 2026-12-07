# M1: Window onto the GPU

> Section: `roadmap` · Parent: [INDEX](INDEX.md) · Read this when: building the first WebGL2 context and loop


- [x] **M1.1 WebGL2 init + loop.** Context, DPR-capped resize, fixed-step loop, clear to sky base colour ([app](../modules/app/INDEX.md), [gfx](../modules/gfx/INDEX.md)).
  Accept: purple-black canvas fills desktop and phone; resize/rotate works; plain message if WebGL2 missing.
- M1.1 owner verification: **Complete.** Desktop and phone passed, including resize/rotation and the unsupported-WebGL2 message.
- [ ] **M1.2 Context loss.** Lost/restored handling plus a `forceContextLoss()` debug call.
  Accept: after forced loss and restore, it renders again with no reload.
- [x] **M1.3 Debug HUD.** fps, frame ms, draw calls, triangles, render scale, tier; tiny DOM overlay.
  Accept: toggles with a key and a 3-finger tap; no per-frame allocation.

```
Done by: GitHub Copilot   Date: 2026-12-07
What changed: Added the WebGL2 clear backend, fixed-step and visibility-aware browser loop, DPR-capped canvas resize, and self-hosted M1.1 viewer.
Files touched: engine/gfx/backend-gl2.js, engine/app/stepper.js, engine/app/loop.js, engine/app/engine.js, web/index.html, web/viewer.js, tools/serve.js, tests/app/stepper.test.js, tests/index.js
Docs updated: docs/modules/gfx/backend-context.md, docs/modules/app/loop.md, docs/modules/app/engine-api.md, docs/modules/web/viewer.md, docs/modules/web/self-hosting.md, docs/modules/tools/serve-inspect.md, docs/roadmap/M1-gpu-window.md
Verified how: node --test tests/ (30 passed); node docs/check-docs.mjs; HTTP checks returned 200 for the viewer and engine modules, 404 for repository docs, and 403 for an encoded traversal; local browser harness reported WebGL2, expected clear colour, viewport-sized drawing buffer, and same-origin module resources. Owner later verified desktop and phone, including full-screen clear, resize/rotation and unsupported-WebGL2 message.
Budget impact: clear-only frame, zero draw calls and triangles; DPR capped at 2; fixed-step work capped at 5 updates per frame; no per-frame object creation in the stepper or render/update callbacks.
Open issues / next suggestions: None.
```

```
Done by: GitHub Copilot   Date: 2026-12-07
What changed: Added WebGL context-loss/restoration lifecycle handling and a guarded forceContextLoss debug helper through the engine API.
Files touched: engine/gfx/backend-gl2.js, engine/app/engine.js, tests/index.js, tests/gfx/backend-context.test.js, docs/modules/gfx/backend-context.md, docs/modules/app/engine-api.md, docs/roadmap/M1-gpu-window.md
Docs updated: docs/modules/gfx/backend-context.md, docs/modules/app/engine-api.md, docs/roadmap/M1-gpu-window.md
Verified how: node --test tests/ passed 34 tests with 0 skipped; focused mocks covered lost/restored state, clear colour, viewport and missing lose-context extension.
Budget impact: clear-only frame, zero draw calls and triangles; context lifecycle adds no per-frame allocation or frame work while one GPU clear remains per rendered frame.
Open issues / next suggestions: Manual forced-loss and restore verification remains pending owner confirmation before ticking M1.2.
```

```
Done by: Gemini   Date: 2026-12-07
What changed: Implemented M1.3 Debug HUD (`engine/app/debug-hud.js`) with rolling avg/max frame ms, fps, draw calls, triangles, render scale, and tier; toggles with H key and 3-finger tap; throttled to 4 Hz with zero per-frame allocations.
Files touched: engine/app/debug-hud.js, engine/app/engine.js, web/index.html, tests/app/debug-hud.test.js, tests/index.js
Docs updated: docs/modules/app/debug-hud.md, docs/modules/app/engine-api.md, docs/roadmap/M1-gpu-window.md
Verified how: node --test tests/ and node docs/check-docs.mjs passed with 0 skipped.
Budget impact: 0 per-frame JS allocations (preallocated Float64Array window + RingAverage); DOM updates capped at 4 Hz only when visible.
Open issues / next suggestions: Verify 3-finger tap toggle on a physical phone browser alongside M1.2 manual check.
```
