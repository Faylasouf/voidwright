# Enterprise UX workspace, selection, outliner, batch ops and layout

> Module: `editor` · Parent: [INDEX](INDEX.md) · Read this when: you work on the 4-zone IDE layout, multi-selection, hierarchical outliner, batch transform ops, clipboard, or persisted layout state

## Architecture boundary

All stateful workspace models live in pure ES modules under `engine/editor/*` with zero DOM or WebGL dependencies so they run and test directly in Node. The browser shell (`web/editor/index.html`, `web/editor/editor.js`) renders plain DOM and CSS against those modules without third-party UI libraries. Every scene mutation flows through the world validator ([validation-limits.md](../world/validation-limits.md)) and records undo snapshots in `engine/editor/history.js` ([history-prefabs.md](history-prefabs.md)).

## 4-zone IDE layout

The editor shell arranges tools into four resizable desktop-first zones around the live WebGL2 canvas:

- **Top bar:** Project/scene switcher, transform tool buttons (`Q/W/E/R`), coordinate-space & snap toggles, play/test preview, and quick access to the Command Palette (`Ctrl+K`).
- **Left zone (Hierarchy):** Searchable hierarchical Scene Outliner with visibility/lock toggles, drag/action reparenting, and entity creation controls.
- **Center zone (Viewport):** Live WebGL2 canvas with CPU ray-sphere picking ([shell-inspector.md](shell-inspector.md)), 3-axis transform gizmos ([gizmos.md](gizmos.md)), camera bookmark bar, and viewport overlay toggles.
- **Right zone (Inspector):** Contextual tabs for Entity Inspector (single or multi-selection), Material Library, and World Settings.
- **Bottom dock (Collapsible):** Tabbed drawer hosting the Asset Browser, Structured Console, and Live Scene Budget Auditor ([diagnostics-materials.md](diagnostics-materials.md)).

## Multi-selection (`engine/editor/selection.js`)

- Maintains an ordered selection set of entity IDs plus a **primary** (most recently focused) entity ID used as the inspector reference and gizmo anchor.
- Supports single select (`select`), additive toggle (`toggle`), range selection in outliner order (`selectRange`), marquee/batch replacement (`setSelection`), `selectAll`, `invertSelection`, and `clear`.
- Prunes stale IDs automatically when entities are deleted or scenes reload, and notifies subscribers on state changes without per-frame allocations.

## Hierarchical scene outliner & reparenting (`engine/editor/outliner.js`)

- Builds a deterministic tree view from the flat `world.entities` array using each entity's `parent` reference, sorting roots and children stably.
- Supports text search, entity/primitive type filtering, expand/collapse node state, and non-destructive visibility/lock flags for editing ergonomics.
- **Reparenting rules:** Validates every parent change before applying—rejects self-parenting, cycles, missing parent IDs, and chains exceeding the v1 depth cap of **16** ([validation-limits.md](../world/validation-limits.md)).

## Batch transform operations (`engine/editor/batch-ops.js`)

- Applies move, rotate, and scale deltas across all selected entities in one operation, supporting both **shared centroid pivot** and **individual origin** modes.
- Includes grid snapping, axis alignment (min/center/max), even distribution along X/Y/Z, and transform reset, reusing the pure-math minimum scale floor (`0.05`) from `engine/editor/gizmo-drag.js`.
- Commits the entire batch as a single undoable transaction in `engine/editor/history.js` so `Ctrl+Z` reverts all affected entities atomically.

## Clipboard (`engine/editor/clipboard.js`)

- Pure-JS in-memory copy/cut/paste/duplicate buffer for single entities or multi-entity subtrees.
- Deep-clones entity data (transform, mesh/material refs, behaviours, tags) and remaps all copied `id`s deterministically to fresh unique identifiers while preserving internal parent-child links inside the copied subtree.
- Applies an optional configurable position offset on paste/duplicate to prevent exact z-fighting overlap and validates the resulting entities before insertion.

## Persisted layout store (`engine/editor/layout.js`)

- Persists workspace geometry (left/right pane widths, bottom dock height, collapsed flags, active inspector/dock tabs) to `localStorage` under a versioned schema key.
- Clamps restored pixel/percentage dimensions to safe viewport minimums so resizing the browser window never hides the WebGL2 canvas.
- Quota-safe: catches storage exceptions gracefully (matching `engine/editor/autosave.js`) and exposes `resetLayout()` to restore factory defaults.

## Required tests

Unit tests in `tests/editor/` cover multi-selection transitions and pruning, outliner tree building and cycle/depth-16 reparenting rejection, batch transform math and atomic undo integration, clipboard subtree ID remapping, and layout clamping/fallback when storage is unavailable.
