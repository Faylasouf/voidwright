import assert from 'node:assert/strict';
import test from 'node:test';

import { HOME_NEBULA_WORLD } from '../../engine/world/starter-world.js';
import { validateWorld } from '../../engine/world/validate.js';
import {
  AUDIO_CLIP_CATALOG,
  createAudioStudio,
  importAudioClip,
  listAllClips,
  removeAudioClip,
} from '../../engine/editor/audio-studio.js';
import {
  CAMERA_MODES,
  addCameraEntity,
  addEmptyEntity,
  getMainCameraEntity,
  setMainCamera,
  updateCameraComponent,
} from '../../engine/editor/scene-objects.js';

function makeBaseWorld() {
  const world = structuredClone(HOME_NEBULA_WORLD);
  world.materials = [
    { id: 'mat-player', kind: 'lit', color: '#4488ff', roughness: 0.5 },
    { id: 'mat-prop', kind: 'lit', color: '#aaaaaa', roughness: 0.6 },
  ];
  world.entities = [
    {
      id: 'player-1',
      name: 'Player',
      prim: 'box',
      material: 'mat-player',
      position: [0, 1, 0],
    },
    {
      id: 'crate-1',
      name: 'Crate',
      prim: 'box',
      material: 'mat-prop',
      position: [3, 0, 2],
    },
  ];
  return world;
}

const SAMPLE_MP3_URI = 'data:audio/mpeg;base64,SUQzAwAAAAAAFlRJVDIAAAANAAADT3JiaXQgVGhlbWU=';
const SAMPLE_WAV_URI = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
const SAMPLE_OGG_URI = 'data:audio/ogg;base64,T2dnUwACAAAAAAAAAAA+AAAAAAAAAHc=';
const SAMPLE_WEBM_URI = 'data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibQ==';

test('AUDIO_CLIP_CATALOG items all have non-empty label and name properties', () => {
  assert.ok(AUDIO_CLIP_CATALOG.length >= 9);
  for (const clip of AUDIO_CLIP_CATALOG) {
    assert.equal(typeof clip.name, 'string');
    assert.equal(typeof clip.label, 'string');
    assert.ok(clip.name.trim().length > 0, `clip ${clip.id} must have non-empty name`);
    assert.ok(clip.label.trim().length > 0, `clip ${clip.id} must have non-empty label`);
  }

  const byId = new Map(AUDIO_CLIP_CATALOG.map((c) => [c.id, c]));
  assert.equal(byId.get('chime')?.label, 'Chime');
  assert.equal(byId.get('laser')?.label, 'Laser');
  assert.equal(byId.get('thrust')?.label, 'Thrust');
  assert.equal(byId.get('space-drone')?.label, 'Space Drone');
});

test('importAudioClip validates mp3/wav/ogg/webm data URIs, rejects invalid inputs, and lists built-in + custom clips', () => {
  const base = makeBaseWorld();
  const baseSnapshot = JSON.stringify(base);

  // Reject invalid URIs and parameters
  assert.equal(importAudioClip(base, { dataUri: 'https://example.com/sound.mp3' }).ok, false);
  assert.equal(importAudioClip(base, { dataUri: 'data:image/png;base64,AAAA' }).ok, false);
  assert.equal(importAudioClip(base, { dataUri: 'data:audio/flac;base64,AAAA' }).ok, false);
  assert.equal(importAudioClip(base, { dataUri: 'not-a-uri' }).ok, false);
  assert.equal(importAudioClip(base, { id: 'chime', dataUri: SAMPLE_MP3_URI }).ok, false);
  assert.equal(importAudioClip(base, { dataUri: SAMPLE_MP3_URI, durationSec: -2 }).ok, false);
  assert.equal(importAudioClip(base, { dataUri: SAMPLE_MP3_URI, mimeType: 'text/plain' }).ok, false);

  // Import MP3
  const mp3Res = importAudioClip(base, {
    id: 'bgm-orbit',
    name: 'Orbit Theme',
    mimeType: 'audio/mpeg',
    dataUri: SAMPLE_MP3_URI,
    durationSec: 42.5,
  });
  assert.equal(mp3Res.ok, true);
  assert.equal(mp3Res.error, null);
  assert.equal(mp3Res.clip.id, 'bgm-orbit');
  assert.equal(mp3Res.clip.name, 'Orbit Theme');
  assert.equal(mp3Res.clip.label, 'Orbit Theme');
  assert.equal(mp3Res.clip.mimeType, 'audio/mpeg');
  assert.equal(mp3Res.clip.durationSec, 42.5);
  assert.equal(JSON.stringify(base), baseSnapshot, 'input worldSpec must not be mutated');

  // Duplicate ID rejected
  assert.equal(importAudioClip(mp3Res.worldSpec, { id: 'bgm-orbit', dataUri: SAMPLE_WAV_URI }).ok, false);

  // Import WAV (auto-generated id, mimeType inferred from URI)
  const wavRes = importAudioClip(mp3Res.worldSpec, {
    name: 'Door Open',
    dataUri: SAMPLE_WAV_URI,
    durationSec: 1.2,
  });
  assert.equal(wavRes.ok, true);
  assert.equal(wavRes.clip.id, 'audio-1');
  assert.equal(wavRes.clip.mimeType, 'audio/wav');

  // Import OGG and WebM
  const oggRes = importAudioClip(wavRes.worldSpec, {
    id: 'voice-intro',
    name: 'Intro Voice',
    dataUri: SAMPLE_OGG_URI,
    durationSec: 5.0,
  });
  assert.equal(oggRes.ok, true);
  assert.equal(oggRes.clip.mimeType, 'audio/ogg');

  const webmRes = importAudioClip(oggRes.worldSpec, {
    id: 'wind-loop',
    name: 'Wind Loop',
    dataUri: SAMPLE_WEBM_URI,
    durationSec: 8.0,
  });
  assert.equal(webmRes.ok, true);
  assert.equal(webmRes.clip.mimeType, 'audio/webm');

  // listAllClips combines built-in + custom clips and supports category filters
  const all = listAllClips(webmRes.worldSpec);
  assert.equal(all.length, AUDIO_CLIP_CATALOG.length + 4);
  assert.equal(all.some((c) => c.id === 'bgm-orbit' && c.label === 'Orbit Theme' && c.source === 'imported'), true);
  assert.equal(all.some((c) => c.id === 'chime' && c.label === 'Chime' && c.source === 'builtin'), true);

  const customOnly = listAllClips(webmRes.worldSpec, 'custom');
  assert.deepEqual(
    customOnly.map((c) => c.id),
    ['bgm-orbit', 'audio-1', 'voice-intro', 'wind-loop'],
  );

  const sfxOnly = listAllClips(webmRes.worldSpec, 'sfx');
  assert.equal(sfxOnly.length, 7);
});

test('previewClip plays custom imported clips safely in Node, Web Audio mock, and HTMLAudioElement fallback', async () => {
  const base = makeBaseWorld();
  const imported = importAudioClip(base, {
    id: 'custom-fx',
    name: 'Custom FX',
    dataUri: SAMPLE_WAV_URI,
    durationSec: 0.5,
  });
  assert.equal(imported.ok, true);

  // 1. Pure Node mock-safe noop fallback
  const noopStudio = createAudioStudio({ audioContext: { unlock: () => Promise.resolve(true) } });
  const noopRes = noopStudio.previewClip('custom-fx', imported.worldSpec);
  assert.equal(noopRes.ok, true);
  assert.equal(noopRes.clipId, 'custom-fx');
  assert.equal(noopRes.source, 'imported');
  assert.equal(noopRes.backend, 'noop');

  // Unknown clip without/with worldSpec still fails cleanly
  assert.equal(noopStudio.previewClip('missing-clip', imported.worldSpec).ok, false);
  assert.equal(noopStudio.previewClip('custom-fx', null).ok, false);

  // 2. Web Audio decodeAudioData + BufferSource path
  let decodedBytes = 0;
  let startedSource = false;
  let connectedDest = false;
  const mockRawCtx = {
    destination: { id: 'dest' },
    createGain() {
      return { gain: { value: 1 }, connect() {} };
    },
    decodeAudioData(buf) {
      decodedBytes = buf.byteLength;
      return Promise.resolve({ duration: 0.5 });
    },
    createBufferSource() {
      return {
        buffer: null,
        connect(dest) {
          connectedDest = Boolean(dest);
        },
        start() {
          startedSource = true;
        },
      };
    },
  };
  const webAudioStudio = createAudioStudio({
    audioContext: {
      unlock: () => Promise.resolve(true),
      getRawContext: () => mockRawCtx,
    },
  });
  const waRes = webAudioStudio.previewClip('custom-fx', imported.worldSpec);
  assert.equal(waRes.ok, true);
  assert.equal(waRes.backend, 'webaudio');
  await Promise.resolve();
  assert.ok(decodedBytes > 0);
  assert.equal(connectedDest, true);
  assert.equal(startedSource, true);

  // 3. HTMLAudioElement fallback
  const originalAudio = globalThis.Audio;
  let htmlPlayedUri = null;
  let htmlVolume = null;
  try {
    globalThis.Audio = class MockAudio {
      constructor(src) {
        this.src = src;
        this.volume = 1;
      }
      play() {
        htmlPlayedUri = this.src;
        htmlVolume = this.volume;
        return Promise.resolve();
      }
    };
    const htmlStudio = createAudioStudio({ audioContext: { unlock: () => Promise.resolve(true) } });
    const htmlRes = htmlStudio.previewClip('custom-fx', imported.worldSpec);
    assert.equal(htmlRes.ok, true);
    assert.equal(htmlRes.backend, 'html-audio');
    assert.equal(htmlPlayedUri, SAMPLE_WAV_URI);
    assert.ok(typeof htmlVolume === 'number' && htmlVolume >= 0 && htmlVolume <= 1);
  } finally {
    if (originalAudio === undefined) delete globalThis.Audio;
    else globalThis.Audio = originalAudio;
  }
});

test('removeAudioClip blocks built-in and in-use clips and deletes unused custom clips', () => {
  const base = makeBaseWorld();
  const imported = importAudioClip(base, {
    id: 'engine-hum',
    name: 'Engine Hum',
    dataUri: SAMPLE_MP3_URI,
    durationSec: 3.5,
  });
  assert.equal(imported.ok, true);

  // Built-in clip cannot be deleted
  assert.equal(removeAudioClip(imported.worldSpec, 'chime').ok, false);

  // Attach custom clip to player-1
  const attachedWorld = structuredClone(imported.worldSpec);
  attachedWorld.entities[0].audio = { clip: 'engine-hum', loop: true, volume: 0.8 };

  const blocked = removeAudioClip(attachedWorld, 'engine-hum');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.usageCount, 1);
  assert.match(blocked.error, /attached to 1 entity/);

  // Detach from entity, then deletion succeeds
  const detachedWorld = structuredClone(attachedWorld);
  delete detachedWorld.entities[0].audio;

  const removed = removeAudioClip(detachedWorld, 'engine-hum');
  assert.equal(removed.ok, true);
  assert.equal(removed.clipId, 'engine-hum');
  assert.equal(removed.error, null);
  assert.equal(listAllClips(removed.worldSpec, 'custom').length, 0);
});

test('addEmptyEntity creates valid invisible transform pivots and supports parenting children', () => {
  const base = makeBaseWorld();
  const baseSnapshot = JSON.stringify(base);

  const emptyRes = addEmptyEntity(base, {
    name: 'Level Root',
    position: [5, 0, -2],
  });
  assert.equal(emptyRes.ok, true);
  assert.ok(emptyRes.entityId);
  assert.equal(JSON.stringify(base), baseSnapshot, 'input worldSpec must not be mutated');
  assert.equal(validateWorld(emptyRes.worldSpec).ok, true);

  const emptyEnt = emptyRes.worldSpec.entities.find((e) => e.id === emptyRes.entityId);
  assert.equal(emptyEnt.name, 'Level Root');
  assert.equal(emptyEnt.isGroupRoot, true);
  assert.equal(emptyEnt.prim, 'box');
  assert.deepEqual(emptyEnt.scale, [1, 1, 1]);
  assert.deepEqual(emptyEnt.position, [5, 0, -2]);
  assert.equal(emptyEnt.parent, undefined);

  // Parent a nested Empty GameObject and an existing entity under the Empty pivot
  const nestedRes = addEmptyEntity(emptyRes.worldSpec, {
    name: 'Props Group',
    position: [0, 1, 0],
    parent: emptyRes.entityId,
  });
  assert.equal(nestedRes.ok, true);
  const nestedEnt = nestedRes.worldSpec.entities.find((e) => e.id === nestedRes.entityId);
  assert.equal(nestedEnt.parent, emptyRes.entityId);

  const worldWithChild = structuredClone(nestedRes.worldSpec);
  const crate = worldWithChild.entities.find((e) => e.id === 'crate-1');
  crate.parent = nestedRes.entityId;
  assert.equal(validateWorld(worldWithChild).ok, true);

  // Works even when worldSpec.materials is initially empty
  const noMatWorld = makeBaseWorld();
  noMatWorld.materials = [];
  noMatWorld.entities = [];
  const noMatEmpty = addEmptyEntity(noMatWorld);
  assert.equal(noMatEmpty.ok, true);
  assert.equal(validateWorld(noMatEmpty.worldSpec).ok, true);
  assert.ok(noMatEmpty.worldSpec.materials.length >= 1);

  // Rejects unknown parent and invalid position
  assert.equal(addEmptyEntity(base, { parent: 'does-not-exist' }).ok, false);
  assert.equal(addEmptyEntity(base, { position: [1, Number.NaN, 0] }).ok, false);
});

test('Scene Camera entities: add, parent to Player, update FOV/mode/offset, and switch isMain', () => {
  assert.deepEqual([...CAMERA_MODES], ['follow', 'first-person', 'fixed']);

  const base = makeBaseWorld();
  assert.equal(getMainCameraEntity(base), null);

  // Add Main Camera parented to Player entity
  const cam1Res = addCameraEntity(base, {
    name: 'Player Follow Cam',
    position: [0, 3, -8],
    parent: 'player-1',
    fov: 65,
    near: 0.1,
    far: 1500,
    isMain: true,
    mode: 'follow',
    offset: [0, 2.5, -6],
  });
  assert.equal(cam1Res.ok, true);
  assert.ok(cam1Res.entityId);
  assert.equal(validateWorld(cam1Res.worldSpec).ok, true);

  const cam1 = cam1Res.worldSpec.entities.find((e) => e.id === cam1Res.entityId);
  assert.equal(cam1.isGroupRoot, true);
  assert.equal(cam1.parent, 'player-1');
  assert.equal(cam1.camera.fov, 65);
  assert.equal(cam1.camera.near, 0.1);
  assert.equal(cam1.camera.far, 1500);
  assert.equal(cam1.camera.isMain, true);
  assert.equal(cam1.camera.mode, 'follow');
  assert.deepEqual(cam1.camera.offset, [0, 2.5, -6]);
  assert.equal(getMainCameraEntity(cam1Res.worldSpec)?.id, cam1Res.entityId);

  // Add second camera with isMain: false -> first camera remains main
  const cam2Res = addCameraEntity(cam1Res.worldSpec, {
    name: 'Security Cam',
    position: [10, 8, 10],
    isMain: false,
    mode: 'fixed',
    offset: [0, 0, 0],
  });
  assert.equal(cam2Res.ok, true);
  assert.equal(getMainCameraEntity(cam2Res.worldSpec)?.id, cam1Res.entityId);

  // Add third camera with isMain: true -> automatically clears isMain on cam1
  const cam3Res = addCameraEntity(cam2Res.worldSpec, {
    name: 'Cockpit Cam',
    parent: 'player-1',
    isMain: true,
    mode: 'first-person',
    offset: [0, 1.6, 0.2],
  });
  assert.equal(cam3Res.ok, true);
  assert.equal(getMainCameraEntity(cam3Res.worldSpec)?.id, cam3Res.entityId);
  assert.equal(
    cam3Res.worldSpec.entities.find((e) => e.id === cam1Res.entityId).camera.isMain,
    false,
  );

  // Update camera FOV, mode, offset, and switch isMain via updateCameraComponent
  const updatedRes = updateCameraComponent(cam3Res.worldSpec, cam1Res.entityId, {
    fov: 75,
    near: 0.2,
    far: 3000,
    mode: 'first-person',
    offset: [0, 1.8, 0],
    isMain: true,
  });
  assert.equal(updatedRes.ok, true);
  assert.equal(validateWorld(updatedRes.worldSpec).ok, true);
  assert.equal(updatedRes.camera.fov, 75);
  assert.equal(updatedRes.camera.near, 0.2);
  assert.equal(updatedRes.camera.far, 3000);
  assert.equal(updatedRes.camera.mode, 'first-person');
  assert.deepEqual(updatedRes.camera.offset, [0, 1.8, 0]);
  assert.equal(getMainCameraEntity(updatedRes.worldSpec)?.id, cam1Res.entityId);
  assert.equal(
    updatedRes.worldSpec.entities.find((e) => e.id === cam3Res.entityId).camera.isMain,
    false,
  );

  // Switch main camera via setMainCamera
  const switchedRes = setMainCamera(updatedRes.worldSpec, cam2Res.entityId);
  assert.equal(switchedRes.ok, true);
  assert.equal(getMainCameraEntity(switchedRes.worldSpec)?.id, cam2Res.entityId);
  assert.equal(
    switchedRes.worldSpec.entities.filter((e) => e.camera && e.camera.isMain).length,
    1,
  );

  // Validation error cases
  assert.equal(updateCameraComponent(switchedRes.worldSpec, cam2Res.entityId, { fov: 0 }).ok, false);
  assert.equal(updateCameraComponent(switchedRes.worldSpec, cam2Res.entityId, { fov: 180 }).ok, false);
  assert.equal(updateCameraComponent(switchedRes.worldSpec, cam2Res.entityId, { near: 100, far: 50 }).ok, false);
  assert.equal(updateCameraComponent(switchedRes.worldSpec, cam2Res.entityId, { mode: 'orbit-invalid' }).ok, false);
  assert.equal(updateCameraComponent(switchedRes.worldSpec, 'player-1', { fov: 60 }).ok, false);
  assert.equal(setMainCamera(switchedRes.worldSpec, 'player-1').ok, false);
  assert.equal(setMainCamera(switchedRes.worldSpec, 'missing-cam').ok, false);
  assert.equal(addCameraEntity(base, { parent: 'missing-parent' }).ok, false);
});
