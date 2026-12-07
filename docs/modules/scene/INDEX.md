# Module: scene

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** The runtime world: entities as structure-of-arrays, transforms, behaviours, culling and LOD. No GPU code.

**Owns (code):** `engine/scene/*`

**Depends on:** `core`, `math`, `world`

**Must never:** import `gfx`, `input`, `app` or the DOM; allocate per frame; hold per-entity JS objects in hot loops

**Milestones touching this module:** M3.3

## Child docs (read only what your task needs)

| Doc | Read when |
|---|---|
| [runtime-model.md](runtime-model.md) | you add component data, change transforms, or touch positions |
| [behaviours.md](behaviours.md) | you add or change `spin`, `orbit`, `bob`, or a new behaviour |
| [culling-lod.md](culling-lod.md) | you work on visibility, level of detail or render ordering |

## Related modules

- [world](../world/INDEX.md)
- [gfx](../gfx/INDEX.md)
- [math](../math/INDEX.md)

## Before you finish

1. Update the child doc(s) you changed. If you add or remove a doc, update the table above.
2. Run `node docs/check-docs.mjs` (must pass).
3. Write a handoff note: [HANDOFF-TEMPLATE](../../process/HANDOFF-TEMPLATE.md).
