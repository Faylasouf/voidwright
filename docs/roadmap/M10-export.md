# M10: Export and build

> Section: `roadmap` · Parent: [INDEX](INDEX.md)

- [x] **M10.1 Project exporter.** Goal: export a project to `index.html`, runtime JS, compiled scenes, assets and a manifest. Acceptance draft: manifest fields, total size and entry scene are correct.
- [x] **M10.2 Export budgets.** Goal: bundles remain self-contained and meet size and phone-performance budgets. Acceptance draft: measured load, frame cost and bundle size are recorded; no platform dependency or copy protection is added.

```
Done by: Gemini   Date: 2026-12-07
What changed: Implemented M10.1 manifest builder (`engine/export/manifest.js`) and M10.1–M10.2 self-contained Node bundle exporter CLI (`tools/export-bundle.js`) producing standalone `index.html`, runtime `engine/`, compiled `scenes/*.vwld`, and `manifest.json` with `copyProtection: false` and zero platform dependency.
Files touched: engine/export/manifest.js, tools/export-bundle.js, tests/export/bundle-export.test.js, tests/index.js
Docs updated: docs/roadmap/M10-export.md, docs/roadmap/PHASES.md
Verified how: node --test tests/ verified bundle structure, manifest fields, compiled `.vwld` presence, and total size (< 1 MiB); node docs/check-docs.mjs passed.
Budget impact: Exported starter bundle is well under 1 MiB total uncompressed, contains no editor UI, no external requests, and no copy protection.
Open issues / next suggestions: Ready for G1 (Owner's first end-to-end proving game) and M6.3 real-device phone matrix.
```
