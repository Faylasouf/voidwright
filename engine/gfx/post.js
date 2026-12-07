/**
 * @fileoverview High-tier bloom-lite post-processing controller.
 * Cleanly skippable on low/medium quality tiers (0 passes, 0 allocations).
 */

import { BLOOM_BLUR_FRAG, BLOOM_BRIGHT_FRAG, BLOOM_COMPOSITE_FRAG, BLOOM_FULLSCREEN_VERT } from './shaders/bloom.js';

export const BLOOM_ACTIVE_PASS_COUNT = 4;

const BLOOM_SHADERS = Object.freeze({
  vert: BLOOM_FULLSCREEN_VERT,
  brightFrag: BLOOM_BRIGHT_FRAG,
  blurFrag: BLOOM_BLUR_FRAG,
  compositeFrag: BLOOM_COMPOSITE_FRAG,
});

export function createBloomPost(backend) {
  const initialTier = backend && (backend.tier || backend.qualityTier);
  let enabled = initialTier === 'high';
  let downsample = 2;

  const brightUniforms = { uThreshold: 0.85, uKnee: 0.35 };
  const blurHUniforms = { uDirectionX: 1.0, uDirectionY: 0.0 };
  const blurVUniforms = { uDirectionX: 0.0, uDirectionY: 1.0 };
  const compositeUniforms = { uBloomIntensity: 0.45, uExposure: 1.0 };

  return {
    isEnabled: () => enabled,
    setEnabled(next) { enabled = Boolean(next); },
    getPassCount: () => (enabled ? BLOOM_ACTIVE_PASS_COUNT : 0),
    configure(opts) {
      if (!opts) return;
      if (opts.threshold !== undefined) brightUniforms.uThreshold = opts.threshold;
      if (opts.knee !== undefined) brightUniforms.uKnee = opts.knee;
      if (opts.intensity !== undefined) compositeUniforms.uBloomIntensity = opts.intensity;
      if (opts.exposure !== undefined) compositeUniforms.uExposure = opts.exposure;
      if (opts.downsample !== undefined && opts.downsample >= 1) downsample = opts.downsample | 0;
    },
    resize(width, height) {
      const w = Math.max(1, (width / downsample) | 0);
      const h = Math.max(1, (height / downsample) | 0);
      blurHUniforms.uDirectionX = 1.0 / w;
      blurVUniforms.uDirectionY = 1.0 / h;
      if (backend && typeof backend.resizeBloomTargets === 'function') {
        backend.resizeBloomTargets(w, h, downsample);
      }
    },
    execute(sceneTarget, outputTarget) {
      if (!enabled) return 0;
      if (backend && typeof backend.runBloomPass === 'function') {
        backend.runBloomPass('bright', brightUniforms, sceneTarget, outputTarget);
        backend.runBloomPass('blurH', blurHUniforms, sceneTarget, outputTarget);
        backend.runBloomPass('blurV', blurVUniforms, sceneTarget, outputTarget);
        backend.runBloomPass('composite', compositeUniforms, sceneTarget, outputTarget);
      }
      return BLOOM_ACTIVE_PASS_COUNT;
    },
    dispose() {
      enabled = false;
      if (backend && typeof backend.disposeBloomTargets === 'function') {
        backend.disposeBloomTargets();
      }
    },
    shaders: BLOOM_SHADERS,
  };
}
