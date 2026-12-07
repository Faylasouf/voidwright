# Module: physics

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** Deterministic, allocation-free collision detection, spatial hashing, rigidbody integration, and raycasting.

**Owns (code):** `engine/physics/*`

**Depends on:** `core`, `math`, `scene`

**Must never:** import `gfx`, `app`, or the DOM; use `Math.random()`; allocate inside per-frame loops

**Milestones touching this module:** Post-M10 / G1

## Child docs (read only what your task needs)

| Doc | Read when |
|---|---|
| [colliders-solver.md](colliders-solver.md) | you add colliders, spatial hashing, narrowphase tests, rigidbody stepping, or raycasting |

## Related modules

- [scene](../scene/INDEX.md)
- [math](../math/INDEX.md)

## Before you finish

1. Update the child doc(s) you changed. If you add or remove a doc, update the table above.
2. Run `node docs/check-docs.mjs` (must pass).
3. Write a handoff note: [HANDOFF-TEMPLATE](../../process/HANDOFF-TEMPLATE.md).
