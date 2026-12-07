# Keeping the docs healthy

> Section: `process` · Parent: [INDEX](INDEX.md) · Read this when: you add a module, add or move a doc, or docs and code disagree


## Rules
- **The docs are the source of truth.** If code and docs disagree, docs win until the owner decides otherwise. If a doc is wrong, fix the doc in the same change as the code.
- Each module has an `INDEX.md` listing every child doc with a "Read when" line.
- Each child doc covers **one topic** and stays short. Split a doc rather than letting it grow past about 150 lines.
- Every `.md` under `docs/modules/<m>/` must be linked from that module's INDEX, and every INDEX from MASTER.

## Checker
```
node docs/check-docs.mjs
```
Fails if a link is broken, a doc is unlisted, or an INDEX is missing from MASTER. Run it before every handoff.

## Adding a module
Use [NEW-DOC-TEMPLATES](NEW-DOC-TEMPLATES.md), add a row to MASTER's routing table, run the checker.
