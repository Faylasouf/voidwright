import assert from 'node:assert/strict';
import test from 'node:test';

import { HOME_NEBULA_WORLD } from '../../engine/world/starter-world.js';
import { validateWorld } from '../../engine/world/validate.js';
import { createAudioMixer } from '../../engine/audio/mixer.js';
import {
  AUDIO_CLIP_CATALOG,
  createAudioStudio,
  listSceneAudioEmitters,
} from '../../engine/editor/audio-studio.js';
import {
  LIGHT_PRESET_TYPES,
  addLightEntity,
  updateEntityLight,
  updateMaterialEmission,
  updateShadowSettings,
} from '../../engine/editor/lighting-controls.js';
import {
  PROCEDURAL_TEXTURES,
  addUploadedTexture,
  assignTextureToMaterial,
  buildTextureCatalog,
  removeTexture,
} from '../../engine/editor/texture-library.js';

function makeBaseWorld() {
  const world = structuredClone(HOME_NEBULA_WORLD);
  world.materials = [
    { id: 'mat-hull', kind: 'lit', color: '#8899aa', roughness: 0.6 },
    { id: 'mat-trim', kind: 'lit', color: '#445566', roughness: 0.4 },
  ];
  world.entities = [
    {
      id: 'ship-1',
      name: 'Explorer',
      prim: 'box',
      material: 'mat-hull',
      position: [0, 0, 0],
      audio: { clip: 'thrust', loop: true, volume: 0.7, maxDistance: 40 },
    },
    {
      id: 'beacon-1',
      name: 'Beacon',
      prim: 'sphere',
      material: 'mat-trim',
      position: [10, 2, -5],
      audio: { clip: 'chime', loop: true, volume: 0.4 },
    },
    {
      id: 'rock-1',
      name: 'Asteroid',
      prim: 'sphere',
      material: 'mat-hull',
      position: [-4, 1, 3],
    },
  ];
  return world;
}

function createAudioMocks() {
  const calls = [];
  let activePreset = null;

  const audioContext = {
    unlock() {
      calls.push({ target: 'ctx', fn: 'unlock' });
      return Promise.resolve(true);
    },
  };

  const mixer = createAudioMixer(null, { storage: null });

  const synth = {
    playClick(opts) { calls.push({ target: 'synth', fn: 'playClick', opts }); return true; },
    playPickup(opts) { calls.push({ target: 'synth', fn: 'playPickup', opts }); return true; },
    playLaser(opts) { calls.push({ target: 'synth', fn: 'playLaser', opts }); return true; },
    playExplosion(opts) { calls.push({ target: 'synth', fn: 'playExplosion', opts }); return true; },
    playThrusterPulse(opts) { calls.push({ target: 'synth', fn: 'playThrusterPulse', opts }); return true; },
  };

  const ambient = {
    start(preset) {
      calls.push({ target: 'ambient', fn: 'start', preset });
      activePreset = preset;
      return true;
    },
    stop() {
      calls.push({ target: 'ambient', fn: 'stop' });
      activePreset = null;
    },
    getActivePreset: () => activePreset,
  };

  return { calls, audioContext, mixer, synth, ambient };
}

test('Audio Studio catalog lists all SFX and Ambient clips and filters by category', () => {
  const studio = createAudioStudio(createAudioMocks());
  const all = studio.listClips();
  const sfx = studio.listClips('sfx');
  const ambient = studio.listClips('ambient');

  assert.equal(all.length, AUDIO_CLIP_CATALOG.length);
  assert.deepEqual(
    sfx.map((c) => c.id),
    ['chime', 'laser', 'thrust', 'impact', 'explosion', 'ui-click', 'pickup'],
  );
  assert.deepEqual(
    ambient.map((c) => c.id),
    ['space-drone', 'nebula-chimes'],
  );
  assert.deepEqual(studio.listClips('nonexistent'), []);
});

test('Audio Studio previews SFX and Ambient clips lazily unlocking audio and stopping ambient', () => {
  const mocks = createAudioMocks();
  const studio = createAudioStudio(mocks);

  for (const clipId of ['chime', 'laser', 'thrust', 'impact', 'explosion', 'ui-click', 'pickup']) {
    const res = studio.previewClip(clipId);
    assert.equal(res.ok, true, `expected ${clipId} preview to succeed`);
    assert.equal(res.clipId, clipId);
  }

  const unlockCount = mocks.calls.filter((c) => c.target === 'ctx' && c.fn === 'unlock').length;
  assert.equal(unlockCount, 7);
  assert.equal(mocks.calls.some((c) => c.fn === 'playLaser'), true);
  assert.equal(mocks.calls.some((c) => c.fn === 'playThrusterPulse'), true);
  assert.equal(mocks.calls.some((c) => c.fn === 'playClick'), true);
  assert.equal(mocks.calls.some((c) => c.fn === 'playExplosion'), true);

  assert.equal(studio.isAmbientPlaying(), false);
  const amb1 = studio.previewClip('space-drone');
  assert.equal(amb1.ok, true);
  assert.equal(amb1.clipId, 'space-drone');
  assert.equal(studio.isAmbientPlaying(), true);

  const amb2 = studio.previewClip('nebula-chimes');
  assert.equal(amb2.ok, true);
  assert.equal(studio.getMixerState().activeAmbientClip, 'nebula-chimes');

  studio.stopAmbient();
  assert.equal(studio.isAmbientPlaying(), false);
  assert.equal(studio.getMixerState().activeAmbientClip, null);

  const bad = studio.previewClip('does-not-exist');
  assert.equal(bad.ok, false);
  assert.equal(bad.clipId, 'does-not-exist');
});

test('Audio Studio manages 4 mixer buses, clamping, mute toggle, and scene audio emitters', () => {
  const mocks = createAudioMocks();
  const studio = createAudioStudio(mocks);

  assert.equal(studio.setBusVolume('master', 0.65), true);
  assert.equal(studio.setBusVolume('sfx', 1.5), true);
  assert.equal(studio.setBusVolume('music', 0.42), true);
  assert.equal(studio.setBusVolume('ambient', -0.2), true);
  assert.equal(studio.setBusVolume('invalid-bus', 0.5), false);
  assert.equal(studio.setBusVolume('sfx', Number.NaN), false);

  assert.equal(studio.getBusVolume('master'), 0.65);
  assert.equal(studio.getBusVolume('sfx'), 1);
  assert.equal(studio.getBusVolume('music'), 0.42);
  assert.equal(studio.getBusVolume('ambient'), 0);
  assert.equal(studio.getBusVolume('invalid-bus'), 0);

  assert.equal(studio.isMuted(), false);
  assert.equal(studio.toggleMute(), true);
  assert.equal(studio.isMuted(), true);
  assert.equal(studio.toggleMute(), false);

  const state = studio.getMixerState();
  assert.equal(state.master, 0.65);
  assert.equal(state.sfx, 1);
  assert.equal(state.music, 0.42);
  assert.equal(state.ambient, 0);
  assert.equal(state.muted, false);

  const world = makeBaseWorld();
  const emitters = studio.listSceneAudioEmitters(world);
  assert.equal(emitters.length, 2);
  assert.deepEqual(emitters.map((e) => e.entityId), ['ship-1', 'beacon-1']);
  assert.equal(emitters[0].audio.clip, 'thrust');
  assert.deepEqual(listSceneAudioEmitters(null), []);
});

test('Lighting Controls add Sun, Point, and Spot lights and enforce max 8 lights cap', () => {
  assert.deepEqual([...LIGHT_PRESET_TYPES], ['sun', 'point', 'spot']);

  let world = makeBaseWorld();
  const originalSnapshot = JSON.stringify(world);

  const sunRes = addLightEntity(world, 'sun', {
    position: [10, 25, 10],
    color: '#ffeecc',
    intensity: 2.5,
    direction: [-1, -2, -1],
  });
  assert.equal(sunRes.ok, true);
  assert.ok(sunRes.entityId);
  assert.equal(JSON.stringify(world), originalSnapshot, 'input worldSpec must not be mutated');
  assert.equal(validateWorld(sunRes.worldSpec).ok, true);

  const sunEnt = sunRes.worldSpec.entities.find((e) => e.id === sunRes.entityId);
  assert.equal(sunEnt.light.type, 'sun');
  assert.equal(sunEnt.light.intensity, 2.5);
  assert.deepEqual(sunEnt.light.direction, [-1, -2, -1]);
  const sunMat = sunRes.worldSpec.materials.find((m) => m.id === sunEnt.material);
  assert.equal(sunMat.kind, 'emissive');

  const pointRes = addLightEntity(sunRes.worldSpec, 'point', {
    position: [2, 3, 4],
    color: '#aaccff',
    intensity: 1.8,
    range: 18,
  });
  assert.equal(pointRes.ok, true);
  const pointEnt = pointRes.worldSpec.entities.find((e) => e.id === pointRes.entityId);
  assert.equal(pointEnt.light.type, 'point');
  assert.equal(pointEnt.light.range, 18);

  const spotRes = addLightEntity(pointRes.worldSpec, 'spot', {
    position: [0, 8, 2],
    color: '#ffffff',
    intensity: 3.0,
    direction: [0, -1, 0],
    range: 35,
    spotAngle: 40,
  });
  assert.equal(spotRes.ok, true);
  const spotEnt = spotRes.worldSpec.entities.find((e) => e.id === spotRes.entityId);
  assert.equal(spotEnt.light.type, 'spot');
  assert.equal(spotEnt.light.spotAngle, 40);

  world = spotRes.worldSpec;
  for (let i = 0; i < 5; i += 1) {
    const res = addLightEntity(world, 'point', { position: [i, 4, 0] });
    assert.equal(res.ok, true);
    world = res.worldSpec;
  }

  // 9th light must be rejected by the max-8 cap
  const ninth = addLightEntity(world, 'point', { position: [9, 4, 0] });
  assert.equal(ninth.ok, false);
  assert.match(ninth.errors[0], /max \(8\)/);
});

test('Lighting Controls update/remove entity light, shadow settings, and material emissionStrength', () => {
  const base = makeBaseWorld();
  const added = addLightEntity(base, 'point', { color: '#ffffff', intensity: 1.0, range: 15 });
  assert.equal(added.ok, true);

  const updated = updateEntityLight(added.worldSpec, added.entityId, {
    type: 'spot',
    color: '#ff8844',
    intensity: 4.5,
    direction: [0, -1, -0.5],
    range: 40,
    spotAngle: 28,
  });
  assert.equal(updated.ok, true);
  const lightEnt = updated.worldSpec.entities.find((e) => e.id === added.entityId);
  assert.equal(lightEnt.light.type, 'spot');
  assert.equal(lightEnt.light.color, '#ff8844');
  assert.equal(lightEnt.light.intensity, 4.5);
  assert.equal(lightEnt.light.spotAngle, 28);

  const invalidLight = updateEntityLight(updated.worldSpec, added.entityId, { spotAngle: 200 });
  assert.equal(invalidLight.ok, false);

  const removed = updateEntityLight(updated.worldSpec, added.entityId, null);
  assert.equal(removed.ok, true);
  const strippedEnt = removed.worldSpec.entities.find((e) => e.id === added.entityId);
  assert.equal(strippedEnt.light, undefined);

  // Shadow settings
  const shadowOk = updateShadowSettings(removed.worldSpec, {
    enabled: true,
    quality: 'high',
    intensity: 0.85,
    bias: 0.0015,
    softness: 2.0,
    range: 90,
  });
  assert.equal(shadowOk.ok, true);
  assert.equal(shadowOk.worldSpec.shadows.quality, 'high');
  assert.equal(shadowOk.worldSpec.shadows.intensity, 0.85);
  assert.equal(shadowOk.worldSpec.shadows.range, 90);

  const shadowOff = updateShadowSettings(shadowOk.worldSpec, { quality: 'off' });
  assert.equal(shadowOff.ok, true);
  assert.equal(shadowOff.worldSpec.shadows.quality, 'off');
  assert.equal(shadowOff.worldSpec.shadows.enabled, false);

  assert.equal(updateShadowSettings(shadowOk.worldSpec, { quality: 'ultra' }).ok, false);
  assert.equal(updateShadowSettings(shadowOk.worldSpec, { intensity: 1.5 }).ok, false);

  // Material emissionStrength
  const emissiveRes = updateMaterialEmission(shadowOk.worldSpec, 'mat-hull', 3.5);
  assert.equal(emissiveRes.ok, true);
  const hullMat = emissiveRes.worldSpec.materials.find((m) => m.id === 'mat-hull');
  assert.equal(hullMat.emissionStrength, 3.5);
  assert.equal(hullMat.kind, 'emissive');

  const zeroEmission = updateMaterialEmission(emissiveRes.worldSpec, 'mat-hull', 0);
  assert.equal(zeroEmission.ok, true);
  assert.equal(zeroEmission.worldSpec.materials.find((m) => m.id === 'mat-hull').emissionStrength, 0);

  assert.equal(updateMaterialEmission(emissiveRes.worldSpec, 'mat-hull', 11).ok, false);
  assert.equal(updateMaterialEmission(emissiveRes.worldSpec, 'mat-hull', -1).ok, false);
  assert.equal(updateMaterialEmission(emissiveRes.worldSpec, 'missing-mat', 2).ok, false);
});

test('Texture Library builds procedural + uploaded catalog, validates data URIs, assigns/clears, and guards deletion', () => {
  const base = makeBaseWorld();
  const initialCatalog = buildTextureCatalog(base);
  assert.equal(initialCatalog.length, PROCEDURAL_TEXTURES.length);
  assert.deepEqual(
    initialCatalog.map((t) => t.id),
    ['proc:checker', 'proc:grid', 'proc:noise', 'proc:metal', 'proc:brick'],
  );

  // Reject invalid data URIs
  assert.equal(addUploadedTexture(base, { dataUri: 'https://example.com/tex.png' }).ok, false);
  assert.equal(addUploadedTexture(base, { dataUri: 'data:text/plain;base64,SGVsbG8=' }).ok, false);
  assert.equal(addUploadedTexture(base, { id: 'proc:custom', dataUri: 'data:image/png;base64,AAAA' }).ok, false);

  // Add valid uploaded PNG texture
  const pngUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
  const upload = addUploadedTexture(base, {
    id: 'hull-albedo',
    name: 'Hull Albedo',
    mimeType: 'image/png',
    dataUri: pngUri,
  });
  assert.equal(upload.ok, true);
  assert.equal(upload.textureId, 'hull-albedo');
  assert.equal(upload.error, null);
  assert.equal(base.textures, undefined, 'input worldSpec must not be mutated');

  // Duplicate ID rejected
  assert.equal(addUploadedTexture(upload.worldSpec, { id: 'hull-albedo', dataUri: pngUri }).ok, false);

  // Combined catalog includes procedural + uploaded
  const combined = buildTextureCatalog(upload.worldSpec);
  assert.equal(combined.length, 6);
  assert.equal(combined.some((t) => t.id === 'hull-albedo' && t.source === 'uploaded'), true);

  // Assign procedural texture and uploaded texture with tiling
  const assignedProc = assignTextureToMaterial(upload.worldSpec, 'mat-trim', 'proc:metal', { tiling: [4, 2] });
  assert.equal(assignedProc.ok, true);
  assert.equal(assignedProc.material.texture, 'proc:metal');
  assert.deepEqual(assignedProc.material.textureTiling, [4, 2]);

  const assignedUpload = assignTextureToMaterial(assignedProc.worldSpec, 'mat-hull', 'hull-albedo', { tiling: [2, 2] });
  assert.equal(assignedUpload.ok, true);
  assert.equal(assignedUpload.material.texture, 'hull-albedo');

  // Invalid texture or tiling rejected
  assert.equal(assignTextureToMaterial(assignedUpload.worldSpec, 'mat-hull', 'unknown-tex').ok, false);
  assert.equal(assignTextureToMaterial(assignedUpload.worldSpec, 'mat-hull', 'proc:grid', { tiling: [0, 1] }).ok, false);

  // In-use deletion guard blocks removing referenced texture and procedural textures
  const blockedProc = removeTexture(assignedUpload.worldSpec, 'proc:metal');
  assert.equal(blockedProc.ok, false);

  const blockedInUse = removeTexture(assignedUpload.worldSpec, 'hull-albedo');
  assert.equal(blockedInUse.ok, false);
  assert.equal(blockedInUse.usageCount, 1);

  // Clear texture from material, then deletion succeeds
  const cleared = assignTextureToMaterial(assignedUpload.worldSpec, 'mat-hull', null);
  assert.equal(cleared.ok, true);
  assert.equal(cleared.material.texture, undefined);
  assert.equal(cleared.material.textureTiling, undefined);

  const removed = removeTexture(cleared.worldSpec, 'hull-albedo');
  assert.equal(removed.ok, true);
  assert.equal(buildTextureCatalog(removed.worldSpec).length, 5);
});
