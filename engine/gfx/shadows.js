/**
 * @fileoverview Configurable directional shadow map controller (Blender/Unity-style).
 * Provides quality presets, intensity/bias/softness/range controls, zero-allocation
 * orthographic light-space matrix math, and graceful degradation in headless Node.
 */

import { identity, lookAt, multiply } from '../math/mat4.js';

export const SHADOW_QUALITY_SIZES = Object.freeze({
  off: 0,
  low: 512,
  medium: 1024,
  high: 2048,
});

export const DEFAULT_SHADOW_CONFIG = Object.freeze({
  enabled: true,
  quality: 'medium',
  intensity: 0.65,
  bias: 0.0025,
  softness: 1.0,
  range: 40,
});

export const SHADOW_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;

uniform mat4 uLightViewProj;
uniform mat4 uModel;

void main() {
  gl_Position = uLightViewProj * uModel * vec4(aPosition, 1.0);
}
`;

export const SHADOW_FRAGMENT_SHADER = `#version 300 es
precision mediump float;

void main() {
  // Depth-only shadow map pass; hardware writes gl_FragDepth automatically.
}
`;

const VALID_QUALITIES = new Set(['off', 'low', 'medium', 'high']);

// Scratch buffers for zero-allocation light-space matrix updates
const scratchEye = new Float32Array(3);
const scratchTarget = new Float32Array(3);
const scratchUp = new Float32Array(3);
const scratchView = new Float32Array(16);
const scratchProj = new Float32Array(16);

/**
 * Clamps a finite number into [min, max], returning fallback for non-finite values.
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 * @returns {number}
 */
function clampFinite(value, min, max, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return value < min ? min : value > max ? max : value;
}

/**
 * Normalizes and validates a shadow configuration object.
 * @param {Partial<typeof DEFAULT_SHADOW_CONFIG> | null | undefined} cfg
 * @returns {{ enabled: boolean, quality: 'off' | 'low' | 'medium' | 'high', intensity: number, bias: number, softness: number, range: number }}
 */
export function normalizeShadowConfig(cfg) {
  const src = cfg && typeof cfg === 'object' ? cfg : DEFAULT_SHADOW_CONFIG;
  const quality = VALID_QUALITIES.has(src.quality) ? src.quality : DEFAULT_SHADOW_CONFIG.quality;
  const enabled = quality === 'off'
    ? false
    : (src.enabled !== undefined ? Boolean(src.enabled) : DEFAULT_SHADOW_CONFIG.enabled);

  return {
    enabled,
    quality,
    intensity: clampFinite(src.intensity, 0, 1, DEFAULT_SHADOW_CONFIG.intensity),
    bias: clampFinite(src.bias, 0, 0.05, DEFAULT_SHADOW_CONFIG.bias),
    softness: clampFinite(src.softness, 0, 4, DEFAULT_SHADOW_CONFIG.softness),
    range: clampFinite(src.range, 1, 500, DEFAULT_SHADOW_CONFIG.range),
  };
}

/**
 * Writes a right-handed WebGL orthographic projection matrix (clip Z in -1..1) into `out`.
 * @param {Float32Array} out
 * @param {number} left
 * @param {number} right
 * @param {number} bottom
 * @param {number} top
 * @param {number} near
 * @param {number} far
 * @returns {Float32Array}
 */
function writeOrtho(out, left, right, bottom, top, near, far) {
  const lr = 1 / (left - right);
  const bt = 1 / (bottom - top);
  const nf = 1 / (near - far);
  out[0] = -2 * lr;
  out[1] = 0;
  out[2] = 0;
  out[3] = 0;
  out[4] = 0;
  out[5] = -2 * bt;
  out[6] = 0;
  out[7] = 0;
  out[8] = 0;
  out[9] = 0;
  out[10] = 2 * nf;
  out[11] = 0;
  out[12] = (left + right) * lr;
  out[13] = (top + bottom) * bt;
  out[14] = (far + near) * nf;
  out[15] = 1;
  return out;
}

/**
 * Computes an orthographic light-space `lightViewProj` matrix for a directional sun light.
 * Zero per-frame allocations using module-level scratch Float32Arrays.
 *
 * @param {Float32Array | Float64Array} outMat4 Output 4x4 column-major matrix.
 * @param {ArrayLike<number> | null | undefined} sunDir Normalized (or unnormalized) sun light travel direction.
 * @param {ArrayLike<number> | null | undefined} focusCenter World/camera-relative focus center.
 * @param {number} [range=40] Half-extent of the orthographic shadow volume.
 * @returns {Float32Array | Float64Array} outMat4
 */
export function computeSunLightMatrix(outMat4, sunDir, focusCenter, range = DEFAULT_SHADOW_CONFIG.range) {
  let dx = 0;
  let dy = -1;
  let dz = 0;
  if (sunDir && sunDir.length >= 3) {
    const rx = Number.isFinite(sunDir[0]) ? sunDir[0] : 0;
    const ry = Number.isFinite(sunDir[1]) ? sunDir[1] : -1;
    const rz = Number.isFinite(sunDir[2]) ? sunDir[2] : 0;
    const len = Math.hypot(rx, ry, rz);
    if (len > 1e-6) {
      dx = rx / len;
      dy = ry / len;
      dz = rz / len;
    }
  }

  const cx = focusCenter && Number.isFinite(focusCenter[0]) ? focusCenter[0] : 0;
  const cy = focusCenter && Number.isFinite(focusCenter[1]) ? focusCenter[1] : 0;
  const cz = focusCenter && Number.isFinite(focusCenter[2]) ? focusCenter[2] : 0;

  const r = clampFinite(range, 1, 500, DEFAULT_SHADOW_CONFIG.range);
  const dist = r * 1.5;

  scratchTarget[0] = cx;
  scratchTarget[1] = cy;
  scratchTarget[2] = cz;

  scratchEye[0] = cx - dx * dist;
  scratchEye[1] = cy - dy * dist;
  scratchEye[2] = cz - dz * dist;

  if (Math.abs(dy) > 0.95) {
    scratchUp[0] = 0;
    scratchUp[1] = 0;
    scratchUp[2] = 1;
  } else {
    scratchUp[0] = 0;
    scratchUp[1] = 1;
    scratchUp[2] = 0;
  }

  lookAt(scratchView, scratchEye, scratchTarget, scratchUp);
  writeOrtho(scratchProj, -r, r, -r, r, 0.1, r * 4.0);
  multiply(outMat4, scratchProj, scratchView);
  return outMat4;
}

/**
 * Extracts a raw WebGL2 context if the backend exposes one.
 * @param {object | null | undefined} backend
 * @returns {WebGL2RenderingContext | null}
 */
function resolveGl(backend) {
  if (!backend || typeof backend !== 'object') return null;
  if (backend.gl && typeof backend.gl.createFramebuffer === 'function' && typeof backend.gl.createTexture === 'function') {
    return backend.gl;
  }
  if (typeof backend.getContext === 'function') {
    const ctx = backend.getContext();
    if (ctx && typeof ctx.createFramebuffer === 'function' && typeof ctx.createTexture === 'function') {
      return ctx;
    }
  }
  return null;
}

/**
 * Creates a configurable directional shadow map controller.
 * Allocates/resizes a WebGL2 depth FBO + depth texture when WebGL2 is present,
 * and degrades cleanly to a safe no-op in headless/mock Node environments.
 *
 * @param {object | null | undefined} backend
 * @param {Partial<typeof DEFAULT_SHADOW_CONFIG>} [initialConfig]
 */
export function createShadowController(backend, initialConfig) {
  let config = normalizeShadowConfig(initialConfig);
  const lightViewProj = identity(new Float32Array(16));

  const gl = resolveGl(backend);
  const hasBackendDepthApi = Boolean(
    backend
    && typeof backend.createDepthTexture === 'function'
    && typeof backend.createFramebuffer === 'function',
  );
  const canUseGpu = Boolean(gl || hasBackendDepthApi);

  let program = null;
  let uLightViewProj = null;
  let uModel = null;
  let depthTexture = null;
  let framebuffer = null;
  let allocatedSize = 0;

  function releaseTargets() {
    if (framebuffer) {
      if (gl && !gl.isContextLost?.()) gl.deleteFramebuffer(framebuffer);
      else if (backend && typeof backend.deleteFramebuffer === 'function') backend.deleteFramebuffer(framebuffer);
      framebuffer = null;
    }
    if (depthTexture) {
      if (gl && !gl.isContextLost?.()) gl.deleteTexture(depthTexture);
      else if (backend && typeof backend.deleteTexture === 'function') backend.deleteTexture(depthTexture);
      depthTexture = null;
    }
    allocatedSize = 0;
  }

  function ensureResources() {
    const targetSize = config.enabled ? SHADOW_QUALITY_SIZES[config.quality] : 0;
    if (!canUseGpu || targetSize <= 0) {
      releaseTargets();
      return;
    }
    if (allocatedSize === targetSize && depthTexture && framebuffer) {
      return;
    }

    releaseTargets();

    if (!program && backend && typeof backend.createProgram === 'function') {
      try {
        program = backend.createProgram(SHADOW_VERTEX_SHADER, SHADOW_FRAGMENT_SHADER, 'shadow-depth');
        uLightViewProj = backend.getUniformLocation ? backend.getUniformLocation(program, 'uLightViewProj') : null;
        uModel = backend.getUniformLocation ? backend.getUniformLocation(program, 'uModel') : null;
      } catch {
        program = null;
      }
    }

    if (gl && !gl.isContextLost?.()) {
      const tex = gl.createTexture();
      const fb = gl.createFramebuffer();
      if (!tex || !fb) {
        if (tex) gl.deleteTexture(tex);
        if (fb) gl.deleteFramebuffer(fb);
        return;
      }

      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.DEPTH_COMPONENT24 || 0x81a6,
        targetSize,
        targetSize,
        0,
        gl.DEPTH_COMPONENT || 0x1902,
        gl.UNSIGNED_INT || 0x1405,
        null,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D, null);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.DEPTH_ATTACHMENT || 0x8d00,
        gl.TEXTURE_2D,
        tex,
        0,
      );
      if (typeof gl.drawBuffers === 'function') gl.drawBuffers([gl.NONE || 0]);
      if (typeof gl.readBuffer === 'function') gl.readBuffer(gl.NONE || 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      depthTexture = tex;
      framebuffer = fb;
      allocatedSize = targetSize;
    } else if (hasBackendDepthApi) {
      depthTexture = backend.createDepthTexture(targetSize, targetSize);
      framebuffer = backend.createFramebuffer();
      if (typeof backend.attachDepthTexture === 'function') {
        backend.attachDepthTexture(framebuffer, depthTexture);
      }
      allocatedSize = targetSize;
    }
  }

  ensureResources();

  function getResolution() {
    return config.enabled ? SHADOW_QUALITY_SIZES[config.quality] : 0;
  }

  function isEnabled() {
    return Boolean(config.enabled && getResolution() > 0);
  }

  function isActive() {
    return Boolean(isEnabled() && depthTexture && framebuffer && allocatedSize > 0);
  }

  /**
   * Returns `true` when shadows are enabled and GPU depth targets are allocated.
   * Returns `false` cleanly in headless Node or when disabled, never throws.
   * @returns {boolean}
   */
  function isReady() {
    return Boolean(config.enabled && framebuffer && depthTexture && allocatedSize > 0);
  }

  function configure(nextConfig) {
    config = normalizeShadowConfig({ ...config, ...(nextConfig || {}) });
    ensureResources();
    return config;
  }

  function setQuality(quality) {
    return configure({ quality, enabled: quality !== 'off' });
  }

  function setIntensity(intensity) {
    return configure({ intensity });
  }

  function updateLightMatrix(sunDir, focusCenter) {
    return computeSunLightMatrix(lightViewProj, sunDir, focusCenter, config.range);
  }

  function beginShadowPass() {
    if (!isActive()) return false;
    if (gl && !gl.isContextLost?.()) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.viewport(0, 0, allocatedSize, allocatedSize);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      if (program && backend && typeof backend.useProgram === 'function') {
        backend.useProgram(program);
        if (uLightViewProj && typeof backend.setUniformMat4 === 'function') {
          backend.setUniformMat4(uLightViewProj, lightViewProj);
        }
      }
      return true;
    }
    return false;
  }

  function endShadowPass() {
    if (gl && !gl.isContextLost?.()) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    if (backend && typeof backend.restoreViewport === 'function') {
      backend.restoreViewport();
    }
  }

  function bindShadowMap(textureUnit = 1) {
    if (!isActive() || !gl || gl.isContextLost?.()) return false;
    gl.activeTexture((gl.TEXTURE0 || 0x84c0) + textureUnit);
    gl.bindTexture(gl.TEXTURE_2D, depthTexture);
    return true;
  }

  function dispose() {
    releaseTargets();
    if (program && backend && typeof backend.deleteProgram === 'function') {
      backend.deleteProgram(program);
    }
    program = null;
    uLightViewProj = null;
    uModel = null;
  }

  return {
    getConfig: () => ({ ...config }),
    getResolution,
    isEnabled,
    isActive,
    isReady,
    isSupported: () => canUseGpu,
    getLightMatrix: () => lightViewProj,
    getProgram: () => program,
    getModelUniformLocation: () => uModel,
    getTexture: () => depthTexture,
    getFramebuffer: () => framebuffer,
    configure,
    setQuality,
    setIntensity,
    updateLightMatrix,
    beginShadowPass,
    endShadowPass,
    bindShadowMap,
    dispose,
    shaders: Object.freeze({
      vertex: SHADOW_VERTEX_SHADER,
      fragment: SHADOW_FRAGMENT_SHADER,
    }),
  };
}
