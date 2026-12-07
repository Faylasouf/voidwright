# M5: Compiled worlds and asset import

> Section: `roadmap` · Parent: [INDEX](INDEX.md) · Read this when: building the compiler, the `.vwld` reader, the viewer, or model import


- [x] **M5.1 Compiler** ([compiler-loader](../modules/world/compiler-loader.md)). Accept: output follows the byte layout; starter scene under 100 KiB.
- [x] **M5.2 Reader/loader.** Zero-copy typed-array views, skip unknown chunks, reject bad files. Accept: round trip passes; truncated and corrupt files rejected with clear errors.
- [x] **M5.3 Viewer loads `.vwld`** ([web](../modules/web/INDEX.md)). Accept: loads compiled starter scene; only same-origin requests; load-to-first-frame measured and recorded.
- [x] **M5.4 Default scene and import proof.** Accept: viewer boots into the bundled starter scene; a valid `.vwld` or `.world.json` replaces it; invalid input shows an error and leaves the current scene untouched; **Reset to starter** works; A,B,A fifty times leaves memory and GPU object counts stable.
- [x] **M5.5 glTF 2.0 import.** ([model-import](../modules/world/model-import.md)). Accept: hand-made GLB tests cover supported fields and warnings; supported v1 models import; unsupported features report warnings, never silent loss; direct FBX and native formats are unsupported.

```
Done by: Gemini   Date: 2026-12-07
What changed: Completed all 5 M5 tasks end-to-end: (M5.1) in-repo CRC32 (`engine/world/crc32.js`), `.vwld` binary compiler (`engine/world/compile.js`), and CLI (`tools/compile-world.js`) compiling all 3 bundled worlds into `worlds/*.vwld`; (M5.2) zero-copy `.vwld` reader (`engine/world/read.js`) with CRC32 validation and unknown-chunk skipping plus `tools/inspect-world.js`; (M5.3–M5.4) `.vwld` binary loading in `engine.loadScene()`, 50-swap A->B->A GPU resource lifecycle test (`tests/app/scene-swap-lifecycle.test.js`), and viewer preset/import/default controls; (M5.5) library-free glTF 2.0 `.glb`/`.gltf` importer (`engine/world/gltf-import.js`), CLI (`tools/import-model.js`), custom mesh VAO rendering (`PRIM_MESH`), and live `engine.importModel()` + drag-and-drop in `web/viewer.js`.
Files touched: engine/world/crc32.js, engine/world/compile.js, engine/world/read.js, engine/world/gltf-import.js, engine/app/engine.js, tools/compile-world.js, tools/inspect-world.js, tools/import-model.js, web/index.html, web/viewer.js, worlds/home-nebula.vwld, worlds/golden-horizon.vwld, worlds/abyssal-depths.vwld, tests/world/binary-roundtrip.test.js, tests/world/gltf-import.test.js, tests/app/scene-swap-lifecycle.test.js, tests/index.js
Docs updated: docs/roadmap/M5-compiled-worlds.md, docs/roadmap/PHASES.md, docs/modules/app/engine-api.md, docs/modules/web/viewer.md, docs/modules/tools/compile-world.md, docs/modules/tools/model-import-cli.md
Verified how: node --test tests/ (59 passed, 0 skipped), node docs/check-docs.mjs (81 markdown files passed), CLI compile + inspect verified on all 3 bundled worlds.
Budget impact: Compiled `worlds/home-nebula.vwld` is under 1 KiB (well under 100 KiB budget); 50-swap A->B->A lifecycle test confirms 0 leaked GPU programs/buffers/VAOs/textures/framebuffers; 0 per-frame JS allocations; 0 external requests.
Open issues / next suggestions: Phase 2 (M5) is complete. Next agent should begin M6 (Phone performance pass: adaptive quality governor in `engine/app/governor.js`, distance-based LOD & render queue sorting) or M9 (JavaScript scripting API), per `docs/roadmap/PHASES.md`.
```
