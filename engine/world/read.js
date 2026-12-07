import { crc32 } from './crc32.js';
import { LIMITS, SUPPORTED_MAJOR } from './validate.js';

const decoder = new TextDecoder('utf-8');

const PRIM_BY_CODE = { 1: 'sphere', 2: 'box', 3: 'torus', 4: 'mesh' };
const MAT_KIND_BY_CODE = { 1: 'lit', 2: 'emissive' };
const BHVR_BY_CODE = { 1: 'spin', 2: 'orbit', 3: 'bob' };

function align4(n) {
  return (n + 3) & ~3;
}

function rgbaToHex(r, g, b) {
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function decodeOctNormal(ix, iy) {
  let x = ix / 127;
  let y = iy / 127;
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) {
    const tx = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1);
    const ty = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1);
    x = tx;
    y = ty;
  }
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

/**
 * Checks whether a buffer begins with the 4-byte `"VWLD"` magic header.
 * @param {ArrayBuffer | Uint8Array} input
 */
export function isVwldBuffer(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  return bytes.length >= 4
    && bytes[0] === 0x56
    && bytes[1] === 0x57
    && bytes[2] === 0x4c
    && bytes[3] === 0x44;
}

/**
 * Reads and validates a compiled `.vwld` binary buffer with zero-copy typed-array views
 * for aligned ENTS/MESH sections, skipping unknown chunks.
 *
 * @param {ArrayBuffer | Uint8Array} input
 * @returns {{ world: object, header: { versionMajor: number, versionMinor: number, chunkCount: number }, chunks: Array<{ tag: string, offset: number, length: number, crc32: number }>, views: { ents?: object } }}
 */
export function readCompiledWorld(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength > LIMITS.maxCompiledBytes) {
    throw new Error(`Compiled world exceeds max size (${LIMITS.maxCompiledBytes} bytes)`);
  }
  if (bytes.byteLength < 16) {
    throw new Error('Truncated .vwld file: header requires at least 16 bytes');
  }
  if (!isVwldBuffer(bytes)) {
    throw new Error('Invalid .vwld magic header (expected "VWLD")');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const versionMajor = view.getUint16(4, true);
  const versionMinor = view.getUint16(6, true);
  const chunkCount = view.getUint32(12, true);

  if (versionMajor > SUPPORTED_MAJOR) {
    throw new Error(`Unsupported .vwld major version ${versionMajor} (supported <= ${SUPPORTED_MAJOR})`);
  }
  const tableEnd = 16 + chunkCount * 16;
  if (tableEnd > bytes.byteLength) {
    throw new Error('Truncated .vwld file: chunk table exceeds buffer length');
  }

  const chunks = [];
  const chunkMap = new Map();
  for (let i = 0; i < chunkCount; i += 1) {
    const tOff = 16 + i * 16;
    const tag = String.fromCharCode(bytes[tOff], bytes[tOff + 1], bytes[tOff + 2], bytes[tOff + 3]);
    const offset = view.getUint32(tOff + 4, true);
    const length = view.getUint32(tOff + 8, true);
    const expectedCrc = view.getUint32(tOff + 12, true);

    if ((offset & 3) !== 0) {
      throw new Error(`Chunk "${tag}" offset ${offset} is not 4-byte aligned`);
    }
    if (offset < tableEnd || offset + length > bytes.byteLength) {
      throw new Error(`Chunk "${tag}" bounds [${offset}, ${offset + length}) exceed file size ${bytes.byteLength}`);
    }
    if (expectedCrc !== 0) {
      const actualCrc = crc32(bytes, offset, length);
      if (actualCrc !== expectedCrc) {
        throw new Error(`CRC32 mismatch in chunk "${tag}" (expected ${expectedCrc}, got ${actualCrc})`);
      }
    }

    const entry = { tag, offset, length, crc32: expectedCrc };
    chunks.push(entry);
    chunkMap.set(tag, entry);
  }

  // Decode STRS
  const strings = [];
  const strsMeta = chunkMap.get('STRS');
  if (strsMeta) {
    const sv = new DataView(bytes.buffer, bytes.byteOffset + strsMeta.offset, strsMeta.length);
    const count = sv.getUint32(0, true);
    const dataStart = strsMeta.offset + 4 + (count + 1) * 4;
    for (let i = 0; i < count; i += 1) {
      const start = sv.getUint32(4 + i * 4, true);
      const end = sv.getUint32(4 + (i + 1) * 4, true);
      strings.push(decoder.decode(bytes.subarray(dataStart + start, dataStart + end)));
    }
  }

  // Decode META
  let metaRaw = {};
  const metaEntry = chunkMap.get('META');
  if (metaEntry) {
    metaRaw = JSON.parse(decoder.decode(bytes.subarray(metaEntry.offset, metaEntry.offset + metaEntry.length)));
  }

  // Decode SKY
  const skyEntry = chunkMap.get('SKY ');
  if (!skyEntry) throw new Error('Missing required "SKY " chunk');
  const skyView = new DataView(bytes.buffer, bytes.byteOffset + skyEntry.offset, skyEntry.length);
  const skySeed = skyView.getUint32(0, true);
  const skyBase = rgbaToHex(bytes[skyEntry.offset + 4], bytes[skyEntry.offset + 5], bytes[skyEntry.offset + 6]);
  const nebCount = skyView.getUint32(8, true);
  const nebColors = [];
  let sOff = 12;
  for (let i = 0; i < nebCount; i += 1) {
    const abs = skyEntry.offset + sOff;
    nebColors.push(rgbaToHex(bytes[abs], bytes[abs + 1], bytes[abs + 2]));
    sOff += 4;
  }
  const skyDensity = skyView.getFloat32(sOff, true);
  const skyScale = skyView.getFloat32(sOff + 4, true);

  // Decode STAR
  const starEntry = chunkMap.get('STAR');
  if (!starEntry) throw new Error('Missing required "STAR" chunk');
  const stView = new DataView(bytes.buffer, bytes.byteOffset + starEntry.offset, starEntry.length);
  const starSeed = stView.getUint32(0, true);
  const starCount = stView.getUint32(4, true);
  const starMinR = stView.getFloat32(8, true);
  const starMaxR = stView.getFloat32(12, true);
  const starSize = stView.getFloat32(16, true);
  const palCount = stView.getUint32(20, true);
  const starPalette = [];
  for (let i = 0; i < palCount; i += 1) {
    const abs = starEntry.offset + 24 + i * 4;
    starPalette.push(rgbaToHex(bytes[abs], bytes[abs + 1], bytes[abs + 2]));
  }

  // Decode MATS
  const materials = [];
  const matsEntry = chunkMap.get('MATS');
  if (matsEntry) {
    const mv = new DataView(bytes.buffer, bytes.byteOffset + matsEntry.offset, matsEntry.length);
    const matCount = mv.getUint32(0, true);
    for (let i = 0; i < matCount; i += 1) {
      const base = matsEntry.offset + 4 + i * 12;
      const id = (metaRaw.materialIds && metaRaw.materialIds[i]) || `mat_${i}`;
      materials.push({
        id,
        kind: MAT_KIND_BY_CODE[bytes[base]] || 'lit',
        color: rgbaToHex(bytes[base + 4], bytes[base + 5], bytes[base + 6]),
        roughness: Number((bytes[base + 8] / 255).toFixed(4)),
      });
    }
  }

  // Decode MESH
  const meshes = [];
  const meshEntry = chunkMap.get('MESH');
  if (meshEntry) {
    const mv = new DataView(bytes.buffer, bytes.byteOffset + meshEntry.offset, meshEntry.length);
    const meshCount = mv.getUint32(0, true);
    let cursor = 4;
    for (let m = 0; m < meshCount; m += 1) {
      const idIdx = mv.getUint32(cursor, true);
      const vCount = mv.getUint32(cursor + 4, true);
      const iCount = mv.getUint32(cursor + 8, true);
      const minX = mv.getFloat32(cursor + 12, true);
      const minY = mv.getFloat32(cursor + 16, true);
      const minZ = mv.getFloat32(cursor + 20, true);
      const maxX = mv.getFloat32(cursor + 24, true);
      const maxY = mv.getFloat32(cursor + 28, true);
      const maxZ = mv.getFloat32(cursor + 32, true);
      const spanX = maxX - minX;
      const spanY = maxY - minY;
      const spanZ = maxZ - minZ;
      cursor += 36;

      const positions = new Array(vCount * 3);
      const normals = new Array(vCount * 3);
      for (let i = 0; i < vCount; i += 1) {
        const qx = mv.getInt16(cursor, true) / 32767;
        const qy = mv.getInt16(cursor + 2, true) / 32767;
        const qz = mv.getInt16(cursor + 4, true) / 32767;
        const onx = mv.getInt8(cursor + 6);
        const ony = mv.getInt8(cursor + 7);
        cursor += 8;

        positions[i * 3] = minX + (qx * 0.5 + 0.5) * spanX;
        positions[i * 3 + 1] = minY + (qy * 0.5 + 0.5) * spanY;
        positions[i * 3 + 2] = minZ + (qz * 0.5 + 0.5) * spanZ;
        const [nx, ny, nz] = decodeOctNormal(onx, ony);
        normals[i * 3] = nx;
        normals[i * 3 + 1] = ny;
        normals[i * 3 + 2] = nz;
      }

      // Zero-copy Uint16Array view for index buffer
      const indicesView = new Uint16Array(bytes.buffer, bytes.byteOffset + meshEntry.offset + cursor, iCount);
      const indices = Array.from(indicesView);
      cursor += align4(iCount * 2);

      meshes.push({
        id: strings[idIdx] || (metaRaw.meshIds && metaRaw.meshIds[m]) || `mesh_${m}`,
        positions,
        normals,
        indices,
      });
    }
  }

  // Decode ENTS with zero-copy typed-array views
  const entities = [];
  const views = {};
  const entsEntry = chunkMap.get('ENTS');
  if (entsEntry) {
    const baseByte = bytes.byteOffset + entsEntry.offset;
    const ev = new DataView(bytes.buffer, baseByte, entsEntry.length);
    const N = ev.getUint32(0, true);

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

    const posView = new Float32Array(bytes.buffer, baseByte + offPos, N * 3);
    const rotView = new Float32Array(bytes.buffer, baseByte + offRot, N * 4);
    const scaleView = new Float32Array(bytes.buffer, baseByte + offScale, N * 3);
    const parentView = new Int32Array(bytes.buffer, baseByte + offParent, N);
    const kindView = new Uint8Array(bytes.buffer, baseByte + offKind, N);
    const matView = new Uint16Array(bytes.buffer, baseByte + offMat, N);
    const meshIdxView = new Int32Array(bytes.buffer, baseByte + offMesh, N);
    const lightIntView = new Float32Array(bytes.buffer, baseByte + offLightInt, N);
    const nameIdxView = new Uint32Array(bytes.buffer, baseByte + offName, N);

    views.ents = {
      count: N,
      position: posView,
      rotation: rotView,
      scale: scaleView,
      parent: parentView,
      kind: kindView,
      material: matView,
      mesh: meshIdxView,
    };

    const entityIds = (metaRaw.entityIds && metaRaw.entityIds.length === N)
      ? metaRaw.entityIds
      : Array.from({ length: N }, (_, i) => `ent_${i}`);

    for (let i = 0; i < N; i += 1) {
      const ent = {
        id: entityIds[i],
        name: strings[nameIdxView[i]] || entityIds[i],
        prim: PRIM_BY_CODE[kindView[i]] || 'sphere',
        material: materials[matView[i]] ? materials[matView[i]].id : '',
        position: [posView[i * 3], posView[i * 3 + 1], posView[i * 3 + 2]],
        rotation: [rotView[i * 4], rotView[i * 4 + 1], rotView[i * 4 + 2], rotView[i * 4 + 3]],
        scale: [scaleView[i * 3], scaleView[i * 3 + 1], scaleView[i * 3 + 2]],
      };
      if (parentView[i] >= 0) ent.parent = entityIds[parentView[i]];
      if (ent.prim === 'mesh' && meshIdxView[i] >= 0 && meshes[meshIdxView[i]]) {
        ent.mesh = meshes[meshIdxView[i]].id;
      }
      const colAbs = entsEntry.offset + offCol + i * 4;
      if (bytes[colAbs + 3] > 0) {
        ent.color = rgbaToHex(bytes[colAbs], bytes[colAbs + 1], bytes[colAbs + 2]);
      }
      if (lightIntView[i] > 0) {
        const lAbs = entsEntry.offset + offLightCol + i * 4;
        ent.light = {
          color: rgbaToHex(bytes[lAbs], bytes[lAbs + 1], bytes[lAbs + 2]),
          intensity: lightIntView[i],
        };
      }
      entities.push(ent);
    }
  }

  // Decode BHVR
  const bhvrEntry = chunkMap.get('BHVR');
  if (bhvrEntry) {
    const bv = new DataView(bytes.buffer, bytes.byteOffset + bhvrEntry.offset, bhvrEntry.length);
    const bCount = bv.getUint32(0, true);
    for (let i = 0; i < bCount; i += 1) {
      const base = 4 + i * 32;
      const type = BHVR_BY_CODE[bytes[bhvrEntry.offset + base]];
      const entityIdx = bv.getUint32(base + 4, true);
      const p0 = bv.getFloat32(base + 8, true);
      const p1 = bv.getFloat32(base + 12, true);
      const p2 = bv.getFloat32(base + 16, true);
      const p3 = bv.getFloat32(base + 20, true);
      const p4 = bv.getFloat32(base + 24, true);
      const p5 = bv.getFloat32(base + 28, true);

      const ent = entities[entityIdx];
      if (!ent || !type) continue;
      if (!ent.behaviours) ent.behaviours = [];
      if (type === 'spin') ent.behaviours.push({ type, axis: [p0, p1, p2], speed: p3 });
      else if (type === 'orbit') ent.behaviours.push({ type, center: [p0, p1, p2], speed: p3, phase: p4 });
      else if (type === 'bob') ent.behaviours.push({ type, axis: [p0, p1, p2], amplitude: p3, speed: p4, phase: p5 });
    }
  }

  const { counts: _c, extensions, materialIds: _m, meshIds: _ms, entityIds: _e, ...cleanMeta } = metaRaw;

  const world = {
    format: 'voidwright-world',
    version: `${versionMajor}.${versionMinor}`,
    meta: cleanMeta,
    extensions: extensions || {},
    sky: {
      seed: skySeed,
      baseColor: skyBase,
      nebula: { colors: nebColors, density: skyDensity, scale: skyScale },
    },
    stars: {
      seed: starSeed,
      count: starCount,
      minRadius: starMinR,
      maxRadius: starMaxR,
      palette: starPalette,
      size: starSize,
    },
    materials,
    meshes,
    entities,
  };

  return {
    world,
    header: { versionMajor, versionMinor, chunkCount },
    chunks,
    views,
  };
}
