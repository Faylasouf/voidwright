# Module: runtime

> Router level 2. Parent: [MASTER](../../../MASTER.md)

**Purpose:** Load a game bundle and run scenes separately from the editor.

**Owns (code):** runtime loader and scene lifecycle; no editor UI.

**Depends on:** `app`, `scene`, `world`, `gfx`, `input`

**Must never:** accept an invalid scene swap; leak old GPU resources; run code outside the scripting sandbox or allow direct DOM/network access

**Milestones touching this module:** M1 to M5, M9

## Child docs (read only when needed)

| Doc | Read when |
|---|---|
| Runtime boundaries are not implemented; no child doc exists yet. | loading, scene swapping or runtime/editor separation |

## Related modules

- [app](../app/INDEX.md)
- [scene](../scene/INDEX.md)
- [world](../world/INDEX.md)
- [scripting](../scripting/INDEX.md)

## Planned constraints

Validate before swapping. Invalid scenes keep the current scene untouched. Release old GPU resources after a valid swap. Test A, B, A fifty times and keep object counts stable.
