# Module: input

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** Normalised pointer, touch and keyboard input and camera controls.

**Owns (code):** `engine/input/*`

**Depends on:** `core`, `math`

**Must never:** import `gfx`; allocate per event beyond a preallocated state object

**Milestones touching this module:** M2.2

## Child docs (read only what your task needs)

| Doc | Read when |
|---|---|
| [pointer-touch.md](pointer-touch.md) | you handle mouse, touch or keyboard events |
| [camera-controls.md](camera-controls.md) | you change how the camera moves |
| [keyboard-gamepad.md](keyboard-gamepad.md) | you handle keyboard movement or gamepad polling |

## Related modules

- [app](../app/INDEX.md)

## Before you finish

1. Update the child doc(s) you changed. If you add or remove a doc, update the table above.
2. Run `node docs/check-docs.mjs` (must pass).
3. Write a handoff note: [HANDOFF-TEMPLATE](../../process/HANDOFF-TEMPLATE.md).
