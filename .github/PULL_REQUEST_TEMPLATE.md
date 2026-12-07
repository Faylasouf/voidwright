## Summary
Describe what this pull request changes and why.

## Related Docs Updated
List any module docs, `INDEX.md`, or roadmap files updated alongside this change.

## Verification Checklist
- [ ] `node --test tests/` passes with zero failures
- [ ] `node docs/check-docs.mjs` passes with zero broken links
- [ ] Zero new runtime npm dependencies introduced
- [ ] Zero `Math.random()` usage inside `engine/`
- [ ] Tested manually in a WebGL2 browser via `node tools/serve.js`
