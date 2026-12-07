# Module: app

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** The glue: main loop, engine entry point, quality governor logic, debug HUD.

**Owns (code):** `engine/app/*`

**Depends on:** `core`, `math`, `world`, `scene`, `gfx`, `input`

**Must never:** be imported by lower layers

**Milestones touching this module:** M1

## Child docs (read only what your task needs)

| Doc | Read when |
|---|---|
| [loop.md](loop.md) | you touch timing, update stepping or pausing |
| [engine-api.md](engine-api.md) | you expose or consume the engine from a page, tool, or later the editor |
| [debug-hud.md](debug-hud.md) | you add or read performance numbers |

## Related modules

- [gfx](../gfx/INDEX.md)
- [scene](../scene/INDEX.md)
- [input](../input/INDEX.md)

## Before you finish

1. Update the child doc(s) you changed. If you add or remove a doc, update the table above.
2. Run `node docs/check-docs.mjs` (must pass).
3. Write a handoff note: [HANDOFF-TEMPLATE](../../process/HANDOFF-TEMPLATE.md).
