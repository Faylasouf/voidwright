import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CAMERA_PRESETS,
  computeFocusView,
  createCameraBookmarks,
} from '../../engine/editor/camera-bookmarks.js';
import {
  assignMaterial,
  createMaterial,
  deleteMaterial,
  listMaterials,
  updateMaterial,
} from '../../engine/editor/materials.js';
import {
  createViewportState,
  DEFAULT_SNAP_CONFIG,
} from '../../engine/editor/viewport-state.js';
import {
  updateWorldLighting,
  updateWorldMeta,
  updateWorldSky,
  updateWorldStars,
} from '../../engine/editor/world-settings.js';
import { validateWorld } from '../../engine/world/validate.js';

function makeSampleWorld() {
  return {
    format: 'voidwright-world',
    version: '1.0',
    meta: {
      name: 'Test Nebula',
      author: 'Voidwright',
      description: 'Initial test world.',
      tags: ['test'],
    },
    sky: {
      seed: 1337,
      baseColor: '#05020f',
      nebula: {
        colors: ['#4b1c85', '#8c1f6a'],
        density: 0.78,
        scale: 2.4,
      },
    },
    stars: {
      seed: 42,
      count: 6000,
      minRadius: 500,
      maxRadius: 1400,
      palette: ['#cfd8ff', '#ffffff'],
      size: 2.0,
    },
    materials: [
      { id: 'mat-hull', kind: 'lit', color: '#4fd1ff', roughness: 0.4 },
      { id: 'mat-glow', kind: 'emissive', color: '#ffdd88', roughness: 0.2 },
    ],
    meshes: [],
    entities: [
      { id: 'ent-1', name: 'Ship', prim: 'box', material: 'mat-hull', position: [0, 0, 0], scale: [1, 0.5, 2] },
      { id: 'ent-2', name: 'Pod', prim: 'sphere', material: 'mat-hull', position: [6, 2, -4], scale: 1.5 },
    ],
  };
}

// ---------------------------------------------------------------------------
// 1. Viewport State
// ---------------------------------------------------------------------------

test('viewport-state manages tools, coordinate space, pivot mode, snapping, and subscriptions', () => {
  const vp = createViewportState();
  assert.equal(vp.getTool(), 'select');
  assert.equal(vp.getSpace(), 'world');
  assert.equal(vp.getPivot(), 'center');
  assert.deepEqual(vp.getSnapConfig(), DEFAULT_SNAP_CONFIG);

  const notifications = [];
  const unsub = vp.subscribe((state) => notifications.push(state));

  assert.equal(vp.setTool('move'), true);
  assert.equal(vp.getTool(), 'move');
  assert.equal(vp.setTool('invalid-tool'), false);
  assert.equal(vp.getTool(), 'move');

  assert.equal(vp.toggleSpace(), 'local');
  assert.equal(vp.getSpace(), 'local');
  assert.equal(vp.setSpace('world'), true);
  assert.equal(vp.setSpace('screen'), false);

  assert.equal(vp.togglePivot(), 'pivot');
  assert.equal(vp.getPivot(), 'pivot');
  assert.equal(vp.setPivot('center'), true);
  assert.equal(vp.setPivot('bogus'), false);

  assert.equal(vp.toggleSnap(), true);
  assert.equal(vp.setSnapEnabled(false), false);
  assert.equal(vp.setTranslateStep(1.25), true);
  assert.equal(vp.setTranslateStep(0), false);
  assert.equal(vp.setTranslateStep(-2), false);
  assert.equal(vp.setRotateDeg(45), true);
  assert.equal(vp.setRotateDeg(400), false);
  assert.equal(vp.setScaleStep(0.25), true);
  assert.equal(vp.setScaleStep(Number.NaN), false);

  const snap = vp.getSnapConfig();
  assert.deepEqual(snap, { enabled: false, translateStep: 1.25, rotateDeg: 45, scaleStep: 0.25 });

  // Mutating returned snapshot must not affect internal state
  snap.translateStep = 999;
  assert.equal(vp.getSnapConfig().translateStep, 1.25);

  const countBeforeUnsub = notifications.length;
  assert.ok(countBeforeUnsub >= 8);
  unsub();
  vp.setTool('rotate');
  assert.equal(notifications.length, countBeforeUnsub);
  assert.equal(vp.getState().tool, 'rotate');
});

// ---------------------------------------------------------------------------
// 2. Camera Presets, Focus Framing & Bookmarks
// ---------------------------------------------------------------------------

test('CAMERA_PRESETS exposes all 7 standard views with finite yaw/pitch within orbit bounds', () => {
  const expectedKeys = ['iso', 'front', 'back', 'left', 'right', 'top', 'bottom'];
  assert.deepEqual(Object.keys(CAMERA_PRESETS), expectedKeys);
  for (const key of expectedKeys) {
    const preset = CAMERA_PRESETS[key];
    assert.equal(typeof preset.label, 'string');
    assert.ok(preset.label.length > 0);
    assert.ok(Number.isFinite(preset.yaw));
    assert.ok(Number.isFinite(preset.pitch));
    const phi = Math.PI / 2 - preset.pitch;
    assert.ok(phi >= 0.099 && phi <= 3.051, `preset ${key} phi=${phi} should stay within orbit bounds`);
  }
});

test('computeFocusView frames single, multiple, empty, and extreme-scale entities cleanly', () => {
  const empty = computeFocusView([]);
  assert.deepEqual(empty.target, [0, 0, 0]);
  assert.ok(empty.radius >= 4 && empty.radius <= 240);

  const single = computeFocusView([{ position: [10, -4, 6], scale: 2 }]);
  assert.deepEqual(single.target, [10, -4, 6]);
  assert.ok(single.radius > 4 && single.radius < 240);

  const multi = computeFocusView([
    { position: [-10, 0, 0], scale: [1, 1, 1] },
    { position: [10, 4, 0], scale: [1, 1, 1] },
  ]);
  assert.deepEqual(multi.target, [0, 2, 0]);
  assert.ok(multi.radius > single.radius);

  const tiny = computeFocusView([{ position: [0, 0, 0], scale: 0.01 }], { minRadius: 5 });
  assert.equal(tiny.radius, 5);

  const huge = computeFocusView([{ position: [0, 0, 0], scale: 5000 }], { maxRadius: 120 });
  assert.equal(huge.radius, 120);
});

test('createCameraBookmarks supports save, recall, remove, list, clear, and defensive cloning', () => {
  const bm = createCameraBookmarks(9);
  assert.equal(bm.save(0, { target: [0, 0, 0], radius: 10 }), false);
  assert.equal(bm.save(10, { target: [0, 0, 0], radius: 10 }), false);
  assert.equal(bm.save(1, { target: [Number.NaN, 0, 0] }), false);

  const inputView = { target: [1, 2, 3], yaw: 0.5, pitch: 0.25, radius: 18, label: 'Hero' };
  assert.equal(bm.save(3, inputView), true);
  assert.equal(bm.save(1, { target: [0, 0, 0], yaw: 0, pitch: 0, radius: 12 }), true);

  // External mutation must not alter stored bookmark
  inputView.target[0] = 999;
  const recalled = bm.recall(3);
  assert.deepEqual(recalled.target, [1, 2, 3]);
  assert.equal(recalled.label, 'Hero');

  const listed = bm.list();
  assert.equal(listed.length, 2);
  assert.deepEqual(listed.map((item) => item.slot), [1, 3]);

  assert.equal(bm.remove(1), true);
  assert.equal(bm.remove(1), false);
  assert.equal(bm.recall(1), null);

  bm.clear();
  assert.deepEqual(bm.list(), []);
});

// ---------------------------------------------------------------------------
// 3. Materials Library & CRUD
// ---------------------------------------------------------------------------

test('materials CRUD supports listing with usageCount, auto-ID creation, updates, assignment, and in-use deletion guard', () => {
  const world = makeSampleWorld();

  const initialList = listMaterials(world);
  assert.equal(initialList.length, 2);
  assert.equal(initialList.find((m) => m.id === 'mat-hull').usageCount, 2);
  assert.equal(initialList.find((m) => m.id === 'mat-glow').usageCount, 0);

  // Create with auto-ID
  const c1 = createMaterial(world, { kind: 'lit', color: '#9a63ff', roughness: 0.65 });
  assert.equal(c1.ok, true);
  assert.equal(c1.material.id, 'mat-1');
  assert.equal(world.materials.length, 2); // original not mutated
  assert.equal(validateWorld(c1.worldSpec).ok, true);

  // Reject duplicate ID, bad kind, bad color, bad roughness
  assert.equal(createMaterial(c1.worldSpec, { id: 'mat-1' }).ok, false);
  assert.equal(createMaterial(c1.worldSpec, { kind: 'pbr' }).ok, false);
  assert.equal(createMaterial(c1.worldSpec, { color: 'purple' }).ok, false);
  assert.equal(createMaterial(c1.worldSpec, { roughness: 1.5 }).ok, false);

  // Update material
  const u1 = updateMaterial(c1.worldSpec, 'mat-1', { kind: 'emissive', color: '#00ffcc', roughness: 0.1 });
  assert.equal(u1.ok, true);
  assert.equal(u1.material.kind, 'emissive');
  assert.equal(u1.material.color, '#00ffcc');
  assert.equal(validateWorld(u1.worldSpec).ok, true);
  assert.equal(updateMaterial(u1.worldSpec, 'missing-mat', { color: '#ffffff' }).ok, false);

  // In-use deletion guard blocks mat-hull
  const delBlocked = deleteMaterial(u1.worldSpec, 'mat-hull');
  assert.equal(delBlocked.ok, false);
  assert.match(delBlocked.error, /referenced by 2 entities/);

  // Unused material can be deleted cleanly
  const delUnused = deleteMaterial(u1.worldSpec, 'mat-glow');
  assert.equal(delUnused.ok, true);
  assert.equal(delUnused.worldSpec.materials.some((m) => m.id === 'mat-glow'), false);
  assert.equal(validateWorld(delUnused.worldSpec).ok, true);

  // Assign material with syncColor
  const assigned = assignMaterial(delUnused.worldSpec, ['ent-1', 'ent-2'], 'mat-1', { syncColor: true });
  assert.equal(assigned.ok, true);
  assert.equal(assigned.updatedCount, 2);
  assert.equal(assigned.worldSpec.entities[0].material, 'mat-1');
  assert.equal(assigned.worldSpec.entities[0].color, '#00ffcc');
  assert.equal(validateWorld(assigned.worldSpec).ok, true);

  // Now mat-hull has 0 references and can be deleted
  const delNowFree = deleteMaterial(assigned.worldSpec, 'mat-hull');
  assert.equal(delNowFree.ok, true);
  assert.equal(validateWorld(delNowFree.worldSpec).ok, true);
});

// ---------------------------------------------------------------------------
// 4. World Settings Pure Mutators
// ---------------------------------------------------------------------------

test('updateWorldMeta trims fields, caps description at 128 chars, and validates via validateWorld', () => {
  const world = makeSampleWorld();
  const longDesc = `   ${'a'.repeat(160)}   `;
  const res = updateWorldMeta(world, {
    name: '  Deep Rift  ',
    author: '  Commander  ',
    description: longDesc,
  });
  assert.equal(res.ok, true);
  assert.deepEqual(res.errors, []);
  assert.equal(res.worldSpec.meta.name, 'Deep Rift');
  assert.equal(res.worldSpec.meta.author, 'Commander');
  assert.equal(res.worldSpec.meta.description.length, 128);
  assert.deepEqual(res.worldSpec.meta.tags, ['test']); // preserved
  assert.equal(world.meta.name, 'Test Nebula'); // original untouched

  const bad = updateWorldMeta(world, { name: 42 });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length > 0);
});

test('updateWorldSky validates hex colors and numeric nebula fields', () => {
  const world = makeSampleWorld();
  const okRes = updateWorldSky(world, {
    seed: 9001,
    baseColor: '#0a0b1e',
    nebula: { colors: ['#112233', '#445566'], density: 0.9, scale: 3.1 },
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.worldSpec.sky.seed, 9001);
  assert.equal(okRes.worldSpec.sky.baseColor, '#0a0b1e');
  assert.deepEqual(okRes.worldSpec.sky.nebula.colors, ['#112233', '#445566']);

  const badHex = updateWorldSky(world, { baseColor: '#zzz' });
  assert.equal(badHex.ok, false);
  assert.equal(badHex.worldSpec, world);

  const badNum = updateWorldSky(world, { nebula: { density: Number.NaN, scale: -1 } });
  assert.equal(badNum.ok, false);
  assert.ok(badNum.errors.length >= 2);
});

test('updateWorldStars clamps count to 0..20000 and validates seed & baseSize', () => {
  const world = makeSampleWorld();

  const over = updateWorldStars(world, { count: 99999, seed: 777, baseSize: 2.5 });
  assert.equal(over.ok, true);
  assert.equal(over.worldSpec.stars.count, 20000);
  assert.equal(over.worldSpec.stars.seed, 777);
  assert.equal(over.worldSpec.stars.size, 2.5);
  assert.equal(over.worldSpec.stars.baseSize, 2.5);

  const under = updateWorldStars(world, { count: -50 });
  assert.equal(under.ok, true);
  assert.equal(under.worldSpec.stars.count, 0);

  const badSize = updateWorldStars(world, { baseSize: 0 });
  assert.equal(badSize.ok, false);
  assert.ok(badSize.errors.length > 0);

  const badRange = updateWorldStars(world, { minRadius: 1500, maxRadius: 1000 });
  assert.equal(badRange.ok, false);
  assert.ok(badRange.errors.some((e) => e.includes('minRadius')));
});

test('updateWorldLighting validates ambient and rim hex colors', () => {
  const world = makeSampleWorld();

  const okRes = updateWorldLighting(world, {
    ambientColor: '#1a2038',
    rimColor: '#7c4dff',
    ambientIntensity: 0.4,
    rimIntensity: 0.85,
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.worldSpec.lighting.ambientColor, '#1a2038');
  assert.equal(okRes.worldSpec.lighting.rimColor, '#7c4dff');
  assert.equal(validateWorld(okRes.worldSpec).ok, true);

  const badRes = updateWorldLighting(world, { ambientColor: 'blue', rimColor: '#123' });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.errors.length, 2);
  assert.equal(badRes.worldSpec, world);
});
