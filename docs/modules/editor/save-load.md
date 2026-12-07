# Save and load

> Module: `editor` · Parent: [INDEX](INDEX.md) · Read this when: you read or write world files from the editor


Edits mutate the runtime scene; **save** serialises to `*.world.json` through the validator; **export** runs the compiler to `.vwld`. Invalid edits are blocked with a message naming the problem. Autosave of the working copy to browser storage is allowed (per-user, guarded with try/catch).
