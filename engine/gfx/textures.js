/**
 * @fileoverview WebGL2 2D texture pipeline and deterministic procedural texture generator.
 * Runs cleanly in both plain Node.js (headless/testing) and WebGL2 browser environments.
 */

import { createPrng } from '../core/prng.js';

export const PROCEDURAL_TEXTURE_KINDS = Object.freeze([
  'checker',
  'grid',
  'noise',
  'metal',
  'brick',
]);

const KIND_SEEDS = Object.freeze({
  checker: 0x10a1c001,
  grid: 0x20b2d002,
  noise: 0x30c3e003,
  metal: 0x40d4f004,
  brick: 0x50e5a005,
});

function clampByte(value) {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return value | 0;
}

function writePixel(pixels, offset, r, g, b, a = 255) {
  pixels[offset] = clampByte(r);
  pixels[offset + 1] = clampByte(g);
  pixels[offset + 2] = clampByte(b);
  pixels[offset + 3] = clampByte(a);
}

/**
 * Deterministically generates an RGBA pixel buffer for a built-in procedural texture kind.
 *
 * @param {'checker' | 'grid' | 'noise' | 'metal' | 'brick'} kind
 * @param {number} [size=64] Width and height in pixels (positive integer).
 * @returns {Uint8Array} Flat RGBA buffer of length `size * size * 4`.
 */
export function generateProceduralTexture(kind, size = 64) {
  const s = Math.floor(Number(size));
  if (!Number.isInteger(s) || s <= 0) {
    throw new RangeError(`Texture size must be a positive integer (received ${size})`);
  }
  if (!Object.prototype.hasOwnProperty.call(KIND_SEEDS, kind)) {
    throw new Error(`Unsupported procedural texture kind "${kind}" (expected one of: ${PROCEDURAL_TEXTURE_KINDS.join(', ')})`);
  }

  const pixels = new Uint8Array(s * s * 4);
  const prng = createPrng(KIND_SEEDS[kind]);

  if (kind === 'checker') {
    const cell = Math.max(1, Math.floor(s / 8));
    for (let y = 0; y < s; y += 1) {
      const cy = Math.floor(y / cell);
      for (let x = 0; x < s; x += 1) {
        const cx = Math.floor(x / cell);
        const light = ((cx + cy) & 1) === 0;
        const off = (y * s + x) * 4;
        if (light) {
          writePixel(pixels, off, 226, 230, 239, 255);
        } else {
          writePixel(pixels, off, 58, 65, 82, 255);
        }
      }
    }
    return pixels;
  }

  if (kind === 'grid') {
    const step = Math.max(4, Math.floor(s / 8));
    for (let y = 0; y < s; y += 1) {
      const majorY = y === 0 || y === s - 1;
      const minorY = y % step === 0;
      for (let x = 0; x < s; x += 1) {
        const majorX = x === 0 || x === s - 1;
        const minorX = x % step === 0;
        const off = (y * s + x) * 4;
        if (majorX || majorY) {
          writePixel(pixels, off, 111, 168, 255, 255);
        } else if (minorX || minorY) {
          writePixel(pixels, off, 62, 76, 102, 255);
        } else {
          writePixel(pixels, off, 31, 37, 51, 255);
        }
      }
    }
    return pixels;
  }

  if (kind === 'noise') {
    for (let y = 0; y < s; y += 1) {
      for (let x = 0; x < s; x += 1) {
        const v = Math.floor(40 + prng.nextFloat() * 195);
        const tint = Math.floor((prng.nextFloat() - 0.5) * 14);
        const off = (y * s + x) * 4;
        writePixel(pixels, off, v + tint, v, v - tint, 255);
      }
    }
    return pixels;
  }

  if (kind === 'metal') {
    for (let y = 0; y < s; y += 1) {
      const rowBase = 152 + Math.floor((prng.nextFloat() - 0.5) * 34);
      for (let x = 0; x < s; x += 1) {
        const grain = Math.floor((prng.nextFloat() - 0.5) * 18);
        const sheen = Math.floor(Math.sin((x / s) * Math.PI * 2) * 12);
        const v = rowBase + grain + sheen;
        const off = (y * s + x) * 4;
        writePixel(pixels, off, v - 6, v, v + 10, 255);
      }
    }
    return pixels;
  }

  // kind === 'brick'
  const brickH = Math.max(4, Math.floor(s / 4));
  const brickW = Math.max(8, Math.floor(s / 2));
  const mortar = Math.max(1, Math.floor(s / 32));
  const rows = Math.ceil(s / brickH) + 1;
  const cols = Math.ceil(s / brickW) + 2;
  const brickShade = new Int16Array(rows * cols);
  for (let i = 0; i < brickShade.length; i += 1) {
    brickShade[i] = Math.floor((prng.nextFloat() - 0.5) * 28);
  }

  for (let y = 0; y < s; y += 1) {
    const row = Math.floor(y / brickH);
    const localY = y % brickH;
    const isMortarY = localY < mortar;
    const rowShift = (row & 1) === 1 ? Math.floor(brickW / 2) : 0;

    for (let x = 0; x < s; x += 1) {
      const sx = (x + rowShift) % s;
      const col = Math.floor(sx / brickW);
      const localX = sx % brickW;
      const isMortarX = localX < mortar;
      const off = (y * s + x) * 4;
      const speck = Math.floor((prng.nextFloat() - 0.5) * 12);

      if (isMortarY || isMortarX) {
        writePixel(pixels, off, 184 + speck, 180 + speck, 170 + speck, 255);
      } else {
        const shade = brickShade[(row % rows) * cols + (col % cols)] || 0;
        writePixel(pixels, off, 168 + shade + speck, 74 + Math.floor(shade * 0.5) + speck, 56 + Math.floor(shade * 0.35) + speck, 255);
      }
    }
  }
  return pixels;
}

function resolveGlContext(backend) {
  if (!backend || typeof backend !== 'object') return null;
  if (typeof backend.createTexture === 'function' && typeof backend.texImage2D === 'function') {
    return backend;
  }
  if (backend.gl && typeof backend.gl.createTexture === 'function' && typeof backend.gl.texImage2D === 'function') {
    return backend.gl;
  }
  return null;
}

function isGlContextLost(backend, gl) {
  if (backend && typeof backend.isContextLost === 'function' && backend.isContextLost()) return true;
  if (gl && typeof gl.isContextLost === 'function' && gl.isContextLost()) return true;
  return false;
}

/**
 * Creates a WebGL2 2D texture manager with caching by `textureId`, RGBA & ImageBitmap/HTMLImageElement
 * upload support, texture unit 0 binding, and full disposal. Works safely in plain Node.js without GL.
 *
 * @param {object | null | undefined} [backend] WebGL2 backend wrapper or WebGL2RenderingContext.
 */
export function createTextureManager(backend = null) {
  const gl = resolveGlContext(backend);
  /** @type {Map<string, { id: string, width: number, height: number, glTexture: WebGLTexture | null, sourceKind: 'rgba' | 'image' }>} */
  const cache = new Map();

  function deleteEntryGpuTexture(entry) {
    if (!entry || !entry.glTexture) return;
    if (isGlContextLost(backend, gl)) return;
    if (backend && typeof backend.deleteTexture === 'function' && backend !== gl) {
      backend.deleteTexture(entry.glTexture);
    } else if (gl && typeof gl.deleteTexture === 'function') {
      gl.deleteTexture(entry.glTexture);
    }
  }

  function applySamplerParams(options = {}) {
    if (!gl) return;
    const wrapS = options.wrapS ?? gl.REPEAT ?? 0x2901;
    const wrapT = options.wrapT ?? gl.REPEAT ?? 0x2901;
    const generateMips = options.mipmaps !== false && typeof gl.generateMipmap === 'function';
    const minFilter = options.minFilter ?? (generateMips ? (gl.LINEAR_MIPMAP_LINEAR ?? 0x2703) : (gl.LINEAR ?? 0x2601));
    const magFilter = options.magFilter ?? (gl.LINEAR ?? 0x2601);

    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, magFilter);
  }

  /**
   * Uploads raw RGBA bytes to a cached 2D texture.
   *
   * @param {string} id Unique texture identifier.
   * @param {Uint8Array | Uint8ClampedArray} bytes RGBA byte array (`width * height * 4`).
   * @param {number} [width] Texture width in pixels (inferred as square if omitted).
   * @param {number} [height] Texture height in pixels (defaults to `width`).
   * @param {{ overwrite?: boolean, mipmaps?: boolean, wrapS?: number, wrapT?: number, minFilter?: number, magFilter?: number }} [options]
   */
  function uploadRgba(id, bytes, width, height, options = {}) {
    if (typeof id !== 'string' || id.length === 0) {
      throw new TypeError('Texture id must be a non-empty string');
    }
    if (!bytes || !(bytes instanceof Uint8Array || bytes instanceof Uint8ClampedArray)) {
      throw new TypeError('RGBA texture bytes must be a Uint8Array or Uint8ClampedArray');
    }
    if (cache.has(id) && !options.overwrite) {
      const existing = cache.get(id);
      return existing.glTexture || existing;
    }
    if (cache.has(id) && options.overwrite) {
      dispose(id);
    }

    const inferredSide = Math.round(Math.sqrt(bytes.byteLength / 4));
    const w = width ?? inferredSide;
    const h = height ?? w;
    if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0 || bytes.byteLength < w * h * 4) {
      throw new RangeError(`Invalid RGBA dimensions ${w}x${h} for ${bytes.byteLength} bytes`);
    }

    let glTexture = null;
    if (gl && !isGlContextLost(backend, gl)) {
      glTexture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, glTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      applySamplerParams(options);
      if (options.mipmaps !== false && typeof gl.generateMipmap === 'function') {
        gl.generateMipmap(gl.TEXTURE_2D);
      }
    }

    const entry = { id, width: w, height: h, glTexture, sourceKind: 'rgba' };
    cache.set(id, entry);
    return entry.glTexture || entry;
  }

  /**
   * Uploads a decoded `ImageBitmap`, `HTMLImageElement`, or image-like object to a cached 2D texture.
   *
   * @param {string} id Unique texture identifier.
   * @param {ImageBitmap | HTMLImageElement | HTMLCanvasElement | { width: number, height: number }} image
   * @param {{ overwrite?: boolean, mipmaps?: boolean, wrapS?: number, wrapT?: number, minFilter?: number, magFilter?: number }} [options]
   */
  function uploadImage(id, image, options = {}) {
    if (typeof id !== 'string' || id.length === 0) {
      throw new TypeError('Texture id must be a non-empty string');
    }
    if (!image || typeof image !== 'object') {
      throw new TypeError('Texture image source must be an ImageBitmap or HTMLImageElement');
    }
    if (cache.has(id) && !options.overwrite) {
      const existing = cache.get(id);
      return existing.glTexture || existing;
    }
    if (cache.has(id) && options.overwrite) {
      dispose(id);
    }

    const w = Number(image.naturalWidth || image.width || 0);
    const h = Number(image.naturalHeight || image.height || 0);

    let glTexture = null;
    if (gl && !isGlContextLost(backend, gl)) {
      glTexture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, glTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      applySamplerParams(options);
      if (options.mipmaps !== false && typeof gl.generateMipmap === 'function') {
        gl.generateMipmap(gl.TEXTURE_2D);
      }
    }

    const entry = { id, width: w, height: h, glTexture, sourceKind: 'image' };
    cache.set(id, entry);
    return entry.glTexture || entry;
  }

  /**
   * Generates and uploads a procedural texture by kind and caches it under `id`.
   *
   * @param {string} id
   * @param {'checker' | 'grid' | 'noise' | 'metal' | 'brick'} kind
   * @param {number} [size=64]
   * @param {object} [options]
   */
  function uploadProcedural(id, kind, size = 64, options = {}) {
    if (cache.has(id) && !options.overwrite) {
      const existing = cache.get(id);
      return existing.glTexture || existing;
    }
    const bytes = generateProceduralTexture(kind, size);
    return uploadRgba(id, bytes, size, size, options);
  }

  /**
   * Binds a cached texture by `id` to texture unit 0 (or specified unit).
   *
   * @param {string} id
   * @param {number} [unit=0]
   * @returns {boolean} True if texture existed and was bound.
   */
  function bind(id, unit = 0) {
    const entry = cache.get(id);
    if (!entry) return false;
    if (gl && !isGlContextLost(backend, gl)) {
      gl.activeTexture((gl.TEXTURE0 ?? 0x84c0) + unit);
      gl.bindTexture(gl.TEXTURE_2D, entry.glTexture);
    }
    return true;
  }

  /**
   * Returns the cached WebGLTexture (or headless descriptor) for `id`, or `null`.
   * @param {string} id
   */
  function getTexture(id) {
    const entry = cache.get(id);
    if (!entry) return null;
    return entry.glTexture || entry;
  }

  /**
   * Checks whether a texture with `id` is cached.
   * @param {string} id
   */
  function hasTexture(id) {
    return cache.has(id);
  }

  /**
   * Returns the number of cached textures.
   */
  function getCount() {
    return cache.size;
  }

  /**
   * Disposes a single texture by `id`.
   * @param {string} id
   */
  function dispose(id) {
    const entry = cache.get(id);
    if (!entry) return false;
    deleteEntryGpuTexture(entry);
    cache.delete(id);
    return true;
  }

  /**
   * Disposes all cached textures and releases GPU handles.
   */
  function disposeAll() {
    for (const entry of cache.values()) {
      deleteEntryGpuTexture(entry);
    }
    cache.clear();
  }

  return {
    uploadRgba,
    uploadImage,
    uploadProcedural,
    bind,
    getTexture,
    hasTexture,
    getCount,
    dispose,
    disposeAll,
  };
}
