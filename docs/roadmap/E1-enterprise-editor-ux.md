# E1: Enterprise Editor UX

> Section: `roadmap` · Parent: [INDEX](INDEX.md) · Read this when: reviewing the 25-prompt Enterprise Editor UX milestone or planning next editor and game-creation work

**Goal:** Upgrade the M7 browser editor ([M7-editor.md](M7-editor.md)) into a full desktop-first, Unity-style 4-zone IDE with pure-JS, Node-testable editor subsystems under `engine/editor/*`, zero third-party UI libraries, and live phone-budget auditing.

## Milestone checklist (Prompts 1–25, Workstreams A–E)

- [x] **Workstream A (Prompts 1–5) — Workspace Core & Selection** ([ux-workspace.md](../modules/editor/ux-workspace.md)): Multi-selection (`engine/editor/selection.js`), hierarchical outliner & cycle-safe reparenting (`engine/editor/outliner.js`), batch transform ops (`engine/editor/batch-ops.js`), subtree clipboard (`engine/editor/clipboard.js`), and quota-safe persisted layout store (`engine/editor/layout.js`).
- [x] **Workstream B (Prompts 6–10) — Commands, Shortcuts & Presets** ([commands-shortcuts.md](../modules/editor/commands-shortcuts.md)): Keymap (`Q/W/E/R`, `F`, `Ctrl+K`, `Ctrl+Z/Y`, `Ctrl+D`, `Ctrl+C/V`, `Del`, `1..9`), fuzzy Command Palette (`engine/editor/commands.js`), context-sensitive right-click menus (`engine/editor/context-menu.js`), and environment/rig presets (`engine/editor/presets.js`).
- [x] **Workstream C (Prompts 11–15) — Viewport, Materials & Diagnostics** ([diagnostics-materials.md](../modules/editor/diagnostics-materials.md)): Viewport state (`engine/editor/viewport-state.js`), camera presets & `1..9` bookmarks (`engine/editor/camera-bookmarks.js`), material library CRUD (`engine/editor/materials.js`), world settings (`engine/editor/world-settings.js`), structured console (`engine/editor/console.js`), live scene budget auditor (`engine/editor/scene-audit.js`), and asset browser (`engine/editor/asset-browser.js`).
- [x] **Workstream D (Prompts 16–20) — 4-Zone IDE UI Integration** ([editor](../modules/editor/INDEX.md)): Wired all `engine/editor/*` subsystems into the plain-DOM/CSS 4-zone shell (`web/editor/index.html`, `web/editor/editor.js`) with resizable panes, bottom dock, command palette overlay, and context menu portal.
- [x] **Workstream E (Prompts 21–25) — Documentation & Handoff**: Added `ux-workspace.md`, `commands-shortcuts.md`, `diagnostics-materials.md`, and `E1-enterprise-editor-ux.md`, updated module and roadmap `INDEX.md` routers, and verified all links via `node docs/check-docs.mjs`.

## Verified architecture boundaries

1. **Strict layer order preserved:** `engine/editor/*` modules are pure ES modules with zero DOM, WebGL2, or external runtime dependencies; they run directly in Node alongside `engine/world/*`.
2. **UI isolation:** `web/editor/*` owns all DOM rendering, CSS layout, and pointer/keyboard event listeners—using plain DOM/CSS with zero third-party UI frameworks and zero external network requests.
3. **Validator & history invariants:** Every editor mutation (reparenting, batch transforms, clipboard paste, material CRUD, world settings, presets) passes through the world validator ([validation-limits.md](../modules/world/validation-limits.md)) and records atomic undo/redo snapshots in `engine/editor/history.js`.
4. **Runtime budget protection:** The Live Scene Budget Auditor (`engine/editor/scene-audit.js`) surfaces phone-first limits from [perf-budgets.md](../modules/gfx/perf-budgets.md) directly inside the editor; exported game bundles never include `engine/editor/*` or `web/editor/*`.

## Next steps for future agents & game creation

- **Build new games in the IDE:** Use the 4-zone editor, prefabs, material library, environment presets, and live budget auditor to author additional worlds beyond [G1-first-game.md](G1-first-game.md) (*Nebula Drift*) and export self-contained bundles.
- **Physical-device verification:** Complete remaining owner hardware checks on a real mid-range phone (M1.2 WebGL context-loss recovery and M6.3 phone performance verification).
- **Optional visual polish:** Add drag-and-drop reordering directly in the DOM outliner and thumbnail preview captures for imported glTF assets as non-blocking ergonomics follow-ups.

```
Done by: Gemini (Workstream E — Documentation & Handoff Agent)   Date: 2026-12-07
What changed: Completed Workstream E (Prompts 21-25) documentation and milestone handoff for the 25-prompt Enterprise Editor UX upgrade (Workstreams A-E). Added three editor module child docs covering workspace/selection/outliner/batch-ops/clipboard/layout, keymap/command-palette/context-menus/presets, and viewport-state/camera-bookmarks/materials/world-settings/console/scene-audit/asset-browser, plus this E1 milestone handoff doc and router index updates.
Files touched: docs/modules/editor/ux-workspace.md, docs/modules/editor/commands-shortcuts.md, docs/modules/editor/diagnostics-materials.md, docs/modules/editor/INDEX.md, docs/roadmap/E1-enterprise-editor-ux.md, docs/roadmap/INDEX.md
Docs updated: docs/modules/editor/INDEX.md, docs/modules/editor/ux-workspace.md, docs/modules/editor/commands-shortcuts.md, docs/modules/editor/diagnostics-materials.md, docs/roadmap/INDEX.md, docs/roadmap/E1-enterprise-editor-ux.md
Verified how: Ran `node docs/check-docs.mjs` from repo root — passed with zero broken links or unlisted docs.
Budget impact: Documentation-only workstream (0 runtime JS bytes, 0 draw calls, 0 runtime allocations); documents live phone-budget auditing contract in `engine/editor/scene-audit.js`.
Open issues / next suggestions: Confirm parallel Workstreams A-D unit tests (`node --test tests/`) pass once merged, perform manual desktop browser smoke check of `/editor`, and schedule owner phone testing (M1.2, M6.3).
```
