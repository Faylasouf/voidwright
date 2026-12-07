import assert from 'node:assert/strict';
import test from 'node:test';

import { validateWorld } from '../../engine/world/validate.js';
import { createUserPrefabLibrary } from '../../engine/editor/user-prefabs.js';
import {
  setColliderComponent,
  setAudioEmitterComponent,
  setEntityTagsAndLayer,
  snapEntitiesToFloor,
  spawnObjectPattern,
} from '../../engine/editor/components.js';
import { createPlayModeController, PLAY_STATES } from '../../engine/editor/play-mode.js';

function createBaseWorld() {
  return {
    format: 'voidwright-world',
    version: '1.0',
    meta: {
      name: 'Workstream 3 Test World',
      author: 'Voidwright Tests',
    },
    sky: {
      seed: 42,
      baseColor: '#050814',
      nebula: {
        colors: ['#1a2b6d', '#4c1d95'],
        density: 0.45,
        scale: 2.0,
      },
    },
    stars: {
      seed: 99,
      count: 500,
      minRadius: 80,
      maxRadius: 200,
      size: 1.5,
      palette: ['#ffffff', '#cfe8ff'],
    },
    materials: [
      { id: 'mat_hull', kind: 'lit', color: '#4fd1ff', roughness: 0.5 },
      { id: 'mat_glow', kind: 'emissive', color: '#5efce8', roughness: 0.2 },
      { id: 'mat_unused', kind: 'lit', color: '#ff0000', roughness: 0.8 },
    ],
    meshes: [
      {
        id: 'mesh_fin',
        positions: [
          0, -2, 0,
          1, 0, 0,
          0, 1, 1,
        ],
        indices: [0, 1, 2],
      },
      {
        id: 'mesh_unused',
        positions: [
          0, 0, 0,
          1, 0, 0,
          0, 1, 0,
        ],
        indices: [0, 1, 2],
      },
    ],
    entities: [
      {
        id: 'world_anchor',
        name: 'Anchor',
        prim: 'box',
        material: 'mat_hull',
        position: [0, 0, 0],
        scale: [1, 1, 1],
      },
      {
        id: 'ship_root',
        name: 'Fighter Ship',
        prim: 'box',
        material: 'mat_hull',
        position: [12, 4, -6],
        scale: [2, 4, 2],
        parent: 'world_anchor',
      },
      {
        id: 'ship_wing',
        name: 'Left Wing',
        prim: 'mesh',
        mesh: 'mesh_fin',
        material: 'mat_hull',
        position: [-2, 0, 0],
        scale: [1, 2, 1],
        parent: 'ship_root',
      },
      {
        id: 'ship_thruster',
        name: 'Wing Thruster',
        prim: 'sphere',
        material: 'mat_glow',
        position: [0, -0.5, -1.5],
        scale: 1.5,
        parent: 'ship_wing',
      },
      {
        id: 'ring_marker',
        name: 'Ring Marker',
        prim: 'torus',
        material: 'mat_glow',
        position: [5, 7, 5],
        scale: [2, 2, 2],
      },
    ],
  };
}

function createEmptyTargetWorld() {
  const base = createBaseWorld();
  return {
    ...base,
    materials: [],
    meshes: [],
    entities: [],
  };
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    size() {
      return map.size;
    },
  };
}

// ---------------------------------------------------------------------------
// 1. User Prefab Library
// ---------------------------------------------------------------------------

test('user-prefabs: saves multi-level subtree with referenced materials/meshes relative to origin', () => {
  const world = createBaseWorld();
  const lib = createUserPrefabLibrary({ storage: null });

  const prefab = lib.saveFromSelection(world, 'ship_root', 'Star Fighter');

  assert.equal(prefab.name, 'Star Fighter');
  assert.equal(prefab.rootId, 'ship_root');
  assert.equal(prefab.entities.length, 3);
  assert.deepEqual(
    prefab.entities.map((e) => e.id),
    ['ship_root', 'ship_wing', 'ship_thruster'],
  );

  // Root is normalized to [0,0,0] and detached from outer parent
  const savedRoot = prefab.entities[0];
  assert.deepEqual(savedRoot.position, [0, 0, 0]);
  assert.equal(savedRoot.parent, undefined);

  // Descendants retain local positions and internal parent links
  assert.equal(prefab.entities[1].parent, 'ship_root');
  assert.deepEqual(prefab.entities[1].position, [-2, 0, 0]);
  assert.equal(prefab.entities[2].parent, 'ship_wing');

  // Only referenced materials and meshes are captured
  assert.deepEqual(prefab.materials.map((m) => m.id).sort(), ['mat_glow', 'mat_hull']);
  assert.deepEqual(prefab.meshes.map((m) => m.id), ['mesh_fin']);

  // Original world is not mutated
  const origRoot = world.entities.find((e) => e.id === 'ship_root');
  assert.deepEqual(origRoot.position, [12, 4, -6]);
  assert.equal(origRoot.parent, 'world_anchor');
});

test('user-prefabs: instantiates into same world with remapped IDs and into empty world merging assets', () => {
  const world = createBaseWorld();
  const lib = createUserPrefabLibrary({ storage: null });
  const prefab = lib.saveFromSelection(world, 'ship_root', 'Fighter');

  // Instantiate into same world (must remap all 3 IDs cleanly)
  const res1 = lib.instantiate(world, prefab.id, [30, 5, -10]);
  assert.equal(res1.ok, true, `Expected valid world, got: ${res1.errors.join(', ')}`);
  assert.equal(res1.addedIds.length, 3);
  assert.ok(res1.rootId && res1.rootId !== 'ship_root');
  assert.equal(res1.worldSpec.entities.length, world.entities.length + 3);

  const instRoot = res1.worldSpec.entities.find((e) => e.id === res1.rootId);
  assert.deepEqual(instRoot.position, [30, 5, -10]);
  assert.equal(instRoot.parent, undefined);

  const instWing = res1.worldSpec.entities.find((e) => e.parent === res1.rootId);
  assert.ok(instWing, 'Wing should point to remapped root');
  assert.notEqual(instWing.id, 'ship_wing');

  const instThruster = res1.worldSpec.entities.find((e) => e.parent === instWing.id);
  assert.ok(instThruster, 'Thruster should point to remapped wing');
  assert.notEqual(instThruster.id, 'ship_thruster');

  // Instantiate into empty world (must merge missing materials and custom meshes)
  const emptyWorld = createEmptyTargetWorld();
  const res2 = lib.instantiate(emptyWorld, prefab.id, [1, 2, 3]);
  assert.equal(res2.ok, true, `Expected valid world, got: ${res2.errors.join(', ')}`);
  assert.equal(res2.worldSpec.entities.length, 3);
  assert.equal(res2.worldSpec.materials.length, 2);
  assert.equal(res2.worldSpec.meshes.length, 1);
  assert.deepEqual(
    res2.worldSpec.entities.find((e) => e.id === res2.rootId).position,
    [1, 2, 3],
  );
});

test('user-prefabs: list, get, rename, remove, exportJson, importJson, clear, and quota-safe storage', () => {
  const storage = createMemoryStorage();
  const lib1 = createUserPrefabLibrary({ storage, key: 'test.prefabs' });
  const world = createBaseWorld();

  const saved = lib1.saveFromSelection(world, 'ship_root', 'Alpha');
  assert.equal(lib1.list().length, 1);
  assert.equal(lib1.get(saved.id).name, 'Alpha');

  const renamed = lib1.rename(saved.id, 'Alpha Mk II');
  assert.equal(renamed.name, 'Alpha Mk II');

  // Rehydrate from storage into a fresh library instance
  const lib2 = createUserPrefabLibrary({ storage, key: 'test.prefabs' });
  assert.equal(lib2.list().length, 1);
  assert.equal(lib2.get(saved.id).name, 'Alpha Mk II');

  // Export & import JSON (including duplicate ID collision handling)
  const json = lib1.exportJson(saved.id);
  const importedCopy = lib1.importJson(json);
  assert.notEqual(importedCopy.id, saved.id);
  assert.equal(importedCopy.name, 'Alpha Mk II');
  assert.equal(lib1.list().length, 2);

  assert.equal(lib1.remove(saved.id), true);
  assert.equal(lib1.remove(saved.id), false);
  assert.equal(lib1.list().length, 1);

  lib1.clear();
  assert.equal(lib1.list().length, 0);

  // Quota-exceeded storage degrades silently to in-memory
  const throwingStorage = {
    getItem() { return null; },
    setItem() { throw new Error('QuotaExceededError'); },
  };
  const resilientLib = createUserPrefabLibrary({ storage: throwingStorage });
  const memPrefab = resilientLib.saveFromSelection(world, 'ring_marker', 'Ring');
  assert.equal(resilientLib.get(memPrefab.id).name, 'Ring');
});

// ---------------------------------------------------------------------------
// 2. Enterprise Object Components & Spawners
// ---------------------------------------------------------------------------

test('components: setColliderComponent attaches, updates, and removes without mutating input', () => {
  const world = createBaseWorld();

  const withBox = setColliderComponent(world, 'ship_root', {
    shape: 'box',
    halfExtents: [1.5, 2, 1.5],
    isTrigger: true,
    mass: 0,
    restitution: 0.75,
  });

  assert.equal(world.entities.find((e) => e.id === 'ship_root').collider, undefined);
  const ent = withBox.entities.find((e) => e.id === 'ship_root');
  assert.deepEqual(ent.collider, {
    shape: 'box',
    radius: 1,
    halfExtents: [1.5, 2, 1.5],
    isTrigger: true,
    mass: 0,
    restitution: 0.75,
  });
  assert.equal(validateWorld(withBox).ok, true);

  const removed = setColliderComponent(withBox, 'ship_root', null);
  assert.equal(removed.entities.find((e) => e.id === 'ship_root').collider, undefined);
  assert.equal(validateWorld(removed).ok, true);

  assert.throws(() => setColliderComponent(world, 'ship_root', { shape: 'triangle' }), RangeError);
});

test('components: setAudioEmitterComponent attaches and removes cleanly', () => {
  const world = createBaseWorld();

  const withAudio = setAudioEmitterComponent(world, 'ship_thruster', {
    clip: 'engine_hum',
    volume: 0.65,
    maxDistance: 45,
    loop: true,
    autoplay: true,
  });

  assert.equal(world.entities.find((e) => e.id === 'ship_thruster').audio, undefined);
  assert.deepEqual(withAudio.entities.find((e) => e.id === 'ship_thruster').audio, {
    clip: 'engine_hum',
    volume: 0.65,
    maxDistance: 45,
    loop: true,
    autoplay: true,
  });
  assert.equal(validateWorld(withAudio).ok, true);

  const removed = setAudioEmitterComponent(withAudio, 'ship_thruster', null);
  assert.equal(removed.entities.find((e) => e.id === 'ship_thruster').audio, undefined);

  assert.throws(() => setAudioEmitterComponent(world, 'ship_thruster', { volume: 1.5 }), RangeError);
});

test('components: setEntityTagsAndLayer normalizes tags and sets layer/hidden/locked', () => {
  const world = createBaseWorld();

  const updated = setEntityTagsAndLayer(world, 'ship_root', {
    tags: [' player ', 'ship', 'player', ''],
    layer: 'Player',
    hidden: true,
    locked: true,
  });

  const ent = updated.entities.find((e) => e.id === 'ship_root');
  assert.deepEqual(ent.tags, ['player', 'ship']);
  assert.equal(ent.layer, 'Player');
  assert.equal(ent.hidden, true);
  assert.equal(ent.locked, true);
  assert.equal(validateWorld(updated).ok, true);
  assert.equal(world.entities.find((e) => e.id === 'ship_root').tags, undefined);
});

test('components: snapEntitiesToFloor places box, sphere, torus, and mesh bottoms on floorY', () => {
  const world = createBaseWorld();

  const snapped = snapEntitiesToFloor(
    world,
    ['ship_root', 'ship_thruster', 'ring_marker', 'ship_wing'],
    2,
  );

  // box scaleY=4 -> halfHeight = 0.5 * 4 = 2 -> y = 2 + 2 = 4
  assert.equal(snapped.entities.find((e) => e.id === 'ship_root').position[1], 4);
  // sphere scale=1.5 -> halfHeight = 1.0 * 1.5 = 1.5 -> y = 2 + 1.5 = 3.5
  assert.equal(snapped.entities.find((e) => e.id === 'ship_thruster').position[1], 3.5);
  // torus scaleY=2 -> halfHeight = 0.18 * 2 = 0.36 -> y = 2 + 0.36 = 2.36
  assert.ok(Math.abs(snapped.entities.find((e) => e.id === 'ring_marker').position[1] - 2.36) < 1e-9);
  // mesh_fin minY=-2, scaleY=2 -> offset = -(-2) * 2 = 4 -> y = 2 + 4 = 6
  assert.equal(snapped.entities.find((e) => e.id === 'ship_wing').position[1], 6);

  assert.equal(validateWorld(snapped).ok, true);
});

test('components: spawnObjectPattern supports grid, line, and circle modes with unique IDs', () => {
  const world = createBaseWorld();
  const baseCount = world.entities.length;

  // Grid 3x3 -> 8 new entities (skipping (0,0) template)
  const gridWorld = spawnObjectPattern(world, 'world_anchor', {
    mode: 'grid',
    countX: 3,
    countZ: 3,
    spacing: 4,
  });
  assert.equal(gridWorld.entities.length, baseCount + 8);
  assert.equal(validateWorld(gridWorld).ok, true);
  const gridAdded = gridWorld.entities.slice(baseCount);
  assert.deepEqual(gridAdded[0].position, [4, 0, 0]);
  assert.deepEqual(gridAdded[gridAdded.length - 1].position, [8, 0, 8]);

  // Line countX=4 -> 3 new entities along +X
  const lineWorld = spawnObjectPattern(world, 'world_anchor', {
    mode: 'line',
    countX: 4,
    spacing: 2.5,
  });
  assert.equal(lineWorld.entities.length, baseCount + 3);
  assert.equal(validateWorld(lineWorld).ok, true);
  const lineAdded = lineWorld.entities.slice(baseCount);
  assert.deepEqual(
    lineAdded.map((e) => e.position),
    [[2.5, 0, 0], [5, 0, 0], [7.5, 0, 0]],
  );

  // Circle countX=4, radius=6 -> 4 entities on ring around template
  const circleWorld = spawnObjectPattern(world, 'world_anchor', {
    mode: 'circle',
    countX: 4,
    radius: 6,
  });
  assert.equal(circleWorld.entities.length, baseCount + 4);
  assert.equal(validateWorld(circleWorld).ok, true);
  const circleAdded = circleWorld.entities.slice(baseCount);
  for (const ent of circleAdded) {
    const dist = Math.hypot(ent.position[0], ent.position[2]);
    assert.ok(Math.abs(dist - 6) < 1e-9, `Expected radius 6, got ${dist}`);
  }

  // Repeated spawn on same template produces zero ID collisions
  const twiceWorld = spawnObjectPattern(lineWorld, 'world_anchor', {
    mode: 'line',
    countX: 3,
    spacing: 1,
  });
  assert.equal(twiceWorld.entities.length, lineWorld.entities.length + 2);
  assert.equal(validateWorld(twiceWorld).ok, true);
});

// ---------------------------------------------------------------------------
// 3. Play-in-Editor Lifecycle Controller
// ---------------------------------------------------------------------------

test('play-mode: enterPlay, pause, resume, stopPlay restore exact pre-play snapshot and notify subscribers', () => {
  const controller = createPlayModeController();
  const events = [];
  const unsubscribe = controller.subscribe((evt) => events.push(evt));

  assert.equal(controller.getState(), PLAY_STATES.EDIT);
  assert.equal(controller.isPlaying(), false);
  assert.equal(controller.isPaused(), false);
  assert.equal(controller.stopPlay(), null);

  const authoredWorld = createBaseWorld();
  const enterResult = controller.enterPlay(authoredWorld);
  assert.deepEqual(enterResult, { state: 'playing', snapshotSaved: true });
  assert.equal(controller.isPlaying(), true);
  assert.equal(controller.isPaused(), false);

  // Simulate aggressive runtime physics/script mutations during Play mode
  authoredWorld.entities[0].position[1] = 999;
  authoredWorld.entities.pop();
  authoredWorld.meta.name = 'CORRUPTED BY RUNTIME';

  // Calling enterPlay again while playing must NOT overwrite the pre-play snapshot
  const secondEnter = controller.enterPlay(authoredWorld);
  assert.deepEqual(secondEnter, { state: 'playing', snapshotSaved: false });

  // Pause & Resume
  assert.equal(controller.pause(), 'paused');
  assert.equal(controller.isPaused(), true);
  assert.equal(controller.isPlaying(), false);

  assert.equal(controller.resume(), 'playing');
  assert.equal(controller.isPlaying(), true);
  assert.equal(controller.isPaused(), false);

  // Pause again and stop from paused state
  controller.pause();
  const restored = controller.stopPlay();
  assert.equal(controller.getState(), 'edit');
  assert.equal(controller.isPlaying(), false);
  assert.equal(controller.isPaused(), false);

  // Restored snapshot matches exact pre-play authored scene
  assert.equal(restored.meta.name, 'Workstream 3 Test World');
  assert.equal(restored.entities.length, 5);
  assert.deepEqual(restored.entities[0].position, [0, 0, 0]);
  assert.equal(validateWorld(restored).ok, true);

  // Subscriber received all transitions, and stops after unsubscribe
  assert.deepEqual(events, [
    { state: 'playing', prevState: 'edit' },
    { state: 'paused', prevState: 'playing' },
    { state: 'playing', prevState: 'paused' },
    { state: 'paused', prevState: 'playing' },
    { state: 'edit', prevState: 'paused' },
  ]);

  unsubscribe();
  controller.enterPlay(restored);
  controller.stopPlay();
  assert.equal(events.length, 5);
});
