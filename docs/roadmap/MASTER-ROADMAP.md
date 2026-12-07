# Master Roadmap: Voidwright Engine & Studio

> Section: `roadmap` · Parent: [INDEX](INDEX.md) · Read this when: reviewing the full Voidwright history, checking what is complete, or planning future phases F1–F6

**Voidwright** is a zero-dependency, WebGL2-only, desktop-first browser 3D game engine and Unity-style studio with a phone-first runtime contract ([PRINCIPLES](../project/PRINCIPLES.md), [perf-budgets](../modules/gfx/perf-budgets.md)).

---

## Completed Milestones

### Core Engine, Format, Performance & Export (M0–M10)

| Milestone | Scope | Status | Reference |
|---|---|---|---|
| **M0 — Skeleton & Math** | Repo layout, deterministic PRNG, assertions, timing, `vec3`/`mat4`/`quat`/bounds/frustum math library | Complete | [M0-skeleton-math.md](M0-skeleton-math.md) |
| **M1 — GPU Window** | WebGL2 context creation, resize/DPR handling, main loop, context-loss recovery hooks (manual phone check pending owner) | Complete | [M1-gpu-window.md](M1-gpu-window.md) |
| **M2 — First Pixels** | Shader/buffer helpers, camera projection, first lit primitive | Complete | [M2-first-pixels.md](M2-first-pixels.md) |
| **M3 — World Format** | Declarative world JSON schema, strict validator & hard limits, starter scene, runtime scene graph | Complete | [M3-world-format.md](M3-world-format.md) |
| **M4 — Universe Renders** | Procedural starfield, nebula sky, lit/emissive entities, camera-relative rendering, ground grid | Complete | [M4-universe-renders.md](M4-universe-renders.md) |
| **M5 — Compiled Worlds** | `.vwld` binary compiler, zero-copy reader, 50-swap lifecycle proof, glTF 2.0 `.glb`/`.gltf` import | Complete | [M5-compiled-worlds.md](M5-compiled-worlds.md) |
| **M6 — Phone Performance** | Quality tiers (`low`/`medium`/`high`), runtime governor, LOD & frustum culling (M6.3 3-phone physical matrix pending owner) | Complete | [M6-phone-perf.md](M6-phone-perf.md) |
| **M7 — Project Editor** | Initial browser editor shell, inspector, gizmos, project save/load, undo/redo history, autosave | Complete | [M7-editor.md](M7-editor.md) |
| **M8 — User Worlds (Platform)** | Architectural boundary notes for a future separate hosting/platform repo (intentionally decoupled) | Scoped / Separate repo | [M8-user-worlds.md](M8-user-worlds.md) |
| **M9 — Scripting** | Sandboxed JavaScript game script lifecycle and public engine API | Complete | [M9-scripting.md](M9-scripting.md) |
| **M10 — Export** | Self-contained static game bundle exporter (`tools/export-bundle.js`) + `manifest.json` | Complete | [M10-export.md](M10-export.md) |

### G1 — Gameplay Systems & First Proving Game (*Nebula Drift*)

- Deterministic physics solver, colliders, spatial hash, and raycasting (`engine/physics/`).
- Procedural Web Audio synthesizer, mixer buses, spatial attenuation, and ambient soundscapes (`engine/audio/`).
- GPU particle emitters, high-tier bloom-lite post-processing, and zero-allocation per-instance batching (`engine/gfx/`).
- Keyboard/gamepad input and scene event bus (`engine/input/`, `engine/scene/events.js`), proved in the **Nebula Drift** reference preset.
- Reference: [G1-first-game.md](G1-first-game.md).

### E1 — Enterprise Editor UX Suite (25 Prompts, Workstreams A–E)

- **Workspace & Selection:** Multi-selection, hierarchical outliner with cycle-safe reparenting, batch transform operations, subtree clipboard, and quota-safe persisted 4-zone IDE layout ([ux-workspace.md](../modules/editor/ux-workspace.md)).
- **Commands & Presets:** Unified keymap (`Q/W/E/R`, `F`, `Ctrl+K`, `Ctrl+Z/Y`, `Ctrl+D`, `Ctrl+C/V`, `Del`, `1..9`), fuzzy Command Palette, right-click context menus, and environment/rig presets ([commands-shortcuts.md](../modules/editor/commands-shortcuts.md)).
- **Viewport, Materials & Diagnostics:** Viewport display state, camera presets & `1..9` bookmarks, material library CRUD with safe delete, world settings, structured console, live phone-first scene budget auditor, and unified asset browser ([diagnostics-materials.md](../modules/editor/diagnostics-materials.md)).
- Reference: [E1-enterprise-editor-ux.md](E1-enterprise-editor-ux.md).

### E2 — Pro Studio Suite (50 Prompts, Workstreams 1–5)

- **Auto-Grouped glTF + UV/Textures:** Multi-node glTF/GLB imports wrapped cleanly under a single group entity with preserved UVs and embedded textures, backed by a 2D texture registry (`engine/gfx/textures.js`) and editor Texture Library (`engine/editor/texture-library.js`).
- **Sun/Point/Spot Lighting + True Emissive Lamps + Configurable Shadows:** Unified multi-light system (`engine/gfx/lighting.js`) with Sun directional, Point, and Spot lights plus automatic real illumination from emissive lamp entities; configurable shadow maps (`engine/gfx/shadows.js`) with quality/intensity/bias/PCF softness; upgraded `engine/gfx/shaders/lit.js`; and editor Lighting Controls (`engine/editor/lighting-controls.js`). See [lighting-shadows-textures.md](../modules/gfx/lighting-shadows-textures.md).
- **User Prefabs, Components, Array Spawners & Play-in-Editor Restore:** Custom user-authored prefabs (`engine/editor/user-prefabs.js`), modular component inspector/attacher with grid/radial/linear array spawners (`engine/editor/components.js`), and non-destructive Play-in-Editor snapshot/restore (`engine/editor/play-mode.js`).
- **Audio Studio:** Browser Audio Studio controller (`engine/editor/audio-studio.js`) for procedural SFX/ambient authoring, mixer bus controls, and spatial audio emitters. See [prefabs-audio-studio.md](../modules/editor/prefabs-audio-studio.md).
- **Full-Picture Roadmap & Handoff:** Complete documentation and resume checklist in [E2-pro-studio-50.md](E2-pro-studio-50.md).

### E3 — Performance, Live Gizmos, Entity Scripts, Custom Audio & Cameras (100 Prompts, Workstreams 1–5)

- **Zero-Freeze Large-Scene Architecture:** Zero-clone structural-sharing state (`engine/editor/fast-state.js`), asset-stripped undo/redo history (`engine/editor/history.js`), and O(1) live transform/material updates in `engine/app/engine.js` eliminating multi-second browser freezes on large `.glb` scenes.
- **Triangle Hotspot Profiler & Interactive 3D Gizmos:** Per-mesh/per-entity triangle hotspot profiler (`engine/editor/perf-profiler.js`) plus stateful interactive 3D viewport gizmo dragging (`engine/editor/gizmo-controller.js`, `engine/gfx/gizmos.js`) across Move/Rotate/Scale with World/Local space, snapping, and axis highlighting. See [performance-and-gizmos.md](../modules/editor/performance-and-gizmos.md).
- **Entity Scripts, Empty GameObjects, Attachable Cameras & Custom Audio:** Unity-style Entity Scripts & Script Studio (`engine/editor/script-components.js`), Empty GameObjects & attachable Player Cameras (`engine/editor/scene-objects.js`), and custom `.mp3`/`.wav`/`.ogg` audio import in `engine/editor/audio-studio.js`. See [scripts-cameras-audio.md](../modules/editor/scripts-cameras-audio.md).
- **100-Prompt Milestone Handoff:** Complete root-cause summary, verification commands, and clean resume guidance in [E3-perf-scripts-gizmos-100.md](E3-perf-scripts-gizmos-100.md).

### E4 & E4.1 — Node.js Project Hub, Inter-Object JS Scripts, Bug Fixes, Modern UI Redesign & v4.1 UX Polish (Complete)

- **5 Critical Studio & Engine Bug Fixes (E4):** Fixed live SoA transform writes (`scene.position`/`rotation`/`scale` in `engine/app/engine.js`), added Euler Rotation (`X/Y/Z` degrees) inspector controls synced to quaternions, removed CSP-unsafe `new Function()` from script validation/execution, preserved authored `light.intensity` values end-to-end, and guarded `shadowController.isReady()` with baseline ambient fill to prevent pitch-black viewports.
- **Node.js Project Brain & `/hub/` Launcher (E4):** Zero-dependency local project backend (`tools/project-server.js` + `tools/serve.js`) managing `projects/<slug>/{project.json,scenes/,scripts/,assets/,prefabs/}` via `/api/projects/**` with strict path-traversal containment, paired with the `/hub/` project launcher and open-source GitHub workflow. See [project-server.md](../modules/tools/project-server.md).
- **CSP-Safe `.js` Scripts & Inter-Object Messaging (E4):** Unity-style `.js` file script attachment plus `engine/scripting/messaging.js` (`sendMessage`, `broadcast`, `onMessage`, `findEntityByName`, `findEntitiesByTag`, `getDistance`, `getNearbyEntities`) supporting decoupled Shooter ↔ Target gameplay. See [inter-object-messaging.md](../modules/scripting/inter-object-messaging.md).
- **Modern Studio UI Redesign & 100-Prompt Handoff (E4):** Cohesive dark-slate Studio and Hub UI redesign in plain DOM/CSS, with full root-cause summary and resume checklist in [E4-project-hub-redesign-100.md](E4-project-hub-redesign-100.md).
- **v4.1 Studio UX Polish (E4.1 — Complete):** Project-scoped routing (`/` -> `/hub/`, trailing-slash redirects, `?project=` gating on `/editor/index.html`), zero-overflow `File/Edit/View` menu bar, in-editor Project Switcher + Loading Screen, collapsible Left/Right/Bottom panels (`engine/editor/layout.js`), hierarchical Asset Folders with right-click context menu, double-click navigation, direct import into folder, and HTML5 drag-and-drop reorder/move (`engine/editor/asset-folders.js`), plus Blender-style right-click Add menu on Hierarchy. See [asset-folders-and-menus.md](../modules/editor/asset-folders-and-menus.md) and [E4.1-hub-assets-ux.md](E4.1-hub-assets-ux.md).

---

## Remaining Future Roadmap Backlog (Beyond E4.1)

The phases below define the ordered backlog after E4.1 so future AI sessions and contributors can pick up cleanly without guessing scope or boundaries. Every future phase must preserve Voidwright's Golden Rules (zero external network at runtime, zero runtime dependencies, WebGL2-only plain ES modules, zero per-frame allocations in hot paths, phone-first budgets).

### F1 — Animation & Rigging
- **Scope:**
  - glTF 2.0 skeletal skinning (`joints`, `weights`, `inverseBindMatrices`) with GPU skinning palette within WebGL2 uniform limits.
  - Keyframe animation clips (translation, rotation, scale channels; step/linear/cubic interpolation) in `engine/scene/` and `.vwld` world format extensions.
  - Editor **Animation Timeline** panel (`engine/editor/` + `web/editor/`) for scrubbing, keyframe authoring, and clip preview.
  - Animation state machine with cross-fade blending and event triggers callable from game scripts.
- **Primary modules:** `world`, `scene`, `gfx`, `editor`, `scripting`.

### F2 — Full PBR & Environment
- **Scope:**
  - Full metallic-roughness PBR texture pipeline: metallic/roughness, tangent-space normal, and ambient occlusion (AO) maps extending `engine/gfx/textures.js` and `engine/gfx/shaders/lit.js`.
  - Image-Based Lighting (IBL) via prefiltered cubemap / procedural sky irradiance reflections (tier-gated for phone budgets).
  - Distance and height-based volumetric/exponential fog integrated with sky scattering.
  - Skybox & procedural/HDRI environment editor panel in `web/editor/`.
- **Primary modules:** `gfx`, `world`, `editor`.

### F3 — Level Design & Terrain
- **Scope:**
  - Heightmap terrain mesh generator with chunked LOD, brush-based sculpting (raise/lower/smooth/flatten), and splat-map texture painting.
  - Spline path authoring tool (Catmull-Rom / cubic Bezier) for roads, rails, camera tracks, and entity placement.
  - Foliage & prop scatter brush with density, slope/height masks, deterministic PRNG seeding, and automatic instanced batching (`engine/gfx/instancing.js`).
  - CSG blockout primitives (box/cylinder/wedge add & subtract) for rapid grayboxing inside the viewport.
- **Primary modules:** `world`, `scene`, `gfx`, `editor`.

### F4 — Visual Scripting & Code Editor
- **Scope:**
  - Built-in Monaco-free syntax-highlighted code editor in `web/editor/` (plain DOM/CSS tokenization, line numbers, inline diagnostics) extending E3/E4's Script Studio and local `projects/<slug>/scripts/*.js` workflow with live hot-reload into Play-in-Editor.
  - Visual node / event graph (`engine/editor/` data model compiling to deterministic event/script bindings on top of `engine/scripting/messaging.js`) for non-code game logic.
  - Prefab script binding & cross-scene script/parameter sharing so user prefabs in `projects/<slug>/prefabs/` carry reusable behaviors cleanly.
- **Primary modules:** `scripting`, `editor`, `runtime`, `export`.

### F5 — Advanced Physics & Navigation
- **Scope:**
  - Convex hull and static triangle-mesh colliders extending `engine/physics/` broadphase/narrowphase.
  - Physics joints & constraints (hinge, fixed, spring, distance) for doors, vehicles, and articulated props.
  - Dedicated kinematic/dynamic character controller (slope limit, step-up, ground snapping, coyote time).
  - NavMesh generation/import and A* + funnel pathfinding (`engine/physics/` or `engine/nav/`) for AI agents.
- **Primary modules:** `physics`, `scene`, `world`, `editor`.

### F6 — Profiling & QA
- **Scope:**
  - Per-system CPU/GPU flamegraph and frame-time breakdown overlay inside the editor and runtime debug HUD (building on E3's per-mesh triangle hotspot profiler in `engine/editor/perf-profiler.js`).
  - Draw-call and state-change inspector (per-pass breakdown, shader/texture binds, instance counts) wired to [perf-budgets.md](../modules/gfx/perf-budgets.md).
  - Automated headless/browser visual regression screenshot harness for core reference scenes (*Nebula Drift*, lit/shadow/texture test rooms).
  - Responsive, touch-friendly mobile/tablet editor layout mode for on-device inspection and light scene tweaks.
- **Primary modules:** `gfx`, `app`, `editor`, `tools`, `web`.

---

## Non-Negotiable Architecture Guardrails for Future Phases

1. **Layer order:** `web/ > engine/app > engine/gfx > engine/scene > engine/world > engine/math > engine/core` (with `engine/editor/*` and `engine/scripting/*` remaining pure Node-testable ES modules with zero DOM/WebGL imports).
2. **Phone-first runtime contract:** New rendering or simulation features (F1–F6) must gracefully scale down across `low` / `medium` / `high` quality tiers and never exceed the runtime budgets in [perf-budgets.md](../modules/gfx/perf-budgets.md) (`<= 60` recommended draw calls, `<= 120k` visible tris, `<= 48 MB` texture+buffer memory, `0` per-frame JS allocations).
3. **Zero external runtime dependencies:** No CDN assets, no npm runtime packages, no third-party UI frameworks or bundlers.
4. **Docs stay in lockstep:** Every new subsystem must update its module `INDEX.md`, add/update its child doc, append a [HANDOFF-TEMPLATE](../process/HANDOFF-TEMPLATE.md) note, and pass `node docs/check-docs.mjs`.
