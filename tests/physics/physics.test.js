import assert from 'node:assert/strict';
import test from 'node:test';

import { createSpatialHash } from '../../engine/physics/broadphase.js';
import { addAabbCollider, addSphereCollider, createColliderStore } from '../../engine/physics/colliders.js';
import { testAabbAabb, testSphereAabb, testSphereSphere } from '../../engine/physics/narrowphase.js';
import { raycastColliders } from '../../engine/physics/raycast.js';
import { createRigidBodyStore, setRigidBody, stepPhysics } from '../../engine/physics/rigidbody.js';

test('narrowphase sphere-sphere, sphere-AABB, and AABB-AABB return accurate normals and depths', () => {
  const contact = new Float32Array(4);
  assert.equal(testSphereSphere(0, 0, 0, 1, 1.5, 0, 0, 1, contact), true);
  assert.ok(Math.abs(contact[0] - 1) < 1e-5);
  assert.ok(Math.abs(contact[3] - 0.5) < 1e-5);

  assert.equal(testSphereAabb(0, 1.8, 0, 1, 0, 0, 0, 2, 1, 2, contact), true);
  assert.ok(Math.abs(contact[1] + 1) < 1e-5);
  assert.ok(Math.abs(contact[3] - 0.2) < 1e-5);

  assert.equal(testAabbAabb(0, 0, 0, 1, 1, 1, 1.5, 0, 0, 1, 1, 1, contact), true);
  assert.equal(contact[0], 1);
  assert.ok(Math.abs(contact[3] - 0.5) < 1e-5);
});

test('spatial hash broadphase discovers nearby pairs without duplicates', () => {
  const store = createColliderStore(8);
  addSphereCollider(store, 0, 0, 0, 0, 1);
  addSphereCollider(store, 1, 1, 0, 0, 1);
  addSphereCollider(store, 2, 50, 0, 0, 1);

  const hash = createSpatialHash(4, 32);
  hash.clear();
  hash.insertStore(store);
  const count = hash.queryPairs();
  assert.equal(count, 1);
  assert.equal(hash.pairs[0], 0);
  assert.equal(hash.pairs[1], 1);
});

test('fixed-step physics bounces falling sphere off static AABB floor deterministically', () => {
  const colliders = createColliderStore(4);
  const bodies = createRigidBodyStore(4);

  const ball = addSphereCollider(colliders, 0, 0, 3, 0, 1);
  const floor = addAabbCollider(colliders, -1, 0, -1, 0, 10, 1, 10);
  setRigidBody(bodies, ball, { mass: 1, restitution: 0.8 });
  setRigidBody(bodies, floor, { mass: 0, restitution: 0.8 });

  let contacts = 0;
  for (let i = 0; i < 60; i += 1) {
    contacts += stepPhysics(bodies, colliders, null, 1 / 60, -9.81);
  }
  assert.ok(contacts > 0);
  assert.ok(colliders.center[1] >= 0.95, `Ball fell through floor: y=${colliders.center[1]}`);
});

test('raycastColliders finds closest sphere or AABB hit', () => {
  const store = createColliderStore(4);
  addSphereCollider(store, 0, 0, 0, -10, 1);
  addAabbCollider(store, 1, 0, 0, -5, 1, 1, 1);

  const hit = new Float64Array(5);
  assert.equal(raycastColliders(store, 0, 0, 0, 0, 0, -1, 100, hit), true);
  assert.equal(hit[4], 1); // nearer AABB
  assert.ok(Math.abs(hit[0] - 4) < 1e-5);
  assert.equal(hit[3], 1); // +Z normal
});
