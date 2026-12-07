# Seeded PRNG

> Module: `core` · Parent: [INDEX](INDEX.md) · Read this when: you need random numbers anywhere in engine or world code


**Decision (ADR 0007):** xoshiro128** seeded via splitmix32. 32-bit integer maths only (`Math.imul`, `>>> 0`), no BigInt.

## API (`engine/core/prng.js`)
```
createPrng(seed: u32) -> { nextU32(), nextFloat() /* [0,1) */, range(min, max), reseed(seed) }
```
## Rules
- Same seed gives the identical sequence on every device and in Node.
- Seeding: run splitmix32 four times from `seed` to fill the xoshiro state; guarantee state is never all zero. The 32-bit splitmix32 step adds `0x9e3779b9`, then mixes with `0x21f0aaad` after xor-shift 16 and `0x735a2d97` after xor-shift 15, followed by xor-shift 15. All arithmetic is reduced to unsigned 32-bit values.
- `nextFloat()` = `nextU32() / 4294967296`.
- `range(min, max)` returns a number in `[min, max)`; endpoints must be finite, ordered, and have a finite span.
- `fromState([s0, s1, s2, s3])` is an exported reference-test helper. It accepts four unsigned 32-bit words and rejects the all-zero state.

## Tests
Hard-coded expected first 8 outputs for seeds `0`, `1`, `42`, `1337` (generate once from the reference algorithm, commit as constants). A change that breaks them is a **format-breaking change** because worlds depend on star positions.
