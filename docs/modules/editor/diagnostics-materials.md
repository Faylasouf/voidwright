# Viewport state, camera bookmarks, materials, world settings, console, audit and assets

> Module: `editor` · Parent: [INDEX](INDEX.md) · Read this when: you work on viewport overlays, camera bookmarks, material CRUD, world settings, the structured console, the live scene budget auditor, or the asset browser

## Viewport state (`engine/editor/viewport-state.js`)

- Central pure-JS store for non-destructive viewport display and interaction settings:
  - Active gizmo tool (`select`, `move`, `rotate`, `scale`) and transform space (`world` vs. `local`).
  - Snap toggles and increments (position grid step, rotation angle step, scale step).
  - Visual overlays: ground grid, wireframe, selection outlines, bounding-sphere/collider helpers, and performance HUD.
  - Preview quality tier override (matching engine quality tiers in [perf-budgets.md](../gfx/perf-budgets.md)).
- Emits lightweight change events so `web/editor/editor.js` syncs toolbar buttons and renderer flags without allocating per frame.

## Camera presets & bookmarks (`engine/editor/camera-bookmarks.js`)

- **Standard views:** One-click Perspective/Home, Top, Front, and Right/Side framing presets computed cleanly from the active target or origin.
- **Focus framing (`F`):** Computes the combined bounding sphere of the current multi-selection (from `engine/editor/selection.js`) and places the editor camera at a comfortable viewing distance.
- **Numbered bookmarks (`1`–`9`):** Stores up to 9 named camera snapshots (`position`, `target` or `yaw`/`pitch`, `fov`). Pressing `1`–`9` recalls the corresponding slot; saving overwrites or clears a slot and serializes cleanly with workspace/project state.

## Material library CRUD (`engine/editor/materials.js`)

- Full create, read, update, duplicate, assign, and safe-delete operations on `world.materials`:
  - Validates unique material IDs, `#rrggbb` hex colors, and clamped scalar properties (roughness, metalness, emissive intensity) per [validation-limits.md](../world/validation-limits.md).
  - **Assign:** Applies a material ID to all entities in the current selection in one undoable transaction.
  - **Safe delete:** Scans `world.entities` for active references before deletion; blocks or requires explicit reassignment so no entity ever holds a dangling material reference.

## World settings (`engine/editor/world-settings.js`)

- Structured editor controller for top-level `world` fields: world name/metadata, sky/nebula colors, starfield seed and count, global ambient/directional lights, and scene physics defaults.
- Enforces hard v1 caps (`stars <= 20,000`, `lights <= 8`, string length `<= 128`, finite numbers only) and surfaces inline validation errors before committing changes to history.

## Structured console (`engine/editor/console.js`)

- Bounded ring-buffer logger tailored for editor operations, validation errors, script/runtime warnings, and budget audit alerts.
- Each entry records `{ id, level, source, message, timestamp, count }` with levels `info`, `warn`, `error`, and `audit`.
- Supports consecutive duplicate collapsing (incrementing `count`), filtering by level/source/substring, unread error counter for the bottom-dock badge, and clear/export-to-text helpers.

## Live scene budget auditor (`engine/editor/scene-audit.js`)

- Pure-JS static + runtime-estimate analyzer that evaluates the active world against [validation-limits.md](../world/validation-limits.md) and phone-first budgets in [perf-budgets.md](../gfx/perf-budgets.md):

| Metric | Recommended (`pass`) | Hard limit (`fail`) |
|---|---|---|
| Entities | `<= 500` | `4,096` |
| Meshes | `<= 32` | `256` |
| Visible triangles | `<= 120,000` | `300,000` |
| Estimated draw calls | `<= 60` | `100` |
| Stars | `<= 6,000` | `20,000` |
| Lights | `<= 4` | `8` |
| Parent hierarchy depth | `<= 16` | `16` |

- Also flags hygiene warnings (unused/orphaned materials or meshes, missing references, zero/negative scales) and returns a deterministic summary (`status: 'pass' | 'warn' | 'fail'`, per-metric utilization, and actionable fix hints).

## Asset browser (`engine/editor/asset-browser.js`)

- Unified read/filter catalog over everything spawnable or reusable in the current project:
  - Built-in prefabs (`engine/editor/prefabs.js` — `player-ship`, `energy-crystal`, `asteroid`, `beacon-light`, `platform`).
  - Imported glTF meshes ([import-objects.md](import-objects.md)) with vertex/triangle counts and reference counts.
  - Project materials (`world.materials`) and multi-scene entries (`engine/editor/project.js`).
- Supports category filtering, search queries, usage inspection, and click/context-menu spawning into the active scene.

## Required tests

Unit tests in `tests/editor/` cover viewport state transitions, camera bookmark save/recall/focus math, material CRUD and in-use delete protection, world settings limit validation, console ring-buffer capping/collapsing, scene budget auditor `pass`/`warn`/`fail` thresholds, and asset browser catalog filtering.
