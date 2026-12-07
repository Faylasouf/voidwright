# Module: core

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** Tiny shared utilities used by every layer: seeded random numbers, assertions, timing.

**Owns (code):** `engine/core/*`

**Depends on:** nothing (bottom layer)

**Must never:** import any other engine module; use `Math.random()`; allocate in hot paths

**Milestones touching this module:** M0.2

## Child docs (read only what your task needs)

| Doc | Read when |
|---|---|
| [prng.md](prng.md) | you need random numbers anywhere in engine or world code |
| [assert-timing.md](assert-timing.md) | you add checks, error messages, or measure time |

## Related modules

- [math](../math/INDEX.md)

## Before you finish

1. Update the child doc(s) you changed. If you add or remove a doc, update the table above.
2. Run `node docs/check-docs.mjs` (must pass).
3. Write a handoff note: [HANDOFF-TEMPLATE](../../process/HANDOFF-TEMPLATE.md).
