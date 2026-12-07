# MASTER: Voidwright engine docs (start here)

**Voidwright** is a Unity-style, browser-based game engine: a desktop-first editor, a smaller runtime, a scene format and an exporter for self-contained game bundles. The owner builds the first game; a separate future platform is not a dependency.

## The 3-step navigation protocol

1. **Route.** Find your task in the routing table below and open that module's `INDEX.md`.
2. **Narrow.** The INDEX lists small child docs, each with a "Read when" line. Read **only** the ones that match your task. Note the module's *Depends on* and *Must never* lines.
3. **Act, then close the loop.** Make the change, update the child doc(s) you touched **in the same change**, run `node docs/check-docs.mjs`, write a handoff note ([HANDOFF-TEMPLATE](docs/process/HANDOFF-TEMPLATE.md)).

If a task touches several modules, start with the module that **owns the data** you are changing, then read the INDEX of each other module involved. If nothing fits, or the docs are silent or ambiguous: **stop and ask the owner**. Never invent a format or API silently.

## Routing table

| If your task is about... | Open |
|---|---|
| Add, fix or edit **vectors, matrices, quaternions, bounds, frustum** | [docs/modules/math/INDEX.md](docs/modules/math/INDEX.md) |
| Random numbers, assertions, timing utilities | [docs/modules/core/INDEX.md](docs/modules/core/INDEX.md) |
| **World/scene file** format, validation, limits, compiler, `.vwld` reader or glTF import | [docs/modules/world/INDEX.md](docs/modules/world/INDEX.md) |
| Runtime entities, transforms, **behaviours** (spin/orbit/bob), culling, LOD | [docs/modules/scene/INDEX.md](docs/modules/scene/INDEX.md) |
| Anything that **draws**: shaders, stars, nebula sky, lighting, passes, GL context, quality tiers, performance budgets | [docs/modules/gfx/INDEX.md](docs/modules/gfx/INDEX.md) |
| Mouse/touch/keyboard input, camera controls | [docs/modules/input/INDEX.md](docs/modules/input/INDEX.md) |
| Colliders, spatial hash, rigidbody solver, raycasting | [docs/modules/physics/INDEX.md](docs/modules/physics/INDEX.md) |
| Procedural Web Audio synth, mixer, spatial sound, ambient | [docs/modules/audio/INDEX.md](docs/modules/audio/INDEX.md) |
| Main loop, engine entry point/API, debug HUD, governor wiring | [docs/modules/app/INDEX.md](docs/modules/app/INDEX.md) |
| Game bundle loading, scene swapping or runtime/editor boundaries | [docs/modules/runtime/INDEX.md](docs/modules/runtime/INDEX.md) |
| JavaScript game scripts, lifecycle or the engine API | [docs/modules/scripting/INDEX.md](docs/modules/scripting/INDEX.md) |
| Project export/build or game-bundle manifests | [docs/modules/export/INDEX.md](docs/modules/export/INDEX.md) |
| Future hosting, sandboxing, metering or payments | [docs/modules/platform/INDEX.md](docs/modules/platform/INDEX.md) |
| Legacy links to older user-world/platform notes | [docs/modules/users/INDEX.md](docs/modules/users/INDEX.md) |
| Command-line tools: compile-world, inspect-world, model import, local server | [docs/modules/tools/INDEX.md](docs/modules/tools/INDEX.md) |
| The pages we ship (viewer), **self-hosting**, no-CDN rules | [docs/modules/web/INDEX.md](docs/modules/web/INDEX.md) |
| The browser game **editor**: panels, importing, picking, gizmos, save/load | [docs/modules/editor/INDEX.md](docs/modules/editor/INDEX.md) |
| What to build next, task acceptance criteria | [docs/roadmap/INDEX.md](docs/roadmap/INDEX.md) |
| Workflow, definition of done, testing, keeping docs healthy | [docs/process/INDEX.md](docs/process/INDEX.md) |
| Vision, hard constraints, conventions, glossary, past decisions | [docs/project/INDEX.md](docs/project/INDEX.md) |

## Golden rules (never break; details in [PRINCIPLES](docs/project/PRINCIPLES.md))

1. **No external network at runtime.** No CDN, no remote fonts or assets. Only the bundle's own origin unless a later decision allows otherwise.
2. **No runtime dependencies.** Dev tools use Node built-ins only.
3. **WebGL2 only**, plain ES modules, JSDoc, no bundler, no TypeScript step.
4. **Zero allocations per frame** in hot paths ([CONVENTIONS](docs/project/CONVENTIONS.md)).
5. **Scene/world files are data, never code.** JavaScript game logic lives in scripts under the scripting API.
6. **Phone first:** budgets in [perf-budgets](docs/modules/gfx/perf-budgets.md) are a contract for runtime and exported bundles.
7. **Docs are the source of truth.** Change docs and code together.
8. **Ask when unsure.**

## Layer order (imports only point DOWN this list)

```
web/  >  engine/app  >  engine/gfx  >  engine/scene  >  engine/world  >  engine/math  >  engine/core
                         engine/input (beside gfx; depends on core + math)
```
`engine/world` and below must run in plain Node (no GPU, no DOM). The runtime loads bundles; the editor is a consumer of runtime and world APIs.

## Repo layout

```
MASTER.md                  <- you are here
docs/                      <- this documentation tree (+ check-docs.mjs)
engine/{core,math,world,scene,gfx,input,app}/
tools/   web/   worlds/   tests/
```
