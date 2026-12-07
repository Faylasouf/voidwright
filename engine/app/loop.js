import { createStepper } from './stepper.js';

/**
 * Creates the browser requestAnimationFrame loop around a fixed-step simulation.
 * @param {(stepSec: number) => void} update Fixed-step update callback.
 * @param {(dtSec: number) => void} render One-per-frame render callback.
 * @param {number} stepSec Fixed simulation step in seconds.
 * @param {number} maxDtSec Maximum accepted frame delta in seconds.
 * @param {number} maxSteps Maximum updates per rendered frame.
 * @returns {{ start: () => void, stop: () => void }} Loop controls.
 */
export function createLoop(update, render, stepSec = 1 / 60, maxDtSec = 0.05, maxSteps = 5) {
  const stepper = createStepper({ stepSec, maxDtSec, maxSteps });
  let running = false;
  let framePending = false;
  let requestId = 0;
  let hasPreviousTime = false;
  let previousTimeMs = 0;

  function frame(timestampMs) {
    framePending = false;
    if (!running || document.hidden) {
      hasPreviousTime = false;
      return;
    }

    let dtSec = hasPreviousTime ? (timestampMs - previousTimeMs) / 1000 : 0;
    if (dtSec < 0) dtSec = 0;
    previousTimeMs = timestampMs;
    hasPreviousTime = true;

    const steps = stepper.advance(dtSec);
    for (let index = 0; index < steps; index += 1) update(stepSec);
    render(dtSec);

    if (running && !document.hidden) {
      framePending = true;
      requestId = requestAnimationFrame(frame);
    }
  }

  function onVisibilityChange() {
    if (!running) return;
    if (document.hidden) {
      if (framePending) cancelAnimationFrame(requestId);
      framePending = false;
      hasPreviousTime = false;
    } else if (!framePending) {
      hasPreviousTime = false;
      framePending = true;
      requestId = requestAnimationFrame(frame);
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange);

  function start() {
    if (running) return;
    running = true;
    hasPreviousTime = false;
    if (!document.hidden && !framePending) {
      framePending = true;
      requestId = requestAnimationFrame(frame);
    }
  }

  function stop() {
    running = false;
    hasPreviousTime = false;
    if (framePending) cancelAnimationFrame(requestId);
    framePending = false;
  }

  return { start, stop };
}