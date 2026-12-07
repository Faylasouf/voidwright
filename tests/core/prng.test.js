import assert from 'node:assert/strict';
import test from 'node:test';
import { createPrng, fromState } from '../../engine/core/prng.js';

test('xoshiro128** matches the independent state-vector outputs', () => {
  const prng = fromState([1, 2, 3, 4]);
  assert.deepEqual([prng.nextU32(), prng.nextU32(), prng.nextU32()], [11520, 0, 5927040]);
});

test('seeded PRNG outputs remain format-stable', () => {
  // Changing these values changes every world's star positions.
  const vectors = [
    [0, [1789933344, 44971166, 2521387044, 3848737593, 1138324114, 749234105, 1899511038, 1995189375]],
    [1, [393288148, 2174103013, 3814759091, 2092745082, 1865176206, 2179171167, 3207394750, 2858353069]],
    [42, [660444221, 3652823732, 77672526, 910233633, 2297337756, 3786072677, 3123505064, 1891482476]],
    [1337, [1725742096, 2613034506, 4061506121, 1719555968, 1383322331, 1206778570, 3508261912, 422759698]],
  ];

  for (const [seed, expected] of vectors) {
    const prng = createPrng(seed);
    assert.deepEqual(expected.map(() => prng.nextU32()), expected);
  }
});

test('reseed restarts the seeded sequence', () => {
  const prng = createPrng(42);
  const first = prng.nextU32();
  prng.reseed(42);
  assert.equal(prng.nextU32(), first);
});

test('nextFloat and range stay within their bounds', () => {
  const prng = createPrng(1337);
  for (let index = 0; index < 10000; index += 1) {
    const unit = prng.nextFloat();
    assert.ok(unit >= 0 && unit < 1);

    const ranged = prng.range(-3.5, 8.25);
    assert.ok(ranged >= -3.5 && ranged < 8.25);
  }
});

test('fromState rejects invalid and all-zero states', () => {
  assert.throws(() => fromState([0, 0, 0, 0]), /must not be all zero/);
  assert.throws(() => fromState([1, 2, 3]), /exactly four/);
});