import assert from 'node:assert/strict';
import test from 'node:test';

import { importGltf } from '../../engine/world/gltf-import.js';

const encoder = new TextEncoder();

function buildGlb(jsonObj, binBytes) {
  const jsonRaw = encoder.encode(JSON.stringify(jsonObj));
  const jsonPadLen = (jsonRaw.length + 3) & ~3;
  const binPadLen = binBytes ? ((binBytes.length + 3) & ~3) : 0;
  const totalLen = 12 + 8 + jsonPadLen + (binBytes ? 8 + binPadLen : 0);

  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true); // "glTF"
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLen, true);

  let off = 12;
  view.setUint32(off, jsonPadLen, true);
  view.setUint32(off + 4, 0x4e4f534a, true); // JSON
  off += 8;
  out.set(jsonRaw, off);
  for (let i = jsonRaw.length; i < jsonPadLen; i += 1) out[off + i] = 0x20;
  off += jsonPadLen;

  if (binBytes) {
    view.setUint32(off, binPadLen, true);
    view.setUint32(off + 4, 0x004e4942, true); // BIN
    off += 8;
    out.set(binBytes, off);
  }
  return out;
}

function makeTriangleBin() {
  // 3 vertices (36 bytes pos + 36 bytes norm) + 3 u16 indices (6 bytes + 2 pad) = 80 bytes
  const buf = new ArrayBuffer(80);
  const f32 = new Float32Array(buf, 0, 18);
  // positions
  f32.set([0, 0, 0, 1, 0, 0, 0, 1, 0], 0);
  // normals
  f32.set([0, 0, 1, 0, 0, 1, 0, 0, 1], 9);
  const u16 = new Uint16Array(buf, 72, 3);
  u16.set([0, 1, 2]);
  return new Uint8Array(buf);
}

test('imports valid hand-made GLB with triangle mesh, normals, base colour, and TRS node hierarchy', () => {
  const bin = makeTriangleBin();
  const gltf = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: bin.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 36 },
      { buffer: 0, byteOffset: 72, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 2, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.2, 0.6, 1.0, 1.0], roughnessFactor: 0.4 } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    nodes: [
      { name: 'ParentObj', mesh: 0, translation: [1, 2, 3], scale: [2, 2, 2], children: [1] },
      { name: 'ChildObj', mesh: 0, translation: [0, 4, 0] },
    ],
  };

  const report = importGltf(buildGlb(gltf, bin), { idPrefix: 'test' });
  assert.equal(report.ok, true);
  assert.equal(report.warnings.length, 0);
  assert.equal(report.stats.meshes, 1);
  assert.equal(report.stats.triangles, 1);
  assert.equal(report.entities.length, 2);
  assert.equal(report.entities[1].parent, 'test_node_0_0');
  assert.deepEqual(report.entities[0].position, [1, 2, 3]);
  assert.equal(report.materials[0].color, '#3399ff');
});

test('emits explicit warnings for every unsupported glTF v1 feature', () => {
  const bin = makeTriangleBin();
  const gltf = {
    asset: { version: '2.0' },
    extensionsUsed: ['KHR_lights_punctual', 'KHR_draco_mesh_compression'],
    extensions: { KHR_lights_punctual: { lights: [{ type: 'point' }] } },
    textures: [{ source: 0 }],
    animations: [{ channels: [], samplers: [] }],
    skins: [{ joints: [0] }],
    cameras: [{ type: 'perspective' }],
    buffers: [{ byteLength: bin.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 72, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', sparse: { count: 1 } },
      { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    nodes: [{ mesh: 0 }],
  };

  const report = importGltf(buildGlb(gltf, bin));
  assert.equal(report.ok, true);
  const joined = report.warnings.join('\n');
  assert.match(joined, /Textures/i);
  assert.match(joined, /Animations/i);
  assert.match(joined, /Skins/i);
  assert.match(joined, /Cameras/i);
  assert.match(joined, /lights/i);
  assert.match(joined, /extensions/i);
  assert.match(joined, /sparse/i);
});

test('rejects malformed lengths, truncated GLB chunks, and wrong glTF versions', () => {
  const truncated = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0]);
  assert.equal(importGltf(truncated).ok, false);

  const badLen = buildGlb({ asset: { version: '2.0' } }, null);
  new DataView(badLen.buffer).setUint32(8, badLen.byteLength + 500, true);
  const resBadLen = importGltf(badLen);
  assert.equal(resBadLen.ok, false);
  assert.match(resBadLen.errors[0], /Malformed GLB length/i);

  const badVer = buildGlb({ asset: { version: '1.0' } }, null);
  const resBadVer = importGltf(badVer);
  assert.equal(resBadVer.ok, false);
  assert.match(resBadVer.errors[0], /version/i);
});
