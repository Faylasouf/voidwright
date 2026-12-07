# Testing rules

> Section: `process` · Parent: [INDEX](INDEX.md) · Read this when: you add or change code and need to know how to test it


- Test runner: `node --test tests/` (built-in `node:test` and `node:assert`). No test libraries.
- Required tests: everything in `engine/core`, `engine/math`, `engine/world`, `engine/scene`, and `tools/`.
- Anything that does not need a GPU must be testable in Node. That is why `engine/world` and below never import `gfx` or the DOM.
- Renderer work: a visual checklist plus recorded numbers (frame ms, draw calls) instead of unit tests. See [perf budgets](../modules/gfx/perf-budgets.md).
- Use hard-coded expected values for deterministic things (PRNG, transforms, byte layouts).
- No flaky tests: no timers, no real network, no `Math.random`.
