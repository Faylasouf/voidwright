# Conventions: coordinates, units, code style, hot-path rules

> Section: `project` · Parent: [INDEX](INDEX.md) · Read this when: you write any code, anywhere


## Math and space
- Right-handed, **Y up**. Angles in **radians**. Matrices **column-major** (matches WebGL).
- World positions are `Float64`; anything sent to the GPU is `Float32`.
- Name units when ambiguous: `distUnits`, `angleRad`, `timeSec`.

## Code
- One module, one job. Imports only point **down** the layer list in [MASTER](../../MASTER.md).
- Public functions have a JSDoc comment (params, return, units).
- Deterministic randomness only: use `engine/core/prng.js`, never `Math.random()` in `engine/`.
- Fail loudly at boundaries (file loading, public API). Trust internal callers.

## Hot paths (anything that runs per frame)
- **Zero allocations per frame.** No `new`, no array/object literals, no closures, no spread, no `map/filter/forEach`.
- Preallocate typed arrays and reuse them. Math functions write into an `out` argument.
- No `console.log` in the frame loop.
- Never read back from the GPU in a frame (`getError`, `readPixels` only in debug builds).
