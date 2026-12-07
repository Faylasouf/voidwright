# E3: Performance, Live Gizmos, Entity Scripts, Custom Audio & Cameras (100 Prompts)

> Section: `roadmap` · Parent: [INDEX](INDEX.md) · Read this when: reviewing the 100-prompt E3 milestone, auditing the performance root causes fixed, checking the 5-workstream module map, or onboarding the next AI agent to start F1–F6

**Goal:** Resolve the multi-second browser freezes observed on large imported `.glb` scenes in Voidwright Studio v2.0, wire full interactive 3D viewport gizmo dragging, and deliver Unity-style gameplay authoring—Entity Scripts & Script Studio, Empty GameObjects, Attachable Player Cameras, and Custom `.mp3`/`.wav`/`.ogg` Audio Import—bringing the cumulative Pro Studio build to **100 prompts** while preserving zero runtime dependencies, strict layer ordering, and phone-first budgets.

---

## Milestone Checklist (Prompts 51–100, Workstreams 1–5)

- [x] **Workstream 1 (Prompts 51–60) — Zero-Clone Fast State, Asset-Stripped History & O(1) Live Engine Updates** ([performance-and-gizmos.md](../modules/editor/performance-and-gizmos.md)):
  - Added structural-sharing fast state helpers (`engine/editor/fast-state.js`) that keep heavy `meshes`, `textures`, and audio payloads immutable by reference during transform/material edits.
  - Upgraded `engine/editor/history.js` to strip heavy binary assets before snapshotting/deduplicating and rehydrate cleanly on `undo()`/`redo()`.
  - Added O(1) in-place transform and material update APIs in `engine/app/engine.js` to eliminate full `buildGpuResources()` / `releaseAllResources()` GPU rebuilds on interactive edits.
- [x] **Workstream 2 (Prompts 61–70) — Per-Mesh Triangle Hotspot Profiler & Interactive 3D Viewport Gizmos** ([performance-and-gizmos.md](../modules/editor/performance-and-gizmos.md)):
  - Added per-mesh/per-entity triangle hotspot profiler (`engine/editor/perf-profiler.js`) with sorted budget impact rankings and optimization hints.
  - Built stateful 3D viewport gizmo drag controller (`engine/editor/gizmo-controller.js`) supporting Move/Rotate/Scale, World/Local space, snapping, Escape-cancel, and atomic pointer-up history commits.
  - Upgraded `engine/gfx/gizmos.js` with mode-specific 3D handles (move arrows, rotate rings, scale cubes) and active/hover axis highlighting.
- [x] **Workstream 3 (Prompts 71–80) — Unity-Style Entity Scripts & Script Studio** ([scripts-cameras-audio.md](../modules/editor/scripts-cameras-audio.md)):
  - Added `engine/editor/script-components.js` for attaching/detaching script components, built-in gameplay templates, typed inspector parameters, static validation, and non-destructive Play-in-Editor execution.
- [x] **Workstream 4 (Prompts 81–90) — Empty GameObjects, Attachable Player Cameras & Custom Audio Import** ([scripts-cameras-audio.md](../modules/editor/scripts-cameras-audio.md)):
  - Added `engine/editor/scene-objects.js` for zero-draw-call Empty GameObjects and attachable player/scene cameras with single-main-camera enforcement and Play-mode camera handoff.
  - Extended `engine/editor/audio-studio.js` with custom `.mp3`/`.wav`/`.ogg` audio import, lazy Web Audio decoding, 4-bus mixer routing, spatial emitter binding, and safe delete.
  - Wired all E3 workflows into `web/editor/*` plain-DOM/CSS panels.
- [x] **Workstream 5 (Prompts 81–100) — Performance, Scripts, Gizmos & Objects Documentation + 100-Prompt Handoff**:
  - Created [performance-and-gizmos.md](../modules/editor/performance-and-gizmos.md), [scripts-cameras-audio.md](../modules/editor/scripts-cameras-audio.md), and this 100-prompt handoff (`E3-perf-scripts-gizmos-100.md`).
  - Updated `docs/modules/editor/INDEX.md`, `docs/roadmap/INDEX.md`, `docs/roadmap/PHASES.md`, and `docs/roadmap/MASTER-ROADMAP.md`, and verified zero broken links via `node docs/check-docs.mjs`.

---

## Root Causes Fixed

| Symptom Observed | Root Cause | E3 Fix |
|---|---|---|
| Multi-second browser freeze on every transform/material edit with large `.glb` models (~66k+ tris + embedded textures) | `history.js` and editor mutations deep-cloned (`structuredClone`) and recursively `JSON.stringify`-serialized full `meshes` and `textures` arrays on every tick | `engine/editor/fast-state.js` structural sharing + asset-stripped snapshots/deduplication in `engine/editor/history.js` |
| Viewport stutter & GPU stall when dragging sliders or moving entities | Every edit called `engine.loadScene()` -> `buildGpuResources()` -> `backend.releaseAllResources()`, destroying and re-uploading all VAOs, VBOs, textures, sky, and shadow FBOs | O(1) in-place transform and material update methods in `engine/app/engine.js` bypassing full scene/GPU teardown |
| Hard to diagnose which imported mesh blew the 120k/300k triangle budget | `scene-audit.js` reported aggregate scene totals without per-mesh/per-entity attribution | `engine/editor/perf-profiler.js` ranked per-mesh triangle hotspot breakdown & optimization hints |
| Gizmo handles rendered in viewport could not be dragged interactively across Move/Rotate/Scale | `engine/gfx/gizmos.js` drew static lines with no stateful viewport drag controller or mode-specific handles | `engine/editor/gizmo-controller.js` + upgraded `engine/gfx/gizmos.js` with hover/active highlight, snapping, and O(1) live drag |
| No Unity-style script components, empty pivot objects, attachable player cameras, or custom audio files | Editor previously supported only built-in behaviours, primitive/mesh entities, orbit camera, and procedural Web Audio presets | `engine/editor/script-components.js`, `engine/editor/scene-objects.js`, and custom `.mp3`/`.wav`/`.ogg` import in `engine/editor/audio-studio.js` |

---

## Exact Module Map (E3 Additions & Upgrades)

| File | Layer | Responsibility | Documentation |
|---|---|---|---|
| `engine/editor/fast-state.js` | `editor` | Zero-clone structural-sharing state patches and heavy-asset strip/rehydrate helpers | [performance-and-gizmos.md](../modules/editor/performance-and-gizmos.md) |
| `engine/editor/history.js` | `editor` | Asset-stripped bounded undo/redo stack with fast deduplication and lossless rehydration | [performance-and-gizmos.md](../modules/editor/performance-and-gizmos.md) |
| `engine/app/engine.js` | `app` | O(1) live entity transform and material/emission updates without GPU resource teardown | [performance-and-gizmos.md](../modules/editor/performance-and-gizmos.md) |
| `engine/editor/perf-profiler.js` | `editor` | Per-mesh and per-entity triangle hotspot profiler and budget optimization hints | [performance-and-gizmos.md](../modules/editor/performance-and-gizmos.md) |
| `engine/editor/gizmo-controller.js` | `editor` | Stateful 3D viewport gizmo hover/drag/snap/cancel/commit controller | [performance-and-gizmos.md](../modules/editor/performance-and-gizmos.md) |
| `engine/gfx/gizmos.js` | `gfx` | Mode-aware Move/Rotate/Scale 3D overlay handles with active/hover axis highlight | [performance-and-gizmos.md](../modules/editor/performance-and-gizmos.md) |
| `engine/editor/script-components.js` | `editor` | Unity-style entity script components, starter templates, typed params & Script Studio controller | [scripts-cameras-audio.md](../modules/editor/scripts-cameras-audio.md) |
| `engine/editor/scene-objects.js` | `editor` | Empty GameObjects and attachable player/scene cameras with single-main-camera switching | [scripts-cameras-audio.md](../modules/editor/scripts-cameras-audio.md) |
| `engine/editor/audio-studio.js` | `editor` | Custom `.mp3`/`.wav`/`.ogg` audio import, lazy Web Audio decode, 4-bus mixer & spatial emitters | [scripts-cameras-audio.md](../modules/editor/scripts-cameras-audio.md) |

---

## Verification Commands & Clean Resume Guidance for Future AI Agents

Before starting any future phase (**F1–F6** in [MASTER-ROADMAP.md](MASTER-ROADMAP.md)), run these verification gates from the repo root:

1. **Documentation integrity:**
   - `node docs/check-docs.mjs` — must pass with zero broken links and zero unlisted docs.
2. **Full automated unit test suite:**
   - `node --test tests/` — confirm all tests across `core`, `math`, `world`, `scene`, `physics`, `audio`, `gfx`, `scripting`, `app`, `export`, and `editor` pass after Workstreams 1–4 are merged.
3. **Desktop `/editor` interactive smoke check (including large `.glb` regression test):**
   - Import a heavy `.glb` model (`50k+` triangles with embedded texture), drag it interactively with Move (`W`), Rotate (`E`), and Scale (`R`) viewport gizmos, and scrub a material lamp slider — confirm smooth 60 fps updates with zero multi-second stalls and instant `Ctrl+Z`/`Ctrl+Y` undo/redo.
   - Open the Scene Audit / Profiler dock and confirm the per-mesh triangle hotspot ranking lists the imported mesh accurately.
   - Create an Empty GameObject, attach a Player Camera (`isMain: true`) and a Script component, import a custom `.mp3`/`.wav`/`.ogg` clip in Audio Studio, press **Play** to verify live camera/script/audio execution, and press **Stop** to confirm exact pre-play restoration.
4. **Pick the next milestone cleanly:**
   - Consult [MASTER-ROADMAP.md](MASTER-ROADMAP.md) for the remaining future backlog (**F1–F6**: Animation & Rigging, Full PBR & Environment, Level Design & Terrain, Visual Scripting & Code Editor, Advanced Physics & Navigation, Profiling & QA) and follow the 3-step navigation protocol in [MASTER.md](../../MASTER.md).
   - Keep pending owner physical-device checks (M1.2 WebGL context loss and M6.3 3-phone performance matrix) tracked separately.

---

```
Done by: Gemini (Workstream 5 — Performance, Scripts, Gizmos & Objects Documentation + 100-Prompt Handoff Agent)   Date: 2026-12-07
What changed: Completed Workstream 5 (Prompts 81-100) documentation and 100-prompt E3 milestone handoff covering all 5 workstreams. Created editor/performance-and-gizmos.md, editor/scripts-cameras-audio.md, and roadmap/E3-perf-scripts-gizmos-100.md; updated editor/INDEX.md, roadmap/INDEX.md, roadmap/PHASES.md, and roadmap/MASTER-ROADMAP.md.
Files touched: docs/modules/editor/performance-and-gizmos.md, docs/modules/editor/scripts-cameras-audio.md, docs/roadmap/E3-perf-scripts-gizmos-100.md, docs/modules/editor/INDEX.md, docs/roadmap/INDEX.md, docs/roadmap/PHASES.md, docs/roadmap/MASTER-ROADMAP.md
Docs updated: docs/modules/editor/performance-and-gizmos.md, docs/modules/editor/scripts-cameras-audio.md, docs/roadmap/E3-perf-scripts-gizmos-100.md, docs/modules/editor/INDEX.md, docs/roadmap/INDEX.md, docs/roadmap/PHASES.md, docs/roadmap/MASTER-ROADMAP.md
Verified how: Ran `node docs/check-docs.mjs` from repo root — passed with zero broken links and zero unlisted docs.
Budget impact: Documentation-only workstream (0 runtime JS bytes, 0 draw calls, 0 runtime allocations); documents E3 O(1) live transform/material updates, asset-stripped history, zero-clone fast state, and per-mesh triangle hotspot profiling aligned with perf-budgets.md.
Open issues / next suggestions: After merging Workstreams 1-4, run `node --test tests/` and execute the large-.glb interactive desktop `/editor` smoke test; complete pending owner physical-device checks (M1.2, M6.3); then begin F1 (Animation & Rigging) or the owner's preferred item from F1-F6 in MASTER-ROADMAP.md.
```
