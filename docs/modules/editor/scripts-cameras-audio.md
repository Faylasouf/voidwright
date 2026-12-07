# Entity Scripts, Empty GameObjects, Attachable Cameras & Custom Audio Import

> Module: `editor` · Parent: [INDEX](INDEX.md) · Read this when: you work on Unity-style entity script components & Script Studio, Empty GameObjects, attachable player/scene cameras, or custom `.mp3`/`.wav`/`.ogg` audio import in Audio Studio

This document covers the Unity-style gameplay authoring and media-import subsystems added in **E3** ([E3-perf-scripts-gizmos-100.md](../../roadmap/E3-perf-scripts-gizmos-100.md)). All controllers live in pure, Node-testable ES modules under `engine/editor/*` and integrate with `engine/scripting/*`, `engine/audio/*`, and `web/editor/*` without external dependencies.

---

## Unity-Style Entity Scripts & Script Studio (`engine/editor/script-components.js`)

Brings a Unity-style component scripting workflow to the browser editor on top of Voidwright's sandboxed scripting runtime ([scripting/INDEX.md](../scripting/INDEX.md)):

- **Declarative Script Attachments:** Any entity can attach one or more script component records stored as serializable metadata (`scriptId`, `enabled`, `template`, `params`, and optional inline/project script source reference) while keeping world JSON files data-only at rest (Golden Rule 5: scene files store script bindings/metadata, never arbitrary unvalidated `eval` strings at load time).
- **Built-In Behavior Templates:** Ships ready-to-attach starter templates for rapid game prototyping (e.g., player WASD/arrow movement controller, camera follow/look-at, rotator/oscillator, trigger/collectible, and custom lifecycle skeleton with `onStart(ctx)`, `onUpdate(ctx, dt)`, `onCollision(ctx, other)`, and `onDestroy(ctx)`).
- **Script Studio Authoring Controller:**
  - Create, rename, edit, enable/disable, duplicate, and detach scripts per entity or across the project script library.
  - Exposes typed inspector parameters (`number`, `boolean`, `string`, `vec3`, `entityRef`) so designers can tune speed, jump force, or target entities directly in the Entity Inspector without editing code.
  - Performs static syntax/API validation before Play-in-Editor registration, routing runtime exceptions cleanly to the editor Console (`engine/editor/console.js`) without crashing the viewport or corrupting the pre-play snapshot.

---

## Empty GameObjects & Attachable Player Cameras (`engine/editor/scene-objects.js`)

Provides first-class Unity-style structural and camera entities in the hierarchy and inspector:

- **Empty GameObjects (`kind: 'empty'` / group nodes):**
  - Spawnable directly from the Hierarchy toolbar, context menu, or Command Palette (`+ Empty GameObject`).
  - Zero draw calls and zero triangle cost—acts as a pure transform pivot, folder/grouping root for multi-part prefabs and `.glb` imports, spawn point, trigger anchor, or script host.
  - Supports parent/child hierarchy nesting within the hard depth cap (`<= 16`, [validation-limits.md](../world/validation-limits.md)).
- **Attachable Player & Scene Cameras (`camera` component / camera entities):**
  - Create standalone Camera entities or attach a Camera component to any entity (such as a Player Empty GameObject or ship hull) for first-person, third-person follow, or fixed-angle viewpoints.
  - Configurable camera parameters: `fov` (clamped to safe finite bounds), `near`/`far` clip planes, `isMain` (active Play-mode camera flag), local offset/look-at target, and optional follow smoothing.
  - **Main Camera Switching:** Enforces at most one `isMain: true` camera at a time (setting a new main camera clears the flag on the previous one), provides a "Preview Camera" toggle in Edit mode, and automatically hands viewport control to the active player camera during Play-in-Editor, restoring the editor orbit camera cleanly on Stop.

---

## Custom Audio Import in Audio Studio (`engine/editor/audio-studio.js`)

Extends the procedural Audio Studio ([prefabs-audio-studio.md](prefabs-audio-studio.md), [audio/INDEX.md](../audio/INDEX.md)) to support user-uploaded audio files alongside built-in procedural SFX and ambient presets:

- **Supported Formats:** Imports local `.mp3`, `.wav`, and `.ogg` files via file picker or drag-and-drop with MIME/extension validation and size guardrails aligned to phone-first memory budgets ([perf-budgets.md](../gfx/perf-budgets.md)).
- **Unified Clip Catalog:** Registered custom audio clips appear alongside built-in procedural clips (`chime`, `laser`, `thrust`, `space-drone`, etc.) in `listClips()`, tagged by source (`procedural` vs. `custom`) and category (`sfx`, `music`, `ambient`).
- **Decode, Preview & Mixer Routing:**
  - Lazily decodes uploaded binary audio via Web Audio `decodeAudioData` (with clean mock/test-double support in Node) and caches decoded buffers by clip ID so repeated previews do not re-decode.
  - Routes custom clips through the existing 4-bus mixer (`master`, `sfx`, `music`, `ambient`) with volume, mute, loop, and pitch/gain controls.
- **Spatial Emitters & Safe Asset Handling:**
  - Custom clips can be bound directly to any entity's spatial `audio` emitter component (for footsteps, engine loops, ambient zones, or voice cues).
  - Integrates with `engine/editor/fast-state.js` and `engine/editor/history.js` so large imported audio blobs are never deep-cloned on every unrelated entity transform edit, and safe-delete checks prevent removing a clip still referenced by a scene emitter.

---

## Invariants & Required Tests

- **Pure ES modules & headless testability:** `engine/editor/script-components.js`, `engine/editor/scene-objects.js`, and `engine/editor/audio-studio.js` must execute in plain Node without DOM, WebGL2, or browser Web Audio globals.
- **Zero external runtime dependencies:** Custom audio import uses native browser `FileReader`/`ArrayBuffer` + Web Audio `decodeAudioData` only; Script Studio uses plain DOM/CSS and the built-in `engine/scripting/` runner.
- **Non-destructive Play-in-Editor:** Player camera handoff, entity scripts, and custom audio playback run strictly against the live Play snapshot and tear down cleanly on Stop.
- **Tests:** Unit tests in `tests/editor/` cover script component attach/detach/param validation/template instantiation, Empty GameObject creation and hierarchy rules, attachable camera `isMain` exclusivity and parameter clamping, and custom `.mp3`/`.wav`/`.ogg` registration, validation, preview routing, and safe delete.
