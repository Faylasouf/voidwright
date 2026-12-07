# Contributing to Voidwright

Thank you for helping build Voidwright! Because Voidwright is a zero-dependency, docs-first 3D engine, following the workflow below keeps the codebase fast, clean, and easy for everyone (human developers and AI agents alike) to work on.

## Before You Write Code

1. **Read [MASTER.md](MASTER.md) first.** Use its routing table to open the relevant module's `INDEX.md` and read only the child doc(s) for your task.
2. **Check the [Master Roadmap](docs/roadmap/MASTER-ROADMAP.md)** to see what is already built and what is open in the backlog (F1–F6).

## Golden Rules (Non-Negotiable)

1. **Zero runtime dependencies.** Do not add npm packages, bundlers, or CDNs. Dev tools and tests use Node.js built-ins only.
2. **Plain ES modules + JSDoc.** WebGL2 only, no TypeScript compilation step.
3. **Zero `Math.random()` in `engine/`.** Always use the deterministic PRNG in `engine/core/prng.js` (enforced by `tests/core/no-math-random.test.js`).
4. **Zero per-frame allocations in hot paths.** Pre-allocate typed arrays and scratch buffers outside render/update loops.
5. **Respect the layer order** in [MASTER.md](MASTER.md) — imports only point downward.
6. **Docs and code change together.** Update the module's child doc(s) and `INDEX.md` in the same PR.

## Pull Request Checklist

Before opening a pull request, run both checks from the repository root and confirm they pass with zero failures:

```bash
node --test tests/
node docs/check-docs.mjs
```

- All unit tests, API tests, and the live HTTP smoke test pass with zero 404s.
- New features include unit tests under `tests/`.
- Documentation links pass `node docs/check-docs.mjs`.
- Keep PRs focused and include a short summary of what changed and how it was verified.
