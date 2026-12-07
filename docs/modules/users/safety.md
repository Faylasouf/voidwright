# Hostile-file safety

> Module: `users` · Parent: [INDEX](INDEX.md) · Read this when: you accept or load a world you did not write


Treat every uploaded file as hostile. Run the full validator and reader limits first. Audit for: huge counts, NaN/Infinity, deep parent chains, giant strings, decompression-style blowups (none exist; keep it that way). Worlds hold data only, so there is no code to sandbox. Cap per-world load time and memory; abort and report if exceeded.

# Safety (legacy)

> Module: `users` · Parent: [INDEX](INDEX.md) · Read this when: you revalidate uploaded scene or bundle files

Treat every upload as hostile. Use the same Node scene validators and limits as the engine. Keep scripts isolated from DOM and network APIs. Server revalidation belongs in the separate [platform](../platform/INDEX.md) project.
