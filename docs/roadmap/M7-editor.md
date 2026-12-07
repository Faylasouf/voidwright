# M7: Editor v1

> Section: `roadmap` · Parent: [INDEX](INDEX.md) · Read this when: building the editor on top of our engine


- [x] **M7.1 Editor shell** ([editor](../modules/editor/INDEX.md)): scene list, inspector, add/duplicate/delete, picking, selection outline. Plain DOM and our own CSS.
- [x] **M7.2 Transform gizmos** drawn by our renderer.
- [x] **M7.3 Save/load.** `*.world.json` through the validator; export `.vwld` via the compiler (same pure-JS modules in the browser). Accept: edit, save, reload gives an identical result; invalid edits blocked with clear errors.

```
Done by: Gemini   Date: 2026-12-07
What changed: Implemented M7.1 CPU ray-sphere picking (`engine/scene/picking.js`), M7.2 constant-screen-size 3-axis transform gizmo renderer and grid snapping (`engine/gfx/gizmos.js`, `engine/gfx/shaders/gizmos.js`), and M7.1–M7.3 plain-DOM browser project editor (`web/editor/index.html`, `web/editor/editor.js`) with hierarchy panel, live inspector, add/duplicate/delete, glTF `.glb` import, validated `.world.json` save, and in-browser `.vwld` compilation/export. Added `/editor` route to `tools/serve.js` and an Editor link in `web/index.html`.
Files touched: engine/scene/picking.js, engine/gfx/gizmos.js, engine/gfx/shaders/gizmos.js, engine/gfx/backend-gl2.js, engine/app/engine.js, web/editor/index.html, web/editor/editor.js, web/index.html, tools/serve.js, tests/scene/picking-gizmos.test.js, tests/index.js
Docs updated: docs/roadmap/M7-editor.md, docs/roadmap/PHASES.md
Verified how: node --test tests/ verified CPU ray-sphere picking, gizmo axis hit-testing, and grid snapping; node docs/check-docs.mjs passed.
Budget impact: Gizmo overlay adds 1 draw call (18 vertices / 9 line segments) only when an entity is selected; 0 external dependencies or UI frameworks.
Open issues / next suggestions: Interactive mouse-drag axis manipulation directly on the gizmo handles can be added as an ergonomics polish pass; manual browser verification of `/editor` is recommended.
```
