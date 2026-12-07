# Module: editor

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** The browser project editor for building and testing scenes with the engine.

**Owns (code):** `engine/editor/*`, `web/editor/*`

**Depends on:** runtime and public app APIs, plus `engine/world` for load/save/validate

**Must never:** duplicate engine logic; bypass the validator; use third-party UI libraries

**Milestones touching this module:** M7, E1, E2, E3, E4, E4.1

## Child docs (read only what your task needs)

| Doc | Read when |
|---|---|
| [shell-inspector.md](shell-inspector.md) | you build panels, selection or picking |
| [gizmos.md](gizmos.md) | you build move/rotate/scale handles |
| [save-load.md](save-load.md) | you read or write project and scene files |
| [import-objects.md](import-objects.md) | you import glTF objects |
| [history-prefabs.md](history-prefabs.md) | you work on undo/redo, entity prefabs, interactive gizmo math, multi-scene projects, or autosave |
| [ux-workspace.md](ux-workspace.md) | you work on the 4-zone IDE layout, multi-selection, hierarchical outliner, batch transform ops, clipboard, or persisted layout state |
| [commands-shortcuts.md](commands-shortcuts.md) | you work on keyboard shortcuts, the fuzzy command palette, right-click context menus, or environment/rig presets |
| [diagnostics-materials.md](diagnostics-materials.md) | you work on viewport state, camera bookmarks, material CRUD, world settings, the structured console, the live scene budget auditor, or the asset browser |
| [prefabs-audio-studio.md](prefabs-audio-studio.md) | you work on user prefabs, modular components, array spawners, Play-in-Editor restore, Audio Studio, lighting controls, texture library, or auto-grouped glTF imports |
| [performance-and-gizmos.md](performance-and-gizmos.md) | you work on zero-clone fast state, asset-stripped history, O(1) live transform/material updates, the per-mesh triangle hotspot profiler, or interactive 3D viewport gizmo dragging |
| [scripts-cameras-audio.md](scripts-cameras-audio.md) | you work on Unity-style entity script components & Script Studio, Empty GameObjects, attachable player cameras, or custom `.mp3`/`.wav`/`.ogg` audio import |
| [asset-folders-and-menus.md](asset-folders-and-menus.md) | you work on v4.1 project-scoped routing, the zero-overflow `File/Edit/View` menu bar, Project Switcher & Loading Screen, collapsible Left/Right/Bottom panels, hierarchical Asset Folders with HTML5 drag-and-drop, or the Blender-style Hierarchy Add menu |

## Related modules

- [world](../world/INDEX.md)
- [runtime](../runtime/INDEX.md)
- [export](../export/INDEX.md)

## Before you finish

1. Update the child doc(s) you changed. If you add or remove a doc, update the table above.
2. Run `node docs/check-docs.mjs` (must pass).
3. Write a handoff note: [HANDOFF-TEMPLATE](../../process/HANDOFF-TEMPLATE.md).
