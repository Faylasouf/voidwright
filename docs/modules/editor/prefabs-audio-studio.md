# User Prefabs, Components, Play-in-Editor, Audio Studio & Pro Controls

> Module: `editor` · Parent: [INDEX](INDEX.md) · Read this when: you work on user prefabs, modular entity components, array spawners, Play-in-Editor snapshot/restore, Audio Studio, lighting controls, texture library, or auto-grouped glTF imports

This document covers the pure-JS, Node-testable Pro Studio editor subsystems added in **E2** ([E2-pro-studio-50.md](../../roadmap/E2-pro-studio-50.md)). All modules live under `engine/editor/*` with zero DOM or WebGL2 dependencies; `web/editor/*` renders their state into the 4-zone IDE shell.

---

## User Prefabs (`engine/editor/user-prefabs.js`)

Extends the built-in prefab templates (`engine/editor/prefabs.js` in [history-prefabs.md](history-prefabs.md)) with user-authored reusable prefabs:

- **Create from selection:** Captures a single entity or a complete parent/child subtree (transforms normalized relative to the root, materials, mesh references, and attached components) into a named user prefab definition.
- **Instantiate:** Spawns a fresh copy of any user prefab into the active world with collision-free generated entity IDs, remapped internal parent references, optional placement position, and full world validation + undo snapshot.
- **Manage & persist:** Supports rename, update-from-selection, delete, and JSON serialization inside the project file (`engine/editor/project.js`) and Asset Browser (`engine/editor/asset-browser.js`).

---

## Modular Components & Array Spawners (`engine/editor/components.js`)

Provides a schema-driven inspector and mutation layer for attaching, editing, and detaching gameplay and rendering components on selected entities:

- **Supported component schemas:**
  - **Light / Emissive Lamp:** Configures Point/Spot light properties or promotes an emissive entity into a true scene-illuminating lamp ([lighting-shadows-textures.md](../gfx/lighting-shadows-textures.md)).
  - **Physics:** Collider shape/size (`sphere`/`box`), static/dynamic rigidbody flags, mass, and restitution.
  - **Audio Emitter:** Spatial sound preset, volume, pitch, loop flag, and attenuation radius linked to Audio Studio.
  - **Behaviour:** Built-in procedural motion (`spin`, `orbit`, `bob`) and parameter validation.
- **Array Spawners:**
  - Generates deterministic entity patterns from a source entity or prefab in one undoable transaction:
    - **Linear array:** Count + per-step position/rotation/scale delta.
    - **Grid array:** `rows x cols` (or 3D `x/y/z`) spacing with optional jitter seeded via `engine/core/prng.js`.
    - **Radial / Ring array:** Count, radius, start/sweep angle, and optional outward/inward facing orientation.
  - Enforces hard entity caps (`<= 4,096`) and validates the resulting world before committing so an accidental large count never corrupts the scene.

---

## Play-in-Editor Snapshot & Restore (`engine/editor/play-mode.js`)

Enables testing physics, scripts, behaviours, lighting, and audio live inside the editor viewport without losing authoring state:

- **Lifecycle states:** `edit` -> `playing` <-> `paused` -> `edit` (plus single-frame `step` while paused).
- **Snapshot on Play:** Deep-clones the validated authoring world JSON, active selection IDs, and editor camera state before handing the live runtime copy to the simulation loop.
- **Isolation:** Mutations made by physics, scripts, or runtime events during `playing`/`paused` affect only the live simulation world and never push entries onto `engine/editor/history.js`.
- **Deterministic Restore on Stop:** Stops runtime audio/scripts, discards the simulated world, and restores the exact pre-play world snapshot, selection, and camera transform cleanly.

---

## Audio Studio (`engine/editor/audio-studio.js`)

Pure-JS editor controller over the procedural Web Audio engine (`engine/audio/*`; see [audio/INDEX.md](../audio/INDEX.md)):

- **Procedural SFX Authoring:** Create, edit, duplicate, and preview named synthesized sound presets (waveform, frequency sweep, ADSR envelope, noise/filter parameters) with zero external audio files.
- **Ambient Soundscapes:** Configure layered procedural ambient beds (drone, wind, shimmer, space hum) stored as declarative data in the world/project.
- **Mixer Buses:** Per-bus gain, mute, and solo controls (`master`, `sfx`, `ambient`, `music`) reflected live during editor preview and Play-in-Editor.
- **Spatial Emitters:** Binds authored sound presets to scene entities with attenuation distance and preview triggers.

---

## Lighting Controls (`engine/editor/lighting-controls.js`)

Editor state and transaction helpers driving `engine/gfx/lighting.js` and `engine/gfx/shadows.js`:

- **Sun Rig:** Adjust Sun azimuth, elevation, color, and intensity with quick time-of-day / mood presets (e.g., Noon, Golden Hour, Deep Space, Studio).
- **Scene Lights & Emissive Lamps:** Add/edit/remove Point and Spot lights, toggle `emissiveLamp` illumination on emissive entities, and display live light-slot utilization against the `8`-light hard cap.
- **Shadow Settings:** Toggle shadows on/off, select shadow map resolution/quality tier, and tune shadow intensity, bias, and PCF softness.

---

## Texture Library (`engine/editor/texture-library.js`)

Editor catalog and binding layer for `engine/gfx/textures.js`:

- **Catalog:** Lists built-in procedural textures (checker, grid, panel, noise) alongside user-imported 2D textures and embedded glTF textures, including dimensions and estimated GPU memory usage.
- **Material Binding:** Assigns or clears a texture on a material's albedo slot and adjusts UV tiling/offset in a single undoable transaction.
- **Safe Delete:** Checks `world.materials` for references before removing a texture, preventing dangling texture IDs.

---

## Auto-Grouped glTF Imports

Upgrades the editor glTF import workflow ([import-objects.md](import-objects.md)) so complex multi-mesh `.glb`/`.gltf` assets remain ergonomic in the outliner and viewport:

- **Single Root Group:** Multi-node or multi-primitive glTF imports are automatically wrapped under one named parent group entity (`parent` references set cleanly, respecting the max hierarchy depth of `16`). Selecting or transforming the root group moves, rotates, or scales the entire imported model as a unit.
- **UV & Texture Preservation:** Imports vertex UV attributes (`TEXCOORD_0`) and embedded base-color textures into the project's Texture Library and material slots automatically.
- **Budget & Safety Checks:** Continues to route through the shared world parser and validator, surfacing triangle-count and texture-memory warnings before committing to undo history; invalid files leave the project untouched.

---

## Invariants & Required Tests

- **Pure ES modules:** Every file under `engine/editor/*` must run in plain Node with zero DOM, WebGL2, or Web Audio globals required (audio preview adapters inject a mock or browser Web Audio host).
- **Validator & undo discipline:** All authoring mutations (user prefabs, components, array spawners, lighting controls, texture bindings, auto-grouped glTF imports) validate against [validation-limits.md](../world/validation-limits.md) and commit atomic undo snapshots; Play-mode simulation never mutates the pre-play snapshot.
- **Tests:** Unit tests in `tests/editor/` cover user prefab capture/instantiation/ID remapping, component attach/edit and linear/grid/radial array spawners, Play/Pause/Step/Stop exact snapshot restore, Audio Studio preset/bus state, lighting-slot cap enforcement, texture safe-delete, and auto-grouped glTF parent hierarchy invariants.
