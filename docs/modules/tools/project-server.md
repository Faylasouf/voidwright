# Node.js Project Brain (`project-server.js` + `serve.js`)

> Module: `tools` · Parent: [INDEX](INDEX.md) · Read this when: running the local Node.js Project Brain, calling `/api/projects/**`, managing local disk projects via `/hub`, or cloning and running the open-source Voidwright repo from GitHub

**Purpose:** Zero-dependency local Node.js backend (`tools/project-server.js`) integrated into `tools/serve.js` that turns Voidwright into a local-first, Unity-Hub-style desktop workspace. It manages multiple game projects on disk under `projects/<slug>/`, exposes a safe REST API under `/api/projects/**`, and serves the `/hub` project launcher alongside `/editor` and the runtime viewer.

---

## Architecture (`tools/project-server.js` + `tools/serve.js`)

- **Zero external dependencies:** Uses only Node.js built-ins (`node:http`, `node:fs`, `node:fs/promises`, `node:path`). No `npm install`, no database daemon, and no external network calls.
- **Single-command server (`tools/serve.js`):**
  - Serves static routes: `/` (viewer), `/hub` (Project Hub launcher), `/editor` (Studio IDE, e.g. `/editor?project=<slug>`), `/engine/*` (ES modules), and `/worlds/*` (built-in sample scenes).
  - Delegates all `/api/projects` and `/api/projects/**` HTTP requests (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) to the request handler exported by `tools/project-server.js`.
  - Sets `Cache-Control: no-cache` so scene edits, `.js` script edits, and asset updates are always read fresh from disk.
- **Layer contract:** `tools/project-server.js` and `tools/serve.js` live strictly in `tools/`. They never import `engine/gfx` or `engine/app` and never require a browser DOM or WebGL context.

---

## Local Disk Layout (`projects/<slug>/`)

Each Voidwright game project is stored as a self-contained, Git-friendly folder under `projects/<slug>/` at the repository root:

```text
projects/
  <slug>/
    project.json        # Project metadata (name, slug, version, defaultScene, createdAt, updatedAt)
    scenes/             # Declarative *.world.json scene files (e.g. main.world.json)
    scripts/            # Unity-style *.js entity script files (e.g. shooter.js, target.js)
    assets/             # Imported .glb/.gltf models, textures (.png/.jpg/.webp), audio (.mp3/.wav/.ogg)
    prefabs/            # Saved reusable user prefab JSON files (*.prefab.json)
```

- **Plain files on disk:** Every scene, script, prefab, and asset is a regular file so developers can version-control their game with Git, edit `.js` scripts in VS Code or any external editor, and reload straight into Voidwright Studio.
- **No browser storage limits:** Storing projects on local disk removes `localStorage` quota bottlenecks for large `.glb` models, textures, and custom audio clips.

---

## REST API Endpoints (`/api/projects/**`)

All JSON endpoints accept and return `application/json; charset=utf-8`. Binary asset endpoints stream raw bytes with appropriate `Content-Type` headers.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/projects` | List all valid projects found under `projects/` (returns metadata summaries sorted by last modified). |
| `POST` | `/api/projects` | Create a new project (`{ name, slug?, template? }`), scaffold `project.json`, `scenes/`, `scripts/`, `assets/`, `prefabs/`, and seed an initial `scenes/main.world.json`. |
| `GET` | `/api/projects/:slug` | Fetch `project.json` plus a directory manifest of scenes, scripts, assets, and prefabs. |
| `PATCH` / `PUT` | `/api/projects/:slug` | Update `project.json` metadata (display name, default scene, description, tags). |
| `DELETE` | `/api/projects/:slug` | Delete a project directory under `projects/:slug`. |
| `GET` | `/api/projects/:slug/scenes` | List `.world.json` scene files in `projects/:slug/scenes/`. |
| `GET` | `/api/projects/:slug/scenes/:file` | Read a specific scene JSON file. |
| `PUT` | `/api/projects/:slug/scenes/:file` | Create or overwrite a scene JSON file on disk. |
| `DELETE` | `/api/projects/:slug/scenes/:file` | Remove a scene file. |
| `GET` | `/api/projects/:slug/scripts` | List `.js` script files in `projects/:slug/scripts/`. |
| `GET` | `/api/projects/:slug/scripts/:file` | Read a `.js` script file (served as `text/javascript; charset=utf-8` so same-origin browser ES module loading remains CSP-safe). |
| `PUT` | `/api/projects/:slug/scripts/:file` | Create or save a `.js` script file. |
| `DELETE` | `/api/projects/:slug/scripts/:file` | Delete a `.js` script file. |
| `GET` | `/api/projects/:slug/assets` | List imported models, textures, and audio files in `projects/:slug/assets/`. |
| `GET` | `/api/projects/:slug/assets/:file` | Serve an asset file with its detected MIME type. |
| `POST` / `PUT` | `/api/projects/:slug/assets/:file` | Upload/save an asset file into `projects/:slug/assets/`. |
| `DELETE` | `/api/projects/:slug/assets/:file` | Delete an asset file. |
| `GET` | `/api/projects/:slug/prefabs` | List user prefabs in `projects/:slug/prefabs/`. |
| `GET` | `/api/projects/:slug/prefabs/:file` | Read a prefab JSON definition. |
| `PUT` | `/api/projects/:slug/prefabs/:file` | Save or update a prefab JSON definition. |
| `DELETE` | `/api/projects/:slug/prefabs/:file` | Delete a prefab file. |

---

## Path-Traversal & Security Guardrails

Because `tools/project-server.js` reads and writes files on the local filesystem, every request enforces strict containment rules:

1. **Slug validation:** Project slugs must match a strict lowercase identifier pattern (`^[a-z0-9][a-z0-9-_]{0,63}$`). Any slug containing `.`, `..`, `/`, `\`, `%`, or whitespace is rejected with `400 Bad Request`.
2. **Filename validation:** Scene, script, asset, and prefab filenames must be single-segment basenames with no path separators (`/`, `\`), no `..` traversal sequences, no null bytes (`\0`), and no leading dots (`.` dotfiles).
3. **Canonical root containment:** Before any `fs` call, the server computes `resolved = path.resolve(allowedRoot, safeRelPath)` and verifies `resolved.startsWith(allowedRoot + path.sep)`. Any escape attempt immediately returns `403 Forbidden`.
4. **Allowed extensions & body caps:** Script endpoints only permit `.js` files; scene and prefab endpoints permit `.json` (including `.world.json` / `.prefab.json`); request bodies are size-bounded to prevent accidental memory exhaustion.
5. **No arbitrary command execution:** The Project Brain performs only structured file I/O within `projects/`—it never spawns shells or executes user scripts on the Node server.

---

## Open-Source GitHub Workflow

Anyone cloning Voidwright from GitHub can go from a fresh checkout to building and running 3D games in under a minute with zero package installation:

1. **Clone the repository:**
   ```bash
   git clone <voidwright-repo-url>
   cd voidwright
   ```
   Requires **Node.js 18+** (built-ins only; no `npm install` needed).

2. **Start the local Project Brain & dev server:**
   ```bash
   node tools/serve.js
   ```
   Listens on `http://0.0.0.0:8080` by default (override with `PORT=3000 node tools/serve.js`).

3. **Open the Project Hub (`/hub`):**
   Navigate to `http://localhost:8080/hub` in any WebGL2-capable desktop browser.

4. **Create or open a game project:**
   - Click **New Project** to scaffold `projects/<slug>/` with `project.json`, `scenes/`, `scripts/`, `assets/`, and `prefabs/`.
   - Click any existing project card to open it directly in Voidwright Studio (`/editor?project=<slug>`).

5. **Author, script, playtest, and export:**
   - Build scenes, import `.glb` models and custom audio into `projects/<slug>/assets/`, and attach Unity-style `.js` scripts from `projects/<slug>/scripts/` (see [inter-object-messaging.md](../scripting/inter-object-messaging.md)).
   - Press **Play** inside `/editor` to test live gameplay with non-destructive restore on **Stop**.
   - Export a self-contained static web bundle with `tools/export-bundle.js` when ready to ship.

---

## Related Docs

- [serve-inspect.md](serve-inspect.md) — static dev server flags and `.vwld` inspection
- [inter-object-messaging.md](../scripting/inter-object-messaging.md) — Unity-style `.js` script attachment and inter-object messaging
- [E4-project-hub-redesign-100.md](../../roadmap/E4-project-hub-redesign-100.md) — E4 100-prompt milestone handoff
