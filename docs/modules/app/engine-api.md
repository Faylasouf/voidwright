# Public engine API

> Module: `app` · Parent: [INDEX](INDEX.md) · Read this when: you expose or consume the engine from a page, tool, or later the editor


## Implemented surface (M1–M5)
```js
const engine = createEngine({ canvas, onSceneLoaded, onSceneError });
engine.start();
engine.stop();
engine.forceContextLoss();          // debug helper via WEBGL_lose_context
engine.toggleHud();                 // returns boolean
engine.setHudVisible(visible);
engine.toggleGrid();                // Unity-style infinite XZ ground grid (G key)
engine.setGridVisible(visible);
engine.isGridVisible();
await engine.loadScene(input);      // object | JSON | .vwld ArrayBuffer/Uint8Array | File/Blob | same-origin URL
await engine.importModel(input);    // glTF 2.0 .glb/.gltf File/Blob/ArrayBuffer/JSON -> merges into active world
engine.resetToStarter();            // clears saved default and loads bundled Home nebula
engine.setAsDefault();              // saves active valid world to localStorage
engine.clearDefault();
engine.getCurrentWorldMeta();       // { name, author, entities, meshes, stars, isCustomDefault }
engine.getResourceCounts();         // { programs, buffers, vaos, textures, framebuffers }
engine.stats;                       // read-only: fps, frameMs, frameMsMax, drawCalls, triangles, renderScale, tier
```

Keep this surface small and stable; the viewer uses only this public API. Candidate worlds (`.world.json` or `.vwld`) and imported glTF models are validated before mutating the active scene. Invalid input leaves the active scene and its GPU resources untouched and invokes `onSceneError`. Valid swaps release old GPU resources before rebuilding, keeping counts stable across repeated swaps.
