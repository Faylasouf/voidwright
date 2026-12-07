# Module: world

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** The scene/world file format: source JSON, compiled `.vwld` binary, validation, compiler and reader. Pure data, runs in Node.

**Owns (code):** `engine/world/*`, `worlds/*`

**Depends on:** `core`, `math`

**Must never:** import `gfx`, `scene`, the DOM, or touch the network; execute or fetch anything found in a scene/world file

**Milestones touching this module:** M3

## Child docs (read only what your task needs)

| Doc | Read when |
|---|---|
| [source-format.md](source-format.md) | you write, edit or generate a scene by hand or by tool |
| [binary-format.md](binary-format.md) | you write or change the compiler, reader or byte layout |
| [validation-limits.md](validation-limits.md) | you validate scenes, change limits or handle untrusted files |
| [compiler-loader.md](compiler-loader.md) | you build `compile-world` or the `.vwld` reader |
| [model-import.md](model-import.md) | you import glTF models or report unsupported features |

## Related modules

- [scene](../scene/INDEX.md)
- [runtime](../runtime/INDEX.md)
- [tools](../tools/INDEX.md)
- [platform](../platform/INDEX.md)

## Before you finish

1. Update the child doc(s) you changed. If you add or remove a doc, update the table above.
2. Run `node docs/check-docs.mjs` (must pass).
3. Write a handoff note: [HANDOFF-TEMPLATE](../../process/HANDOFF-TEMPLATE.md).
