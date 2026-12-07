# Definition of done

> Section: `process` · Parent: [INDEX](INDEX.md) · Read this when: you think you are finished


A task is done only when **all** are true:
- [ ] Acceptance criteria in the roadmap entry are met, each one **verified**, not assumed.
- [ ] Tests added or updated; `node --test tests/` is green with nothing skipped — including `tests/tools/serve-smoke.test.js` which crawls every ES module import over live HTTP to guarantee zero 404s.
- [ ] No new dependencies. Network panel shows only our own origin.
- [ ] Docs updated in the same change; `node docs/check-docs.mjs` passes.
- [ ] Budget impact stated (draw calls, triangles, file size, load time, frame ms).
- [ ] Handoff note written.
