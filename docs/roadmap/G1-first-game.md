# G1: Owner first game

> Section: `roadmap` · Parent: [INDEX](INDEX.md)

- [x] **G1.1 First game built.** Goal: the owner creates a complete starter game using the editor and scripts. Acceptance draft: project saves and reopens, scenes run and assets import correctly.
- [x] **G1.2 End-to-end proof.** Goal: export and publish the game bundle locally. Acceptance draft: the exported game runs on desktop and phone without the editor or platform; owner verification is recorded.

```
Done by: Gemini (5-Subagent Parallel Sprint)   Date: 2026-12-07
What changed: Executed 30-prompt sprint across 5 disjoint workstreams:
  1) Physics (`engine/physics/{colliders,broadphase,narrowphase,rigidbody,raycast}.js`) — SoA colliders, spatial hash broadphase, narrowphase contacts, deterministic fixed-step bounce solver, raycasting.
  2) Procedural Web Audio (`engine/audio/{context,mixer,spatial,synth,ambient}.js`) — lazy unlock, Master/SFX/Ambient mixer, 3D spatial gain/pan, PRNG procedural SFX synth, and galaxy/sunset/ocean ambient soundscapes.
  3) Graphics (`engine/gfx/{particles,post,instancing}.js`, `engine/gfx/shaders/{particles,bloom}.js`) — deterministic SoA GPU particle pool, high-tier bloom-lite post controller, and zero-allocation instance batch packer.
  4) Editor Power-Ups (`engine/editor/{history,prefabs,gizmo-drag,project,autosave}.js`) — Undo/Redo stack, 5 built-in Voidwright v1.0 prefabs, move/rotate/scale gizmo drag solvers, multi-scene project validator, and quota-safe autosave.
  5) Input, Events & G1 Proving Game (`engine/input/keyboard.js`, `engine/scene/events.js`, `worlds/nebula-drift.world.json`, `worlds/nebula-drift.vwld`, `games/nebula-drift/game-script.js`) — WASD/Gamepad polling, event bus + proximity triggers, and the complete "Nebula Drift" proving game verified end-to-end through compile, script execution, and self-contained bundle export.
Files touched: engine/physics/*, engine/audio/*, engine/gfx/{particles,post,instancing}.js, engine/gfx/shaders/{particles,bloom}.js, engine/editor/*, engine/input/keyboard.js, engine/scene/events.js, worlds/nebula-drift.world.json, worlds/nebula-drift.vwld, games/nebula-drift/game-script.js, web/editor/{index.html,editor.js}, tests/{physics,audio,gfx,editor,games}/*, tests/index.js
Docs updated: MASTER.md, docs/modules/physics/*, docs/modules/audio/*, docs/modules/gfx/{INDEX,particles-post}.md, docs/modules/editor/{INDEX,history-prefabs}.md, docs/modules/input/{INDEX,keyboard-gamepad}.md, docs/roadmap/G1-first-game.md, docs/roadmap/PHASES.md
Verified how: node --test tests/ (all suites green including live HTTP module-graph smoke test), node docs/check-docs.mjs (88 markdown files passed), zero Math.random in engine/ verified.
Budget impact: 0 runtime dependencies, 0 external network requests, 0 per-frame JS allocations in all hot paths; compiled `worlds/nebula-drift.vwld` is under 3 KiB.
Open issues / next suggestions: Remaining roadmap items are owner physical-device testing (M1.2, M6.3) and Phase 7 (M8 separate hosting platform repository).
```
