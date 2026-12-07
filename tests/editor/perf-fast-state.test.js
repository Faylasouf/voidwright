import assert from 'node:assert/strict';
import test from 'node:test';

import {
  classifyWorldDiff,
  cloneLightSpec,
  rehydrateWorldSpec,
  stripHeavyAssets,
} from '../../engine/editor/fast-state.js';
import { createHistoryStack } from '../../engine/editor/history.js';
import {
  analyzeTriangleHotspots,
  createUiPerfTracker,
  HIGH_POLY_MESH_THRESHOLD,
} from '../../engine/editor/perf-profiler.js';

/**
 * Builds a synthetic high-poly Voidwright worldSpec with `triCount` triangles,
 * an embedded base64 texture payload, and an audio clip.
 * @param {number} triCount
 */
function buildSyntheticHeavyWorld(triCount) {
  const vertexCount = triCount + 2;
  const positions = new Array(vertexCount * 3);
  for (let i = 0; i < positions.length; i += 1) {
    positions[i] = (i % 97) * 0.01;
  }
  const indices = new Array(triCount * 3);
  for (let t = 0; t < triCount; t += 1) {
    indices[t * 3] = 0;
    indices[t * 3 + 1] = (t + 1) % vertexCount;
    indices[t * 3 + 2] = (t + 2) % vertexCount;
  }

  return {
    format: 'voidwright-world',
    version: '1.0',
    meta: { name: 'Castle Benchmark', author: 'Tester' },
    sky: { seed: 42, baseColor: '#05020f' },
    stars: { seed: 7, count: 6000, minRadius: 50, maxRadius: 200, palette: ['#ffffff'], size: 1.2 },
    lighting: { ambient: '#222233', rim: '#4466aa' },
    shadows: { enabled: true, resolution: 1024 },
    materials: [
      { id: 'mat_castle', kind: 'lit', color: '#888877', roughness: 0.7 },
      { id: 'mat_platform', kind: 'lit', color: '#555566', roughness: 0.5 },
    ],
    meshes: [
      { id: 'mesh_castle', positions, indices },
    ],
    textures: [
      { id: 'tex_stone', name: 'stone.png', mimeType: 'image/png', dataUri: `data:image/png;base64,${'A'.repeat(250000)}` },
    ],
    audioClips: [
      { id: 'sfx_wind', name: 'wind.wav', dataUri: `data:audio/wav;base64,${'B'.repeat(100000)}` },
    ],
    entities: [
      {
        id: 'castle_1',
        name: 'Mossy Castle',
        prim: 'mesh',
        mesh: 'mesh_castle',
        material: 'mat_castle',
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      {
        id: 'platform_1',
        name: 'Platform',
        prim: 'box',
        material: 'mat_platform',
        position: [0, -2, 0],
        rotation: [0, 0, 0],
        scale: [4, 0.5, 4],
      },
    ],
  };
}

test('stripHeavyAssets, rehydrateWorldSpec, and cloneLightSpec share heavy refs and isolate light fields', () => {
  const world = buildSyntheticHeavyWorld(1000);
  const { lightSpec, assets } = stripHeavyAssets(world);

  assert.equal('meshes' in lightSpec, false);
  assert.equal('textures' in lightSpec, false);
  assert.equal('audioClips' in lightSpec, false);
  assert.equal(assets.meshes, world.meshes);
  assert.equal(assets.textures, world.textures);
  assert.equal(assets.audioClips, world.audioClips);

  const hydrated = rehydrateWorldSpec(lightSpec, assets);
  assert.equal(hydrated.meshes, world.meshes);
  assert.equal(hydrated.textures, world.textures);
  assert.equal(hydrated.audioClips, world.audioClips);
  assert.deepEqual(hydrated, world);

  const cloned = cloneLightSpec(world);
  assert.equal(cloned.meshes, world.meshes);
  assert.equal(cloned.textures, world.textures);
  assert.equal(cloned.audioClips, world.audioClips);
  assert.notEqual(cloned.entities, world.entities);
  assert.notEqual(cloned.entities[0], world.entities[0]);
  assert.notEqual(cloned.materials[0], world.materials[0]);

  cloned.entities[0].position[0] = 42;
  cloned.materials[0].color = '#ff0000';
  cloned.sky.baseColor = '#111111';
  assert.equal(world.entities[0].position[0], 0);
  assert.equal(world.materials[0].color, '#888877');
  assert.equal(world.sky.baseColor, '#05020f');
});

test('classifyWorldDiff distinguishes none, transform, material, and structural diffs', () => {
  const base = buildSyntheticHeavyWorld(500);
  const sameClone = cloneLightSpec(base);

  assert.equal(classifyWorldDiff(base, base), 'none');
  assert.equal(classifyWorldDiff(base, sameClone), 'none');

  // Transform-only change
  const moved = cloneLightSpec(base);
  moved.entities[0].position[1] = 5.5;
  moved.entities[1].rotation[1] = 1.2;
  moved.entities[1].scale = [2, 2, 2];
  assert.equal(classifyWorldDiff(base, moved), 'transform');

  // Material-only change (material property)
  const matChanged = cloneLightSpec(base);
  matChanged.materials[0].color = '#00ffaa';
  assert.equal(classifyWorldDiff(base, matChanged), 'material');

  // Material + transform change => material takes precedence
  const matAndMove = cloneLightSpec(moved);
  matAndMove.entities[1].material = 'mat_castle';
  assert.equal(classifyWorldDiff(base, matAndMove), 'material');

  // Structural changes
  const addedEntity = cloneLightSpec(base);
  addedEntity.entities.push({
    id: 'sphere_1',
    name: 'Orb',
    prim: 'sphere',
    material: 'mat_platform',
    position: [3, 1, 0],
  });
  assert.equal(classifyWorldDiff(base, addedEntity), 'structural');

  const primChanged = cloneLightSpec(base);
  primChanged.entities[1].prim = 'torus';
  assert.equal(classifyWorldDiff(base, primChanged), 'structural');

  const skyChanged = cloneLightSpec(base);
  skyChanged.sky.baseColor = '#000000';
  assert.equal(classifyWorldDiff(base, skyChanged), 'structural');

  const meshListChanged = cloneLightSpec(base);
  meshListChanged.meshes = [...base.meshes, { id: 'extra', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] }];
  assert.equal(classifyWorldDiff(base, meshListChanged), 'structural');
});

test('analyzeTriangleHotspots sorts entities by triangles and flags meshes > 25,000 triangles', () => {
  const world = buildSyntheticHeavyWorld(40000);
  world.entities.push({
    id: 'orb_1',
    name: 'High Sphere',
    prim: 'sphere',
    detail: 3, // 6 * 16 * 16 * 2 = 3072
    material: 'mat_platform',
    position: [5, 0, 0],
  });

  const report = analyzeTriangleHotspots(world);
  assert.equal(report.totalTriangles, 40000 + 12 + 3072);
  assert.equal(report.hotspots.length, 3);
  assert.equal(report.hotspots[0].entityId, 'castle_1');
  assert.equal(report.hotspots[0].triangles, 40000);
  assert.equal(report.hotspots[1].entityId, 'orb_1');
  assert.equal(report.hotspots[1].triangles, 3072);
  assert.equal(report.hotspots[2].entityId, 'platform_1');
  assert.equal(report.hotspots[2].triangles, 12);
  assert.ok(report.hotspots[0].percentOfScene > 90);
  assert.ok(
    report.advice.some((line) => line.includes('mesh_castle') && line.includes(String(HIGH_POLY_MESH_THRESHOLD))),
    'should flag mesh exceeding 25,000 triangles with optimization advice'
  );
});

test('createUiPerfTracker tracks rolling timings across labels', () => {
  const tracker = createUiPerfTracker({ windowSize: 5 });
  for (let i = 0; i < 8; i += 1) {
    tracker.begin('inspector.render');
    // Tiny deterministic busy work
    let acc = 0;
    for (let j = 0; j < 200; j += 1) acc += j;
    assert.ok(acc > 0);
    const ms = tracker.end('inspector.render');
    assert.ok(ms >= 0);
  }
  const metrics = tracker.getMetrics();
  assert.equal(metrics['inspector.render'].count, 8);
  assert.ok(metrics['inspector.render'].avgMs >= 0);
  assert.ok(metrics['inspector.render'].maxMs >= metrics['inspector.render'].minMs);
  assert.equal(tracker.end('never.started'), 0);
});

test('performance benchmark: history push + undo + redo on 100,000-triangle world completes in < 50 ms', () => {
  const heavyWorld = buildSyntheticHeavyWorld(100000);
  const history = createHistoryStack(50);

  const t0 = performance.now();

  assert.equal(history.push(heavyWorld), true);
  // Duplicate push should be skipped quickly
  assert.equal(history.push(cloneLightSpec(heavyWorld)), false);

  // Push 10 transform/material edits
  let current = heavyWorld;
  for (let i = 1; i <= 10; i += 1) {
    current = cloneLightSpec(current);
    current.entities[0].position[0] = i * 0.5;
    current.materials[0].roughness = Math.min(1, 0.5 + i * 0.04);
    assert.equal(history.push(current), true);
  }

  // Undo 5 times and redo 5 times
  let undone = null;
  for (let i = 0; i < 5; i += 1) {
    undone = history.undo();
    assert.ok(undone !== null);
  }
  assert.equal(undone.entities[0].position[0], 2.5);
  // Heavy asset objects are deduplicated and preserved by reference
  assert.equal(undone.meshes[0], heavyWorld.meshes[0]);
  assert.equal(undone.textures[0], heavyWorld.textures[0]);
  assert.equal(undone.audioClips[0], heavyWorld.audioClips[0]);

  let redone = null;
  for (let i = 0; i < 5; i += 1) {
    redone = history.redo();
    assert.ok(redone !== null);
  }
  assert.equal(redone.entities[0].position[0], 5.0);
  assert.equal(redone.meshes[0], heavyWorld.meshes[0]);

  const elapsedMs = performance.now() - t0;

  // Pool should hold only the 3 unique heavy assets (1 mesh, 1 texture, 1 audioClip)
  assert.equal(history.poolSize(), 3);
  assert.ok(elapsedMs < 50, `Expected 100k-triangle history benchmark < 50 ms, got ${elapsedMs.toFixed(2)} ms`);
});
