# Viewer page

> Module: `web` · Parent: [INDEX](INDEX.md) · Read this when: you build or change the page that shows a world


`web/index.html` + `web/viewer.js`: a full-screen WebGL2 canvas, plain WebGL2-unavailable message area, zero-allocation debug HUD (`H` key or 3-finger tap), and a plain-DOM developer control bar (no UI framework). The viewer uses `viewport-fit=cover`, respects safe areas, and disables touch gestures and page scrolling.

## Implemented developer controls
- **Preset switcher:** loads compiled same-origin `.vwld` bundles (`/worlds/home-nebula.vwld`, `/worlds/golden-horizon.vwld`, `/worlds/abyssal-depths.vwld`) via `engine.loadScene(url)`.
- **Import World:** local `.vwld` or `.world.json` file picker and drag-and-drop. Invalid files show an error toast and leave the active world untouched.
- **Import 3D (`.glb`):** local `.glb` / `.gltf` file picker and drag-and-drop using `engine.importModel(file)`, displaying triangle count and any unsupported-feature warnings.
- **Set Default / Reset Starter:** persists the active valid world to `localStorage` so reloading boots into the chosen default, or resets back to the bundled starter world.
- **Grid (`G`) & HUD (`H`):** toggles the Unity-style infinite ground grid and the performance HUD.

Per ADR 0015, world loading accepts only a user-picked local file or a same-origin URL; cross-origin URLs are rejected.
