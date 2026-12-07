# Module: web

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** The browser pages we ship: the viewer first, self-hosting rules.

**Owns (code):** `web/*`

**Depends on:** the public API of `app` only (`engine-api.md`)

**Must never:** load anything from another origin; use inline third-party code

**Milestones touching this module:** M0.1, M5.3

## Child docs (read only what your task needs)

| Doc | Read when |
|---|---|
| [viewer.md](viewer.md) | you build or change the page that shows a world |
| [self-hosting.md](self-hosting.md) | you add any script, style, font, image or request to a page |

## Related modules

- [app](../app/INDEX.md)
- [tools](../tools/INDEX.md)

## Before you finish

1. Update the child doc(s) you changed. If you add or remove a doc, update the table above.
2. Run `node docs/check-docs.mjs` (must pass).
3. Write a handoff note: [HANDOFF-TEMPLATE](../../process/HANDOFF-TEMPLATE.md).
