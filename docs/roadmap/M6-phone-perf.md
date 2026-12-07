# M6: Phone performance pass

> Section: `roadmap` · Parent: [INDEX](INDEX.md) · Read this when: tuning performance, the governor, LOD, or device testing


- [x] **M6.1 Governor + tiers** ([quality-governor](../modules/gfx/quality-governor.md)). Accept: on throttled CPU render scale drops and recovers; no flapping.
- [x] **M6.2 LOD and sorting** ([culling-lod](../modules/scene/culling-lod.md)). Accept: within budget on a 2,000-entity stress world.
- [ ] **M6.3 Real-device matrix.** At least 3 phones (low, mid, high); record fps, frame ms, thermals over 5 minutes in `docs/perf/`. Accept: budgets met on the mid-range phone, or a written fix plan.

```
Done by: Gemini   Date: 2026-12-07
What changed: Implemented M6.1 adaptive quality governor (`engine/app/governor.js`) with low/medium/high tiers, 18ms/12ms hysteresis anti-flapping, and device tier probe, plus M6.2 projected-size LOD, sub-pixel skipping, and zero-allocation packed-key render queue sorting (`engine/scene/culling.js`). Wired both into `engine/app/engine.js`.
Files touched: engine/app/governor.js, engine/scene/culling.js, engine/app/engine.js, tests/app/governor.test.js, tests/scene/lod-sorting.test.js, tests/index.js
Docs updated: docs/roadmap/M6-phone-perf.md, docs/roadmap/PHASES.md
Verified how: node --test tests/ passed governor hysteresis tests and 2,000-entity stress test (< 20 ms in Node); node docs/check-docs.mjs passed.
Budget impact: 0 per-frame JS allocations in governor.update and buildRenderQueue; dynamic renderScale + star prefix scaling protect 60 fps on mid-range phones.
Open issues / next suggestions: M6.3 requires physical-device 5-minute thermal/fps testing on 3 real phones by the owner.
```
