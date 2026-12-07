import assert from 'node:assert/strict';
import test from 'node:test';

import { createAutosave } from '../../engine/editor/autosave.js';
import { MIN_SCALE_FLOOR, solveAxisMoveDelta, solveAxisRotateDelta, solveAxisScaleDelta } from '../../engine/editor/gizmo-drag.js';
import { createHistoryStack } from '../../engine/editor/history.js';
import { instantiatePrefab, PREFAB_CATALOG } from '../../engine/editor/prefabs.js';
import { createProject, serializeProject, validateProject } from '../../engine/editor/project.js';
import { assertValidWorld } from '../../engine/world/validate.js';

test('history stack handles push, deduplication, undo/redo branching, and max cap', () => {
  const h = createHistoryStack(3);
  assert.equal(h.push({ a: 1 }), true);
  assert.equal(h.push({ a: 1 }), false); // duplicate skipped
  assert.equal(h.push({ a: 2 }), true);
  assert.equal(h.push({ a: 3 }), true);
  assert.equal(h.push({ a: 4 }), true); // caps at 3
  assert.equal(h.size(), 3);
  assert.deepEqual(h.undo(), { a: 3 });
  assert.deepEqual(h.undo(), { a: 2 });
  assert.equal(h.canUndo(), false);
  assert.deepEqual(h.redo(), { a: 3 });
  h.push({ a: 99 }); // discards redo branch
  assert.equal(h.canRedo(), false);
  assert.deepEqual(h.current(), { a: 99 });
});

test('all 5 built-in prefabs instantiate valid Voidwright v1.0 entities and materials', () => {
  const materials = [];
  const entities = [];
  let i = 0;
  for (const key of Object.keys(PREFAB_CATALOG)) {
    const inst = instantiatePrefab(key, `p_${i}`, [i * 3, 0, 0]);
    materials.push(inst.material);
    entities.push(inst.entity);
    i += 1;
  }
  const world = {
    format: 'voidwright-world',
    version: '1.0',
    sky: { seed: 1, baseColor: '#05020f' },
    stars: { seed: 1, count: 10, minRadius: 10, maxRadius: 20, palette: ['#ffffff'], size: 1 },
    materials,
    meshes: [],
    entities,
  };
  assert.equal(assertValidWorld(world).ok, true);
});

test('gizmo drag solvers support move, rotate, scale, snapping, and minimum scale floor', () => {
  const mv = solveAxisMoveDelta({ startPosition: [1, 2, 3], axis: 'x', dragDistance: 2.3, snapStep: 0.5 });
  assert.deepEqual(mv.position, [3.5, 2, 3]);

  const rt = solveAxisRotateDelta({ startRotation: [0, 0, 0], axis: 'y', dragAngle: 0.8, snapStep: Math.PI / 4 });
  assert.ok(Math.abs(rt.rotation[1] - Math.PI / 4) < 1e-6);

  const sc = solveAxisScaleDelta({ startScale: [1, 1, 1], axis: 'uniform', dragDelta: -5 });
  assert.equal(sc.clamped, true);
  assert.deepEqual(sc.scale, [MIN_SCALE_FLOOR, MIN_SCALE_FLOOR, MIN_SCALE_FLOOR]);
});

test('multi-scene project validates entryScene and safe script paths', () => {
  const proj = createProject({ name: 'Nebula Drift', author: 'Owner', entryScene: 'level1' });
  proj.scenes[0].scripts.push('games/nebula-drift/game-script.js');
  assert.equal(validateProject(proj).ok, true);
  assert.ok(serializeProject(proj).includes('Nebula Drift'));

  proj.scenes[0].scripts.push('../evil.js');
  assert.equal(validateProject(proj).ok, false);
});

test('autosave saves, loads, clears, and handles storage quota errors gracefully', () => {
  const map = new Map();
  const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
  const auto = createAutosave({ storage, key: 'test.auto' });
  assert.equal(auto.hasRecovery(), false);
  assert.equal(auto.save({ format: 'voidwright-world' }), true);
  assert.equal(auto.hasRecovery(), true);
  assert.deepEqual(auto.load(), { format: 'voidwright-world' });
  assert.equal(auto.clear(), true);
  assert.equal(auto.hasRecovery(), false);

  const throwingStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('denied'); } };
  const safeAuto = createAutosave({ storage: throwingStorage });
  assert.equal(safeAuto.save({ a: 1 }), false);
  assert.equal(safeAuto.load(), null);
});
