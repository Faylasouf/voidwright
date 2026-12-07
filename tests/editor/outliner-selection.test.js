import assert from 'node:assert/strict';
import test from 'node:test';

import {
  alignEntities,
  deleteEntities,
  distributeEntities,
  duplicateEntities,
  resetEntityTransforms,
  snapEntitiesToGrid,
} from '../../engine/editor/batch-ops.js';
import { createClipboard } from '../../engine/editor/clipboard.js';
import { buildOutlinerTree, canReparent, reparentEntity } from '../../engine/editor/outliner.js';
import { createSelectionState } from '../../engine/editor/selection.js';
import { LIMITS, validateWorld } from '../../engine/world/validate.js';

function makeWorld(entities = [], materials = [], meshes = []) {
  const defaultMaterials = materials.length > 0
    ? materials
    : [
      { id: 'mat_lit', kind: 'lit', color: '#4fd1ff', roughness: 0.6 },
      { id: 'mat_glow', kind: 'emissive', color: '#ffd08a', roughness: 0.2 },
    ];
  return {
    format: 'voidwright-world',
    version: '1.0',
    sky: { seed: 1, baseColor: '#05020f' },
    stars: { seed: 1, count: 10, minRadius: 10, maxRadius: 20, palette: ['#ffffff'], size: 1 },
    materials: defaultMaterials,
    meshes,
    entities,
  };
}

function makeSampleWorld() {
  return makeWorld([
    {
      id: 'ship',
      name: 'Player Ship',
      prim: 'box',
      material: 'mat_lit',
      position: [0, 0, 0],
      rotation: [0, 0.5, 0],
      scale: [2, 1, 3],
    },
    {
      id: 'turret',
      name: 'Top Turret',
      prim: 'sphere',
      material: 'mat_lit',
      parent: 'ship',
      position: [0, 2, 0],
      behaviours: [{ type: 'spin', axis: [0, 1, 0], speed: 1.2 }],
    },
    {
      id: 'beacon',
      name: 'Nav Beacon',
      prim: 'sphere',
      material: 'mat_glow',
      parent: 'turret',
      position: [0, 1, 0],
      light: { color: '#ffd08a', intensity: 1.5 },
    },
    {
      id: 'ring',
      name: 'Jump Gate',
      prim: 'torus',
      material: 'mat_glow',
      position: [10, 4, -6],
    },
  ]);
}

test('selection: select, toggle, selectAll, clear, and subscribe lifecycle', () => {
  const sel = createSelectionState();
  const events = [];
  const unsub = sel.subscribe((snap) => events.push(snap));

  assert.equal(sel.count(), 0);
  assert.equal(sel.getPrimary(), null);
  assert.deepEqual(sel.getSelectedIds(), []);

  sel.select('a');
  assert.equal(sel.count(), 1);
  assert.equal(sel.getPrimary(), 'a');
  assert.equal(sel.has('a'), true);

  sel.toggle('b');
  assert.deepEqual(sel.getSelectedIds(), ['a', 'b']);
  assert.equal(sel.getPrimary(), 'b');

  sel.toggle('b');
  assert.deepEqual(sel.getSelectedIds(), ['a']);
  assert.equal(sel.getPrimary(), 'a');

  sel.selectAll(['a', 'b', 'c', 'b']);
  assert.deepEqual(sel.getSelectedIds(), ['a', 'b', 'c']);
  assert.equal(sel.count(), 3);

  sel.clear();
  assert.equal(sel.count(), 0);
  assert.equal(sel.getPrimary(), null);
  assert.equal(events.length, 5);

  unsub();
  sel.select('z');
  assert.equal(events.length, 5);
});

test('selection: selectRange handles forward, reverse, and anchorless ranges', () => {
  const ordered = ['e0', 'e1', 'e2', 'e3', 'e4'];
  const sel = createSelectionState();

  sel.select('e1');
  sel.selectRange(ordered, 'e3');
  assert.deepEqual(sel.getSelectedIds(), ['e1', 'e2', 'e3']);
  assert.equal(sel.getPrimary(), 'e3');

  // Reverse range from same anchor (e1) to e0
  sel.selectRange(ordered, 'e0');
  assert.deepEqual(sel.getSelectedIds(), ['e0', 'e1']);
  assert.equal(sel.getPrimary(), 'e0');

  // Clear and selectRange with no prior anchor selects single item
  sel.clear();
  sel.selectRange(ordered, 'e2');
  assert.deepEqual(sel.getSelectedIds(), ['e2']);
  assert.equal(sel.getPrimary(), 'e2');
});

test('selection: computeCentroid averages selected entity positions or returns null', () => {
  const sel = createSelectionState();
  const entities = [
    { id: 'a', position: [0, 2, 4] },
    { id: 'b', position: [6, 8, 10] },
    { id: 'c', position: [100, 100, 100] },
  ];

  assert.equal(sel.computeCentroid(entities), null);

  sel.select('a');
  sel.toggle('b');
  assert.deepEqual(sel.computeCentroid(entities), [3, 5, 7]);

  sel.select('missing');
  assert.equal(sel.computeCentroid(entities), null);
});

test('outliner: buildOutlinerTree computes depth, flags, collapsed state, and byId map', () => {
  const world = makeSampleWorld();
  const full = buildOutlinerTree(world);

  assert.deepEqual(
    full.rows.map((r) => [r.id, r.depth, r.hasChildren, r.hasLight, r.hasBehaviour]),
    [
      ['ship', 0, true, false, false],
      ['turret', 1, true, false, true],
      ['beacon', 2, false, true, false],
      ['ring', 0, false, false, false],
    ],
  );
  assert.equal(full.byId.get('beacon').parent, 'turret');
  assert.equal(full.byId.get('ship').name, 'Player Ship');

  const collapsed = buildOutlinerTree(world, { collapsedIds: new Set(['ship']) });
  assert.deepEqual(collapsed.rows.map((r) => r.id), ['ship', 'ring']);
  assert.equal(collapsed.byId.get('ship').collapsed, true);
  assert.equal(collapsed.byId.has('beacon'), true);
});

test('outliner: search and primFilter retain ancestor context and mark matched rows', () => {
  const world = makeSampleWorld();

  const bySearch = buildOutlinerTree(world, { search: 'beacon' });
  assert.deepEqual(
    bySearch.rows.map((r) => [r.id, r.matched]),
    [
      ['ship', false],
      ['turret', false],
      ['beacon', true],
    ],
  );

  const byPrim = buildOutlinerTree(world, { primFilter: 'torus' });
  assert.deepEqual(byPrim.rows.map((r) => [r.id, r.matched]), [['ring', true]]);
});

test('outliner: canReparent and reparentEntity enforce self-parent, cycles, and max depth 16', () => {
  const world = makeSampleWorld();

  // Self-parent rejected
  assert.equal(canReparent(world, 'ship', 'ship'), false);
  assert.equal(reparentEntity(world, 'ship', 'ship').ok, false);

  // Cycle rejected (ship -> beacon would cycle through turret)
  assert.equal(canReparent(world, 'ship', 'beacon'), false);
  const cycRes = reparentEntity(world, 'ship', 'beacon');
  assert.equal(cycRes.ok, false);

  // Valid reparent: ring under turret
  assert.equal(canReparent(world, 'ring', 'turret'), true);
  const okRes = reparentEntity(world, 'ring', 'turret');
  assert.equal(okRes.ok, true);
  assert.equal(okRes.worldSpec.entities.find((e) => e.id === 'ring').parent, 'turret');
  assert.equal(world.entities.find((e) => e.id === 'ring').parent, undefined); // original untouched
  assert.equal(validateWorld(okRes.worldSpec).ok, true);

  // Detach to root
  const detachRes = reparentEntity(okRes.worldSpec, 'ring', null);
  assert.equal(detachRes.ok, true);
  assert.equal('parent' in detachRes.worldSpec.entities.find((e) => e.id === 'ring'), false);

  // Max parent chain depth = 16
  const chainEntities = [];
  for (let i = 0; i <= LIMITS.maxParentDepth; i += 1) {
    chainEntities.push({
      id: `n${i}`,
      name: `Node ${i}`,
      prim: 'box',
      material: 'mat_lit',
      position: [i, 0, 0],
      ...(i > 0 ? { parent: `n${i - 1}` } : {}),
    });
  }
  chainEntities.push({
    id: 'extra_leaf',
    name: 'Extra Leaf',
    prim: 'box',
    material: 'mat_lit',
    position: [20, 0, 0],
  });
  chainEntities.push({
    id: 'sub_root',
    name: 'Sub Root',
    prim: 'box',
    material: 'mat_lit',
    position: [21, 0, 0],
  });
  chainEntities.push({
    id: 'sub_child',
    name: 'Sub Child',
    prim: 'box',
    material: 'mat_lit',
    parent: 'sub_root',
    position: [0, 1, 0],
  });

  const deepWorld = makeWorld(chainEntities);
  assert.equal(validateWorld(deepWorld).ok, true);

  // n15 is at depth 15 -> parenting extra_leaf under n15 puts extra_leaf at depth 16 (ALLOWED)
  assert.equal(canReparent(deepWorld, 'extra_leaf', 'n15'), true);
  const depth16Res = reparentEntity(deepWorld, 'extra_leaf', 'n15');
  assert.equal(depth16Res.ok, true);
  assert.equal(validateWorld(depth16Res.worldSpec).ok, true);

  // n16 is at depth 16 -> parenting extra_leaf under n16 would put it at depth 17 (REJECTED)
  assert.equal(canReparent(deepWorld, 'extra_leaf', 'n16'), false);
  assert.equal(reparentEntity(deepWorld, 'extra_leaf', 'n16').ok, false);

  // sub_root has a child (subtree height = 1) -> parenting sub_root under n15 puts sub_child at depth 17 (REJECTED)
  assert.equal(canReparent(deepWorld, 'sub_root', 'n15'), false);
  // Parenting sub_root under n14 puts sub_child at depth 16 (ALLOWED)
  assert.equal(canReparent(deepWorld, 'sub_root', 'n14'), true);
});

test('batch-ops: duplicateEntities creates unique IDs, preserves properties, and remaps internal parents', () => {
  const world = makeSampleWorld();
  const res1 = duplicateEntities(world, ['ship', 'turret'], [3, 0, -1]);

  assert.equal(res1.selectedIds.length, 2);
  assert.equal(res1.worldSpec.entities.length, world.entities.length + 2);
  assert.equal(validateWorld(res1.worldSpec).ok, true);

  const dupShip = res1.worldSpec.entities.find((e) => e.id === res1.selectedIds[0]);
  const dupTurret = res1.worldSpec.entities.find((e) => e.id === res1.selectedIds[1]);
  assert.deepEqual(dupShip.position, [3, 0, -1]);
  assert.equal(dupShip.material, 'mat_lit');
  assert.equal(dupTurret.parent, dupShip.id);
  assert.deepEqual(dupTurret.position, [0, 2, 0]); // local offset preserved, not double-offset
  assert.deepEqual(dupTurret.behaviours, [{ type: 'spin', axis: [0, 1, 0], speed: 1.2 }]);

  // Duplicate again to verify unique counter IDs
  const res2 = duplicateEntities(res1.worldSpec, ['ship'], [1, 0, 0]);
  assert.notEqual(res2.selectedIds[0], res1.selectedIds[0]);
  assert.equal(validateWorld(res2.worldSpec).ok, true);
});

test('batch-ops: deleteEntities cascades to all descendants without mutating source world', () => {
  const world = makeSampleWorld();
  const res = deleteEntities(world, ['ship']);

  assert.deepEqual(res.selectedIds, []);
  assert.deepEqual(res.worldSpec.entities.map((e) => e.id), ['ring']);
  assert.equal(world.entities.length, 4); // original unchanged
  assert.equal(validateWorld(res.worldSpec).ok, true);
});

test('batch-ops: alignEntities, distributeEntities, snapEntitiesToGrid, and resetEntityTransforms', () => {
  const world = makeWorld([
    { id: 'a', name: 'A', prim: 'box', material: 'mat_lit', position: [1.2, 5, -2.7], rotation: [0, 1, 0], scale: 3 },
    { id: 'b', name: 'B', prim: 'box', material: 'mat_lit', position: [9.8, 1, 4.4], rotation: [1, 0, 0], scale: [2, 2, 2] },
    { id: 'c', name: 'C', prim: 'box', material: 'mat_lit', position: [3.0, 9, 0.1] },
    { id: 'd', name: 'D', prim: 'box', material: 'mat_lit', position: [13.0, 3, 1.0] },
  ]);

  // Align min / center / max
  const minAligned = alignEntities(world, ['a', 'b', 'c'], 'y', 'min');
  assert.deepEqual(minAligned.worldSpec.entities.slice(0, 3).map((e) => e.position[1]), [1, 1, 1]);

  const centerAligned = alignEntities(world, ['a', 'b', 'c'], 'y', 'center');
  assert.deepEqual(centerAligned.worldSpec.entities.slice(0, 3).map((e) => e.position[1]), [5, 5, 5]);

  const maxAligned = alignEntities(world, ['a', 'b', 'c'], 'y', 'max');
  assert.deepEqual(maxAligned.worldSpec.entities.slice(0, 3).map((e) => e.position[1]), [9, 9, 9]);

  // Distribute 4 entities along x: min=1.2, max=13.0 -> step = 11.8 / 3
  const dist = distributeEntities(world, ['a', 'b', 'c', 'd'], 'x');
  const xs = dist.worldSpec.entities.map((e) => e.position[0]).sort((u, v) => u - v);
  assert.ok(Math.abs(xs[0] - 1.2) < 1e-9);
  assert.ok(Math.abs(xs[1] - (1.2 + 11.8 / 3)) < 1e-9);
  assert.ok(Math.abs(xs[2] - (1.2 + (2 * 11.8) / 3)) < 1e-9);
  assert.ok(Math.abs(xs[3] - 13.0) < 1e-9);

  // Snap to grid step=0.5
  const snapped = snapEntitiesToGrid(world, ['a', 'b'], 0.5);
  assert.deepEqual(snapped.worldSpec.entities[0].position, [1, 5, -2.5]);
  assert.deepEqual(snapped.worldSpec.entities[1].position, [10, 1, 4.5]);

  // Reset transforms
  const reset = resetEntityTransforms(world, ['a', 'b']);
  assert.deepEqual(reset.worldSpec.entities[0].position, [0, 0, 0]);
  assert.deepEqual(reset.worldSpec.entities[0].rotation, [0, 0, 0, 1]);
  assert.equal(reset.worldSpec.entities[0].scale, 1);
  assert.deepEqual(reset.worldSpec.entities[1].position, [0, 0, 0]);
  assert.equal(validateWorld(reset.worldSpec).ok, true);
});

test('clipboard: copy and paste within same world and across worlds with missing materials', () => {
  const clip = createClipboard();
  assert.equal(clip.hasData(), false);

  const sourceWorld = makeSampleWorld();
  assert.equal(clip.copy(sourceWorld, ['turret', 'beacon']), 2);
  assert.equal(clip.hasData(), true);

  // Paste into same world -> unique IDs, keeps valid parent link to ship, validates cleanly
  const samePaste = clip.paste(sourceWorld, [2, 0, 0]);
  assert.equal(samePaste.pastedIds.length, 2);
  assert.notEqual(samePaste.pastedIds[0], 'turret');
  assert.notEqual(samePaste.pastedIds[1], 'beacon');
  const pastedTurret = samePaste.worldSpec.entities.find((e) => e.id === samePaste.pastedIds[0]);
  const pastedBeacon = samePaste.worldSpec.entities.find((e) => e.id === samePaste.pastedIds[1]);
  assert.equal(pastedBeacon.parent, pastedTurret.id);
  assert.deepEqual(pastedTurret.position, [2, 2, 0]);
  assert.equal(validateWorld(samePaste.worldSpec).ok, true);

  // Paste into a different world that lacks mat_lit and mat_glow and lacks 'ship'
  const otherWorld = makeWorld([], [{ id: 'mat_other', kind: 'lit', color: '#112233' }]);
  const crossPaste = clip.paste(otherWorld, [5, 0, 0]);
  assert.equal(crossPaste.pastedIds.length, 2);
  assert.equal(crossPaste.worldSpec.materials.some((m) => m.id === 'mat_lit'), true);
  assert.equal(crossPaste.worldSpec.materials.some((m) => m.id === 'mat_glow'), true);
  const crossTurret = crossPaste.worldSpec.entities.find((e) => e.id === crossPaste.pastedIds[0]);
  assert.equal('parent' in crossTurret, false); // dangling parent dropped
  assert.deepEqual(crossTurret.position, [5, 2, 0]);
  assert.equal(validateWorld(crossPaste.worldSpec).ok, true);
});
