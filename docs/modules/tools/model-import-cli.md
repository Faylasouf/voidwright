# Model import CLI

> Module: `tools` · Parent: [INDEX](INDEX.md) · Read this when: you add or change the glTF import command

Implemented in `tools/import-model.js` (Node built-ins only):
`node tools/import-model.js <model.glb | model.gltf>`.

Parses glTF 2.0 `.glb` or `.gltf` through `engine/world/gltf-import.js`, enforces v1 validation limits, prints mesh/vertex/triangle/entity counts and any unsupported-feature warnings, and exits non-zero on error.
