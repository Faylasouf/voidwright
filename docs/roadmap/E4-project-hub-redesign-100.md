# E4: Node.js Project Hub, Inter-Object JS Scripts, Bug Fixes & Modern UI Redesign (100 Prompts)

> Section: `roadmap` · Parent: [INDEX](INDEX.md) · Read this when: reviewing the 100-prompt E4 milestone, auditing the 5 critical Studio bugs fixed, inspecting the Node.js Project Brain & `/hub` launcher, checking inter-object `.js` scripting, or onboarding the next AI agent

**Goal:** Fix all 5 high-impact bugs surfaced during real-world Voidwright Studio v3.0 testing (black viewport on `shadowController.isReady()`, broken live transform SoA writes, missing Euler rotation controls, CSP-unsafe `new Function` script execution, and dropped light intensity), introduce a zero-dependency Node.js **Project Brain** (`tools/project-server.js`) with a Unity-Hub-style `/hub` launcher, upgrade scripting to CSP-safe `.js` files with inter-object messaging (`engine/scripting/messaging.js`), and ship a modern Studio UI redesign—while keeping zero external runtime dependencies, strict layer ordering, and phone-first budgets.

---

## Milestone Checklist (E4 — 100 Prompts, Workstreams 1–5)

- [x] **Workstream 1 (Prompts 1–20) — 5 Critical Engine & Editor Bug Fixes:**
  - Fixed `updateEntityTransformLive()` in `engine/app/engine.js` to write directly into the live SoA arrays (`scene.position`, `scene.rotation`, `scene.scale`) rather than nonexistent `localPosition`/`localRotation`/`localScale` fields.
  - Added Euler Rotation (`X / Y / Z` degrees) inspector controls synced bidirectionally with entity quaternions (`[x, y, z, w]`) for live O(1) rotation editing.
  - Replaced CSP-unsafe `new Function()` script validation/execution with CSP-safe static validation and same-origin `.js` file script loading.
  - Preserved authored `light.intensity` values across inspector edits, live lighting updates, and scene serialization/reload.
  - Guarded `shadowController.isReady()` safely in `engine/app/engine.js` (eliminating the render-loop exception that blacked out the viewport) and added a baseline ambient fill so scenes without an active Sun light remain clearly visible.
- [x] **Workstream 2 (Prompts 21–40) — Node.js Project Brain & `/hub` Launcher** ([project-server.md](../modules/tools/project-server.md)):
  - Added `tools/project-server.js` wired into `tools/serve.js` with full `/api/projects/**` CRUD endpoints for projects, scenes, scripts, assets, and prefabs under `projects/<slug>/`.
  - Enforced strict slug/filename validation and canonical `path.resolve` containment against path traversal.
  - Built the `/hub` project launcher page (`web/hub/`) to create, open, inspect, and manage local game projects cleanly from the browser.
- [x] **Workstream 3 (Prompts 41–60) — Unity-Style `.js` Scripts & Inter-Object Messaging** ([inter-object-messaging.md](../modules/scripting/inter-object-messaging.md)):
  - Added `engine/scripting/messaging.js` implementing `sendMessage`, `broadcast`, `onMessage`, `findEntityByName`, `findEntitiesByTag`, `getDistance`, and `getNearbyEntities`.
  - Enabled attaching standalone `.js` files from `projects/<slug>/scripts/` to entities with CSP-safe static validation and per-script error isolation.
  - Verified the canonical **Shooter ↔ Target** combat pattern using live spatial queries and targeted messaging.
- [x] **Workstream 4 (Prompts 61–80) — Modern Studio UI Redesign:**
  - Redesigned `web/editor/` and `web/hub/` with a cohesive dark-slate visual hierarchy, cleaner top toolbar, structured Inspector cards (including Position, Rotation in Euler degrees, and Scale), streamlined script file attachment, and improved bottom-dock tab ergonomics—using plain DOM/CSS with zero external UI frameworks or CDN fonts.
- [x] **Workstream 5 (Prompts 81–100) — Open-Source GitHub Guide, Project Brain Docs, Inter-Object Scripting Docs & 100-Prompt Handoff:**
  - Created [project-server.md](../modules/tools/project-server.md), [inter-object-messaging.md](../modules/scripting/inter-object-messaging.md), and this handoff (`E4-project-hub-redesign-100.md`).
  - Updated `docs/modules/tools/INDEX.md`, `docs/modules/scripting/INDEX.md`, `docs/roadmap/INDEX.md`, `docs/roadmap/PHASES.md`, and `docs/roadmap/MASTER-ROADMAP.md`, and verified zero broken links via `node docs/check-docs.mjs`.

---

## All 5 Critical Bugs Fixed

| # | Bug / Symptom | Root Cause | E4 Fix |
|---|---|---|---|
| **1** | Live transform edits & gizmo drags failed to move/rotate/scale entities smoothly | `updateEntityTransformLive()` in `engine/app/engine.js` wrote to `scene.localPosition`, `scene.localRotation`, and `scene.localScale`, whereas the runtime SoA scene stores `scene.position`, `scene.rotation`, and `scene.scale` | Updated `updateEntityTransformLive()` to write directly into the live SoA `scene.position`, `scene.rotation`, and `scene.scale` typed arrays before calling `updateTransforms()` |
| **2** | Inspector had no Rotation controls (only Position and Scale inputs) | Entity rotations are stored as quaternions `[x, y, z, w]` and `web/editor/` exposed no Euler degree fields or quaternion conversion | Added Euler Rotation (`X / Y / Z` degrees) controls in the Transform inspector with bidirectional Euler ↔ quaternion conversion wired to live O(1) updates and undo/redo |
| **3** | Script validation & execution broke under strict Content Security Policy (CSP) | `engine/editor/script-components.js` relied on `new Function()` for syntax checks and execution, which browsers block when `'unsafe-eval'` is disallowed | Replaced `new Function()` with CSP-safe static lexical/structural validation and native same-origin `.js` file script loading from `projects/<slug>/scripts/` |
| **4** | Light intensity values reset or dropped during edits and scene round-trips | Inspector lighting patches / scene sync did not consistently preserve authored `light.intensity` across updates and reloads | Preserved `light.intensity` end-to-end across inspector inputs, live lighting uniform packing, and project/scene JSON persistence |
| **5** | Imported `.glb` scenes rendered completely pitch-black in the viewport | `engine/app/engine.js` invoked `shadowController.isReady()` unconditionally (throwing when unavailable/uninitialized) and scenes without a Sun light lacked sufficient ambient fill | Guarded `shadowController.isReady()` safely in the shadow uniform path and ensured a sensible baseline ambient fill so lit/textured meshes remain visible even with only point/spot or default lighting |

---

## Key Architecture Highlights

- **Node.js Project Brain + `/hub` Launcher:** Developers clone the repo, run `node tools/serve.js`, and open `http://localhost:8080/hub` to manage real on-disk game projects (`projects/<slug>/{project.json,scenes/,scripts/,assets/,prefabs/}`) through `/api/projects/**` with strict path-traversal containment. See [project-server.md](../modules/tools/project-server.md).
- **Inter-Object `.js` Scripting:** Entities attach real `.js` files validated statically without `'unsafe-eval'` and communicate via `engine/scripting/messaging.js` (`sendMessage`, `broadcast`, `onMessage`, `findEntityByName`, `findEntitiesByTag`, `getDistance`, `getNearbyEntities`), enabling clean decoupled gameplay like Shooter ↔ Target combat. See [inter-object-messaging.md](../modules/scripting/inter-object-messaging.md).
- **Modern Studio UI Redesign:** Updated `web/editor/` and `web/hub/` styling and layout for faster daily authoring—clearer visual hierarchy, full Position/Rotation/Scale transform controls, direct script file management, and responsive dock panels—strictly honoring Voidwright's zero-CDN, zero-framework rules.

---

## Exact Module Map (E4 Additions & Upgrades)

| File / Area | Layer | Responsibility | Documentation |
|---|---|---|---|
| `tools/project-server.js` | `tools` | Zero-dependency REST API (`/api/projects/**`), disk layout manager, path-traversal security | [project-server.md](../modules/tools/project-server.md) |
| `tools/serve.js` | `tools` | Unified dev server routing `/hub`, `/editor`, `/engine/*`, `/worlds/*`, and `/api/projects/**` | [project-server.md](../modules/tools/project-server.md), [serve-inspect.md](../modules/tools/serve-inspect.md) |
| `engine/scripting/messaging.js` | `scripting` | Inter-object messaging (`sendMessage`, `broadcast`, `onMessage`) and spatial queries (`findEntityByName`, `findEntitiesByTag`, `getDistance`, `getNearbyEntities`) | [inter-object-messaging.md](../modules/scripting/inter-object-messaging.md) |
| `engine/editor/script-components.js` | `editor` | CSP-safe static script validation and Unity-style `.js` file script attachment | [inter-object-messaging.md](../modules/scripting/inter-object-messaging.md), [scripts-cameras-audio.md](../modules/editor/scripts-cameras-audio.md) |
| `engine/app/engine.js` | `app` | Fixed live SoA transform writes, safe `shadowController.isReady()` guard, baseline ambient fill, and light intensity preservation | [E4-project-hub-redesign-100.md](E4-project-hub-redesign-100.md) |
| `web/hub/*`, `web/editor/*` | `web` | `/hub` Project Launcher, Euler rotation inspector controls, script file UI, and modern dark-slate Studio redesign | [project-server.md](../modules/tools/project-server.md), [E4-project-hub-redesign-100.md](E4-project-hub-redesign-100.md) |

---

## Verification Commands & Exact Next Steps for Future AI Agents

Before starting the next phase (**F1–F6** in [MASTER-ROADMAP.md](MASTER-ROADMAP.md)), run these verification checks from the repo root:

1. **Documentation integrity:**
   - `node docs/check-docs.mjs` — must pass with zero broken links and zero unlisted docs.
2. **Automated unit test suite:**
   - `node --test tests/` — confirm all tests pass across `core`, `math`, `world`, `scene`, `physics`, `audio`, `gfx`, `scripting`, `app`, `export`, `tools`, and `editor` after merging Workstreams 1–4.
3. **End-to-end local Project Brain & Studio smoke test:**
   - Run `node tools/serve.js` and open `http://localhost:8080/hub`.
   - Create a new project, verify `projects/<slug>/{project.json,scenes/,scripts/,assets/,prefabs/}` is created on disk, and open it in `/editor?project=<slug>`.
   - Import a `.glb` model and confirm it renders clearly lit (no pitch-black viewport), move/rotate/scale it using both 3D gizmos and the Position/Rotation (Euler)/Scale inspector inputs, adjust a Point/Sun light's intensity and confirm it persists on save/reload.
   - Attach `shooter.js` and `target.js` from `projects/<slug>/scripts/`, press **Play**, confirm CSP-safe execution and `sendMessage`/`broadcast` combat behavior, then press **Stop** to verify exact pre-play restoration.
4. **Pick the next milestone cleanly:**
   - Follow the 3-step navigation protocol in [MASTER.md](../../MASTER.md) and start the owner's chosen phase from **F1–F6** in [MASTER-ROADMAP.md](MASTER-ROADMAP.md) (recommended order: **F1 — Animation & Rigging**, **F2 — Full PBR & Environment**, **F3 — Level Design & Terrain**, **F4 — Visual Scripting & Code Editor**, **F5 — Advanced Physics & Navigation**, **F6 — Profiling & QA**).
   - Keep owner physical-device checks (M1.2 WebGL context loss and M6.3 3-phone performance matrix) tracked separately.

---

```
Done by: Gemini (Workstream 5 — Open-Source GitHub Guide, Project Brain Docs, Inter-Object Scripting Docs & 100-Prompt Handoff Agent)   Date: 2026-12-07
What changed: Completed Workstream 5 (Prompts 81-100) documentation and E4 100-prompt milestone handoff. Documented the Node.js Project Brain (tools/project-server.js + tools/serve.js), local disk layout, REST API, path-traversal security, and open-source GitHub workflow; documented Unity-style .js script attachment, CSP-safe static validation, engine/scripting/messaging.js, and the Shooter-Target combat pattern; recorded all 5 bugs fixed and updated module indexes and roadmap docs.
Files touched: docs/modules/tools/project-server.md, docs/modules/scripting/inter-object-messaging.md, docs/roadmap/E4-project-hub-redesign-100.md, docs/modules/tools/INDEX.md, docs/modules/scripting/INDEX.md, docs/roadmap/INDEX.md, docs/roadmap/PHASES.md, docs/roadmap/MASTER-ROADMAP.md
Docs updated: docs/modules/tools/project-server.md, docs/modules/scripting/inter-object-messaging.md, docs/roadmap/E4-project-hub-redesign-100.md, docs/modules/tools/INDEX.md, docs/modules/scripting/INDEX.md, docs/roadmap/INDEX.md, docs/roadmap/PHASES.md, docs/roadmap/MASTER-ROADMAP.md
Verified how: Ran `node docs/check-docs.mjs` from repo root — passed with zero broken links and zero unlisted docs.
Budget impact: Documentation-only workstream (0 runtime JS bytes, 0 draw calls, 0 runtime allocations); preserves phone-first budgets in docs/modules/gfx/perf-budgets.md and zero-dependency Node built-ins in tools/.
Open issues / next suggestions: After merging Workstreams 1-4, run `node --test tests/` and execute the `/hub` -> `/editor` end-to-end smoke test (including .glb visibility, Euler rotation, light intensity persistence, and Shooter-Target .js messaging under strict CSP); complete pending owner physical-device checks (M1.2, M6.3); then begin F1 (Animation & Rigging) or the owner's preferred item from F1-F6 in MASTER-ROADMAP.md.
```
