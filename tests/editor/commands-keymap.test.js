import assert from 'node:assert/strict';
import test from 'node:test';

import { createCommandRegistry, fuzzyScore } from '../../engine/editor/commands.js';
import { buildContextMenu } from '../../engine/editor/context-menu.js';
import { createKeymap, eventToChord, isEditableTarget, normalizeChord } from '../../engine/editor/keymap.js';
import {
  applyEnvironmentPreset,
  ENVIRONMENT_PRESETS,
  insertRigPreset,
  RIG_PRESETS,
} from '../../engine/editor/presets.js';
import { validateWorld } from '../../engine/world/validate.js';

function createBaseWorld() {
  return {
    format: 'voidwright-world',
    version: '1.0',
    meta: {
      name: 'Test Scene',
      author: 'Voidwright',
      version: '1.0.0',
    },
    sky: {
      seed: 1,
      baseColor: '#05020f',
    },
    stars: {
      seed: 2,
      count: 50,
      minRadius: 100,
      maxRadius: 500,
      size: 1.5,
      palette: ['#ffffff'],
    },
    materials: [],
    meshes: [],
    entities: [],
  };
}

test('keymap normalizes chords and KeyboardEvent-like objects canonically', () => {
  assert.equal(normalizeChord('Ctrl+Shift+Z'), 'ctrl+shift+z');
  assert.equal(normalizeChord('Shift+Ctrl+Z'), 'ctrl+shift+z');
  assert.equal(normalizeChord('Meta+K'), 'ctrl+k');
  assert.equal(normalizeChord('Cmd+Option+Del'), 'ctrl+alt+delete');
  assert.equal(normalizeChord('Esc'), 'escape');
  assert.equal(normalizeChord('Space'), 'space');
  assert.equal(normalizeChord('Ctrl'), '');
  assert.equal(normalizeChord(''), '');

  assert.equal(eventToChord({ key: 'Z', ctrlKey: true, shiftKey: true }), 'ctrl+shift+z');
  assert.equal(eventToChord({ key: 'k', metaKey: true }), 'ctrl+k');
  assert.equal(eventToChord({ key: ' ', altKey: true }), 'alt+space');
  assert.equal(eventToChord({ key: 'Shift', shiftKey: true }), '');
  assert.equal(eventToChord({ key: 'Control', ctrlKey: true }), '');
  assert.equal(eventToChord(null), '');
});

test('keymap detects editable targets and suppresses shortcuts unless allowInInput is true', () => {
  assert.equal(isEditableTarget({ tagName: 'INPUT' }), true);
  assert.equal(isEditableTarget({ tagName: 'textarea' }), true);
  assert.equal(isEditableTarget({ tagName: 'SELECT' }), true);
  assert.equal(isEditableTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(isEditableTarget({ tagName: 'DIV', contentEditable: 'true' }), true);
  assert.equal(isEditableTarget({ tagName: 'CANVAS', isContentEditable: false }), false);
  assert.equal(isEditableTarget(null), false);

  const km = createKeymap();
  km.bind('F', 'entity.focus');
  km.bind('Meta+K', 'palette.open', { allowInInput: true });

  // Canvas target resolves both
  assert.equal(km.resolve({ key: 'f', target: { tagName: 'CANVAS' } }), 'entity.focus');
  assert.equal(km.resolve({ key: 'k', metaKey: true, target: { tagName: 'CANVAS' } }), 'palette.open');

  // Input target suppresses normal shortcut, allows allowInInput shortcut
  assert.equal(km.resolve({ key: 'f', target: { tagName: 'INPUT' } }), null);
  assert.equal(km.resolve({ key: 'f', target: { tagName: 'DIV', isContentEditable: true } }), null);
  assert.equal(km.resolve({ key: 'k', ctrlKey: true, target: { tagName: 'INPUT' } }), 'palette.open');
});

test('keymap supports bind, unbind, getBindings, and conflict detection', () => {
  const km = createKeymap();
  km.bind('Ctrl+D', 'entity.duplicate');
  km.bind('Meta+D', 'debug.dump');
  km.bind('Ctrl+Z', 'edit.undo');

  const conflicts = km.detectConflicts();
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].chord, 'ctrl+d');
  assert.deepEqual(conflicts[0].commands, ['entity.duplicate', 'debug.dump']);

  // Most recently bound command wins on conflict
  assert.equal(km.resolve({ key: 'd', ctrlKey: true }), 'debug.dump');

  // Unbind conflicting command clears conflict
  assert.equal(km.unbind('ctrl+d', 'debug.dump'), true);
  assert.deepEqual(km.detectConflicts(), []);
  assert.equal(km.resolve({ key: 'd', ctrlKey: true }), 'entity.duplicate');

  // Unbind entire chord
  assert.equal(km.unbind('ctrl+d'), true);
  assert.equal(km.unbind('ctrl+d'), false);
  assert.equal(km.resolve({ key: 'd', ctrlKey: true }), null);

  const bindings = km.getBindings();
  assert.deepEqual(bindings, [{ chord: 'ctrl+z', commandId: 'edit.undo', allowInInput: false }]);
});

test('command registry registers, lists, executes, unregisters, and ranks fuzzy search deterministically', () => {
  // Direct fuzzyScore properties
  assert.equal(fuzzyScore('xyz', 'Duplicate Entity'), 0);
  assert.equal(fuzzyScore('', 'Duplicate Entity'), 0);
  assert.ok(fuzzyScore('dup', 'Duplicate Entity') > fuzzyScore('dup', 'Debug Up'));
  assert.ok(fuzzyScore('rt', 'Reset Transform') > fuzzyScore('rt', 'Orbit'));
  assert.equal(fuzzyScore('rt', 'Reset Transform'), fuzzyScore('rt', 'Reset Transform'));

  const reg = createCommandRegistry();
  let executedCtx = null;

  reg.register({
    id: 'entity.duplicate',
    label: 'Duplicate Entity',
    category: 'Entity',
    shortcut: 'Ctrl+D',
    keywords: ['clone', 'copy'],
    run: (ctx) => {
      executedCtx = ctx;
      return 'duplicated';
    },
  });
  reg.register({
    id: 'entity.reset-transform',
    label: 'Reset Transform',
    category: 'Entity',
    keywords: ['zero', 'origin'],
    run: () => 'reset',
  });
  reg.register({
    id: 'camera.orbit',
    label: 'Orbit Camera',
    category: 'Camera',
    keywords: ['rotate', 'view'],
    run: () => 'orbit',
  });
  reg.register({
    id: 'scene.save',
    label: 'Save World',
    category: 'Scene',
    shortcut: 'Ctrl+S',
    keywords: ['export', 'disk'],
    run: () => 'saved',
  });

  assert.equal(reg.list().length, 4);
  assert.equal(reg.execute('entity.duplicate', { id: 'e1' }), 'duplicated');
  assert.deepEqual(executedCtx, { id: 'e1' });
  assert.throws(() => reg.execute('missing.cmd'), /Unknown command/);

  // Word-boundary initials "rt" should rank "Reset Transform" above "Orbit Camera"
  const rtResults = reg.search('rt', 5);
  assert.ok(rtResults.length >= 2);
  assert.equal(rtResults[0].id, 'entity.reset-transform');

  // Keyword match ("clone" -> Duplicate Entity)
  const cloneResults = reg.search('clone');
  assert.equal(cloneResults.length, 1);
  assert.equal(cloneResults[0].id, 'entity.duplicate');

  // Empty query returns deterministically sorted list capped by limit
  assert.equal(reg.search('', 2).length, 2);

  // Unregister
  assert.equal(reg.unregister('camera.orbit'), true);
  assert.equal(reg.unregister('camera.orbit'), false);
  assert.equal(reg.list().length, 3);
});

test('context menu builds structured items for entity, viewport, and hierarchy-empty states', () => {
  const entityMenu = buildContextMenu('entity', {
    selectionCount: 1,
    canPaste: true,
    canUndo: false,
    canRedo: false,
    isPlaying: false,
  });
  const byId = (items) => new Map(items.map((item) => [item.id, item]));
  const em = byId(entityMenu);

  assert.equal(em.get('entity.focus')?.shortcut, 'F');
  assert.equal(em.get('entity.focus')?.disabled, false);
  assert.equal(em.get('entity.duplicate')?.shortcut, 'Ctrl+D');
  assert.equal(em.get('entity.duplicate')?.disabled, false);
  assert.equal(em.get('entity.copy')?.shortcut, 'Ctrl+C');
  assert.equal(em.get('entity.paste')?.shortcut, 'Ctrl+V');
  assert.equal(em.get('entity.paste')?.disabled, false);
  assert.equal(em.get('entity.reset-transform')?.disabled, false);
  assert.equal(em.get('entity.delete')?.shortcut, 'Del');
  assert.ok(entityMenu.some((item) => item.separator === true));

  // Playing disables destructive/mutating actions while Focus & Copy remain available
  const playingEntityMenu = byId(buildContextMenu('entity', {
    selectionCount: 1,
    canPaste: true,
    isPlaying: true,
  }));
  assert.equal(playingEntityMenu.get('entity.focus')?.disabled, false);
  assert.equal(playingEntityMenu.get('entity.copy')?.disabled, false);
  assert.equal(playingEntityMenu.get('entity.duplicate')?.disabled, true);
  assert.equal(playingEntityMenu.get('entity.delete')?.disabled, true);
  assert.equal(playingEntityMenu.get('entity.reset-transform')?.disabled, true);

  // Viewport menu includes Add primitives/light, Paste, Undo/Redo, Focus
  const vpMenu = byId(buildContextMenu('viewport', {
    selectionCount: 0,
    canPaste: false,
    canUndo: true,
    canRedo: false,
    isPlaying: false,
  }));
  assert.equal(vpMenu.get('entity.add-sphere')?.disabled, false);
  assert.equal(vpMenu.get('entity.add-box')?.disabled, false);
  assert.equal(vpMenu.get('entity.add-ring')?.disabled, false);
  assert.equal(vpMenu.get('entity.add-light')?.disabled, false);
  assert.equal(vpMenu.get('entity.paste')?.disabled, true);
  assert.equal(vpMenu.get('edit.undo')?.disabled, false);
  assert.equal(vpMenu.get('edit.redo')?.disabled, true);
  assert.equal(vpMenu.get('entity.focus')?.disabled, true);

  // Hierarchy-empty menu has Add items + edit items, no Focus
  const hierMenu = byId(buildContextMenu('hierarchy-empty', {
    canPaste: true,
    canUndo: true,
    canRedo: true,
    isPlaying: false,
  }));
  assert.equal(hierMenu.has('entity.add-sphere'), true);
  assert.equal(hierMenu.has('entity.focus'), false);
  assert.equal(hierMenu.get('entity.paste')?.disabled, false);
  assert.equal(hierMenu.get('edit.redo')?.disabled, false);

  assert.throws(() => buildContextMenu('invalid-target', {}), RangeError);
});

test('all environment presets produce valid Voidwright v1.0 worlds without mutating input', () => {
  const expectedKeys = ['studio-dark', 'deep-nebula', 'golden-horizon', 'abyssal-void'];
  assert.deepEqual(Object.keys(ENVIRONMENT_PRESETS), expectedKeys);

  const original = createBaseWorld();
  const originalSnapshot = JSON.stringify(original);

  for (const key of expectedKeys) {
    const applied = applyEnvironmentPreset(original, key);
    assert.notEqual(applied, original);
    assert.notEqual(applied.sky, original.sky);
    assert.notEqual(applied.stars, original.stars);

    const validation = validateWorld(applied);
    assert.equal(validation.ok, true, `Preset "${key}" failed validation: ${validation.errors.join('; ')}`);
    assert.deepEqual(validation.warnings, [], `Preset "${key}" emitted warnings: ${validation.warnings.join('; ')}`);
  }

  assert.equal(JSON.stringify(original), originalSnapshot);
  assert.throws(() => applyEnvironmentPreset(original, 'nonexistent-env'), /Unknown environment preset/);
});

test('all rig presets insert valid Voidwright v1.0 entities/materials/lights with unique IDs on repeat', () => {
  const expectedRigs = ['three-point-lights', 'orbit-showcase', 'grid-arena'];
  assert.deepEqual(Object.keys(RIG_PRESETS), expectedRigs);

  const original = createBaseWorld();
  const originalSnapshot = JSON.stringify(original);

  for (const rigKey of expectedRigs) {
    const first = insertRigPreset(original, rigKey);
    assert.ok(first.addedIds.length > 0);
    const v1 = validateWorld(first.worldSpec);
    assert.equal(v1.ok, true, `Rig "${rigKey}" first insert failed: ${v1.errors.join('; ')}`);

    // Insert the same rig a second time and verify unique IDs + schema validity
    const second = insertRigPreset(first.worldSpec, rigKey);
    assert.equal(second.addedIds.length, first.addedIds.length);
    const allAdded = new Set([...first.addedIds, ...second.addedIds]);
    assert.equal(allAdded.size, first.addedIds.length + second.addedIds.length);

    const v2 = validateWorld(second.worldSpec);
    assert.equal(v2.ok, true, `Rig "${rigKey}" second insert failed: ${v2.errors.join('; ')}`);
  }

  assert.equal(JSON.stringify(original), originalSnapshot);
  assert.throws(() => insertRigPreset(original, 'unknown-rig'), /Unknown rig preset/);
});
