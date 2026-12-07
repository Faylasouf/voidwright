# Module: gfx

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** Our WebGL2 renderer: backend, passes, sky, stars, entities, lighting, shadows, textures, shaders, quality control.

**Owns (code):** `engine/gfx/*`

**Depends on:** `core`, `math`, `scene`

**Must never:** import `app`, `input`, `web`; hold the only copy of any data (CPU-side world is the source of truth); allocate per frame; load shaders or assets from other origins

**Milestones touching this module:** M1 to M4, M6, G1, E2

## Child docs (read only what your task needs)

| Doc | Read when |
|---|---|
| [backend-context.md](backend-context.md) | you create the GL context, add a GPU call, or handle lost context |
| [passes.md](passes.md) | you add or reorder a render pass |
| [sky-nebula.md](sky-nebula.md) | you touch the background look or its cost |
| [stars.md](stars.md) | you change star generation or drawing |
| [entities-lighting.md](entities-lighting.md) | you draw planets, rings, shards, or change base lighting |
| [lighting-shadows-textures.md](lighting-shadows-textures.md) | you work on Sun/Point/Spot lighting, true emissive lamps, configurable shadows, 2D textures, or the upgraded lit shader |
| [shaders.md](shaders.md) | you write or edit any GLSL |
| [quality-governor.md](quality-governor.md) | you tune quality or performance behaviour at runtime |
| [perf-budgets.md](perf-budgets.md) | you finish ANY renderer or scene task, or risk a budget |
| [particles-post.md](particles-post.md) | you work on GPU particle emitters, high-tier bloom post-processing, or per-instance batching |

## Related modules

- [scene](../scene/INDEX.md)
- [app](../app/INDEX.md)
- [math](../math/INDEX.md)

## Before you finish

1. Update the child doc(s) you changed. If you add or remove a doc, update the table above.
2. Run `node docs/check-docs.mjs` (must pass).
3. Write a handoff note: [HANDOFF-TEMPLATE](../../process/HANDOFF-TEMPLATE.md).
