const UINT32_SCALE = 0x100000000;
const UINT32_MAX = 0xffffffff;

function rotateLeft(value, shift) {
  return ((value << shift) | (value >>> (32 - shift))) >>> 0;
}

function assertSeed(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > UINT32_MAX) {
    throw new RangeError('seed must be an unsigned 32-bit integer');
  }
}

function seedState(seed) {
  assertSeed(seed);
  let splitmixState = seed >>> 0;

  function splitmix32() {
    splitmixState = (splitmixState + 0x9e3779b9) >>> 0;
    let value = splitmixState;
    value = Math.imul(value ^ (value >>> 16), 0x21f0aaad) >>> 0;
    value = Math.imul(value ^ (value >>> 15), 0x735a2d97) >>> 0;
    return (value ^ (value >>> 15)) >>> 0;
  }

  let s0 = splitmix32();
  const s1 = splitmix32();
  const s2 = splitmix32();
  const s3 = splitmix32();
  if ((s0 | s1 | s2 | s3) === 0) s0 = 1;
  return [s0, s1, s2, s3];
}

function createFromState(initial0, initial1, initial2, initial3) {
  let s0 = initial0;
  let s1 = initial1;
  let s2 = initial2;
  let s3 = initial3;

  if ((s0 | s1 | s2 | s3) === 0) {
    throw new RangeError('PRNG state must not be all zero');
  }

  function nextU32() {
    const result = Math.imul(rotateLeft(Math.imul(s1, 5) >>> 0, 7), 9) >>> 0;
    const t = (s1 << 9) >>> 0;
    s2 = (s2 ^ s0) >>> 0;
    s3 = (s3 ^ s1) >>> 0;
    s1 = (s1 ^ s2) >>> 0;
    s0 = (s0 ^ s3) >>> 0;
    s2 = (s2 ^ t) >>> 0;
    s3 = rotateLeft(s3, 11);
    return result;
  }

  function nextFloat() {
    return nextU32() / UINT32_SCALE;
  }

  function range(min, max) {
    const span = max - min;
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max || !Number.isFinite(span)) {
      throw new RangeError(`range expects finite min <= max with a finite span; received [${min}, ${max}]`);
    }
    const value = min + span * nextFloat();
    return value < max ? value : min;
  }

  function reseed(seed) {
    const state = seedState(seed);
    s0 = state[0];
    s1 = state[1];
    s2 = state[2];
    s3 = state[3];
  }

  return { nextU32, nextFloat, range, reseed };
}

/**
 * Creates a deterministic xoshiro128** generator from an unsigned 32-bit seed.
 * @param {number} seed Unsigned 32-bit seed.
 * @returns {{ nextU32: () => number, nextFloat: () => number, range: (min: number, max: number) => number, reseed: (seed: number) => void }} PRNG methods.
 */
export function createPrng(seed) {
  const state = seedState(seed);
  return createFromState(state[0], state[1], state[2], state[3]);
}

/**
 * Creates a generator from four explicit state words. Intended for reference tests.
 * @param {ArrayLike<number>} state Four unsigned 32-bit words, not all zero.
 * @returns {{ nextU32: () => number, nextFloat: () => number, range: (min: number, max: number) => number, reseed: (seed: number) => void }} PRNG methods.
 */
export function fromState(state) {
  if (state === null || typeof state !== 'object' || state.length !== 4) {
    throw new TypeError('state must contain exactly four unsigned 32-bit integers');
  }
  for (let index = 0; index < 4; index += 1) {
    const word = state[index];
    if (!Number.isInteger(word) || word < 0 || word > UINT32_MAX) {
      throw new RangeError(`state[${index}] must be an unsigned 32-bit integer`);
    }
  }
  return createFromState(state[0], state[1], state[2], state[3]);
}