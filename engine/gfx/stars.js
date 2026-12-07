import { createPrng } from '../core/prng.js';

function hexToRgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  ];
}

/**
 * Generates deterministic starfield vertex data using the engine PRNG.
 * Interleaved layout (8 floats per star): [x, y, z, r, g, b, sizeJitter, phase].
 * Roughly half the stars concentrate along the tilted galactic plane for a rich galaxy look.
 *
 * @param {{ seed: number, count: number, minRadius: number, maxRadius: number, palette: string[], size: number }} spec
 * @returns {{ data: Float32Array, count: number, baseSize: number }}
 */
export function generateStarfieldData(spec) {
  const prng = createPrng(spec.seed >>> 0);
  const count = spec.count | 0;
  const minR = spec.minRadius;
  const maxR = spec.maxRadius;
  const palette = spec.palette.map(hexToRgb);
  const data = new Float32Array(count * 8);

  // Tilt matrix basis matching the galactic band normal (0.18, 0.92, -0.34)
  const tiltX = 0.34;
  const tiltZ = -0.18;
  const cosX = Math.cos(tiltX);
  const sinX = Math.sin(tiltX);
  const cosZ = Math.cos(tiltZ);
  const sinZ = Math.sin(tiltZ);

  for (let i = 0; i < count; i += 1) {
    const lon = prng.range(0, Math.PI * 2);
    const inBand = prng.nextFloat() < 0.55;

    let sinLat;
    if (inBand) {
      // Concentrated near the galactic equator using summed uniform noise (bell-like)
      const g = (prng.nextFloat() + prng.nextFloat() + prng.nextFloat()) / 3 - 0.5;
      sinLat = Math.max(-0.99, Math.min(0.99, g * 0.65));
    } else {
      sinLat = prng.range(-1, 1);
    }

    const cosLat = Math.sqrt(Math.max(0, 1 - sinLat * sinLat));
    let dx = cosLat * Math.cos(lon);
    let dy = sinLat;
    let dz = cosLat * Math.sin(lon);

    // Apply galactic plane tilt
    const y1 = dy * cosX - dz * sinX;
    const z1 = dy * sinX + dz * cosX;
    const x2 = dx * cosZ - y1 * sinZ;
    const y2 = dx * sinZ + y1 * cosZ;
    dx = x2;
    dy = y2;
    dz = z1;

    const r = prng.range(minR, maxR);
    const color = palette[(prng.nextU32() % palette.length) >>> 0];
    const brightness = inBand ? prng.range(0.65, 1.15) : prng.range(0.45, 1.0);
    const sizeJitter = prng.range(0.55, 1.65);
    const phase = prng.range(0, Math.PI * 2);

    const off = i * 8;
    data[off] = dx * r;
    data[off + 1] = dy * r;
    data[off + 2] = dz * r;
    data[off + 3] = Math.min(1, color[0] * brightness);
    data[off + 4] = Math.min(1, color[1] * brightness);
    data[off + 5] = Math.min(1, color[2] * brightness);
    data[off + 6] = sizeJitter;
    data[off + 7] = phase;
  }

  return { data, count, baseSize: spec.size };
}
