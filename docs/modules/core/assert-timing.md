# Assertions and timing

> Module: `core` · Parent: [INDEX](INDEX.md) · Read this when: you add checks, error messages, or measure time


## `assert.js`
`assert(cond, msg)` throws `Error(msg)`. `assertFinite(x, name)` requires a finite number. `assertRange(x, lo, hi, name)` checks the inclusive range `[lo, hi]`. Failure messages name the value and expected finite value or range. Used at boundaries (file loading, public API), not inside inner loops.

## `timing.js`
`now()` returns milliseconds from `performance.now()` (Node: `performance` global). `RingAverage(n)` requires a positive integer capacity, stores samples in a preallocated `Float64Array`, and exposes `add(sample)`, `average`, and `count`. Before the buffer fills, `average` covers only samples received; when empty it is zero. Adding a finite sample allocates nothing. Used by the quality governor and HUD.
