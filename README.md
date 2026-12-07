# Voidwright

**A zero-dependency, browser-based 3D game engine and local WebGL2 Studio IDE.**

Voidwright combines a desktop-grade visual editor in the browser with a lightweight Node.js local project server ("the brain") and a phone-first WebGL2 runtime. Clone the repo, run one command, and start building 3D games — no bundler, no TypeScript build step, and zero runtime npm dependencies.

## Highlights

- **Zero Dependencies, Zero Build Step:** Plain JavaScript ES modules + JSDoc, Node.js built-ins only, WebGL2 native rendering.
- **Local Project Hub (`/hub/`):** Create, switch, duplicate, and manage local game projects stored directly on your disk (`projects/<slug>/`) with starter templates (`Empty 3D`, `Space Arena`, `Action Sandbox`, `FPS Room`).
- **Modern 4-Zone Studio IDE:**
  - Collapsible Hierarchy Outliner, Tabbed Inspector (`Entity`, `Materials`, `World`), and Bottom Drawer (`Console`, `Assets`, `Audio Studio`, `Scripts`, `Scene Audit`).
  - Interactive 3D viewport gizmo dragging (`W` Move / `E` Rotate / `R` Scale) with distance-compensated arrows and color-coded X/Y/Z Position, Rotation (Deg), and Scale controls.
  - Enterprise Asset Browser with grouped folders, nested subfolders, right-click direct import, and drag-and-drop reorder/move.
  - Blender-style right-click Add menu, `Ctrl+K` fuzzy Command Palette, Undo/Redo history, custom User Prefabs, and Unity-style Play/Pause/Stop scene restore.
- **3D Graphics, Lighting & Assets:**
  - Library-free glTF 2.0 (`.glb` / `.gltf`) importer that auto-groups imported models under one clean root parent and extracts `TEXCOORD_0` UVs + embedded textures.
  - Blender-style multi-lighting (up to 8 Sun, Point, and Spot lights), true light-emitting Emissive materials, and user-configurable PCF shadows (`Off` / `Low` / `Medium` / `High` + intensity slider).
  - Compact binary `.vwld` world compiler + zero-copy reader with CRC32 integrity checks and standalone game bundle exporter.
- **Gameplay Systems:**
  - Deterministic fixed-step physics (colliders, spatial-hash broadphase, narrowphase, rigidbodies, raycasting).
  - Unity-style `.js` entity script components with inter-object messaging (`sendMessage`, `broadcast`, `onMessage`, `findEntitiesByTag`) and error isolation.
  - Procedural Web Audio synth + custom `.mp3` / `.wav` / `.ogg` audio import + 4-bus mixer.
  - Empty GameObjects and attachable Main Play Cameras.

## Quick Start

**Requirements:** Node.js 18+ and any modern WebGL2 browser (Chrome, Edge, Firefox, Safari).

```bash
git clone https://github.com/<your-username>/voidwright.git
cd voidwright
node tools/serve.js
```

Open **`http://127.0.0.1:8080/`** in your browser — it redirects straight to the **Voidwright Project Hub** (`/hub/`), where you can create a new game project or open an existing one in the Studio IDE.

## Testing & Verification

Voidwright uses Node's built-in test runner (`node:test`) and a zero-dependency documentation link checker:

```bash
# Run the full test suite (engine, physics, audio, editor, API, and live HTTP smoke test)
node --test tests/

# Verify all documentation links and module indexes
node docs/check-docs.mjs
```

## Architecture & Layer Order

Imports only point **down** this stack:

```text
web/  >  engine/app  >  engine/gfx  >  engine/scene  >  engine/world  >  engine/math  >  engine/core
                         engine/input, engine/physics, engine/audio, engine/editor
```

`engine/world` and below run in plain Node.js with zero DOM or GPU dependencies.

## Documentation & Roadmap

- **Start here (Contributors & AI Agents):** [MASTER.md](MASTER.md)
- **Full-Picture Engine Roadmap:** [docs/roadmap/MASTER-ROADMAP.md](docs/roadmap/MASTER-ROADMAP.md)
- **Core Principles & Golden Rules:** [docs/project/PRINCIPLES.md](docs/project/PRINCIPLES.md)
- **Local Project Server & API:** [docs/modules/tools/project-server.md](docs/modules/tools/project-server.md)
- **Inter-Object JS Scripting:** [docs/modules/scripting/inter-object-messaging.md](docs/modules/scripting/inter-object-messaging.md)

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [MASTER.md](MASTER.md) before opening a pull request.

## License

Released under the [MIT License](LICENSE).
