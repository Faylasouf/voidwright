# Asset folders, project-scoped routing, compact menus & collapsible panels (v4.1)

> Module: `editor` · Parent: [INDEX](INDEX.md) · Read this when: you work on project-scoped `/hub/` and `/editor/` routing, the zero-overflow `File/Edit/View` menu bar, the Project Switcher & Loading Screen, collapsible Left/Right/Bottom panels (`engine/editor/layout.js`), hierarchical Asset Folders with drag-and-drop (`engine/editor/asset-folders.js`), or the Blender-style right-click Add menu on the Hierarchy

## Architecture boundary

All stateful layout and folder-tree logic lives in pure, Node-testable ES modules under `engine/editor/` (`engine/editor/layout.js`, `engine/editor/asset-folders.js`) with zero DOM or WebGL imports. The browser shell (`web/editor/index.html`, `web/editor/editor.js`, `web/editor/editor.css`) and launcher (`web/hub/`) render plain DOM and CSS against those modules without third-party UI libraries, CDNs, or per-frame allocations. Local disk routing and `/api/projects/**` endpoints are served by `tools/serve.js` and `tools/project-server.js` ([project-server.md](../tools/project-server.md)).

## 1. Project-scoped routing (`/` -> `/hub/`, `/editor/?project=<slug>`)

Voidwright Studio v4.1 enforces clean, project-scoped navigation between the Hub and the Editor:

- **Canonical trailing-slash redirects:**
  - `/` redirects to `/hub/` so developers land directly on the local Project Hub.
  - `/hub` redirects to `/hub/` and `/editor` redirects to `/editor/`, preventing relative asset resolution failures (such as `hub.css` or `hub.js` returning `404 Not Found` when loaded from `/hub` without a trailing slash).
- **Mandatory `?project=<slug>` for `/editor/index.html`:**
  - Opening `/editor/` or `/editor/index.html` without a valid `?project=<slug>` query parameter does not boot into an orphaned unbacked sandbox. Instead, the editor prompts or redirects cleanly to `/hub/` (or opens the Project Switcher) so every scene save, script edit, and asset import is bound to a real project directory under `projects/<slug>/`.
  - All scene, script, prefab, and asset requests scope to `/api/projects/<slug>/**` via the local Node.js Project Brain ([project-server.md](../tools/project-server.md)).

## 2. Zero-overflow `File / Edit / View` menu bar

To eliminate horizontal toolbar clipping on narrower viewports or split-screen sessions (e.g., when browser DevTools are docked beside the viewport):

- **Compact desktop-IDE menu bar:** Infrequent and secondary actions (project operations, save/export, undo/redo/clipboard, panel toggles, viewport overlays, scene audit, command palette) are grouped under concise **`File`**, **`Edit`**, and **`View`** dropdown menus at the top left of the chrome bar.
- **Essential viewport strip:** Only high-frequency transform tools (`Q/W/E/R`), space/snap toggles, Play/Stop transport, and the Project Switcher remain pinned on the compact top strip, with responsive flex spacing so no buttons overflow off the right edge.
- **Keyboard & accessibility:** Menu dropdowns open on click, close on `Escape` or outside click, display current shortcut hints ([commands-shortcuts.md](commands-shortcuts.md)), and share the same command registry as `Ctrl+K`.

## 3. Project Switcher & Loading Screen

- **In-editor Project Switcher:** A compact switcher control in the top bar lists all local projects returned by `GET /api/projects`, highlights the active `<slug>`, lets the user switch projects directly (updating `?project=<slug>`), or jump back to `/hub/` to create a new project.
- **Project Loading Screen:** While the active project's manifest (`project.json`), active scene, scripts, and asset folder index are fetched and hydrated into the WebGL2 runtime, a clean full-viewport loading overlay displays the target project name and current loading stage—preventing unstyled flashes, half-populated inspectors, or clicks on uninitialized scene state.

## 4. Collapsible Left / Right / Bottom panels (`engine/editor/layout.js`)

Building on the persisted clamped 4-zone layout store ([ux-workspace.md](ux-workspace.md)), `engine/editor/layout.js` adds independent collapse/expand state for all three side/bottom docks:

- **Persisted collapse flags:** Tracks `leftCollapsed` (Hierarchy), `rightCollapsed` (Inspector), and `bottomCollapsed` (Asset Browser / Console / Audio Studio / Scripts / Scene Audit) alongside clamped `leftWidth`, `rightWidth`, and `bottomHeight`.
- **Store actions:** Exposes toggle/setter methods for each panel (`toggleLeftCollapsed`, `toggleRightCollapsed`, `toggleBottomCollapsed`, plus `reset()`) that persist quota-safely to `localStorage` and notify subscribers.
- **Viewport reclamation:** Collapsing any panel hides its body cleanly (leaving a slim restore rail or toggle in the **`View`** menu / panel header) and triggers a canvas resize so the WebGL2 viewport immediately expands to fill the reclaimed pixels without distorting aspect ratio.

## 5. Hierarchical Asset Folders & drag-and-drop (`engine/editor/asset-folders.js`)

Replaces the flat v4.0 asset card list ([diagnostics-materials.md](diagnostics-materials.md)) with a full hierarchical folder system inside the bottom Assets tab:

- **Pure folder-tree model (`engine/editor/asset-folders.js`):**
  - Stores a deterministic tree of virtual/project folders rooted at `/` (`Assets`), tracking folder IDs, names, parent folder IDs, sort order, and asset-to-folder assignments.
  - Validates folder names (rejecting empty/duplicate sibling names) and enforces cycle-safe moves (a folder can never be moved into itself or any of its own descendants).
  - Supports breadcrumb path resolution (`Assets / Models / Ships`), current-folder listing, and recursive deletion/re-homing rules.
- **Navigation & direct import:**
  - **Double-click navigation:** Double-clicking a folder card enters that folder; clicking any breadcrumb segment or the parent (`..`) tile navigates back up.
  - **Right-click context menu:** Right-clicking a folder, asset card, or empty grid space opens a contextual menu for **New Folder**, **Rename**, **Delete**, **Move to…**, and **Import into Folder**.
  - **Direct import into folder:** Triggering **Import into Folder** (or dropping local files into the open folder view) imports `.glb`/`.gltf`, texture, audio, or `.js` script assets and assigns them directly to the active/target folder instead of dumping them at root.
- **HTML5 drag-and-drop reorder & move:**
  - Asset cards and folder tiles are draggable via native HTML5 Drag and Drop (`draggable="true"`, `dragstart`, `dragover`, `dragleave`, `drop`) with clear drop-target highlights.
  - Dropping an asset or folder onto a target folder tile (or breadcrumb segment) moves it into that folder via `engine/editor/asset-folders.js`.
  - Dropping an asset or folder before/after a sibling tile reorders items deterministically within the current folder.

## 6. Blender-style right-click Add menu on Hierarchy

To keep the Hierarchy panel focused on the scene tree instead of static creation buttons:

- **Reclaimed outliner header:** Removes the bulky multi-row `+Sphere / +Box / +Ring / +Empty / +Cam / +Sun / +Point / +Spot / +Add Prefab...` button grid from the top of the Hierarchy panel.
- **Contextual Add menu:** Right-clicking anywhere in the Hierarchy tree (or clicking a compact `+ Add` trigger) opens a categorized Blender-style **Add** menu:
  - **Mesh Primitives:** Sphere, Box, Torus/Ring, Plane/Platform
  - **Lights:** Sun Light, Point Light, Spot Light
  - **Cameras & Empties:** Empty GameObject, Player Camera
  - **Prefabs & Rigs:** Built-in & user-authored prefabs, Three-Point Lights, Orbit Showcase
- **Parent-aware insertion:** When invoked by right-clicking an existing entity in the outliner, newly added objects can be created cleanly at root or parented under the clicked entity while respecting the v1 hierarchy depth cap of 16.

## Required tests

Unit tests in `tests/editor/` verify:
- `engine/editor/layout.js`: `leftCollapsed`, `rightCollapsed`, and `bottomCollapsed` toggles, sanitization, clamping, persistence, and `reset()`.
- `engine/editor/asset-folders.js`: folder creation, duplicate/invalid name rejection, double-click navigation paths & breadcrumbs, direct import folder assignment, drag-and-drop move & sibling reorder, and cycle-prevention when moving folders.
- Server routing tests in `tests/tools/`: `/` -> `/hub/`, `/hub` -> `/hub/`, and `/editor` -> `/editor/` redirects.
- See [E4.1-hub-assets-ux.md](../../roadmap/E4.1-hub-assets-ux.md) for the full v4.1 verification checklist and handoff.
