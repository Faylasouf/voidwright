import assert from 'node:assert/strict';
import test from 'node:test';

import {
  SCRIPT_TEMPLATES,
  validateScriptCode,
  attachScriptToEntity,
  attachJsFileToEntity,
  listSceneScripts,
  compileEntityScripts,
} from '../../engine/editor/script-components.js';
import { buildScene } from '../../engine/scene/scene.js';
import { createScriptApi } from '../../engine/scripting/api.js';
import { createScriptWorldContext } from '../../engine/scripting/messaging.js';
import { createScriptRunner } from '../../engine/scripting/runner.js';
import { validateWorld } from '../../engine/world/validate.js';

function makeArenaWorld() {
  return {
    format: 'voidwright-world',
    version: '1.0',
    sky: { seed: 1, baseColor: '#05020f' },
    stars: { seed: 1, count: 10, minRadius: 10, maxRadius: 20, palette: ['#ffffff'], size: 1 },
    materials: [{ id: 'm', kind: 'lit', color: '#ffffff' }],
    meshes: [],
    entities: [
      { id: 'turret', name: 'Alpha Turret', prim: 'box', material: 'm', position: [0, 0, 0], scale: 1, tags: ['turret'] },
      { id: 'decoy', name: 'Close Decoy', prim: 'box', material: 'm', position: [2, 0, 0], scale: 1, tags: ['prop'] },
      { id: 'target_near', name: 'Near Target', prim: 'sphere', material: 'm', position: [3, 4, 0], scale: 1, tags: ['target', 'enemy'] },
      { id: 'target_far', name: 'Far Target', prim: 'sphere', material: 'm', position: [0, 0, 12], scale: 1, tag: 'target' },
    ],
  };
}

test('attachJsFileToEntity accepts .js files and strictly rejects .txt, .png, .glb, and invalid paths', () => {
  const original = makeArenaWorld();
  const snapshot = JSON.stringify(original);

  const okAttach = attachJsFileToEntity(original, 'turret', {
    filePath: 'scripts/combat/turret_ai.js',
    name: 'Turret AI',
    params: { range: 20 },
  });
  assert.equal(okAttach.ok, true);
  assert.equal(okAttach.error, null);
  assert.equal(okAttach.script.filePath, 'scripts/combat/turret_ai.js');
  assert.equal(okAttach.script.name, 'Turret AI');
  assert.equal(okAttach.script.params.range, 20);
  assert.equal(okAttach.script.enabled, true);
  // Pure: original worldSpec untouched
  assert.equal(JSON.stringify(original), snapshot);
  // Still valid Voidwright v1.0 world
  assert.equal(validateWorld(okAttach.worldSpec).ok, true);

  // Listed scripts expose filePath
  const listed = listSceneScripts(okAttach.worldSpec);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].filePath, 'scripts/combat/turret_ai.js');

  // Default name derived from basename when name is omitted
  const okDefaultName = attachJsFileToEntity(okAttach.worldSpec, 'target_near', {
    filePath: 'assets/TargetHealth.JS',
  });
  assert.equal(okDefaultName.ok, true);
  assert.equal(okDefaultName.script.name, 'TargetHealth.JS');

  // Rejected non-.js extensions & invalid paths
  const rejectedPaths = [
    'notes/readme.txt',
    'textures/albedo.png',
    'models/cottage.glb',
    'data/config.json',
    'scripts/noextension',
    '.js',
    '',
    '   ',
  ];
  for (const badPath of rejectedPaths) {
    const res = attachJsFileToEntity(original, 'turret', { filePath: badPath });
    assert.equal(res.ok, false, `Expected "${badPath}" to be rejected`);
    assert.match(res.error, /\.js/i);
  }

  // Missing entity rejected
  const missingEnt = attachJsFileToEntity(original, 'does_not_exist', { filePath: 'scripts/ok.js' });
  assert.equal(missingEnt.ok, false);
  assert.match(missingEnt.error, /not found/i);
});

test('validateScriptCode is 100% CSP-safe (zero eval / new Function) and catches syntax errors & forbidden globals', () => {
  // Temporarily trap global Function and eval to prove zero dynamic code compilation
  const OriginalFunction = globalThis.Function;
  const originalEval = globalThis.eval;
  let dynamicCalls = 0;

  globalThis.Function = new Proxy(OriginalFunction, {
    construct() {
      dynamicCalls += 1;
      throw new Error('CSP violation: new Function() must not be called');
    },
    apply() {
      dynamicCalls += 1;
      throw new Error('CSP violation: Function() must not be called');
    },
  });
  globalThis.eval = () => {
    dynamicCalls += 1;
    throw new Error('CSP violation: eval() must not be called');
  };

  try {
    // Valid scripts & all built-in templates pass without invoking Function/eval
    assert.equal(
      validateScriptCode('function onUpdate(api, entity, dt) { const msg = `dt=${dt}`; }').ok,
      true,
    );
    for (const tpl of SCRIPT_TEMPLATES) {
      const res = validateScriptCode(tpl.code);
      assert.equal(res.ok, true, `Template "${tpl.id}" failed CSP-safe validation: ${res.error}`);
    }

    // attachScriptToEntity must also never invoke Function/eval under strict CSP
    const world = makeArenaWorld();
    const attached = attachScriptToEntity(world, 'turret', { templateId: 'shooter-turret' });
    assert.equal(attached.ok, true);

    // Broken braces / parens / brackets / strings / comments / expressions
    const syntaxFailures = [
      'function onUpdate(api) { if (true) {',
      'function onUpdate(api) { const arr = [1, 2; }',
      'function onUpdate(api) { return (1 + 2]; }',
      'function onUpdate(api) { const s = "unclosed; }',
      'function onUpdate(api) { const t = `unclosed ${1 + 2}; }',
      '/* unclosed block comment\nfunction onUpdate() {}',
      'function onUpdate(api) { const x = ; }',
      'function onUpdate(api) { if () { return; } }',
    ];
    for (const bad of syntaxFailures) {
      const res = validateScriptCode(bad);
      assert.equal(res.ok, false, `Expected syntax error for: ${bad}`);
      assert.match(res.error, /Syntax error/i);
    }

    // Forbidden globals
    const forbidden = [
      'function onStart() { window.location = "https://evil.example"; }',
      'function onStart() { fetch("/api/secret"); }',
      'function onStart() { eval("2+2"); }',
      'function onStart() { new Function("return 1")(); }',
    ];
    for (const bad of forbidden) {
      const res = validateScriptCode(bad);
      assert.equal(res.ok, false, `Expected forbidden error for: ${bad}`);
      assert.match(res.error, /Forbidden/i);
    }

    assert.equal(dynamicCalls, 0);
  } finally {
    globalThis.Function = OriginalFunction;
    globalThis.eval = originalEval;
  }
});

test('createScriptWorldContext provides messaging, error isolation, lookup, distance, proximity, and clear()', () => {
  const world = makeArenaWorld();
  const scene = buildScene(world);
  const errors = [];
  const ctx = createScriptWorldContext(scene, world, {
    onError(info) {
      errors.push(info);
    },
  });

  // Entity lookups
  assert.equal(ctx.findEntityByName('Alpha Turret'), 'turret');
  assert.equal(ctx.findEntityByName('Near Target'), 'target_near');
  assert.equal(ctx.findEntityByName('Ghost'), null);
  assert.deepEqual(ctx.findEntitiesByTag('target'), ['target_near', 'target_far']);
  assert.deepEqual(ctx.findEntitiesByTag('enemy'), ['target_near']);
  assert.deepEqual(ctx.findEntitiesByTag('unknown'), []);

  // Distance calculations: turret [0,0,0] -> target_near [3,4,0] = 5, target_far [0,0,12] = 12
  assert.equal(ctx.getDistance('turret', 'target_near'), 5);
  assert.equal(ctx.getDistance('turret', 'target_far'), 12);
  assert.equal(ctx.getDistance('turret', 'missing_id'), Infinity);

  // Nearby queries sorted closest-first, excluding origin
  const allNearby = ctx.getNearbyEntities('turret', 10);
  assert.deepEqual(allNearby, [
    { id: 'decoy', distance: 2 },
    { id: 'target_near', distance: 5 },
  ]);
  const taggedNearby = ctx.getNearbyEntities('turret', 15, { tag: 'target' });
  assert.deepEqual(taggedNearby, [
    { id: 'target_near', distance: 5 },
    { id: 'target_far', distance: 12 },
  ]);

  // Synchronous sendMessage + error isolation + unsubscribe
  const received = [];
  const unsubFaulty = ctx.onMessage('target_near', 'ping', () => {
    throw new Error('handler crashed');
  });
  const unsubHealthy = ctx.onMessage('target_near', 'ping', (payload) => {
    received.push(payload);
  });

  const delivered = ctx.sendMessage('target_near', 'ping', { seq: 1 });
  assert.equal(delivered, 2);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].entityId, 'target_near');
  assert.equal(errors[0].eventName, 'ping');
  assert.deepEqual(received, [{ seq: 1 }]);

  // Unsubscribe removes only that handler
  unsubFaulty();
  ctx.sendMessage('target_near', 'ping', { seq: 2 });
  assert.equal(errors.length, 1);
  assert.deepEqual(received, [{ seq: 1 }, { seq: 2 }]);
  unsubHealthy();
  assert.equal(ctx.sendMessage('target_near', 'ping', { seq: 3 }), 0);

  // Broadcast across multiple entities
  const broadcasts = [];
  ctx.onMessage('turret', 'alarm', (p) => broadcasts.push(['turret', p]));
  ctx.onMessage('target_near', 'alarm', (p) => broadcasts.push(['target_near', p]));
  assert.equal(ctx.broadcast('alarm', { level: 'red' }), 2);
  assert.deepEqual(broadcasts, [
    ['turret', { level: 'red' }],
    ['target_near', { level: 'red' }],
  ]);

  // clear() wipes all listeners cleanly on Play-mode Stop
  ctx.clear();
  assert.equal(ctx.broadcast('alarm', { level: 'green' }), 0);
  assert.equal(ctx.sendMessage('turret', 'alarm', { level: 'green' }), 0);
});

test('End-to-end Shooter <-> Target combat: shooter-turret fires onHit via sendMessage, destructible-target reaches 0 HP and broadcasts onDestroyed', () => {
  let world = makeArenaWorld();

  // Attach shooter-turret to turret (fires every 0.5s for 25 damage within range 10)
  const a1 = attachScriptToEntity(world, 'turret', {
    templateId: 'shooter-turret',
    params: { range: 10.0, fireInterval: 0.5, damage: 25, targetTag: 'target' },
  });
  assert.equal(a1.ok, true);
  world = a1.worldSpec;

  // Attach destructible-target to target_near (100 HP -> 4 hits to destroy)
  const a2 = attachScriptToEntity(world, 'target_near', {
    templateId: 'destructible-target',
    params: { maxHp: 100, flashDuration: 0.1, flashColor: '#ff2222', baseColor: '#ffffff' },
  });
  assert.equal(a2.ok, true);
  world = a2.worldSpec;

  // Attach destructible-target to target_far (out of range 10, should never be hit)
  const a3 = attachScriptToEntity(world, 'target_far', {
    templateId: 'destructible-target',
    params: { maxHp: 100 },
  });
  assert.equal(a3.ok, true);
  world = a3.worldSpec;

  const scene = buildScene(world);
  const worldContext = createScriptWorldContext(scene, world);
  const baseApi = createScriptApi({ getScene: () => scene, getInputState: () => null });

  // Track tint flashes via extended entities API
  const tintEvents = [];
  const api = Object.freeze({
    ...baseApi,
    entities: Object.freeze({
      ...baseApi.entities,
      setTint(entityId, colorHex) {
        tintEvents.push({ entityId, colorHex });
      },
    }),
  });

  // Observe onHit and onDestroyed events on the messaging bus
  const hitLog = [];
  const destroyedLog = [];
  worldContext.onMessage('target_near', 'onHit', (payload) => hitLog.push(payload));
  worldContext.onMessage('target_far', 'onHit', () => {
    throw new Error('target_far is out of range and should not be hit');
  });
  worldContext.onMessage('hud', 'onDestroyed', (payload) => destroyedLog.push(payload));

  const runtimeErrors = [];
  const handlers = compileEntityScripts(world, {
    worldContext,
    onError(info) {
      runtimeErrors.push(info);
    },
  });
  assert.equal(handlers.length, 3);

  const runner = createScriptRunner({ api });
  for (const h of handlers) {
    runner.register(h.id, h);
  }

  runner.start();

  // Step 20 ticks of 0.1s (2.0s total -> 4 shots at 0.5s, 1.0s, 1.5s, 2.0s)
  for (let tick = 0; tick < 20; tick += 1) {
    runner.update(0.1);
  }

  assert.equal(runtimeErrors.length, 0);
  // 4 hits delivered to target_near from turret
  assert.equal(hitLog.length, 4);
  for (const hit of hitLog) {
    assert.deepEqual(hit, { damage: 25, from: 'turret' });
  }

  // Tint flashed on hits and restored back to baseColor
  assert.ok(tintEvents.some((e) => e.entityId === 'target_near' && e.colorHex === '#ff2222'));
  assert.ok(tintEvents.some((e) => e.entityId === 'target_near' && e.colorHex === '#ffffff'));

  // Target broadcasted onDestroyed exactly once when HP hit 0
  assert.deepEqual(destroyedLog, [{ entityId: 'target_near', by: 'turret' }]);

  // Extra ticks after destruction must not re-broadcast onDestroyed
  for (let tick = 0; tick < 10; tick += 1) {
    runner.update(0.1);
  }
  assert.equal(destroyedLog.length, 1);

  // Stop Play mode -> clean teardown
  runner.destroy();
  worldContext.clear();
  assert.equal(worldContext.sendMessage('target_near', 'onHit', { damage: 25, from: 'turret' }), 0);
});
