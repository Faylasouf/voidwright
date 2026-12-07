import assert from 'node:assert/strict';
import test from 'node:test';

import { buildScene } from '../../engine/scene/scene.js';
import { createScriptApi, isApiVersionSupported, SCRIPT_API_VERSION } from '../../engine/scripting/api.js';
import { createScriptRunner } from '../../engine/scripting/runner.js';

function makeTestScene() {
  return buildScene({
    format: 'voidwright-world',
    version: '1.0',
    sky: { seed: 1, baseColor: '#05020f' },
    stars: { seed: 1, count: 10, minRadius: 10, maxRadius: 20, palette: ['#ffffff'], size: 1 },
    materials: [{ id: 'm', kind: 'lit', color: '#ffffff' }],
    meshes: [],
    entities: [
      { id: 'hero', prim: 'box', material: 'm', position: [0, 0, 0], scale: 1 },
    ],
  });
}

test('M9.1 & M9.2: scripts run deterministically, mutate entities through versioned API, and isolate errors', () => {
  const scene = makeTestScene();
  const inputState = { orbitDeltaX: 3, orbitDeltaY: 0, panDeltaX: 0, panDeltaY: 0, zoomDelta: 0, hasTap: true, tapX: 40, tapY: 50, activePointers: 1 };
  const api = createScriptApi({ getScene: () => scene, getInputState: () => inputState });

  assert.equal(api.version, SCRIPT_API_VERSION);
  assert.equal(isApiVersionSupported('1.0'), true);
  assert.equal(isApiVersionSupported('2.0'), false);
  assert.equal('document' in api, false);
  assert.equal('window' in api, false);
  assert.equal('fetch' in api, false);

  const trace = [];
  const errors = [];
  const runner = createScriptRunner({
    api,
    onScriptError(id, phase, err) {
      errors.push(`${id}:${phase}:${err.message}`);
    },
  });

  runner.register('mover', {
    onStart(a) {
      trace.push(`start:mover:${a.entities.list().join(',')}`);
    },
    onUpdate(a, dt) {
      const ent = a.entities.get('hero');
      a.entities.setPosition('hero', ent.position[0] + dt * 10, ent.position[1], ent.position[2]);
      trace.push('update:mover');
    },
    onDestroy() {
      trace.push('destroy:mover');
    },
  });

  runner.register('buggy', {
    onUpdate() {
      throw new Error('boom');
    },
  });

  runner.register('observer', {
    onUpdate(a) {
      trace.push(`update:observer:tap=${a.input.hasTap}`);
    },
    onDestroy() {
      trace.push('destroy:observer');
    },
  });

  assert.throws(() => runner.register('future', {}, { apiVersion: '2.0' }), /Unsupported script API version/);

  runner.start();
  runner.update(0.5);
  runner.update(0.5);

  // Buggy script threw once and was disabled; mover and observer kept running cleanly
  assert.equal(errors.length, 1);
  assert.match(errors[0], /buggy:onUpdate:boom/);
  assert.equal(runner.getActiveCount(), 2);
  assert.equal(scene.position[0], 10);

  runner.destroy();
  assert.deepEqual(trace, [
    'start:mover:hero',
    'update:mover',
    'update:observer:tap=true',
    'update:mover',
    'update:observer:tap=true',
    'destroy:observer',
    'destroy:mover',
  ]);
});
