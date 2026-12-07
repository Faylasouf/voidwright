import assert from 'node:assert/strict';
import test from 'node:test';

import { createTextureManager, generateProceduralTexture, PROCEDURAL_TEXTURE_KINDS } from '../../engine/gfx/textures.js';
import { importGltf } from '../../engine/world/gltf-import.js';
import { validateWorld } from '../../engine/world/validate.js';

const encoder = new TextEncoder();

// Minimal valid 1x1 PNG bytes for embedded texture tests
const TINY_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

function buildGlb(jsonObj, binBytes) {
  const jsonRaw = encoder.encode(JSON.stringify(jsonObj));
  const jsonPadLen = (jsonRaw.length + 3) & ~3;
  const binPadLen = binBytes ? ((binBytes.length + 3) & ~3) : 0;
  const totalLen = 12 + 8 + jsonPadLen + (binBytes ? 8 + binPadLen : 0);

  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLen, true);

  let off = 12;
  view.setUint32(off, jsonPadLen, true);
  view.setUint32(off + 4, 0x4e4f534a, true);
  off += 8;
  out.set(jsonRaw, off);
  for (let i = jsonRaw.length; i < jsonPadLen; i += 1) out[off + i] = 0x20;
  off += jsonPadLen;

  if (binBytes) {
    view.setUint32(off, binPadLen, true);
    view.setUint32(off + 4, 0x004e4942, true);
    off += 8;
    out.set(binBytes, off);
  }
  return out;
}

function makeTexturedTriangleBin(imageBytes = TINY_PNG_BYTES) {
  // Layout:
  // 0..35:   positions (3 * vec3 f32 = 36 bytes)
  // 36..71:  normals   (3 * vec3 f32 = 36 bytes)
  // 72..95:  uvs       (3 * vec2 f32 = 24 bytes)
  // 96..101: indices   (3 * u16 = 6 bytes, padded to 104)
  // 104..:   embedded PNG bytes
  const imgOffset = 104;
  const totalLen = imgOffset + imageBytes.byteLength;
  const buf = new ArrayBuffer(totalLen);
  const f32 = new Float32Array(buf, 0, 24);
  f32.set([0, 0, 0, 1, 0, 0, 0.5, 1, 0], 0);
  f32.set([0, 0, 1, 0, 0, 1, 0, 0, 1], 9);
  f32.set([0, 0, 1, 0, 0.5, 1], 18);
  const u16 = new Uint16Array(buf, 96, 3);
  u16.set([0, 1, 2]);
  const bytes = new Uint8Array(buf);
  bytes.set(imageBytes, imgOffset);
  return { bytes, imgOffset, imgLength: imageBytes.byteLength };
}

function computeWorldPosition(entities, id) {
  const byId = new Map(entities.map((e) => [e.id, e]));
  let x = 0;
  let y = 0;
  let z = 0;
  let curr = byId.get(id);
  while (curr) {
    x += curr.position[0];
    y += curr.position[1];
    z += curr.position[2];
    curr = curr.parent ? byId.get(curr.parent) : null;
  }
  return [x, y, z];
}

test('auto-groups multi-node GLB under one clean root parent and preserves hierarchy', () => {
  const { bytes } = makeTexturedTriangleBin();
  const gltf = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: bytes.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 36 },
      { buffer: 0, byteOffset: 96, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 2, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.8, 0.2, 0.2, 1] } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    nodes: [
      { name: 'WingL', mesh: 0, translation: [-2, 0, 0], children: [1] },
      { name: 'Thruster', mesh: 0, translation: [0, -1, 0] },
      { name: 'WingR', mesh: 0, translation: [2, 0, 0] },
    ],
  };

  const report = importGltf(buildGlb(gltf, bytes), {
    idPrefix: 'ship',
    modelName: 'Starfighter',
    groupUnderRoot: true,
  });

  assert.equal(report.ok, true);
  assert.equal(report.entities.length, 4);

  const [root, wingL, thruster, wingR] = report.entities;
  assert.equal(root.id, 'ship_root');
  assert.equal(root.name, 'Starfighter');
  assert.equal(root.prim, 'box');
  assert.equal(root.isGroupRoot, true);
  assert.equal(root.parent, undefined);
  assert.deepEqual(root.position, [0, 0, 0]);
  assert.deepEqual(root.scale, [1, 1, 1]);

  // Top-level imported nodes parent to root; nested child preserves its node parent
  assert.equal(wingL.parent, 'ship_root');
  assert.equal(wingR.parent, 'ship_root');
  assert.equal(thruster.parent, wingL.id);

  // Moving the root moves every descendant in world space
  root.position = [10, 5, -3];
  assert.deepEqual(computeWorldPosition(report.entities, wingL.id), [8, 5, -3]);
  assert.deepEqual(computeWorldPosition(report.entities, thruster.id), [8, 4, -3]);
  assert.deepEqual(computeWorldPosition(report.entities, wingR.id), [12, 5, -3]);

  // Grouped entities pass strict Voidwright world validation
  const worldCheck = validateWorld({
    format: 'voidwright-world',
    version: '1.0',
    sky: { seed: 1, baseColor: '#050814' },
    stars: { seed: 1, count: 10, minRadius: 10, maxRadius: 50, size: 1, palette: ['#ffffff'] },
    materials: report.materials,
    meshes: report.meshes,
    entities: report.entities,
  });
  assert.equal(worldCheck.ok, true, `Validation errors: ${worldCheck.errors.join('; ')}`);
});

test('extracts TEXCOORD_0 UVs onto imported mesh objects', () => {
  const { bytes } = makeTexturedTriangleBin();
  const gltf = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: bytes.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 36 },
      { buffer: 0, byteOffset: 72, byteLength: 24 },
      { buffer: 0, byteOffset: 96, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: 3, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3 }] }],
    nodes: [{ name: 'QuadTri', mesh: 0 }],
  };

  const report = importGltf(buildGlb(gltf, bytes), { idPrefix: 'uvtest' });
  assert.equal(report.ok, true);
  assert.equal(report.warnings.length, 0);
  assert.equal(report.meshes.length, 1);
  assert.ok(Array.isArray(report.meshes[0].uvs));
  assert.equal(report.meshes[0].uvs.length, 6);
  assert.deepEqual(report.meshes[0].uvs, [0, 0, 1, 0, 0.5, 1]);
});

test('extracts embedded GLB bufferView and data-URI baseColorTexture into report.textures and material.textureId', () => {
  const { bytes, imgOffset, imgLength } = makeTexturedTriangleBin();
  const glbJson = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: bytes.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 72, byteLength: 24 },
      { buffer: 0, byteOffset: 96, byteLength: 6 },
      { buffer: 0, byteOffset: imgOffset, byteLength: imgLength },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' },
      { bufferView: 2, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
    images: [{ name: 'HullAlbedo', bufferView: 3, mimeType: 'image/png' }],
    textures: [{ name: 'HullTex', source: 0 }],
    materials: [
      {
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          baseColorTexture: { index: 0 },
        },
        normalTexture: { index: 0 },
      },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material: 0 }] }],
    nodes: [{ name: 'TexturedHull', mesh: 0 }],
  };

  const glbReport = importGltf(buildGlb(glbJson, bytes), { idPrefix: 'glbtex' });
  assert.equal(glbReport.ok, true);
  assert.equal(glbReport.stats.textures, 1);
  assert.equal(glbReport.textures.length, 1);
  assert.equal(glbReport.textures[0].id, 'glbtex_tex_0');
  assert.equal(glbReport.textures[0].name, 'HullTex');
  assert.equal(glbReport.textures[0].mimeType, 'image/png');
  assert.deepEqual(Array.from(glbReport.textures[0].bytes), Array.from(TINY_PNG_BYTES));
  assert.ok(glbReport.textures[0].dataUri.startsWith('data:image/png;base64,'));
  assert.equal(glbReport.materials[0].textureId, 'glbtex_tex_0');
  // Non-baseColor normalTexture emits an explicit warning
  assert.match(glbReport.warnings.join('\n'), /normalTexture/i);

  // Also test data-URI image in JSON glTF
  const dataUri = `data:image/png;base64,${Buffer.from(TINY_PNG_BYTES).toString('base64')}`;
  const bufDataUri = `data:application/octet-stream;base64,${Buffer.from(bytes).toString('base64')}`;
  const jsonGltf = {
    asset: { version: '2.0' },
    buffers: [{ uri: bufDataUri, byteLength: bytes.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 96, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
    images: [{ name: 'InlinePng', uri: dataUri }],
    textures: [{ source: 0 }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    nodes: [{ mesh: 0 }],
  };

  const uriReport = importGltf(jsonGltf, { idPrefix: 'uritex' });
  assert.equal(uriReport.ok, true);
  assert.equal(uriReport.warnings.length, 0);
  assert.equal(uriReport.stats.textures, 1);
  assert.equal(uriReport.textures[0].id, 'uritex_tex_0');
  assert.equal(uriReport.textures[0].mimeType, 'image/png');
  assert.equal(uriReport.textures[0].dataUri, dataUri);
  assert.deepEqual(Array.from(uriReport.textures[0].bytes), Array.from(TINY_PNG_BYTES));
  assert.equal(uriReport.materials[0].textureId, 'uritex_tex_0');
});

test('all 5 procedural textures generate deterministic valid RGBA buffers', () => {
  assert.deepEqual([...PROCEDURAL_TEXTURE_KINDS], ['checker', 'grid', 'noise', 'metal', 'brick']);

  const hashes = new Set();
  for (const kind of PROCEDURAL_TEXTURE_KINDS) {
    const a = generateProceduralTexture(kind, 64);
    const b = generateProceduralTexture(kind, 64);

    assert.ok(a instanceof Uint8Array);
    assert.equal(a.length, 64 * 64 * 4);
    assert.deepEqual(a, b, `${kind} must be deterministic`);

    // Check alpha channel is opaque and RGB values vary across the texture
    let minLuma = 255;
    let maxLuma = 0;
    let checksum = 0;
    for (let i = 0; i < a.length; i += 4) {
      assert.equal(a[i + 3], 255);
      const luma = a[i] + a[i + 1] + a[i + 2];
      if (luma < minLuma) minLuma = luma;
      if (luma > maxLuma) maxLuma = luma;
      checksum = (checksum * 31 + a[i] + a[i + 1] * 3 + a[i + 2] * 7) >>> 0;
    }
    assert.ok(maxLuma > minLuma, `${kind} should produce non-uniform pixels`);
    hashes.add(checksum);
  }
  // All 5 procedural kinds produce distinct visual patterns
  assert.equal(hashes.size, 5);
});

test('createTextureManager caches, uploads RGBA/image, binds unit 0, and disposes cleanly in Node and WebGL2 mock', () => {
  // 1. Headless Node mode (no WebGL context)
  const headless = createTextureManager(null);
  assert.equal(headless.getCount(), 0);
  assert.equal(headless.hasTexture('proc_checker'), false);
  assert.equal(headless.getTexture('proc_checker'), null);

  const checkerBytes = generateProceduralTexture('checker', 16);
  const t1 = headless.uploadRgba('proc_checker', checkerBytes, 16, 16);
  assert.ok(t1);
  assert.equal(headless.hasTexture('proc_checker'), true);
  assert.equal(headless.getCount(), 1);
  assert.equal(headless.getTexture('proc_checker'), t1);
  assert.equal(headless.bind('proc_checker'), true);
  assert.equal(headless.bind('missing_tex'), false);

  headless.disposeAll();
  assert.equal(headless.getCount(), 0);
  assert.equal(headless.hasTexture('proc_checker'), false);

  // 2. Mock WebGL2 context
  let nextHandle = 1;
  const created = [];
  const deleted = [];
  const boundUnits = [];
  let mipmapCalls = 0;
  let texImageCalls = 0;

  const mockGl = {
    TEXTURE0: 0x84c0,
    TEXTURE_2D: 0x0de1,
    RGBA: 0x1908,
    UNSIGNED_BYTE: 0x1401,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    REPEAT: 0x2901,
    LINEAR: 0x2601,
    LINEAR_MIPMAP_LINEAR: 0x2703,
    isContextLost: () => false,
    createTexture: () => {
      const handle = { glId: nextHandle++ };
      created.push(handle);
      return handle;
    },
    activeTexture: (unit) => { boundUnits.push(unit); },
    bindTexture: () => {},
    texImage2D: () => { texImageCalls += 1; },
    texParameteri: () => {},
    generateMipmap: () => { mipmapCalls += 1; },
    deleteTexture: (tex) => { deleted.push(tex); },
  };

  const mgr = createTextureManager(mockGl);
  const texA = mgr.uploadRgba('mat_0', checkerBytes, 16, 16);
  const texACached = mgr.uploadRgba('mat_0', checkerBytes, 16, 16);
  assert.equal(texA, texACached);
  assert.equal(created.length, 1);

  const fakeBitmap = { width: 32, height: 32 };
  const texB = mgr.uploadImage('mat_1', fakeBitmap);
  assert.equal(mgr.getCount(), 2);
  assert.equal(mgr.getTexture('mat_1'), texB);
  assert.equal(texImageCalls, 2);
  assert.equal(mipmapCalls, 2);

  boundUnits.length = 0;
  assert.equal(mgr.bind('mat_0'), true);
  assert.equal(boundUnits[0], mockGl.TEXTURE0);

  mgr.disposeAll();
  assert.equal(mgr.getCount(), 0);
  assert.equal(deleted.length, 2);
});
