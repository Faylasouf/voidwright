import { fromEuler, normalize } from '../math/quat.js';
import { crc32 } from './crc32.js';
import { assertValidWorld } from './validate.js';

const encoder = new TextEncoder();

const PRIM_CODES = { sphere: 1, box: 2, torus: 3, mesh: 4 };
const MAT_KIND_CODES = { lit: 1, emissive: 2 };
const BHVR_CODES = { spin: 1, orbit: 2, bob: 3 };

function align4(n) {
  return (n + 3) & ~3;
}

function parseHexRgba(hex) {
  const v = Number.parseInt((hex || '#000000').slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255, 255];
}

function encodeOctNormal(nx, ny, nz) {
  const inv = 1 / (Math.abs(nx) + Math.abs(ny) + Math.abs(nz) || 1);
  let ox = nx * inv;
  let oy = ny * inv;
  if (nz < 0) {
    const tx = (1 - Math.abs(oy)) * (ox >= 0 ? 1 : -1);
    const ty = (1 - Math.abs(ox)) * (oy >= 0 ? 1 : -1);
    ox = tx;
    oy = ty;
  }
  return [
    Math.max(-127, Math.min(127, Math.round(ox * 127))),
    Math.max(-127, Math.min(127, Math.round(oy * 127))),
  ];
}

function computeAutoNormals(positions, indices) {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 3;
    const i1 = indices[i + 1] * 3;
    const i2 = indices[i + 2] * 3;
    const ax = positions[i1] - positions[i0];
    const ay = positions[i1 + 1] - positions[i0 + 1];
    const az = positions[i1 + 2] - positions[i0 + 2];
    const bx = positions[i2] - positions[i0];
    const by = positions[i2 + 1] - positions[i0 + 1];
    const bz = positions[i2 + 2] - positions[i0 + 2];
    const cx = ay * bz - az * by;
    const cy = az * bx - ax * bz;
    const cz = ax * by - ay * bx;
    normals[i0] += cx; normals[i0 + 1] += cy; normals[i0 + 2] += cz;
    normals[i1] += cx; normals[i1 + 1] += cy; normals[i1 + 2] += cz;
    normals[i2] += cx; normals[i2 + 1] += cy; normals[i2 + 2] += cz;
  }
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }
  return normals;
}

/**
 * Compiles a validated `*.world.json` object into the `.vwld` binary format v1.0.
 * Every chunk is 4-byte aligned with an IEEE CRC32 checksum.
 *
 * @param {object} source Parsed world JSON object.
 * @returns {Uint8Array} Compiled `.vwld` binary buffer.
 */
export function compileWorld(source) {
  const { stats } = assertValidWorld(source);

  // Build string table (STRS)
  const stringMap = new Map();
  const stringBytesList = [];
  let totalStrBytes = 0;

  function internString(str) {
    const value = str ?? '';
    if (stringMap.has(value)) return stringMap.get(value);
    const index = stringBytesList.length;
    const encoded = encoder.encode(value);
    stringMap.set(value, index);
    stringBytesList.push(encoded);
    totalStrBytes += encoded.length;
    return index;
  }

  // Intern material, mesh, and entity strings
  const materialIds = source.materials.map((m) => m.id);
  const materialIndexById = new Map(materialIds.map((id, i) => [id, i]));
  const meshIds = source.meshes.map((m) => m.id);
  const meshIndexById = new Map(meshIds.map((id, i) => [id, i]));
  const entityIndexById = new Map(source.entities.map((e, i) => [e.id, i]));

  for (const m of source.materials) internString(m.id);
  for (const m of source.meshes) internString(m.id);
  for (const e of source.entities) {
    internString(e.id);
    internString(e.name || e.id);
  }

  // 1. META chunk (UTF-8 JSON)
  const metaObj = {
    ...(source.meta || {}),
    counts: stats,
    extensions: source.extensions || {},
    materialIds,
    meshIds,
    entityIds: source.entities.map((e) => e.id),
  };
  const metaChunk = encoder.encode(JSON.stringify(metaObj));

  // 2. STRS chunk: u32 count, u32 offsets[count + 1], UTF-8 bytes
  const strsHeaderBytes = 4 + (stringBytesList.length + 1) * 4;
  const strsChunk = new Uint8Array(strsHeaderBytes + totalStrBytes);
  const strsView = new DataView(strsChunk.buffer);
  strsView.setUint32(0, stringBytesList.length, true);
  let strCursor = 0;
  for (let i = 0; i < stringBytesList.length; i += 1) {
    strsView.setUint32(4 + i * 4, strCursor, true);
    strsChunk.set(stringBytesList[i], strsHeaderBytes + strCursor);
    strCursor += stringBytesList[i].length;
  }
  strsView.setUint32(4 + stringBytesList.length * 4, strCursor, true);

  // 3. SKY  chunk: seed u32, baseColor RGBA8, nebulaCount u32, nebulaColors RGBA8[], density f32, scale f32
  const neb = source.sky.nebula || { colors: ['#4b1c85'], density: 0.7, scale: 2.4 };
  const nebColors = neb.colors || ['#4b1c85'];
  const skyChunk = new Uint8Array(4 + 4 + 4 + nebColors.length * 4 + 8);
  const skyView = new DataView(skyChunk.buffer);
  let sOff = 0;
  skyView.setUint32(sOff, source.sky.seed >>> 0, true); sOff += 4;
  skyChunk.set(parseHexRgba(source.sky.baseColor), sOff); sOff += 4;
  skyView.setUint32(sOff, nebColors.length, true); sOff += 4;
  for (let i = 0; i < nebColors.length; i += 1) {
    skyChunk.set(parseHexRgba(nebColors[i]), sOff); sOff += 4;
  }
  skyView.setFloat32(sOff, neb.density ?? 0.7, true); sOff += 4;
  skyView.setFloat32(sOff, neb.scale ?? 2.4, true);

  // 4. STAR chunk: seed u32, count u32, minR f32, maxR f32, size f32, paletteCount u32, RGBA8[]
  const st = source.stars;
  const starChunk = new Uint8Array(24 + st.palette.length * 4);
  const starView = new DataView(starChunk.buffer);
  starView.setUint32(0, st.seed >>> 0, true);
  starView.setUint32(4, st.count >>> 0, true);
  starView.setFloat32(8, st.minRadius, true);
  starView.setFloat32(12, st.maxRadius, true);
  starView.setFloat32(16, st.size, true);
  starView.setUint32(20, st.palette.length, true);
  for (let i = 0; i < st.palette.length; i += 1) {
    starChunk.set(parseHexRgba(st.palette[i]), 24 + i * 4);
  }

  // 5. MATS chunk: u32 count + 12-byte records (kind u8, flags u8, pad u16, colour RGBA8, roughness u8, pad[3])
  const matsChunk = new Uint8Array(4 + source.materials.length * 12);
  const matsView = new DataView(matsChunk.buffer);
  matsView.setUint32(0, source.materials.length, true);
  for (let i = 0; i < source.materials.length; i += 1) {
    const mat = source.materials[i];
    const base = 4 + i * 12;
    matsChunk[base] = MAT_KIND_CODES[mat.kind] || 1;
    matsChunk[base + 1] = 0;
    matsView.setUint16(base + 2, 0, true);
    matsChunk.set(parseHexRgba(mat.color), base + 4);
    matsChunk[base + 8] = Math.max(0, Math.min(255, Math.round((mat.roughness ?? 0.8) * 255)));
  }

  // 6. MESH chunk: u32 meshCount + per-mesh quantised blobs (8-byte vertex stride: 3*i16 pos + 2*i8 oct normal; u16 indices)
  const meshBlobs = [];
  let totalMeshBytes = 4;
  for (let m = 0; m < source.meshes.length; m += 1) {
    const mesh = source.meshes[m];
    const pos = mesh.positions;
    const vCount = pos.length / 3;
    const idx = mesh.indices;
    const iCount = idx.length;
    const norms = Array.isArray(mesh.normals) ? mesh.normals : computeAutoNormals(pos, idx);

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < pos.length; i += 3) {
      if (pos[i] < minX) minX = pos[i];
      if (pos[i] > maxX) maxX = pos[i];
      if (pos[i + 1] < minY) minY = pos[i + 1];
      if (pos[i + 1] > maxY) maxY = pos[i + 1];
      if (pos[i + 2] < minZ) minZ = pos[i + 2];
      if (pos[i + 2] > maxZ) maxZ = pos[i + 2];
    }
    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;
    const spanZ = maxZ - minZ || 1;

    // Header per mesh: idStrIdx u32, vCount u32, iCount u32, aabb f32[6] (36 bytes)
    const headerSize = 36;
    const vertBytes = vCount * 8;
    const idxBytes = align4(iCount * 2);
    const blob = new Uint8Array(headerSize + vertBytes + idxBytes);
    const bv = new DataView(blob.buffer);
    bv.setUint32(0, internString(mesh.id), true);
    bv.setUint32(4, vCount, true);
    bv.setUint32(8, iCount, true);
    bv.setFloat32(12, minX, true);
    bv.setFloat32(16, minY, true);
    bv.setFloat32(20, minZ, true);
    bv.setFloat32(24, maxX, true);
    bv.setFloat32(28, maxY, true);
    bv.setFloat32(32, maxZ, true);

    let vo = headerSize;
    for (let i = 0; i < vCount; i += 1) {
      const qx = Math.max(-32767, Math.min(32767, Math.round((((pos[i * 3] - minX) / spanX) * 2 - 1) * 32767)));
      const qy = Math.max(-32767, Math.min(32767, Math.round((((pos[i * 3 + 1] - minY) / spanY) * 2 - 1) * 32767)));
      const qz = Math.max(-32767, Math.min(32767, Math.round((((pos[i * 3 + 2] - minZ) / spanZ) * 2 - 1) * 32767)));
      const [onx, ony] = encodeOctNormal(norms[i * 3], norms[i * 3 + 1], norms[i * 3 + 2]);
      bv.setInt16(vo, qx, true);
      bv.setInt16(vo + 2, qy, true);
      bv.setInt16(vo + 4, qz, true);
      bv.setInt8(vo + 6, onx);
      bv.setInt8(vo + 7, ony);
      vo += 8;
    }

    let io = headerSize + vertBytes;
    for (let i = 0; i < iCount; i += 1) {
      bv.setUint16(io, idx[i], true);
      io += 2;
    }

    meshBlobs.push(blob);
    totalMeshBytes += blob.length;
  }

  const meshChunk = new Uint8Array(totalMeshBytes);
  const meshView = new DataView(meshChunk.buffer);
  meshView.setUint32(0, meshBlobs.length, true);
  let mCursor = 4;
  for (const blob of meshBlobs) {
    meshChunk.set(blob, mCursor);
    mCursor += blob.length;
  }

  // 7. ENTS chunk: count N, then aligned SoA arrays
  const N = source.entities.length;
  const offPos = 4;
  const offRot = offPos + N * 12;
  const offScale = offRot + N * 16;
  const offParent = offScale + N * 12;
  const offKind = offParent + N * 4;
  const offMat = align4(offKind + N);
  const offMesh = align4(offMat + N * 2);
  const offCol = offMesh + N * 4;
  const offLightCol = offCol + N * 4;
  const offLightInt = offLightCol + N * 4;
  const offName = offLightInt + N * 4;
  const entsSize = offName + N * 4;

  const entsChunk = new Uint8Array(entsSize);
  const entsView = new DataView(entsChunk.buffer);
  entsView.setUint32(0, N, true);

  const qScratch = new Float32Array(4);
  for (let i = 0; i < N; i += 1) {
    const e = source.entities[i];
    entsView.setFloat32(offPos + i * 12, e.position[0], true);
    entsView.setFloat32(offPos + i * 12 + 4, e.position[1], true);
    entsView.setFloat32(offPos + i * 12 + 8, e.position[2], true);

    if (Array.isArray(e.rotation) && e.rotation.length === 4) {
      qScratch.set(e.rotation);
      normalize(qScratch, qScratch);
    } else if (Array.isArray(e.rotation) && e.rotation.length === 3) {
      fromEuler(qScratch, e.rotation[0], e.rotation[1], e.rotation[2]);
    } else {
      qScratch[0] = 0; qScratch[1] = 0; qScratch[2] = 0; qScratch[3] = 1;
    }
    entsView.setFloat32(offRot + i * 16, qScratch[0], true);
    entsView.setFloat32(offRot + i * 16 + 4, qScratch[1], true);
    entsView.setFloat32(offRot + i * 16 + 8, qScratch[2], true);
    entsView.setFloat32(offRot + i * 16 + 12, qScratch[3], true);

    const sx = typeof e.scale === 'number' ? e.scale : Array.isArray(e.scale) ? e.scale[0] : 1;
    const sy = typeof e.scale === 'number' ? e.scale : Array.isArray(e.scale) ? e.scale[1] : 1;
    const sz = typeof e.scale === 'number' ? e.scale : Array.isArray(e.scale) ? e.scale[2] : 1;
    entsView.setFloat32(offScale + i * 12, sx, true);
    entsView.setFloat32(offScale + i * 12 + 4, sy, true);
    entsView.setFloat32(offScale + i * 12 + 8, sz, true);

    entsView.setInt32(offParent + i * 4, e.parent ? entityIndexById.get(e.parent) : -1, true);
    entsChunk[offKind + i] = PRIM_CODES[e.prim] || 1;
    entsView.setUint16(offMat + i * 2, materialIndexById.get(e.material), true);
    entsView.setInt32(offMesh + i * 4, e.prim === 'mesh' ? meshIndexById.get(e.mesh) : -1, true);

    if (e.color) {
      entsChunk.set(parseHexRgba(e.color), offCol + i * 4);
    } else {
      entsChunk[offCol + i * 4 + 3] = 0; // alpha = 0 indicates no colour override
    }

    if (e.light) {
      entsChunk.set(parseHexRgba(e.light.color), offLightCol + i * 4);
      entsView.setFloat32(offLightInt + i * 4, e.light.intensity, true);
    } else {
      entsView.setFloat32(offLightInt + i * 4, 0, true);
    }

    entsView.setUint32(offName + i * 4, internString(e.name || e.id), true);
  }

  // 8. BHVR chunk: u32 count + 32-byte aligned records (type u8, pad[3], entityIdx u32, params f32[6])
  const bhvrRecords = [];
  for (let i = 0; i < N; i += 1) {
    const list = source.entities[i].behaviours;
    if (!Array.isArray(list)) continue;
    for (const bh of list) {
      const params = [0, 0, 0, 0, 0, 0];
      if (bh.type === 'spin') {
        const ax = bh.axis || [0, 1, 0];
        params[0] = ax[0]; params[1] = ax[1]; params[2] = ax[2];
        params[3] = bh.speed ?? 0;
      } else if (bh.type === 'orbit') {
        const c = bh.center || [0, 0, 0];
        params[0] = c[0]; params[1] = c[1]; params[2] = c[2];
        params[3] = bh.speed ?? 0;
        params[4] = bh.phase ?? 0;
      } else if (bh.type === 'bob') {
        const ax = bh.axis || [0, 1, 0];
        params[0] = ax[0]; params[1] = ax[1]; params[2] = ax[2];
        params[3] = bh.amplitude ?? 0.5;
        params[4] = bh.speed ?? 1;
        params[5] = bh.phase ?? 0;
      }
      bhvrRecords.push({ type: BHVR_CODES[bh.type], entityIndex: i, params });
    }
  }

  const bhvrChunk = new Uint8Array(4 + bhvrRecords.length * 32);
  const bhvrView = new DataView(bhvrChunk.buffer);
  bhvrView.setUint32(0, bhvrRecords.length, true);
  for (let i = 0; i < bhvrRecords.length; i += 1) {
    const rec = bhvrRecords[i];
    const base = 4 + i * 32;
    bhvrChunk[base] = rec.type;
    bhvrView.setUint32(base + 4, rec.entityIndex, true);
    for (let p = 0; p < 6; p += 1) {
      bhvrView.setFloat32(base + 8 + p * 4, rec.params[p], true);
    }
  }

  // Assemble file: 16-byte header + chunk table + 4-byte aligned chunks
  const chunks = [
    { tag: 'META', data: metaChunk },
    { tag: 'STRS', data: strsChunk },
    { tag: 'SKY ', data: skyChunk },
    { tag: 'STAR', data: starChunk },
    { tag: 'MATS', data: matsChunk },
    { tag: 'MESH', data: meshChunk },
    { tag: 'ENTS', data: entsChunk },
    { tag: 'BHVR', data: bhvrChunk },
  ];

  const headerAndTableBytes = 16 + chunks.length * 16;
  let totalBytes = headerAndTableBytes;
  const offsets = [];
  for (const ch of chunks) {
    offsets.push(totalBytes);
    totalBytes += align4(ch.data.length);
  }

  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);

  // Header
  out[0] = 0x56; out[1] = 0x57; out[2] = 0x4c; out[3] = 0x44; // "VWLD"
  view.setUint16(4, 1, true); // versionMajor
  view.setUint16(6, 0, true); // versionMinor
  view.setUint32(8, 0, true); // flags
  view.setUint32(12, chunks.length, true);

  // Chunk table + chunk payloads
  for (let i = 0; i < chunks.length; i += 1) {
    const ch = chunks[i];
    const tOff = 16 + i * 16;
    for (let k = 0; k < 4; k += 1) out[tOff + k] = ch.tag.charCodeAt(k);
    view.setUint32(tOff + 4, offsets[i], true);
    view.setUint32(tOff + 8, ch.data.length, true);
    view.setUint32(tOff + 12, crc32(ch.data), true);
    out.set(ch.data, offsets[i]);
  }

  return out;
}
