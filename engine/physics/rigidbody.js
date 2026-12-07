/**
 * @fileoverview Fixed-capacity SoA rigidbody store and deterministic fixed-step physics solver.
 * Zero per-frame allocations.
 */

import { createSpatialHash } from './broadphase.js';
import { syncCollidersFromScene } from './colliders.js';
import { testColliderPair } from './narrowphase.js';

const scratchContact = new Float32Array(4);

/**
 * Allocates a fixed-capacity SoA rigidbody store aligned with collider indices.
 * @param {number} capacity
 */
export function createRigidBodyStore(capacity) {
  if (!Number.isInteger(capacity) || capacity <= 0) {
    throw new RangeError('RigidBodyStore capacity must be a positive integer');
  }
  return {
    capacity,
    count: 0,
    velocity: new Float32Array(capacity * 3),
    force: new Float32Array(capacity * 3),
    invMass: new Float32Array(capacity),
    restitution: new Float32Array(capacity),
    drag: new Float32Array(capacity),
    broadphase: createSpatialHash(4.0, Math.max(256, capacity * 4)),
  };
}

/**
 * Configures a rigidbody slot matching a collider index.
 * @param {object} bodies
 * @param {number} idx Collider index.
 * @param {{ mass?: number, restitution?: number, drag?: number, vx?: number, vy?: number, vz?: number }} [opts]
 */
export function setRigidBody(bodies, idx, { mass = 1, restitution = 0.5, drag = 0, vx = 0, vy = 0, vz = 0 } = {}) {
  const i3 = idx * 3;
  bodies.invMass[idx] = mass > 0 ? 1 / mass : 0;
  bodies.restitution[idx] = Math.max(0, Math.min(1, restitution));
  bodies.drag[idx] = Math.max(0, drag);
  bodies.velocity[i3] = vx;
  bodies.velocity[i3 + 1] = vy;
  bodies.velocity[i3 + 2] = vz;
  bodies.force[i3] = 0;
  bodies.force[i3 + 1] = 0;
  bodies.force[i3 + 2] = 0;
  if (idx + 1 > bodies.count) bodies.count = idx + 1;
}

/**
 * Deterministic fixed-step physics integration + positional separation + impulse bounce.
 * @param {object} bodies
 * @param {object} colliders
 * @param {object | null} scene
 * @param {number} dtSec
 * @param {number} [gravityY=-9.81]
 * @returns {number} Number of solid collision contacts resolved.
 */
export function stepPhysics(bodies, colliders, scene, dtSec, gravityY = -9.81) {
  if (!(dtSec > 0)) return 0;
  const count = colliders.count;
  const center = colliders.center;
  const vel = bodies.velocity;
  const force = bodies.force;
  const invMass = bodies.invMass;
  const drag = bodies.drag;
  const rest = bodies.restitution;

  // 1. Semi-implicit Euler integration
  for (let i = 0; i < count; i += 1) {
    const im = invMass[i];
    if (im === 0) continue;
    const i3 = i * 3;
    const damp = Math.max(0, 1 - drag[i] * dtSec);
    vel[i3] = (vel[i3] + force[i3] * im * dtSec) * damp;
    vel[i3 + 1] = (vel[i3 + 1] + (force[i3 + 1] * im + gravityY) * dtSec) * damp;
    vel[i3 + 2] = (vel[i3 + 2] + force[i3 + 2] * im * dtSec) * damp;
    force[i3] = 0; force[i3 + 1] = 0; force[i3 + 2] = 0;

    center[i3] += vel[i3] * dtSec;
    center[i3 + 1] += vel[i3 + 1] * dtSec;
    center[i3 + 2] += vel[i3 + 2] * dtSec;
  }

  // 2. Broadphase + Narrowphase + Positional Separation + Impulse Bounce
  const bp = bodies.broadphase;
  bp.clear();
  bp.insertStore(colliders);
  const pairCount = bp.queryPairs();
  const pairs = bp.pairs;
  let resolved = 0;

  for (let p = 0; p < pairCount; p += 1) {
    const a = pairs[p * 2];
    const b = pairs[p * 2 + 1];
    if (colliders.isTrigger[a] || colliders.isTrigger[b]) continue;
    const imA = invMass[a];
    const imB = invMass[b];
    const invSum = imA + imB;
    if (invSum === 0) continue;

    if (!testColliderPair(colliders, a, b, scratchContact)) continue;
    resolved += 1;

    const nx = scratchContact[0];
    const ny = scratchContact[1];
    const nz = scratchContact[2];
    const depth = scratchContact[3];

    const a3 = a * 3;
    const b3 = b * 3;
    const corr = depth / invSum;
    center[a3] -= nx * corr * imA;
    center[a3 + 1] -= ny * corr * imA;
    center[a3 + 2] -= nz * corr * imA;
    center[b3] += nx * corr * imB;
    center[b3 + 1] += ny * corr * imB;
    center[b3 + 2] += nz * corr * imB;

    const rvx = vel[b3] - vel[a3];
    const rvy = vel[b3 + 1] - vel[a3 + 1];
    const rvz = vel[b3 + 2] - vel[a3 + 2];
    const velAlongNormal = rvx * nx + rvy * ny + rvz * nz;
    if (velAlongNormal < 0) {
      const e = Math.min(rest[a], rest[b]);
      const j = -(1 + e) * velAlongNormal / invSum;
      vel[a3] -= j * nx * imA;
      vel[a3 + 1] -= j * ny * imA;
      vel[a3 + 2] -= j * nz * imA;
      vel[b3] += j * nx * imB;
      vel[b3 + 1] += j * ny * imB;
      vel[b3 + 2] += j * nz * imB;
    }
  }

  // 3. Write back to linked scene positions if provided
  if (scene && scene.position) {
    const eIdx = colliders.entityIndex;
    for (let i = 0; i < count; i += 1) {
      const e = eIdx[i];
      if (e < 0 || invMass[i] === 0) continue;
      const i3 = i * 3;
      const e3 = e * 3;
      scene.position[e3] = center[i3];
      scene.position[e3 + 1] = center[i3 + 1];
      scene.position[e3 + 2] = center[i3 + 2];
    }
  } else if (scene) {
    syncCollidersFromScene(colliders, scene);
  }

  return resolved;
}
