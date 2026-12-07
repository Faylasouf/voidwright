# Performance, Fast State, Asset-Stripped History, Profiler & Live 3D Gizmos

> Module: `editor` · Parent: [INDEX](INDEX.md) · Read this when: you work on zero-clone editor state, asset-stripped undo/redo history, O(1) live transform/material updates, the per-mesh triangle hotspot profiler, or interactive 3D viewport gizmo dragging

This document covers the performance-critical editor architecture and interactive 3D viewport gizmo pipeline introduced in **E3** ([E3-perf-scripts-gizmos-100.md](../../roadmap/E3-perf-scripts-gizmos-100.md)). Together, these modules eliminate multi-second browser freezes on large imported `.glb`/`.gltf` scenes (e.g., 50k–100k+ triangle models with embedded textures) and enable responsive 60 fps viewport manipulation while preserving Voidwright's zero-dependency, Node-testable layer order.

---

## Root Causes Eliminated (Why Large `.glb` Scenes Previously Froze)

Before E3, every inspector slider tick or transform edit on a scene with a large `.glb` mesh triggered four compounding O(N) / O(bytes) bottlenecks:

1. **Full-world `structuredClone` / `JSON.stringify` on every edit:** `engine/editor/history.js` and editor mutation helpers deep-cloned and recursively stringified `world.meshes` (hundreds of thousands of vertex/normal/UV/index floats) and `world.textures` (multi-megabyte base64 image payloads) on every single edit.
2. **Full GPU tear-down and re-upload on transform/material tweaks:** `web/editor/editor.js` routed every property change through `engine.loadScene(nextSpec)` -> `buildGpuResources()` -> `backend.releaseAllResources()`, destroying and re-uploading every WebGL2 VAO, VBO, EBO, texture, shader program, sky bake, starfield, and shadow FBO just to move an entity by `0.1` units or adjust lamp emission.
3. **Repeated full-mesh schema re-validation:** Re-running full geometry validation across unchanged mesh buffers during interactive drags stalled the main thread.
4. **Unwired interactive gizmo dragging:** `engine/gfx/gizmos.js` drew static 3-axis lines and `engine/editor/gizmo-drag.js` provided pure-math solvers ([history-prefabs.md](history-prefabs.md)), but there was no stateful viewport drag controller connecting pointer hit-testing, mode-specific handles, live O(1) transform previews, and atomic end-of-drag history commits.

---

## Zero-Clone Fast State (`engine/editor/fast-state.js`)

Provides structural-sharing world state updates so editing lightweight scene metadata never clones heavy binary asset payloads:

- **Shared Heavy Asset References:** Keeps immutable references to `world.meshes`, `world.textures`, and imported custom audio buffers intact while shallow-cloning only the mutated slice (`entities[i]`, `materials[j]`, `lights[k]`, or top-level settings).
- **Fast Patch Helpers:**
  - Entity transform patches (`position`, `rotation`, `scale`) produce a new world view in O(1) memory without touching `meshes` or `textures`.
  - Material patches (`color`, `roughness`, `kind`, `emissionStrength`, `textureId`) update only the target material record.
  - Structural edits (add/delete/reparent/import) still route through full world validation before committing.
- **Asset-Preserving Rehydration:** Supplies helpers to strip heavy binary buffers (`meshes`, `textures`, `audioClips`) into lightweight asset-ID manifests for serialization/autosave/history, and rehydrate snapshots cleanly against the live in-memory asset pool.

---

## Asset-Stripped Undo/Redo History (`engine/editor/history.js`)

Upgrades the bounded undo/redo stack (`maxEntries = 100`, [history-prefabs.md](history-prefabs.md)) so pushing, deduplicating, undoing, and redoing snapshots stay sub-millisecond even with large `.glb` models loaded:

- **Heavy Asset Stripping:** Before snapshotting or computing equality fingerprints, `history.js` strips heavy immutable binary payloads (`meshes`, `textures`, `audioClips` data blobs) and stores lightweight references/hashes alongside the mutable scene graph (`entities`, `materials`, `lights`, `sky`, `stars`, `scripts`, `cameras`, `shadows`).
- **Fast Deduplication:** Duplicate-state suppression compares only the stripped lightweight scene state instead of stringifying megabytes of geometry arrays.
- **Lossless Undo/Redo Rehydration:** Calling `undo()` or `redo()` reattaches the retained asset pool from the active world/asset registry so mesh geometry and textures remain intact without duplicating GPU or JS heap memory.
- **Transaction Coalescing for Drags:** Continuous viewport gizmo drags and inspector slider scrubs preview via O(1) live updates and push **one** atomic history entry on pointer-up / commit.

---

## O(1) Live Transform & Material Updates (`engine/app/engine.js`)

Extends the engine app API ([app/INDEX.md](../app/INDEX.md)) with surgical in-place update methods that bypass `loadScene()` and `buildGpuResources()` whenever geometry, textures, and entity count are unchanged:

- **Live Entity Transform Updates:** Directly writes `position`, `rotation`, and `scale` into the active `worldSpec` entity and the runtime `scene` SoA transform buffers (`engine/scene/scene.js`), marking transforms dirty so the next frame updates matrices in O(1) time with **zero** WebGL buffer reallocations and **zero** shader/texture rebuilds.
- **Live Material & Lamp Updates:** Directly updates material color, roughness, emissive flag, and `emissionStrength` in the engine's material uniform arrays (`materialEmissive`, `materialEmissionStrength`, `materialTextureIds`) and `worldSpec.materials`, reflecting lamp brightness and color changes at 60 fps without touching VAOs or shadow FBOs.
- **Fallback Discipline:** Structural changes (adding/removing entities, importing `.glb` meshes, uploading textures, changing star counts, or toggling shadow resolution) continue to use the full validated scene reload path so GPU state stays deterministic and leak-free.

---

## Per-Mesh Triangle Hotspot Profiler (`engine/editor/perf-profiler.js`)

Complements the high-level scene budget auditor (`engine/editor/scene-audit.js`, [diagnostics-materials.md](diagnostics-materials.md)) with granular per-mesh and per-entity triangle attribution so creators can immediately spot what is blowing their phone-first budget ([perf-budgets.md](../gfx/perf-budgets.md) — `<= 120,000` recommended visible tris, `300,000` hard cap):

- **Per-Mesh & Per-Entity Breakdown:** Computes exact triangle count, vertex count, instance/entity reference count, total scene triangle share (`%`), and estimated buffer memory for every custom mesh and primitive.
- **Sorted Hotspot Ranking:** Ranks meshes and entities descending by triangle impact so a single heavy imported `.glb` asset (e.g., `66,346 tris`) surfaces at the top of the diagnostics panel with severity badges (`ok`, `warn`, `critical`).
- **Actionable Optimization Hints:** Flags oversized meshes, unshared duplicate geometry, high-poly meshes lacking LOD or instancing, and excessive draw-call fan-out, giving concrete next steps directly in the Scene Audit / Profiler dock.

---

## Interactive 3D Viewport Gizmo Dragging (`engine/editor/gizmo-controller.js`, `engine/gfx/gizmos.js`)

Upgrades [gizmos.md](gizmos.md) and `engine/editor/gizmo-drag.js` into a full interactive 3D manipulation loop in the viewport:

- **Stateful Gizmo Controller (`engine/editor/gizmo-controller.js`):**
  - Pure-JS, Node-testable state machine managing gizmo lifecycle: `idle` -> `hover` -> `dragging` -> `commit` / `cancel` (`Escape` restores start transform).
  - Supports **Move (`W`)**, **Rotate (`E`)**, and **Scale (`R`)** modes in both **World** and **Local** transform spaces, plus optional grid/angle/scale snapping (`snapValue` / `gizmo-drag.js` solvers with `MIN_SCALE_FLOOR = 0.05`).
  - Projects pointer rays onto the active axis line or rotation plane, computes camera-distance-compensated deltas, supports multi-selection pivot transforms, and suppresses orbit-camera rotation while a gizmo handle is captured.
  - Emits O(1) live transform updates during `pointermove` and commits a single asset-stripped undo snapshot on `pointerup`.
- **Enhanced 3D Gizmo Renderer (`engine/gfx/gizmos.js`):**
  - Renders mode-aware constant-screen-size overlay handles (depth test disabled) for **Move** (RGB axis arrows), **Rotate** (RGB rotation rings/arcs), and **Scale** (RGB axis stems with cube end-caps).
  - Highlights the hovered or actively dragged axis (`x` / `y` / `z` / `uniform`) for immediate visual feedback while keeping touch-friendly hit thresholds (`>= 44 px` screen equivalent) and zero per-frame JS allocations.

---

## Invariants & Required Tests

- **Zero DOM/WebGL in `engine/editor/*`:** `fast-state.js`, `history.js`, `perf-profiler.js`, and `gizmo-controller.js` remain pure ES modules runnable directly in Node.
- **Zero GPU rebuild on live transform/material edits:** Live updates in `engine/app/engine.js` must never call `backend.releaseAllResources()` or re-upload mesh/texture buffers.
- **Validator & budget compliance:** Structural commits still pass [validation-limits.md](../world/validation-limits.md); gizmo rendering uses preallocated buffers and zero per-frame allocations ([perf-budgets.md](../gfx/perf-budgets.md)).
- **Tests:** Unit tests in `tests/editor/` and `tests/app/` cover zero-clone structural sharing, asset-stripped history push/undo/redo/rehydration, O(1) live transform and material updates, per-mesh triangle hotspot ranking, and gizmo controller hover/drag/snap/cancel/commit flows.
