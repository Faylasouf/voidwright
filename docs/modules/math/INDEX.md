# Module: math

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** Allocation-free vector, matrix, quaternion, AABB and frustum maths.

**Owns (code):** `engine/math/*`

**Depends on:** `core`

**Must never:** allocate inside functions; import `gfx`, `scene` or DOM; use row-major matrices

**Milestones touching this module:** M0.3

## Child docs (read only what your task needs)

| Doc | Read when |
|---|---|
| [vec-quat.md](vec-quat.md) | you work with vectors, rotations or positions |
| [mat4.md](mat4.md) | you build cameras, model matrices or projections |
| [aabb-frustum.md](aabb-frustum.md) | you do culling, bounds or picking |

## Related modules

- [core](../core/INDEX.md)
- [scene](../scene/INDEX.md)

## Before you finish

1. Update the child doc(s) you changed. If you add or remove a doc, update the table above.
2. Run `node docs/check-docs.mjs` (must pass).
3. Write a handoff note: [HANDOFF-TEMPLATE](../../process/HANDOFF-TEMPLATE.md).
