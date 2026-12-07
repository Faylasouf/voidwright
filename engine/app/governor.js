import { RingAverage } from '../core/timing.js';

export const QUALITY_TIERS = Object.freeze({
  low: Object.freeze({
    name: 'low',
    renderScale: 0.6,
    maxDpr: 1.5,
    sphereDetail: 2,
    starFraction: 0.4,
    maxLights: 1,
    post: false,
  }),
  medium: Object.freeze({
    name: 'medium',
    renderScale: 0.8,
    maxDpr: 2,
    sphereDetail: 3,
    starFraction: 0.7,
    maxLights: 2,
    post: false,
  }),
  high: Object.freeze({
    name: 'high',
    renderScale: 1.0,
    maxDpr: 2,
    sphereDetail: 4,
    starFraction: 1.0,
    maxLights: 4,
    post: true,
  }),
});

const TIER_ORDER = ['low', 'medium', 'high'];
const MIN_RENDER_SCALE = 0.5;
const SCALE_STEP = 0.1;
const DOWN_THRESHOLD_MS = 18;
const UP_THRESHOLD_MS = 12;
const DOWN_HOLD_SEC = 1.0;
const UP_HOLD_SEC = 4.0;

/**
 * Heuristic initial quality tier probe using GPU renderer string, screen size, and CPU cores.
 * @param {{ renderer?: string, hardwareConcurrency?: number, screenPixels?: number }} [env]
 * @returns {'low' | 'medium' | 'high'}
 */
export function probeInitialTier(env = {}) {
  const renderer = String(env.renderer || '').toLowerCase();
  const cores = Number.isFinite(env.hardwareConcurrency) ? env.hardwareConcurrency : 4;
  if (/swiftshader|llvmpipe|adreno\s*5|mali-t|mali-g5/.test(renderer) || cores <= 2) {
    return 'low';
  }
  if (/rtx|radeon rx|apple m[1-9]|adreno\s*7|mali-g7[789]/.test(renderer) && cores >= 6) {
    return 'high';
  }
  return 'medium';
}

/**
 * Creates the runtime adaptive quality governor (M6.1) with zero per-frame allocations.
 * - Average > 18 ms for 1 s: step renderScale down by 0.1 (floor 0.5), then drop a tier.
 * - Average < 12 ms for 4 s: step renderScale up by 0.1 toward tier start, then raise tier.
 * - Hysteresis prevents flapping.
 *
 * @param {{ initialTier?: 'low' | 'medium' | 'high', sampleWindow?: number }} [options]
 */
export function createQualityGovernor({ initialTier = 'medium', sampleWindow = 30 } = {}) {
  let tierIndex = TIER_ORDER.indexOf(initialTier);
  if (tierIndex < 0) tierIndex = 1;

  let renderScale = QUALITY_TIERS[TIER_ORDER[tierIndex]].renderScale;
  let overBudgetSec = 0;
  let underBudgetSec = 0;
  let batteryMode30Fps = false;

  const avg = new RingAverage(sampleWindow);

  function roundScale(v) {
    return Math.round(v * 10) / 10;
  }

  /**
   * Feeds a frame delta into the governor and returns true if renderScale or tier changed.
   * @param {number} frameMs Frame duration in milliseconds.
   * @returns {boolean}
   */
  function update(frameMs) {
    if (!Number.isFinite(frameMs) || frameMs <= 0) return false;
    avg.add(frameMs);
    const dtSec = Math.min(frameMs / 1000, 0.1);
    const smoothed = avg.average;

    if (smoothed > DOWN_THRESHOLD_MS) {
      overBudgetSec += dtSec;
      underBudgetSec = 0;
      if (overBudgetSec >= DOWN_HOLD_SEC) {
        overBudgetSec = 0;
        if (renderScale > MIN_RENDER_SCALE + 0.001) {
          renderScale = Math.max(MIN_RENDER_SCALE, roundScale(renderScale - SCALE_STEP));
          return true;
        }
        if (tierIndex > 0) {
          tierIndex -= 1;
          renderScale = QUALITY_TIERS[TIER_ORDER[tierIndex]].renderScale;
          return true;
        }
      }
    } else if (smoothed < UP_THRESHOLD_MS) {
      underBudgetSec += dtSec;
      overBudgetSec = 0;
      if (underBudgetSec >= UP_HOLD_SEC) {
        underBudgetSec = 0;
        const tierMaxScale = QUALITY_TIERS[TIER_ORDER[tierIndex]].renderScale;
        if (renderScale < tierMaxScale - 0.001) {
          renderScale = Math.min(tierMaxScale, roundScale(renderScale + SCALE_STEP));
          return true;
        }
        if (tierIndex < TIER_ORDER.length - 1) {
          tierIndex += 1;
          renderScale = QUALITY_TIERS[TIER_ORDER[tierIndex]].renderScale;
          return true;
        }
      }
    } else {
      // Hysteresis deadband (12..18 ms): decay timers gently without flapping
      overBudgetSec = 0;
      underBudgetSec = 0;
    }

    return false;
  }

  function setBatteryMode(enabled) {
    batteryMode30Fps = Boolean(enabled);
  }

  return {
    update,
    setBatteryMode,
    get tier() { return TIER_ORDER[tierIndex]; },
    get preset() { return QUALITY_TIERS[TIER_ORDER[tierIndex]]; },
    get renderScale() { return renderScale; },
    get batteryMode30Fps() { return batteryMode30Fps; },
    get smoothedFrameMs() { return avg.average; },
  };
}
