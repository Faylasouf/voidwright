# Glossary

> Section: `project` · Parent: [INDEX](INDEX.md) · Read this when: a term in the docs is unclear


- **Project:** the editable game being built in the editor: scenes, assets, scripts and settings.
- **Scene:** a level played at runtime. In older docs, “world” means scene.
- **Game bundle:** the exported, publishable build: entry page, runtime code, compiled scenes, assets and manifest.
- **Runtime:** the player that loads a game bundle and runs its scenes and scripts.
- **Editor:** the desktop-first browser UI developers use to edit projects and scenes.
- **Platform:** a separate future hosted service for listings, uploads, metering and payments.
- **World:** legacy term for scene and the name used by existing `.world.json` and `.vwld` formats; not renamed yet.
- **Entity:** an object in a scene (planet, star, ring, shard).
- **Source format:** `*.world.json`, human-editable scene source.
- **Compiled format:** `*.vwld`, compact binary scene data.
- **Backend:** the thin layer that talks to WebGL2.
- **Tier:** low / medium / high quality preset, auto-chosen and adjusted at runtime.
- **Governor:** the runtime controller that adjusts render scale and tier from frame time.
- **Camera-relative rendering:** subtract the camera position in 64-bit on the CPU before sending 32-bit data to the GPU.
- **Bake:** render something once at load instead of every frame.
- **Handoff note:** the record an agent writes when finishing a task.
