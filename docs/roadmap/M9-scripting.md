# M9: Scripting and game API

> Section: `roadmap` · Parent: [INDEX](INDEX.md)

- [x] **M9.1 Script lifecycle.** Goal: JavaScript scripts run `onStart`, `onUpdate` and `onDestroy` in deterministic order. Acceptance draft: isolated script errors cannot crash the runtime; repeated runs are reproducible.
- [x] **M9.2 Stable engine API.** Goal: expose entity and input operations through a small versioned API. Acceptance draft: scripts cannot access DOM or network APIs and API versions are documented and enforceable.

```
Done by: Gemini   Date: 2026-12-07
What changed: Implemented M9.1 deterministic script lifecycle runner (`engine/scripting/runner.js`) with per-script error isolation and M9.2 frozen versioned script API (`engine/scripting/api.js`, `SCRIPT_API_VERSION = '1.0'`) exposing entity transforms and read-only input state with zero DOM or network access. Wired `registerScript` and `clearScripts` into `engine/app/engine.js`.
Files touched: engine/scripting/api.js, engine/scripting/runner.js, engine/app/engine.js, tests/scripting/scripting.test.js, tests/index.js
Docs updated: docs/roadmap/M9-scripting.md, docs/roadmap/PHASES.md
Verified how: node --test tests/ verified deterministic hook ordering, API version enforcement, DOM/network exclusion, and isolated error handling; node docs/check-docs.mjs passed.
Budget impact: 0 per-frame allocations in runner.update when scripts avoid allocations; no runtime dependencies added.
Open issues / next suggestions: Next step is building the owner's first proving game (G1) using the editor, scripts, and exporter.
```
