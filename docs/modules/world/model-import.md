# glTF model import

> Module: `world` · Parent: [INDEX](INDEX.md) · Read this when: importing a 3D model or changing asset limits

The v1 pipeline imports glTF 2.0 `.glb` and `.gltf` with our own parser and no libraries.

## Supported v1 subset
- Triangle meshes.
- Node hierarchy with TRS transforms.
- Base colour.
- Vertex colours.
- Normals.

## Not supported in v1
Textures, animations, skins, cameras, lights, sparse accessors and extensions. Unsupported features produce warnings in an import report; they are never silently lost.

## Limits and report
Enforce the world validation limits and warning thresholds. Emit a triangle-budget warning before a model is accepted. GLB and JSON glTF use the same import report format.

## GLB layout
Read the 12-byte header, JSON chunk and BIN chunk. Reject malformed lengths, truncated chunks and unsupported binary encodings with a clear error.

## Tests
Build tiny hand-made GLB fixtures inside the test file; test supported fields and every unsupported warning category.
