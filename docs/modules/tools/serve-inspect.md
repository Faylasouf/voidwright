# serve and inspect-world

> Module: `tools` · Parent: [INDEX](INDEX.md) · Read this when: you run the dev server or inspect a `.vwld`


## `serve.js`
Tiny `node:http` static server for `web/`; start it with `node tools/serve.js`. It listens on `0.0.0.0:8080` by default; set `PORT` to change the port. `/engine/*` serves only from `engine/` and `/worlds/*` serves only from `worlds/` so the viewer can load its same-origin ES module graph and bundled `.world.json` presets without exposing the rest of the repository. It serves `.js`, `.html`, and `.json` with their UTF-8 MIME types and `.vwld` as `application/octet-stream`; unknown extensions also use `application/octet-stream`. Responses include `Cache-Control: no-cache`, and requested paths are kept inside their respective roots.

## `inspect-world.js`
Planned (M5): prints a summary of a `.vwld` or `.world.json`: chunks and sizes, entity/mesh/star counts, limits used, and validation result.
