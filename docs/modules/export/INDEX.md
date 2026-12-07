# Module: export

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** Compile a project into a publishable, self-contained game bundle.

**Owns (code):** export/build pipeline; no platform hosting.

**Depends on:** `world`, `runtime`, `tools`, `scripting`

**Must never:** add copy protection or require the platform at build or runtime

**Milestones touching this module:** M10

## Child docs (read only when needed)

| Doc | Read when |
|---|---|
| Export docs are not implemented; no child doc exists yet. | building or changing project export |

## Related modules

- [runtime](../runtime/INDEX.md)
- [world](../world/INDEX.md)
- [tools](../tools/INDEX.md)

## Planned bundle

A bundle contains `index.html`, runtime JavaScript, compiled scenes, assets and a manifest: `gameId`, `version`, `authorId`, `license`, `engineVersion`, entry scene, total size and `recommendedTier`. Size and phone budgets apply. No copy protection.
