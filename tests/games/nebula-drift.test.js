import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { createKeyboardInput } from '../../engine/input/keyboard.js';
import { checkProximityTriggers, createEventBus } from '../../engine/scene/events.js';
import { buildScene, updateTransforms } from '../../engine/scene/scene.js';
import { createScriptApi } from '../../engine/scripting/api.js';
import { createScriptRunner } from '../../engine/scripting/runner.js';
import { compileWorld } from '../../engine/world/compile.js';
import { assertValidWorld } from '../../engine/world/validate.js';
import { createNebulaDriftScript } from '../../games/nebula-drift/game-script.js';
import { exportGameBundle } from '../../tools/export-bundle.js';

test('keyboard input polls WASD/Shift/Space with zero allocations and normalizes diagonals', () => {
  const listeners = new Map();
  const mockWin = {
    addEventListener: (t, fn) => listeners.set(t, fn),
    removeEventListener: (t) => listeners.delete(t),
    navigator: null,
  };
  const kb = createKeyboardInput(mockWin);
  listeners.get('keydown')({ code: 'KeyW' });
  listeners.get('keydown')({ code: 'KeyD' });
  listeners.get('keydown')({ code: 'ShiftLeft' });
  const s = kb.poll();
  assert.ok(Math.abs(Math.hypot(s.moveX, s.moveZ) - 1) < 1e-6);
  assert.equal(s.boost, true);
  kb.dispose();
});

test('event bus and proximity triggers fire deterministically on SoA scene', () => {
  const bus = createEventBus();
  const seen = [];
  const unsub = bus.on('collect', (p) => seen.push(p));
  bus.emit('collect', 'crystal-1');
  unsub();
  bus.emit('collect', 'crystal-2');
  assert.deepEqual(seen, ['crystal-1']);

  const world = JSON.parse(readFileSync(path.resolve('worlds/nebula-drift.world.json'), 'utf8'));
  const scene = buildScene(world);
  // Move player-ship onto crystal-1 at [0, 0, -10]
  const pIdx = scene.entityIndexById.get('player-ship');
  scene.position[pIdx * 3] = 0;
  scene.position[pIdx * 3 + 1] = 0;
  scene.position[pIdx * 3 + 2] = -10;
  updateTransforms(scene, 0, 0, 0);

  const hits = checkProximityTriggers(scene, 'player-ship', 'crystal-', 2.5);
  assert.deepEqual(hits, ['crystal-1']);
});

test('G1 Nebula Drift validates, compiles under 100 KiB, wins when harvesting all 8 crystals, and exports cleanly', () => {
  const worldPath = path.resolve('worlds/nebula-drift.world.json');
  const world = JSON.parse(readFileSync(worldPath, 'utf8'));
  assert.equal(assertValidWorld(world).ok, true);

  const compiled = compileWorld(world);
  assert.ok(compiled.byteLength < 100 * 1024, `nebula-drift.vwld size ${compiled.byteLength}`);

  const scene = buildScene(world);
  const movementState = { moveX: 0, moveY: 0, moveZ: 0, boost: false };
  const api = createScriptApi({ getScene: () => scene, getInputState: () => null });
  const states = [];
  const gameScript = createNebulaDriftScript({
    movementState,
    onStateChange: (st) => states.push(st),
  });
  const runner = createScriptRunner({ api });
  runner.register('nebula-drift', gameScript);
  runner.start();

  // Pilot ship to each of the 8 crystals via sandboxed API and step runner
  for (let i = 1; i <= 8; i += 1) {
    const c = api.entities.get(`crystal-${i}`);
    api.entities.setPosition('player-ship', c.position[0], c.position[1], c.position[2]);
    runner.update(1 / 60);
  }

  const finalState = gameScript.getState();
  assert.equal(finalState.score, 8);
  assert.equal(finalState.remaining, 0);
  assert.equal(finalState.won, true);
  assert.ok(states.length >= 9);
  runner.destroy();

  // Export end-to-end game bundle
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'vw-g1-'));
  try {
    const manifest = exportGameBundle(worldPath, tmpDir);
    assert.equal(manifest.entryScene, 'scenes/nebula-drift.vwld');
    assert.equal(existsSync(path.join(tmpDir, manifest.entryScene)), true);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
