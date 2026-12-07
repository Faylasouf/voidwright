/**
 * @fileoverview Allocation-free narrowphase collision tests writing [nx, ny, nz, depth] into Float32Array(4).
 */

import { SHAPE_AABB, SHAPE_SPHERE } from './colliders.js';

const EPSILON_SQ = 1e-12;

export function testSphereSphere(ax, ay, az, ar, bx, by, bz, br, outContact) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const rSum = ar + br;
  const distSq = dx * dx + dy * dy + dz * dz;
  if (distSq >= rSum * rSum) {
    outContact[0] = 0; outContact[1] = 0; outContact[2] = 0; outContact[3] = 0;
    return false;
  }
  if (distSq > EPSILON_SQ) {
    const dist = Math.sqrt(distSq);
    const inv = 1 / dist;
    outContact[0] = dx * inv;
    outContact[1] = dy * inv;
    outContact[2] = dz * inv;
    outContact[3] = rSum - dist;
  } else {
    outContact[0] = 0; outContact[1] = 1; outContact[2] = 0; outContact[3] = rSum;
  }
  return true;
}

export function testSphereAabb(sx, sy, sz, sr, bx, by, bz, bhx, bhy, bhz, outContact) {
  const cx = sx < bx - bhx ? bx - bhx : sx > bx + bhx ? bx + bhx : sx;
  const cy = sy < by - bhy ? by - bhy : sy > by + bhy ? by + bhy : sy;
  const cz = sz < bz - bhz ? bz - bhz : sz > bz + bhz ? bz + bhz : sz;
  const dx = cx - sx;
  const dy = cy - sy;
  const dz = cz - sz;
  const distSq = dx * dx + dy * dy + dz * dz;
  if (distSq >= sr * sr) {
    outContact[0] = 0; outContact[1] = 0; outContact[2] = 0; outContact[3] = 0;
    return false;
  }
  if (distSq > EPSILON_SQ) {
    const dist = Math.sqrt(distSq);
    const inv = 1 / dist;
    outContact[0] = dx * inv;
    outContact[1] = dy * inv;
    outContact[2] = dz * inv;
    outContact[3] = sr - dist;
  } else {
    const rx = sx - bx;
    const ry = sy - by;
    const rz = sz - bz;
    const px = bhx - Math.abs(rx);
    const py = bhy - Math.abs(ry);
    const pz = bhz - Math.abs(rz);
    if (px <= py && px <= pz) {
      outContact[0] = rx < 0 ? 1 : -1; outContact[1] = 0; outContact[2] = 0; outContact[3] = px + sr;
    } else if (py <= pz) {
      outContact[0] = 0; outContact[1] = ry < 0 ? 1 : -1; outContact[2] = 0; outContact[3] = py + sr;
    } else {
      outContact[0] = 0; outContact[1] = 0; outContact[2] = rz < 0 ? 1 : -1; outContact[3] = pz + sr;
    }
  }
  return true;
}

export function testAabbAabb(ax, ay, az, ahx, ahy, ahz, bx, by, bz, bhx, bhy, bhz, outContact) {
  const dx = bx - ax;
  const ox = (ahx + bhx) - Math.abs(dx);
  if (ox <= 0) { outContact[0] = 0; outContact[1] = 0; outContact[2] = 0; outContact[3] = 0; return false; }
  const dy = by - ay;
  const oy = (ahy + bhy) - Math.abs(dy);
  if (oy <= 0) { outContact[0] = 0; outContact[1] = 0; outContact[2] = 0; outContact[3] = 0; return false; }
  const dz = bz - az;
  const oz = (ahz + bhz) - Math.abs(dz);
  if (oz <= 0) { outContact[0] = 0; outContact[1] = 0; outContact[2] = 0; outContact[3] = 0; return false; }

  if (ox <= oy && ox <= oz) {
    outContact[0] = dx < 0 ? -1 : 1; outContact[1] = 0; outContact[2] = 0; outContact[3] = ox;
  } else if (oy <= oz) {
    outContact[0] = 0; outContact[1] = dy < 0 ? -1 : 1; outContact[2] = 0; outContact[3] = oy;
  } else {
    outContact[0] = 0; outContact[1] = 0; outContact[2] = dz < 0 ? -1 : 1; outContact[3] = oz;
  }
  return true;
}

export function testColliderPair(store, idxA, idxB, outContact) {
  const shapeA = store.shape[idxA];
  const shapeB = store.shape[idxB];
  const c = store.center;
  const r = store.radius;
  const h = store.halfExtents;
  const a3 = idxA * 3;
  const b3 = idxB * 3;

  if (shapeA === SHAPE_SPHERE && shapeB === SHAPE_SPHERE) {
    return testSphereSphere(c[a3], c[a3 + 1], c[a3 + 2], r[idxA], c[b3], c[b3 + 1], c[b3 + 2], r[idxB], outContact);
  }
  if (shapeA === SHAPE_SPHERE && shapeB === SHAPE_AABB) {
    return testSphereAabb(c[a3], c[a3 + 1], c[a3 + 2], r[idxA], c[b3], c[b3 + 1], c[b3 + 2], h[b3], h[b3 + 1], h[b3 + 2], outContact);
  }
  if (shapeA === SHAPE_AABB && shapeB === SHAPE_SPHERE) {
    const hit = testSphereAabb(c[b3], c[b3 + 1], c[b3 + 2], r[idxB], c[a3], c[a3 + 1], c[a3 + 2], h[a3], h[a3 + 1], h[a3 + 2], outContact);
    if (hit) { outContact[0] = -outContact[0]; outContact[1] = -outContact[1]; outContact[2] = -outContact[2]; }
    return hit;
  }
  if (shapeA === SHAPE_AABB && shapeB === SHAPE_AABB) {
    return testAabbAabb(c[a3], c[a3 + 1], c[a3 + 2], h[a3], h[a3 + 1], h[a3 + 2], c[b3], c[b3 + 1], c[b3 + 2], h[b3], h[b3 + 1], h[b3 + 2], outContact);
  }
  return false;
}
