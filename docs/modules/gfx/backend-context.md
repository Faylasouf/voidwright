# Backend, context creation and context loss

> Module: `gfx` · Parent: [INDEX](INDEX.md) · Read this when: you create the GL context, add a GPU call, or handle lost context


All GPU calls go through `backend-gl2.js` with a small surface (create buffer/texture/program/VAO, draw, set state). This keeps a later WebGPU backend possible; it is **not** a task now.

For M1.1, `createBackend(canvas)` requests only WebGL2 with the attributes below and returns `null` when unavailable. Its `resize`, `setClearColor`, and `clear` methods keep the GL context private to gfx. The engine displays the plain unsupported message and does not start a loop when the backend is unavailable.

## Context
- `getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'default', preserveDrawingBuffer: false })`.
- If null, show a plain message (`This browser does not support WebGL2.`) and stop.

## Context loss (M1.2)
- On `webglcontextlost`, prevent the browser default, stop the engine loop and skip clearing.
- On `webglcontextrestored`, restore viewport and clear colour from backend state, rebuild GPU resources as they are introduced, and resume only when the engine was running.
- Public engine helper `forceContextLoss()` is guarded and returns `false` when the context is already lost or `WEBGL_lose_context` is unavailable.
- Future GPU resources are recreated from CPU state on restoration.

## Robustness
Handle DPR and orientation changes without recreating the canvas. Check each extension used and degrade, never crash. No `getError` in release builds.

## World swap and resource lifetime
Create and release every GPU object through the backend. On a valid world swap, release the old world's GPU resources before building the new world and re-bake the sky from its settings. A lifecycle test loads world A, then B, then A fifty times and verifies stable GPU object counts.
