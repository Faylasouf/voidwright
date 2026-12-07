# Commands, keyboard shortcuts, context menus and presets

> Module: `editor` · Parent: [INDEX](INDEX.md) · Read this when: you work on keyboard shortcuts, the fuzzy command palette, right-click context menus, or environment/rig presets

## Keymap & shortcut cheat sheet

All editor shortcuts dispatch through the central command registry (`engine/editor/commands.js`) so toolbar buttons, context menus, palette entries, and keystrokes execute identical logic. Shortcuts are suppressed while focus is inside text inputs (`<input>`, `<textarea>`, `<select>`, `contentEditable`), except `Escape` to dismiss overlays and `Ctrl+K` where explicitly allowed.

| Shortcut | Action | Backing module |
|---|---|---|
| `Q` | Select / View tool (no gizmo drag) | `engine/editor/viewport-state.js` |
| `W` | Move (Translate) gizmo mode | `engine/editor/gizmo-drag.js` |
| `E` | Rotate gizmo mode | `engine/editor/gizmo-drag.js` |
| `R` | Scale gizmo mode | `engine/editor/gizmo-drag.js` |
| `F` | Frame / focus camera on selection | `engine/editor/camera-bookmarks.js` |
| `Ctrl+K` | Open fuzzy Command Palette | `engine/editor/commands.js` |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo history snapshot | `engine/editor/history.js` |
| `Ctrl+D` | Duplicate selected entities | `engine/editor/clipboard.js` |
| `Ctrl+C` / `Ctrl+V` | Copy / Paste selection subtree | `engine/editor/clipboard.js` |
| `Del` | Delete selected entities | `engine/editor/selection.js` |
| `1`–`9` | Recall camera bookmark slot 1–9 | `engine/editor/camera-bookmarks.js` |

*(On macOS, `Cmd` maps to `Ctrl` for modifier shortcuts.)*

## Fuzzy command palette (`engine/editor/commands.js`)

- **Command registry:** Stores declarative command descriptors (`id`, `title`, `category`, `shortcut`, optional `when(ctx)` guard, and `execute(ctx)` handler).
- **Fuzzy search:** Deterministic subsequence matcher that scores contiguous matches, word-boundary hits, and title-prefix hits without regex backtracking or external dependencies.
- **UX behavior:** Opened via `Ctrl+K`, supports arrow-key traversal, `Enter` to execute, `Escape` to close, and tracks recently executed command IDs for quick recall.
- **Node-testable:** Registration, `when` filtering, fuzzy ranking, and execution run in plain Node without DOM globals.

## Right-click context menus (`engine/editor/context-menu.js`)

- Builds pure data menu trees (`{ type: 'item' | 'separator' | 'submenu', label, commandId, shortcut, disabled }`) tailored to the clicked surface:
  - **Viewport / Entity:** Focus (`F`), Duplicate (`Ctrl+D`), Copy/Paste, Reset Transform, Snap to Grid, Reparent, Delete (`Del`).
  - **Outliner (node or empty):** Add Primitive / Prefab, Create Child, Rename, Toggle Visibility/Lock, Reparent to Root, Delete.
  - **Asset Browser / Material Library:** Spawn in Scene, Assign to Selection, Duplicate, Delete (disabled if referenced).
- Every menu item invokes a registered command ID rather than duplicating mutation logic.
- The DOM shell clamps popup coordinates to the viewport bounds and dismisses on outside click, scroll, or `Escape`.

## Environment & rig presets (`engine/editor/presets.js`)

- Provides curated, deterministic one-click presets for rapid scene look-dev without external assets:
  - **Environment presets:** Configure sky/nebula palette, starfield density, and ambient/directional lighting (e.g., deep-space void, crimson nebula, golden sunset orbit, clean neutral studio) while respecting v1 limits (`stars <= 20,000`, `lights <= 8` per [validation-limits.md](../world/validation-limits.md)).
  - **Rig presets:** Spawn or configure standard camera + key/rim/fill light rigs suited for inspecting single props, orbital arenas, or wide starfields.
- Applying a preset validates the resulting world object and pushes a single undoable snapshot to `engine/editor/history.js` so users can preview and revert cleanly.

## Required tests

Unit tests in `tests/editor/` verify fuzzy scoring order, `when` predicate gating, shortcut key-normalization and input-focus suppression, context-menu builder outputs per surface, and preset application against the world validator.
