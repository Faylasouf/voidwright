# Module: tools

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** Node command-line tools using built-ins: compile scenes, inspect formats, import glTF, serve locally, and run the local Project Brain REST server.

**Owns (code):** `tools/*`

**Depends on:** `engine/world`, `engine/core`, `engine/math`

**Must never:** import `gfx` or `app`; use any npm package

**Milestones touching this module:** M0.1, M5.1, M10, E4

## Child docs (read only what your task needs)

| Doc | Read when |
|---|---|
| [compile-world.md](compile-world.md) | you build or change the scene compiler |
| [serve-inspect.md](serve-inspect.md) | you run the dev server or inspect a `.vwld` |
| [model-import-cli.md](model-import-cli.md) | you add or change glTF command-line import |
| [project-server.md](project-server.md) | you run or change the Node.js Project Brain (`/api/projects/**`), local `projects/<slug>/` layout, or `/hub` GitHub workflow |

## Related modules

- [world](../world/INDEX.md)
- [runtime](../runtime/INDEX.md)

## Before you finish

1. Update the child doc(s) you changed. If you add or remove a doc, update the table above.
2. Run `node docs/check-docs.mjs` (must pass).
3. Write a handoff note: [HANDOFF-TEMPLATE](../../process/HANDOFF-TEMPLATE.md).
