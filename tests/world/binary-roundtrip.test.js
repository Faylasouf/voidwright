import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { compileWorld } from '../../engine/world/compile.js';
import { crc32 } from '../../engine/world/crc32.js';
import { readCompiledWorld } from '../../engine/world/read.js';
import { assertValidWorld } from '../../engine/world/validate.js';

function makeRichWorld() {
  return {
    format: 'voidwright-world',
    version: '1.0',
    meta: { name: 'Rich Test', author: 'Tester', recommendedTier: 'medium' },
    extensions: { demo: { enabled: true } },
    sky: { seed: 99, baseColor: '#0a0518', nebula: { colors: ['#4b1c85', '#8c1f6a'], density: 0.75, scale: 2.2 } },
    stars: { seed: 7, count: 500, minRadius: 200, maxRadius: 800, palette: ['#ffffff', '#aaccff'], size: 1.8 },
    materials: [
      { id: 'glow', kind: 'emissive', color: '#ffd08a', roughness: 0.2 },
      { id: 'rock', kind: 'lit', color: '#7a6a9e', roughness: 0.8 },
    ],
    meshes: [
      {
        id: 'tri',
        positions: [0, 0, 0, 2, 0, 0, 0, 2, 0],
        indices: [0, 1, 2],
        normals: 'auto',
      },
    ],
    entities: [
      {
        id: 'root',
        name: 'Root Star',
        prim: 'sphere',
        material: 'glow',
        position: [0, 0, 0],
        scale: 2,
        light: { color: '#ffd08a', intensity: 1.5 },
        behaviours: [{ type: 'spin', axis: [0, 1, 0], speed: 0.5 }],
      },
      {
        id: 'child',
        name: 'Custom Mesh',
        parent: 'root',
        prim: 'mesh',
        mesh: 'tri',
        material: 'rock',
        color: '#4f86f7',
        position: [5, 1, -2],
        scale: [1, 1, 1],
        behaviours: [{ type: 'bob', axis: [0, 1, 0], amplitude: 0.5, speed: 1.2, phase: 0.25 }],
      },
    ],
  };
}

test('round trip source -> compile -> read preserves meaning for home-nebula and rich worlds under 100 KiB', () => {
  const starter = JSON.parse(readFileSync(path.resolve('worlds/home-nebula.world.json'), 'utf8'));
  const compiledStarter = compileWorld(starter);
  assert.ok(compiledStarter.byteLength < 100 * 1024, `expected < 100 KiB, got ${compiledStarter.byteLength}`);

  const decodedStarter = readCompiledWorld(compiledStarter);
  assert.equal(decodedStarter.world.meta.name, starter.meta.name);
  assert.equal(decodedStarter.world.stars.count, 6000);
  assert.equal(decodedStarter.world.sky.baseColor, '#05020f');
  assertValidWorld(decodedStarter.world);

  const rich = makeRichWorld();
  const compiledRich = compileWorld(rich);
  const decodedRich = readCompiledWorld(compiledRich);
  assertValidWorld(decodedRich.world);
  assert.equal(decodedRich.world.entities.length, 2);
  assert.equal(decodedRich.world.entities[1].parent, 'root');
  assert.equal(decodedRich.world.entities[1].mesh, 'tri');
  assert.equal(decodedRich.world.entities[1].behaviours[0].type, 'bob');
  assert.equal(decodedRich.world.meshes.length, 1);
  assert.equal(decodedRich.views.ents.count, 2);
  // Zero-copy check: ENTS view shares the compiled ArrayBuffer
  assert.equal(decodedRich.views.ents.position.buffer, compiledRich.buffer);
});

test('reader skips injected unknown chunks cleanly', () => {
  const starter = JSON.parse(readFileSync(path.resolve('worlds/home-nebula.world.json'), 'utf8'));
  const base = compileWorld(starter);
  const baseView = new DataView(base.buffer, base.byteOffset, base.byteLength);
  const oldCount = baseView.getUint32(12, true);
  const oldTableEnd = 16 + oldCount * 16;

  // Insert a 16-byte chunk table entry + 8-byte "XTRA" payload at the end
  const extraPayload = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const newTableEnd = oldTableEnd + 16;
  const oldPayloadSize = base.byteLength - oldTableEnd;
  const patched = new Uint8Array(newTableEnd + oldPayloadSize + extraPayload.length);
  const pv = new DataView(patched.buffer);

  patched.set(base.subarray(0, 16), 0);
  pv.setUint32(12, oldCount + 1, true);

  for (let i = 0; i < oldCount; i += 1) {
    const srcOff = 16 + i * 16;
    patched.set(base.subarray(srcOff, srcOff + 16), srcOff);
    const shiftedOffset = baseView.getUint32(srcOff + 4, true) + 16;
    pv.setUint32(srcOff + 4, shiftedOffset, true);
  }

  const extraEntryOff = 16 + oldCount * 16;
  const extraDataOff = newTableEnd + oldPayloadSize;
  patched[extraEntryOff] = 'X'.charCodeAt(0);
  patched[extraEntryOff + 1] = 'T'.charCodeAt(0);
  patched[extraEntryOff + 2] = 'R'.charCodeAt(0);
  patched[extraEntryOff + 3] = 'A'.charCodeAt(0);
  pv.setUint32(extraEntryOff + 4, extraDataOff, true);
  pv.setUint32(extraEntryOff + 8, extraPayload.length, true);
  pv.setUint32(extraEntryOff + 12, crc32(extraPayload), true);

  patched.set(base.subarray(oldTableEnd), newTableEnd);
  patched.set(extraPayload, extraDataOff);

  const decoded = readCompiledWorld(patched);
  assert.equal(decoded.chunks.length, oldCount + 1);
  assert.equal(decoded.world.stars.count, 6000);
});

test('reader rejects truncated files, bad magic, unsupported major version, and bad CRC32', () => {
  const starter = JSON.parse(readFileSync(path.resolve('worlds/home-nebula.world.json'), 'utf8'));
  const compiled = compileWorld(starter);

  assert.throws(() => readCompiledWorld(compiled.subarray(0, 10)), /Truncated/i);
  assert.throws(() => readCompiledWorld(compiled.subarray(0, compiled.byteLength - 4)), /exceed file size/i);

  const badMagic = compiled.slice();
  badMagic[0] = 0x00;
  assert.throws(() => readCompiledWorld(badMagic), /magic/i);

  const badMajor = compiled.slice();
  new DataView(badMajor.buffer).setUint16(4, 2, true);
  assert.throws(() => readCompiledWorld(badMajor), /major version/i);

  const badCrc = compiled.slice();
  badCrc[badCrc.byteLength - 1] ^= 0xff;
  assert.throws(() => readCompiledWorld(badCrc), /CRC32 mismatch/i);
});
