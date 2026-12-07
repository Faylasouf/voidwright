import assert from 'node:assert/strict';
import test from 'node:test';

import { buildAssetCatalog, filterAssets } from '../../engine/editor/asset-browser.js';
import { createConsoleStore } from '../../engine/editor/console.js';
import { createLayoutStore, DEFAULT_LAYOUT, LAYOUT_BOUNDS } from '../../engine/editor/layout.js';
import { PREFAB_CATALOG } from '../../engine/editor/prefabs.js';
import { auditWorld } from '../../engine/editor/scene-audit.js';
import { LIMITS } from '../../engine/world/validate.js';

function makeBaseWorld(overrides = {}) {
  return {
    format: 'voidwright-world',
    version: '1.0',
    sky: { seed: 42, baseColor: '#070414' },
    stars: { seed: 7, count: 100, minRadius: 20, maxRadius: 80, palette: ['#ffffff'], size: 1.2 },
    materials: [
      { id: 'mat_hull', kind: 'lit', color: '#4fd1ff', roughness: 0.5 },
    ],
    meshes: [
      {
        id: 'mesh_tri',
        positions: [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0],
        indices: [0, 1, 2, 1, 3, 2],
      },
    ],
    entities: [
      {
        id: 'ent_box',
        name: 'Starter Box',
        prim: 'box',
        material: 'mat_hull',
        position: [0, 0, 0],
      },
    ],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// 1. Console Store
// ---------------------------------------------------------------------------

test('console store enforces ring buffer cap, monotonic IDs, counts, and subscriptions', () => {
  const store = createConsoleStore({ maxEntries: 3 });
  const events = [];
  const unsub = store.subscribe((snapshot) => events.push(snapshot.length));

  const e1 = store.info('world', 'Loaded scene', { name: 'home-nebula' });
  const e2 = store.warn('audit', 'High star count', { stars: 15000 });
  const e3 = store.error('compiler', 'Invalid material reference', { id: 'mat_missing' });
  const e4 = store.info('editor', 'Saved project');

  assert.equal(e1.id, 1);
  assert.equal(e4.id, 4);

  // Ring buffer drops oldest entry (e1)
  const all = store.query();
  assert.equal(all.length, 3);
  assert.deepEqual(all.map((e) => e.id), [2, 3, 4]);
  assert.deepEqual(store.getCounts(), { total: 3, info: 1, warn: 1, error: 1 });
  assert.deepEqual(events, [1, 2, 3, 3]);

  store.clear();
  assert.deepEqual(store.getCounts(), { total: 0, info: 0, warn: 0, error: 0 });
  assert.equal(events.at(-1), 0);

  unsub();
  store.info('editor', 'After unsubscribe');
  assert.equal(events.length, 5); // no new notification after unsub
});

test('console store filters by level, category, and free-text search including details', () => {
  const store = createConsoleStore();
  store.info('scene', 'Spawned entity', { entityId: 'ship_01' });
  store.warn('scene', 'Unused material found', { materialId: 'mat_unused' });
  store.error('gltf', 'Unsupported buffer view', { mesh: 'asteroid_hq' });

  assert.equal(store.query({ level: 'warn' }).length, 1);
  assert.equal(store.query({ category: 'scene' }).length, 2);
  assert.equal(store.query({ category: 'SCENE', level: 'info' }).length, 1);
  assert.equal(store.query({ search: 'ship_01' }).length, 1);
  assert.equal(store.query({ search: 'ASTEROID_HQ' }).length, 1);
  assert.equal(store.query({ search: 'nonexistent' }).length, 0);

  assert.throws(() => store.log('fatal', 'core', 'bad level'), RangeError);
});

// ---------------------------------------------------------------------------
// 2. Scene Audit
// ---------------------------------------------------------------------------

test('auditWorld reports healthy world with accurate primitive + custom mesh triangles', () => {
  const world = makeBaseWorld({
    entities: [
      { id: 'e_box', name: 'Box', prim: 'box', material: 'mat_hull', position: [0, 0, 0] }, // 12 tris
      { id: 'e_torus', name: 'Ring', prim: 'torus', material: 'mat_hull', position: [2, 0, 0] }, // 288 tris
      { id: 'e_mesh', name: 'Quad', prim: 'mesh', mesh: 'mesh_tri', material: 'mat_hull', position: [4, 0, 0] }, // 2 tris
    ],
  });

  const report = auditWorld(world);
  assert.equal(report.ok, true);
  assert.equal(report.overallStatus, 'ok');
  assert.deepEqual(report.validationErrors, []);
  assert.equal(report.metrics.entities.count, 3);
  assert.equal(report.metrics.entities.max, LIMITS.maxEntities);
  assert.equal(report.metrics.entities.status, 'ok');
  assert.equal(report.metrics.triangles.count, 12 + 288 + 2);
  assert.equal(report.metrics.triangles.max, LIMITS.maxTotalTriangles);
  assert.equal(report.metrics.materials, 1);
  assert.deepEqual(report.metrics.unusedMaterials, []);
  assert.deepEqual(report.metrics.unnamedEntities, []);
  assert.equal(report.issues.length, 0);
});

test('auditWorld classifies warn (70-90%) and critical (>90%) budget thresholds', () => {
  // 6 lights out of 8 = 75% -> warn; 16000 stars out of 20000 = 80% -> warn
  const warnEntities = Array.from({ length: 6 }, (_, i) => ({
    id: `l_${i}`,
    name: `Light ${i}`,
    prim: 'box',
    material: 'mat_hull',
    position: [i, 0, 0],
    light: { color: '#ffd08a', intensity: 1.0 },
  }));

  const warnReport = auditWorld(makeBaseWorld({
    stars: { seed: 1, count: 16000, minRadius: 20, maxRadius: 80, palette: ['#ffffff'], size: 1 },
    entities: warnEntities,
  }));
  assert.equal(warnReport.ok, true);
  assert.equal(warnReport.overallStatus, 'warn');
  assert.equal(warnReport.metrics.lights.status, 'warn');
  assert.equal(warnReport.metrics.stars.status, 'warn');

  // 8 lights out of 8 = 100% -> critical (> 90%)
  const critEntities = Array.from({ length: 8 }, (_, i) => ({
    id: `l_${i}`,
    name: `Light ${i}`,
    prim: 'box',
    material: 'mat_hull',
    position: [i, 0, 0],
    light: { color: '#ffd08a', intensity: 1.0 },
  }));
  const critReport = auditWorld(makeBaseWorld({ entities: critEntities }));
  assert.equal(critReport.ok, true); // still <= 8 hard limit
  assert.equal(critReport.overallStatus, 'critical');
  assert.equal(critReport.metrics.lights.status, 'critical');
  assert.ok(critReport.issues.some((iss) => iss.code === 'budget-lights' && iss.severity === 'critical'));
});

test('auditWorld detects unused materials, unnamed entities, deep hierarchy, and validation errors', () => {
  const chain = [];
  for (let i = 0; i <= 12; i += 1) {
    chain.push({
      id: `node_${i}`,
      name: i === 0 ? '' : `Node ${i}`, // node_0 is unnamed
      prim: 'box',
      material: 'mat_used',
      position: [0, i, 0],
      ...(i > 0 ? { parent: `node_${i - 1}` } : {}),
    });
  }

  const world = makeBaseWorld({
    materials: [
      { id: 'mat_used', kind: 'lit', color: '#4fd1ff', roughness: 0.6 },
      { id: 'mat_orphan', kind: 'emissive', color: '#ff55aa', roughness: 0.2 },
    ],
    entities: chain,
  });

  const report = auditWorld(world);
  assert.equal(report.ok, true);
  assert.equal(report.metrics.maxHierarchyDepth.count, 12); // 12/16 = 75% -> warn
  assert.equal(report.metrics.maxHierarchyDepth.status, 'warn');
  assert.deepEqual(report.metrics.unusedMaterials, ['mat_orphan']);
  assert.deepEqual(report.metrics.unnamedEntities, ['node_0']);
  assert.ok(report.issues.some((iss) => iss.code === 'unused-material' && iss.targetId === 'mat_orphan'));
  assert.ok(report.issues.some((iss) => iss.code === 'unnamed-entity' && iss.targetId === 'node_0'));

  // Invalid world surfaces validationErrors and critical status
  const badReport = auditWorld({ format: 'wrong', version: '9.0' });
  assert.equal(badReport.ok, false);
  assert.equal(badReport.overallStatus, 'critical');
  assert.ok(badReport.validationErrors.length > 0);
});

// ---------------------------------------------------------------------------
// 3. Layout Store
// ---------------------------------------------------------------------------

test('layout store provides defaults, clamps panel sizes, persists, and resets', () => {
  const kv = new Map();
  const mockStorage = {
    getItem: (k) => kv.get(k) ?? null,
    setItem: (k, v) => kv.set(k, v),
  };

  const store = createLayoutStore({ storage: mockStorage, key: 'vw.test.layout' });
  assert.deepEqual(store.getState(), DEFAULT_LAYOUT);

  const snapshots = [];
  const unsub = store.subscribe((s) => snapshots.push(s));

  store.setLeftWidth(50); // clamps to min
  assert.equal(store.getState().leftWidth, LAYOUT_BOUNDS.leftWidth.min);

  store.setRightWidth(9999); // clamps to max
  assert.equal(store.getState().rightWidth, LAYOUT_BOUNDS.rightWidth.max);

  store.setBottomHeight(240.6); // rounds
  assert.equal(store.getState().bottomHeight, 241);

  store.toggleBottomCollapsed();
  assert.equal(store.getState().bottomCollapsed, true);

  store.setActiveBottomTab('audit');
  store.setActiveInspectorTab('material');
  assert.equal(store.getState().activeBottomTab, 'audit');
  assert.equal(store.getState().activeInspectorTab, 'material');
  assert.equal(snapshots.length, 6);

  // Reload from same storage verifies persistence
  const reloaded = createLayoutStore({ storage: mockStorage, key: 'vw.test.layout' });
  assert.deepEqual(reloaded.getState(), store.getState());

  // Reset restores defaults and persists
  store.reset();
  assert.deepEqual(store.getState(), DEFAULT_LAYOUT);
  unsub();
});

test('layout store degrades silently on quota/security storage errors and sanitizes corrupted data', () => {
  const throwingStorage = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };

  const store = createLayoutStore({ storage: throwingStorage });
  assert.deepEqual(store.getState(), DEFAULT_LAYOUT);
  store.setLeftWidth(320);
  assert.equal(store.getState().leftWidth, 320);

  // Corrupted / out-of-range stored JSON is sanitized on load
  const corruptStorage = {
    getItem: () => JSON.stringify({ leftWidth: -500, rightWidth: 'bad', bottomHeight: 9000, bottomCollapsed: 'yes' }),
    setItem: () => {},
  };
  const sanitized = createLayoutStore({ storage: corruptStorage });
  assert.equal(sanitized.getState().leftWidth, LAYOUT_BOUNDS.leftWidth.min);
  assert.equal(sanitized.getState().rightWidth, DEFAULT_LAYOUT.rightWidth);
  assert.equal(sanitized.getState().bottomHeight, LAYOUT_BOUNDS.bottomHeight.max);
  assert.equal(sanitized.getState().bottomCollapsed, DEFAULT_LAYOUT.bottomCollapsed);
});

// ---------------------------------------------------------------------------
// 4. Asset Browser
// ---------------------------------------------------------------------------

test('buildAssetCatalog aggregates primitives, prefabs, materials, meshes, and world presets', () => {
  const world = makeBaseWorld({
    materials: [
      { id: 'mat_hull', kind: 'lit', color: '#4fd1ff', roughness: 0.5 },
      { id: 'mat_glow', kind: 'emissive', color: '#5efce8', roughness: 0.2 },
    ],
  });

  const catalog = buildAssetCatalog(world);

  // Verify every item has required shape
  for (const item of catalog) {
    assert.equal(typeof item.id, 'string');
    assert.equal(typeof item.name, 'string');
    assert.equal(typeof item.category, 'string');
    assert.equal(typeof item.subtitle, 'string');
    assert.equal(typeof item.badge, 'string');
    assert.equal(typeof item.payload, 'object');
    assert.notEqual(item.payload, null);
  }

  const primitives = filterAssets(catalog, { category: 'primitive' });
  assert.deepEqual(primitives.map((p) => p.payload.prim), ['sphere', 'box', 'torus', 'light']);

  const prefabs = filterAssets(catalog, { category: 'prefab' });
  assert.equal(prefabs.length, Object.keys(PREFAB_CATALOG).length);

  const materials = filterAssets(catalog, { category: 'material' });
  assert.equal(materials.length, 2);

  const meshes = filterAssets(catalog, { category: 'mesh' });
  assert.equal(meshes.length, 1);
  assert.equal(meshes[0].payload.vertices, 4);
  assert.equal(meshes[0].payload.triangles, 2);
  assert.ok(meshes[0].subtitle.includes('2 tris'));
  assert.ok(meshes[0].subtitle.includes('4 verts'));

  const presets = filterAssets(catalog, { category: 'preset' });
  assert.deepEqual(
    presets.map((p) => p.payload.presetKey),
    ['home-nebula', 'golden-horizon', 'abyssal-depths', 'nebula-drift'],
  );
});

test('filterAssets supports category, search, combined filters, and null worldSpec', () => {
  const catalog = buildAssetCatalog(null);
  assert.equal(filterAssets(catalog, { category: 'material' }).length, 0);
  assert.equal(filterAssets(catalog, { category: 'mesh' }).length, 0);

  const nebulaHits = filterAssets(catalog, { search: 'nebula' });
  assert.equal(nebulaHits.length, 2); // home-nebula & nebula-drift

  const crystalHits = filterAssets(catalog, { category: 'prefab', search: 'crystal' });
  assert.equal(crystalHits.length, 1);
  assert.equal(crystalHits[0].payload.prefabKey, 'energy-crystal');

  assert.deepEqual(filterAssets(null, { search: 'box' }), []);
});
