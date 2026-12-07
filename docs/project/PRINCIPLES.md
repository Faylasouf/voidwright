# Principles and hard constraints

> Section: `project` · Parent: [INDEX](INDEX.md) · Read this when: you are about to add a dependency, a network request, or trade speed for convenience


## Principles (priority order)
1. **Ours, end to end.** No CDN, no third-party runtime code, no external fonts or assets. Everything is served from our own origin.
2. **Phone first.** Must hold 60 fps on a mid-range phone from about 2020. Desktop is the easy case.
3. **Data, not code, for worlds.** A world file can never run code.
4. **Procedural before stored.** Describe stars, nebulae and planets by parameters and a seed, not megabytes.
5. **Small and boring.** Plain ES modules, typed arrays, no frameworks, no build step needed to run.
6. **Measure, do not guess.** Every performance claim has a number from a real device.

## Hard constraints
- No external network at runtime (only our own origin).
- No runtime dependencies. No npm packages in anything shipped to the browser.
- Dev tooling uses Node built-ins only (`node:test`, `node:fs`, `node:http`, `node:assert`). Anything else needs an approved ADR in [DECISIONS](DECISIONS.md).
- WebGL2 only. No WebGL1 fallback; show a plain message if unsupported.
- World files contain data only: no code, no URLs fetched, no eval.
- Plain JavaScript ES modules, JSDoc for types. No TypeScript step, no bundler.
