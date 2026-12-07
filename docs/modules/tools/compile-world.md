# compile-world

> Module: `tools` · Parent: [INDEX](INDEX.md) · Read this when: you build or change the compile CLI


Implemented in `tools/compile-world.js` (Node built-ins only):
`node tools/compile-world.js worlds/home-nebula.world.json -o worlds/home-nebula.vwld`.

Validates first via `engine/world/validate.js`, compiles via `engine/world/compile.js`, prints counts, compiled byte size, and any warnings against recommended limits, and exits non-zero on any validation or I/O error.
