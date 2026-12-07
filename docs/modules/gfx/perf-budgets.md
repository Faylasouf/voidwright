# Performance budgets and verification

> Module: `gfx` · Parent: [INDEX](INDEX.md) · Read this when: you finish ANY renderer or scene task, or risk a budget


Target: mid-range 2020 phones (Adreno 610-618, Mali-G76, Apple A12), Chrome/Safari.

| Metric | Budget |
|---|---|
| Frame rate | 60 fps sustained (30 fps battery mode) |
| Frame CPU time | under 4 ms |
| Draw calls | under 60 (hard cap 100) |
| Visible triangles | under 120k |
| Texture + buffer memory | under 48 MB |
| JS allocations per frame | **0** |
| Engine JS (minified, gzipped, later) | under 60 KB |
| Home world: load to first frame | under 1.5 s on mid-range phone, 4G |
| Fragment cost | one nebula sample plus lighting per pixel |

## Verification checklist
- [ ] Zero console errors or warnings.
- [ ] HUD numbers recorded on desktop and on at least one real phone (or throttled devtools with a note that real-phone testing is pending).
- [ ] Network panel shows only our own origin.
- [ ] Rotate phone, background the tab, resume: still renders.
- [ ] Forced context loss recovers. M1.2 implementation is tested with mocks; owner manual verification remains pending.
