# Undo/redo history, prefabs, gizmo drag and projects

> Module: `editor` · Parent: [INDEX](INDEX.md) · Read this when: you work on undo/redo, entity prefabs, interactive gizmo math, multi-scene projects, or autosave

- **History (`engine/editor/history.js`):** Bounded undo/redo snapshot stack (`maxEntries = 100`) skipping duplicate consecutive states.
- **Prefabs (`engine/editor/prefabs.js`):** Reusable entity templates (`player-ship`, `energy-crystal`, `asteroid`, `beacon-light`, `platform`).
- **Gizmo drag solver (`engine/editor/gizmo-drag.js`):** Pure-math move/rotate/scale axis delta solvers with optional grid snapping and minimum scale floor (`0.05`).
- **Projects (`engine/editor/project.js`):** Multi-scene `voidwright-project` v1.0 schema and validator.
- **Autosave (`engine/editor/autosave.js`):** Quota-safe `localStorage` working-copy autosave and recovery.
