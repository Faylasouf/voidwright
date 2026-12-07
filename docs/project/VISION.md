# Vision and non-goals

> Section: `project` · Parent: [INDEX](INDEX.md) · Read this when: you need to know what Voidwright is for, or whether a feature is in scope


Voidwright is a Unity-style game engine for the browser. It provides a desktop-first browser editor, a smaller browser runtime, an exporter for publishable game bundles, and a dark-purple starter scene with its own renderer and scene format.

## Product model
- **Project:** what developers create and edit; may contain scenes, assets, scripts and engine settings.
- **Editor:** the browser UI for building projects, editing scenes and importing assets.
- **Runtime:** loads and runs exported games in desktop and phone browsers.
- **Scene:** a level. Older docs may call this a “world”; existing `.world.json` and `.vwld` names remain unchanged.
- **Exporter:** compiles a project into a self-contained game bundle that can be published online.
- **Platform:** a separate future project for hosting and business services; it is not required by the engine.

The owner builds their own first game end to end. That demo proves editing, scripting, runtime loading, export and publishing readiness.

**Working name:** Voidwright (rename any time).

## Non-goals for now
- Multiplayer and an engine-operated backend.
- WebGPU (the backend interface keeps it possible, not built).
- Direct FBX or `.blend`/`.max` import; users export to glTF.
- Photorealism. The look is stylised, atmospheric and cheap.
- Copy protection in exported bundles.
- A platform dependency in the engine or runtime.

## Reference prototype
An earlier throwaway prototype (an editor UI over three.js) exists. Use it **only** as a UX reference for editor panels and the starter solar system. Never copy its code or its dependency.
