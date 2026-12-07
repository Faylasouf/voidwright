/**
 * Creates a fixed-step accumulator independent of browser APIs.
 * @param {{ stepSec?: number, maxDtSec?: number, maxSteps?: number }} options Step and clamp limits.
 * @returns {{ advance: (dtSec: number) => number }} A stepper whose advance result is a step count.
 */
export function createStepper({ stepSec = 1 / 60, maxDtSec = 0.05, maxSteps = 5 } = {}) {
  if (!Number.isFinite(stepSec) || stepSec <= 0) throw new RangeError('stepSec must be positive and finite');
  if (!Number.isFinite(maxDtSec) || maxDtSec < 0) throw new RangeError('maxDtSec must be non-negative and finite');
  if (!Number.isInteger(maxSteps) || maxSteps < 1) throw new RangeError('maxSteps must be a positive integer');

  let accumulator = 0;

  function advance(dtSec) {
    if (!Number.isFinite(dtSec) || dtSec <= 0) {
      dtSec = 0;
    } else if (dtSec > maxDtSec) {
      dtSec = maxDtSec;
    }

    accumulator += dtSec;
    let steps = Math.floor(accumulator / stepSec);
    if (steps > maxSteps) steps = maxSteps;
    accumulator -= steps * stepSec;
    return steps;
  }

  return { advance };
}