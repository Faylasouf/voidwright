import assert from 'node:assert/strict';
import test from 'node:test';

import {
  SCRIPT_TEMPLATES,
  validateScriptCode,
  attachScriptToEntity,
  updateEntityScript,
  removeEntityScript,
  listSceneScripts,
  compileEntityScripts,
} from '../../engine/editor/script-components.js';
import { buildScene } from '../../engine/scene/scene.js';
import { createScriptApi } from '../../engine/scripting/api.js';
import { createScriptRunner } from '../../engine/scripting/runner.js';
import { validateWorld } from '../../engine/world/validate.js';

function makeWorldSpec() {
  return {
    format: 'voidwright-world',
    version: '1.0',
    sky: { seed: 1, baseColor: '#05020f' },
    stars: { seed: 1, count: 10, minRadius: 10, maxRadius: 20, palette: ['#ffffff'], size: 1 },
    materials: [{ id: 'm', kind: 'lit', color: '#ffffff' }],
    meshes: [],
    entities: [
      { id: 'hero', name: 'Hero', prim: 'box', material: 'm', position: [0, 2, 0], scale: 1 },
      { id: 'drone', name: 'Drone', prim: 'sphere', material: 'm', position: [5, 1, -2], scale: 1 },
    ],
  };
}

function approxEqual(actual, expected, eps = 1e-5) {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `Expected ${actual} to be within ${eps} of ${expected}`,
  );
}

test('SCRIPT_TEMPLATES contains all 6 Unity-style templates with valid code and metadata', () => {
  assert.ok(SCRIPT_TEMPLATES.length >= 6);

  const expectedIds = [
    'rotator',
    'floating-bob',
    'patrol-loop',
    'player-wasd',
    'orbit-anchor',
    'custom',
    'shooter-turret',
    'destructible-target',
  ];
  assert.deepEqual(
    SCRIPT_TEMPLATES.map((t) => t.id),
    expectedIds,
  );

  for (const tpl of SCRIPT_TEMPLATES) {
    assert.equal(typeof tpl.name, 'string');
    assert.ok(tpl.name.length > 0);
    assert.equal(typeof tpl.description, 'string');
    assert.ok(tpl.description.length > 0);
    assert.equal(typeof tpl.defaultParams, 'object');
    assert.ok(tpl.defaultParams !== null);
    assert.equal(typeof tpl.code, 'string');

    const validation = validateScriptCode(tpl.code);
    assert.equal(validation.ok, true, `Template "${tpl.id}" failed validation: ${validation.error}`);
  }
});

test('validateScriptCode accepts valid JS and rejects broken syntax and forbidden globals', () => {
  assert.equal(validateScriptCode('function onUpdate(api, entity, dt) { const x = dt * 2; }').ok, true);

  // Comments mentioning forbidden words should not cause false positives
  assert.equal(
    validateScriptCode('// Do not use fetch or eval here\nfunction onStart(api, entity, params) {}').ok,
    true,
  );

  // Broken syntax
  const badSyntax = validateScriptCode('function onUpdate(api, entity, dt) { const x = ; }');
  assert.equal(badSyntax.ok, false);
  assert.match(badSyntax.error, /Syntax error/i);

  const unbalanced = validateScriptCode('function onUpdate(api) { if (true) {');
  assert.equal(unbalanced.ok, false);
  assert.match(unbalanced.error, /Syntax error/i);

  // Empty / non-string
  assert.equal(validateScriptCode('').ok, false);
  assert.equal(validateScriptCode('   ').ok, false);
  assert.equal(validateScriptCode(null).ok, false);

  // Forbidden globals
  const forbiddenCases = [
    'function onStart() { window.location = "https://example.com"; }',
    'function onStart() { fetch("https://example.com"); }',
    'function onStart() { eval("1+1"); }',
    'function onStart() { document.cookie = "a=b"; }',
    'function onStart() { new Function("return 1")(); }',
  ];
  for (const src of forbiddenCases) {
    const res = validateScriptCode(src);
    assert.equal(res.ok, false, `Expected forbidden code to be rejected: ${src}`);
    assert.match(res.error, /Forbidden/i);
  }
});

test('attachScriptToEntity, updateEntityScript, removeEntityScript, and listSceneScripts are pure and keep world valid', () => {
  const original = makeWorldSpec();
  const originalSnapshot = JSON.stringify(original);

  // Attach rotator to hero
  const attach1 = attachScriptToEntity(original, 'hero', {
    templateId: 'rotator',
    params: { speed: 2.5 },
  });
  assert.equal(attach1.ok, true);
  assert.equal(attach1.script.templateId, 'rotator');
  assert.equal(attach1.script.params.speed, 2.5);
  assert.equal(attach1.script.enabled, true);
  // Original worldSpec must not be mutated
  assert.equal(JSON.stringify(original), originalSnapshot);
  // Resulting world remains valid under Voidwright v1.0 schema
  assert.equal(validateWorld(attach1.worldSpec).ok, true);

  // Attach floating-bob to drone
  const attach2 = attachScriptToEntity(attach1.worldSpec, 'drone', {
    templateId: 'floating-bob',
    name: 'Drone Hover',
    params: { amplitude: 1.2 },
    enabled: false,
  });
  assert.equal(attach2.ok, true);
  assert.equal(attach2.script.name, 'Drone Hover');
  assert.equal(attach2.script.params.amplitude, 1.2);
  assert.equal(attach2.script.params.speed, 2.0); // default preserved
  assert.equal(attach2.script.enabled, false);

  // List scripts across scene
  const listed = listSceneScripts(attach2.worldSpec);
  assert.equal(listed.length, 2);
  assert.equal(listed[0].entityId, 'hero');
  assert.equal(listed[0].templateId, 'rotator');
  assert.equal(listed[1].entityId, 'drone');
  assert.equal(listed[1].enabled, false);

  // Update script name, params, enabled, code
  const updated = updateEntityScript(attach2.worldSpec, 'drone', attach2.script.id, {
    name: 'Drone Hover v2',
    params: { speed: 3.5 },
    enabled: true,
  });
  assert.equal(updated.ok, true);
  assert.equal(updated.script.name, 'Drone Hover v2');
  assert.equal(updated.script.params.amplitude, 1.2);
  assert.equal(updated.script.params.speed, 3.5);
  assert.equal(updated.script.enabled, true);

  // Reject invalid code update without mutating
  const badUpdate = updateEntityScript(updated.worldSpec, 'drone', attach2.script.id, {
    code: 'function onUpdate( { broken',
  });
  assert.equal(badUpdate.ok, false);
  assert.match(badUpdate.error, /Syntax error/i);

  // Remove script
  const removed = removeEntityScript(updated.worldSpec, 'hero', attach1.script.id);
  assert.equal(removed.ok, true);
  assert.equal(removed.removed.id, attach1.script.id);
  assert.equal(listSceneScripts(removed.worldSpec).length, 1);

  // Error cases: missing entity / missing script / unknown template
  assert.equal(attachScriptToEntity(original, 'missing', { templateId: 'rotator' }).ok, false);
  assert.equal(attachScriptToEntity(original, 'hero', { templateId: 'nope' }).ok, false);
  assert.equal(removeEntityScript(removed.worldSpec, 'hero', 'missing-script').ok, false);
});

test('deterministic execution of rotator, floating-bob, patrol-loop, orbit-anchor, and player-wasd over N ticks', () => {
  let world = makeWorldSpec();
  world.entities.push(
    { id: 'patroller', name: 'Patroller', prim: 'box', material: 'm', position: [1, 0, 3], scale: 1 },
    { id: 'orbiter', name: 'Orbiter', prim: 'sphere', material: 'm', position: [10, 4, 0], scale: 1 },
    { id: 'player', name: 'Player', prim: 'box', material: 'm', position: [0, 0, 0], scale: 1 },
  );

  world = attachScriptToEntity(world, 'hero', {
    templateId: 'rotator',
    params: { speed: Math.PI / 2 },
  }).worldSpec;

  world = attachScriptToEntity(world, 'drone', {
    templateId: 'floating-bob',
    params: { amplitude: 2.0, speed: Math.PI },
  }).worldSpec;

  world = attachScriptToEntity(world, 'patroller', {
    templateId: 'patrol-loop',
    params: { distance: 5.0, speed: Math.PI / 2, axis: 'z' },
  }).worldSpec;

  world = attachScriptToEntity(world, 'orbiter', {
    templateId: 'orbit-anchor',
    params: { radius: 4.0, speed: Math.PI / 2 },
  }).worldSpec;

  world = attachScriptToEntity(world, 'player', {
    templateId: 'player-wasd',
    params: { moveSpeed: 10.0 },
  }).worldSpec;

  // Run twice in separate scenes to verify strict determinism
  function runSimulation() {
    const scene = buildScene(world);
    const inputState = {
      orbitDeltaX: 0,
      orbitDeltaY: 0,
      panDeltaX: 0,
      panDeltaY: 0,
      zoomDelta: 0,
      hasTap: false,
      tapX: 0,
      tapY: 0,
      activePointers: 0,
    };
    const baseApi = createScriptApi({ getScene: () => scene, getInputState: () => inputState });
    // Extend input with keyboard state for player-wasd (holding D + W -> +X, -Z normalized)
    const api = Object.freeze({
      ...baseApi,
      input: Object.freeze({
        keys: new Set(['KeyD']),
      }),
    });

    const runner = createScriptRunner({ api });
    const handlers = compileEntityScripts(world);
    assert.equal(handlers.length, 5);
    for (const handler of handlers) {
      runner.register(handler.id, handler);
    }

    runner.start();
    const ticks = 10;
    const dt = 0.05; // total elapsed = 0.5s
    for (let i = 0; i < ticks; i += 1) {
      runner.update(dt);
    }

    return {
      hero: api.entities.get('hero'),
      drone: api.entities.get('drone'),
      patroller: api.entities.get('patroller'),
      orbiter: api.entities.get('orbiter'),
      player: api.entities.get('player'),
    };
  }

  const runA = runSimulation();
  const runB = runSimulation();

  // Exact deterministic match between runs
  assert.deepEqual(runA, runB);

  // Elapsed = 0.5s
  // 1) rotator: angle = (PI/2) * 0.5 = PI/4 -> qy = sin(PI/8), qw = cos(PI/8)
  approxEqual(runA.hero.rotation[0], 0);
  approxEqual(runA.hero.rotation[1], Math.sin(Math.PI / 8));
  approxEqual(runA.hero.rotation[2], 0);
  approxEqual(runA.hero.rotation[3], Math.cos(Math.PI / 8));

  // 2) floating-bob: origin y = 1, offsetY = sin(0.5 * PI) * 2 = 2 -> y = 3
  approxEqual(runA.drone.position[0], 5);
  approxEqual(runA.drone.position[1], 3);
  approxEqual(runA.drone.position[2], -2);

  // 3) patrol-loop along Z: origin z = 3, offset = sin(0.5 * PI/2) * 5 = sin(PI/4) * 5
  approxEqual(runA.patroller.position[0], 1);
  approxEqual(runA.patroller.position[1], 0);
  approxEqual(runA.patroller.position[2], 3 + Math.sin(Math.PI / 4) * 5);

  // 4) orbit-anchor: anchor = [10, 4, 0], angle = PI/4, radius = 4
  approxEqual(runA.orbiter.position[0], 10 + Math.cos(Math.PI / 4) * 4);
  approxEqual(runA.orbiter.position[1], 4);
  approxEqual(runA.orbiter.position[2], Math.sin(Math.PI / 4) * 4);

  // 5) player-wasd: holding KeyD (+X) at moveSpeed=10 for 0.5s -> x = 5, z = 0
  approxEqual(runA.player.position[0], 5);
  approxEqual(runA.player.position[1], 0);
  approxEqual(runA.player.position[2], 0);
});

test('player-wasd also works with standard createScriptApi panDeltaX/panDeltaY', () => {
  let world = makeWorldSpec();
  world = attachScriptToEntity(world, 'hero', {
    templateId: 'player-wasd',
    params: { moveSpeed: 4.0 },
  }).worldSpec;

  const scene = buildScene(world);
  const inputState = {
    orbitDeltaX: 0,
    orbitDeltaY: 0,
    panDeltaX: 0,
    panDeltaY: -1,
    zoomDelta: 0,
    hasTap: false,
    tapX: 0,
    tapY: 0,
    activePointers: 0,
  };
  const api = createScriptApi({ getScene: () => scene, getInputState: () => inputState });
  const runner = createScriptRunner({ api });
  const [handler] = compileEntityScripts(world);
  runner.register(handler.id, handler);

  runner.start();
  runner.update(0.5);

  const hero = api.entities.get('hero');
  approxEqual(hero.position[0], 0);
  approxEqual(hero.position[1], 2);
  approxEqual(hero.position[2], -2);
});

test('error isolation: a throwing custom script never crashes the editor or blocks healthy scripts', () => {
  let world = makeWorldSpec();

  // Buggy script on hero throws on first update
  world = attachScriptToEntity(world, 'hero', {
    templateId: 'custom',
    name: 'Buggy Script',
    code: [
      'function onStart(api, entity, params) {}',
      'function onUpdate(api, entity, dt, params) {',
      '  throw new Error("kaboom in user script");',
      '}',
    ].join('\n'),
  }).worldSpec;

  // Healthy rotator script on drone
  world = attachScriptToEntity(world, 'drone', {
    templateId: 'rotator',
    params: { speed: 2.0 },
  }).worldSpec;

  // Disabled script should not be compiled at all
  world = attachScriptToEntity(world, 'drone', {
    templateId: 'custom',
    name: 'Disabled Thrower',
    code: 'function onStart() { throw new Error("should never run"); }',
    enabled: false,
  }).worldSpec;

  const scene = buildScene(world);
  const api = createScriptApi({ getScene: () => scene, getInputState: () => null });
  const caughtErrors = [];

  const handlers = compileEntityScripts(world, {
    onError(info) {
      caughtErrors.push(info);
    },
  });

  // Only the 2 enabled scripts are compiled
  assert.equal(handlers.length, 2);

  const runner = createScriptRunner({ api });
  for (const h of handlers) {
    runner.register(h.id, h);
  }

  runner.start();
  // Must not throw on repeated updates
  runner.update(0.25);
  runner.update(0.25);

  // Buggy script caught exactly once and marked faulted
  assert.equal(caughtErrors.length, 1);
  assert.equal(caughtErrors[0].entityId, 'hero');
  assert.equal(caughtErrors[0].phase, 'onUpdate');
  assert.match(caughtErrors[0].error.message, /kaboom in user script/);
  assert.equal(handlers[0].isFaulted(), true);

  // Healthy script on drone continued executing cleanly across both ticks (total dt = 0.5, angle = 1.0)
  assert.equal(handlers[1].isFaulted(), false);
  const drone = api.entities.get('drone');
  approxEqual(drone.rotation[1], Math.sin(0.5));
  approxEqual(drone.rotation[3], Math.cos(0.5));
});
