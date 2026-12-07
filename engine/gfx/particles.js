/**
 * @fileoverview Fixed-capacity SoA particle system with deterministic PRNG emission,
 * swap-remove lifetime expiry, and interleaved GPU vertex buffer [x,y,z,r,g,b,size,alpha].
 */

import { createPrng } from '../core/prng.js';

export const PARTICLE_VERTEX_STRIDE = 8;
const TWO_PI = Math.PI * 2;

const DEFAULT_EMIT_OPTS = Object.freeze({
  minSpeed: 1.0,
  maxSpeed: 4.0,
  minLife: 0.25,
  maxLife: 0.9,
  minSize: 0.15,
  maxSize: 0.45,
  r: 1.0,
  g: 0.85,
  b: 0.4,
  colorJitter: 0.05,
  dirX: 0.0,
  dirY: 0.0,
  dirZ: 0.0,
  biasSpeed: 0.0,
});

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

export function createParticlePool(capacity, seed = 1) {
  const cap = Number.isFinite(capacity) && capacity > 0 ? capacity | 0 : 0;
  const prng = createPrng(seed >>> 0);

  const positions = new Float32Array(cap * 3);
  const velocities = new Float32Array(cap * 3);
  const colors = new Float32Array(cap * 3);
  const sizes = new Float32Array(cap);
  const life = new Float32Array(cap);
  const maxLife = new Float32Array(cap);
  const vertexBuffer = new Float32Array(cap * PARTICLE_VERTEX_STRIDE);

  let activeCount = 0;

  function emitBurst(x, y, z, count, opts) {
    if (count <= 0 || activeCount >= cap) return 0;
    const o = opts || DEFAULT_EMIT_OPTS;
    const minSpeed = o.minSpeed ?? DEFAULT_EMIT_OPTS.minSpeed;
    const maxSpeed = o.maxSpeed ?? DEFAULT_EMIT_OPTS.maxSpeed;
    const minLife = o.minLife ?? DEFAULT_EMIT_OPTS.minLife;
    const maxLifeVal = o.maxLife ?? DEFAULT_EMIT_OPTS.maxLife;
    const minSize = o.minSize ?? DEFAULT_EMIT_OPTS.minSize;
    const maxSize = o.maxSize ?? DEFAULT_EMIT_OPTS.maxSize;
    const jitter = o.colorJitter ?? DEFAULT_EMIT_OPTS.colorJitter;
    const dirX = o.dirX ?? 0;
    const dirY = o.dirY ?? 0;
    const dirZ = o.dirZ ?? 0;
    const biasSpeed = o.biasSpeed ?? 0;
    const baseR = o.color ? o.color[0] : (o.r ?? DEFAULT_EMIT_OPTS.r);
    const baseG = o.color ? o.color[1] : (o.g ?? DEFAULT_EMIT_OPTS.g);
    const baseB = o.color ? o.color[2] : (o.b ?? DEFAULT_EMIT_OPTS.b);

    const available = cap - activeCount;
    const toEmit = count < available ? count | 0 : available;

    for (let n = 0; n < toEmit; n += 1) {
      const idx = activeCount;
      const i3 = idx * 3;
      const v8 = idx * PARTICLE_VERTEX_STRIDE;

      const theta = prng.nextFloat() * TWO_PI;
      const cosPhi = prng.nextFloat() * 2.0 - 1.0;
      const sinPhi = Math.sqrt(Math.max(0.0, 1.0 - cosPhi * cosPhi));
      const speed = minSpeed + prng.nextFloat() * (maxSpeed - minSpeed);

      const vx = sinPhi * Math.cos(theta) * speed + dirX * biasSpeed;
      const vy = cosPhi * speed + dirY * biasSpeed;
      const vz = sinPhi * Math.sin(theta) * speed + dirZ * biasSpeed;

      const lt = Math.max(1e-4, minLife + prng.nextFloat() * (maxLifeVal - minLife));
      const sz = minSize + prng.nextFloat() * (maxSize - minSize);
      const r = clamp01(baseR + (prng.nextFloat() * 2 - 1) * jitter);
      const g = clamp01(baseG + (prng.nextFloat() * 2 - 1) * jitter);
      const b = clamp01(baseB + (prng.nextFloat() * 2 - 1) * jitter);

      positions[i3] = x; positions[i3 + 1] = y; positions[i3 + 2] = z;
      velocities[i3] = vx; velocities[i3 + 1] = vy; velocities[i3 + 2] = vz;
      colors[i3] = r; colors[i3 + 1] = g; colors[i3 + 2] = b;
      sizes[idx] = sz; life[idx] = lt; maxLife[idx] = lt;

      vertexBuffer[v8] = x; vertexBuffer[v8 + 1] = y; vertexBuffer[v8 + 2] = z;
      vertexBuffer[v8 + 3] = r; vertexBuffer[v8 + 4] = g; vertexBuffer[v8 + 5] = b;
      vertexBuffer[v8 + 6] = sz; vertexBuffer[v8 + 7] = 1.0;
      activeCount += 1;
    }
    return toEmit;
  }

  function stepParticles(dtSec, gravityY = 0, drag = 0) {
    const dt = dtSec > 0 ? dtSec : 0;
    const damp = drag > 0 ? Math.max(0.0, 1.0 - drag * dt) : 1.0;
    const gravStep = gravityY * dt;

    let i = 0;
    while (i < activeCount) {
      const remaining = life[i] - dt;
      if (remaining <= 0) {
        activeCount -= 1;
        if (i < activeCount) {
          const d3 = i * 3;
          const s3 = activeCount * 3;
          positions[d3] = positions[s3]; positions[d3 + 1] = positions[s3 + 1]; positions[d3 + 2] = positions[s3 + 2];
          velocities[d3] = velocities[s3]; velocities[d3 + 1] = velocities[s3 + 1]; velocities[d3 + 2] = velocities[s3 + 2];
          colors[d3] = colors[s3]; colors[d3 + 1] = colors[s3 + 1]; colors[d3 + 2] = colors[s3 + 2];
          sizes[i] = sizes[activeCount];
          life[i] = life[activeCount];
          maxLife[i] = maxLife[activeCount];
        }
        continue;
      }
      life[i] = remaining;
      const i3 = i * 3;
      const vx = velocities[i3] * damp;
      const vy = (velocities[i3 + 1] + gravStep) * damp;
      const vz = velocities[i3 + 2] * damp;
      velocities[i3] = vx; velocities[i3 + 1] = vy; velocities[i3 + 2] = vz;

      const px = positions[i3] + vx * dt;
      const py = positions[i3 + 1] + vy * dt;
      const pz = positions[i3 + 2] + vz * dt;
      positions[i3] = px; positions[i3 + 1] = py; positions[i3 + 2] = pz;

      const v8 = i * PARTICLE_VERTEX_STRIDE;
      vertexBuffer[v8] = px; vertexBuffer[v8 + 1] = py; vertexBuffer[v8 + 2] = pz;
      vertexBuffer[v8 + 3] = colors[i3]; vertexBuffer[v8 + 4] = colors[i3 + 1]; vertexBuffer[v8 + 5] = colors[i3 + 2];
      vertexBuffer[v8 + 6] = sizes[i];
      vertexBuffer[v8 + 7] = maxLife[i] > 0 ? clamp01(remaining / maxLife[i]) : 0;
      i += 1;
    }
    return activeCount;
  }

  return {
    capacity: cap,
    get activeCount() { return activeCount; },
    positions,
    velocities,
    colors,
    sizes,
    life,
    maxLife,
    vertexBuffer,
    emitBurst,
    stepParticles,
    reset() { activeCount = 0; },
  };
}

export function emitBurst(pool, x, y, z, count, opts) { return pool.emitBurst(x, y, z, count, opts); }
export function stepParticles(pool, dtSec, gravityY = 0, drag = 0) { return pool.stepParticles(dtSec, gravityY, drag); }
