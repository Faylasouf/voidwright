import { LIMITS } from './validate.js';

const decoder = new TextDecoder('utf-8');

const GLB_MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN\0"

const COMP_BYTE = 5120;
const COMP_UBYTE = 5121;
const COMP_SHORT = 5122;
const COMP_USHORT = 5123;
const COMP_UINT = 5125;
const COMP_FLOAT = 5126;

const TYPE_COMPONENTS = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
};

function decodeBase64(b64) {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function encodeBase64(bytes) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function parseDataUri(uri, fallbackMime = 'image/png') {
  const comma = uri.indexOf(',');
  if (comma < 0) return null;
  const header = uri.slice(5, comma);
  if (!header.includes(';base64')) return null;
  const mimePart = header.split(';')[0].trim();
  const mimeType = mimePart || fallbackMime;
  const bytes = decodeBase64(uri.slice(comma + 1));
  return { mimeType, bytes, dataUri: uri };
}

function rgbToHex(r, g, b) {
  const cr = Math.max(0, Math.min(255, Math.round(r * 255)));
  const cg = Math.max(0, Math.min(255, Math.round(g * 255)));
  const cb = Math.max(0, Math.min(255, Math.round(b * 255)));
  return `#${((1 << 24) | (cr << 16) | (cg << 8) | cb).toString(16).slice(1)}`;
}

function componentByteSize(componentType) {
  if (componentType === COMP_BYTE || componentType === COMP_UBYTE) return 1;
  if (componentType === COMP_SHORT || componentType === COMP_USHORT) return 2;
  if (componentType === COMP_UINT || componentType === COMP_FLOAT) return 4;
  throw new Error(`Unsupported glTF accessor componentType ${componentType}`);
}

function readComponent(view, byteOffset, componentType) {
  if (componentType === COMP_FLOAT) return view.getFloat32(byteOffset, true);
  if (componentType === COMP_USHORT) return view.getUint16(byteOffset, true);
  if (componentType === COMP_UINT) return view.getUint32(byteOffset, true);
  if (componentType === COMP_UBYTE) return view.getUint8(byteOffset);
  if (componentType === COMP_SHORT) return view.getInt16(byteOffset, true);
  if (componentType === COMP_BYTE) return view.getInt8(byteOffset);
  throw new Error(`Unsupported glTF accessor componentType ${componentType}`);
}

function readAccessor(gltf, buffers, accessorIndex, warnings) {
  const acc = gltf.accessors && gltf.accessors[accessorIndex];
  if (!acc) throw new Error(`Missing glTF accessor ${accessorIndex}`);
  if (acc.sparse) {
    warnings.push(`Accessor ${accessorIndex} uses sparse encoding (unsupported in v1; sparse overrides ignored)`);
  }
  if (acc.bufferView === undefined) {
    throw new Error(`Accessor ${accessorIndex} has no bufferView`);
  }
  const bv = gltf.bufferViews && gltf.bufferViews[acc.bufferView];
  if (!bv) throw new Error(`Missing glTF bufferView ${acc.bufferView}`);
  const bin = buffers[bv.buffer ?? 0];
  if (!bin) throw new Error(`Missing glTF binary buffer ${bv.buffer ?? 0}`);

  const comps = TYPE_COMPONENTS[acc.type];
  if (!comps) throw new Error(`Unsupported glTF accessor type "${acc.type}"`);
  const compSize = componentByteSize(acc.componentType);
  const elemSize = comps * compSize;
  const stride = bv.byteStride || elemSize;
  const baseOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const requiredEnd = baseOffset + (acc.count > 0 ? (acc.count - 1) * stride + elemSize : 0);

  if (requiredEnd > bin.byteLength) {
    throw new Error(`Accessor ${accessorIndex} exceeds binary buffer bounds`);
  }

  const view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const out = new Array(acc.count * comps);
  for (let i = 0; i < acc.count; i += 1) {
    const rowOff = baseOffset + i * stride;
    for (let c = 0; c < comps; c += 1) {
      let val = readComponent(view, rowOff + c * compSize, acc.componentType);
      if (acc.normalized) {
        if (acc.componentType === COMP_UBYTE) val /= 255;
        else if (acc.componentType === COMP_USHORT) val /= 65535;
      }
      out[i * comps + c] = val;
    }
  }
  return { data: out, count: acc.count, components: comps };
}

/**
 * Extracts raw embedded images from `gltf.images` (bufferView or base64 data URI).
 * @param {object} gltf
 * @param {Uint8Array[]} buffers
 * @param {string[]} warnings
 * @returns {Map<number, { name: string, mimeType: string, bytes: Uint8Array, dataUri: string }>}
 */
function extractImages(gltf, buffers, warnings) {
  const imageMap = new Map();
  const gltfImages = Array.isArray(gltf.images) ? gltf.images : [];

  for (let i = 0; i < gltfImages.length; i += 1) {
    const img = gltfImages[i];
    if (!img || typeof img !== 'object') {
      warnings.push(`Textures: image ${i} is malformed and was skipped`);
      continue;
    }

    if (img.bufferView !== undefined) {
      const bv = gltf.bufferViews && gltf.bufferViews[img.bufferView];
      const bin = bv ? buffers[bv.buffer ?? 0] : null;
      if (!bv || !bin) {
        warnings.push(`Textures: image ${i} references missing bufferView ${img.bufferView}`);
        continue;
      }
      const start = bv.byteOffset || 0;
      const end = start + (bv.byteLength || 0);
      if (end > bin.byteLength || end <= start) {
        warnings.push(`Textures: image ${i} bufferView ${img.bufferView} has invalid byte range`);
        continue;
      }
      const bytes = bin.slice(start, end);
      const mimeType = typeof img.mimeType === 'string' && img.mimeType.length > 0 ? img.mimeType : 'image/png';
      const dataUri = `data:${mimeType};base64,${encodeBase64(bytes)}`;
      imageMap.set(i, {
        name: img.name || `Image ${i}`,
        mimeType,
        bytes,
        dataUri,
      });
    } else if (typeof img.uri === 'string' && img.uri.startsWith('data:')) {
      const parsed = parseDataUri(img.uri, img.mimeType || 'image/png');
      if (!parsed || parsed.bytes.byteLength === 0) {
        warnings.push(`Textures: image ${i} has malformed or empty data URI`);
        continue;
      }
      imageMap.set(i, {
        name: img.name || `Image ${i}`,
        mimeType: parsed.mimeType,
        bytes: parsed.bytes,
        dataUri: parsed.dataUri,
      });
    } else if (typeof img.uri === 'string' && img.uri.length > 0) {
      warnings.push(`Textures: external image URI "${img.uri}" is not supported (use embedded GLB or data URI)`);
    } else {
      warnings.push(`Textures: image ${i} has no bufferView or embedded data URI`);
    }
  }

  return imageMap;
}

/**
 * Checks whether a buffer begins with the 4-byte GLB magic header `"glTF"`.
 * @param {ArrayBuffer | Uint8Array} input
 */
export function isGlbBuffer(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < 4) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(0, true) === GLB_MAGIC;
}

/**
 * Parses a glTF 2.0 `.glb` binary or `.gltf` JSON string/object with zero libraries.
 * Returns scene-source meshes (including `uvs` when `TEXCOORD_0` is present), materials,
 * embedded textures, entities (optionally auto-grouped under one root), warnings, and stats.
 *
 * @param {ArrayBuffer | Uint8Array | string | object} input
 * @param {{ idPrefix?: string, modelName?: string, groupUnderRoot?: boolean }} [options]
 * @returns {{
 *   ok: boolean,
 *   errors: string[],
 *   warnings: string[],
 *   meshes: object[],
 *   materials: object[],
 *   textures: Array<{ id: string, name: string, mimeType: string, bytes: Uint8Array, dataUri: string }>,
 *   entities: object[],
 *   stats: { meshes: number, vertices: number, triangles: number, nodes: number, textures: number },
 * }}
 */
export function importGltf(input, { idPrefix = 'imported', modelName = '', groupUnderRoot = false } = {}) {
  const errors = [];
  const warnings = [];
  const stats = { meshes: 0, vertices: 0, triangles: 0, nodes: 0, textures: 0 };

  let gltf = null;
  let glbBin = null;

  try {
    if (input instanceof ArrayBuffer || input instanceof Uint8Array) {
      const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
      if (isGlbBuffer(bytes)) {
        if (bytes.byteLength < 12) {
          throw new Error('Truncated GLB header (requires at least 12 bytes)');
        }
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const version = view.getUint32(4, true);
        const totalLength = view.getUint32(8, true);
        if (version !== 2) {
          throw new Error(`Unsupported GLB version ${version} (only glTF 2.0 is supported)`);
        }
        if (totalLength > bytes.byteLength || totalLength < 12) {
          throw new Error(`Malformed GLB length ${totalLength} for buffer of ${bytes.byteLength} bytes`);
        }

        let offset = 12;
        while (offset < totalLength) {
          if (offset + 8 > totalLength) {
            throw new Error('Truncated GLB chunk header');
          }
          const chunkLen = view.getUint32(offset, true);
          const chunkType = view.getUint32(offset + 4, true);
          offset += 8;
          if (offset + chunkLen > totalLength) {
            throw new Error(`Truncated GLB chunk payload (needed ${chunkLen} bytes)`);
          }
          if (chunkType === CHUNK_JSON) {
            gltf = JSON.parse(decoder.decode(bytes.subarray(offset, offset + chunkLen)));
          } else if (chunkType === CHUNK_BIN) {
            glbBin = bytes.subarray(offset, offset + chunkLen);
          }
          offset += chunkLen;
        }
        if (!gltf) throw new Error('GLB file is missing its required JSON chunk');
      } else {
        gltf = JSON.parse(decoder.decode(bytes));
      }
    } else if (typeof input === 'string') {
      gltf = JSON.parse(input);
    } else if (input && typeof input === 'object') {
      gltf = input;
    } else {
      throw new Error('Unsupported glTF input');
    }

    if (!gltf.asset || !String(gltf.asset.version || '').startsWith('2.')) {
      throw new Error(`Unsupported glTF asset version "${gltf.asset && gltf.asset.version}"`);
    }

    // Warn on unsupported v1 features (never silently lose features)
    if (Array.isArray(gltf.animations) && gltf.animations.length > 0) {
      warnings.push(`Animations are not supported in v1 (${gltf.animations.length} animation(s) ignored)`);
    }
    if (Array.isArray(gltf.skins) && gltf.skins.length > 0) {
      warnings.push(`Skins are not supported in v1 (${gltf.skins.length} skin(s) ignored)`);
    }
    if (Array.isArray(gltf.cameras) && gltf.cameras.length > 0) {
      warnings.push(`Cameras are not supported in v1 (${gltf.cameras.length} camera(s) ignored)`);
    }
    if (gltf.extensions && gltf.extensions.KHR_lights_punctual) {
      warnings.push('glTF lights (KHR_lights_punctual) are not supported in v1');
    }
    if (Array.isArray(gltf.extensionsUsed) && gltf.extensionsUsed.length > 0) {
      warnings.push(`glTF extensions are not supported in v1 (${gltf.extensionsUsed.join(', ')})`);
    } else if (gltf.extensions && Object.keys(gltf.extensions).length > 0) {
      warnings.push(`glTF extensions are not supported in v1 (${Object.keys(gltf.extensions).join(', ')})`);
    }

    // Resolve buffers
    const buffers = [];
    const gltfBuffers = Array.isArray(gltf.buffers) ? gltf.buffers : [];
    for (let i = 0; i < gltfBuffers.length; i += 1) {
      const b = gltfBuffers[i];
      if (!b.uri) {
        if (!glbBin) throw new Error(`glTF buffer ${i} has no URI and no GLB BIN chunk`);
        buffers.push(glbBin);
      } else if (b.uri.startsWith('data:')) {
        const comma = b.uri.indexOf(',');
        if (comma < 0) throw new Error(`Malformed data URI in glTF buffer ${i}`);
        buffers.push(decodeBase64(b.uri.slice(comma + 1)));
      } else {
        throw new Error(`External buffer URI "${b.uri}" is not supported; use self-contained .glb or embedded data URI`);
      }
    }

    // Extract embedded images and textures
    const imageMap = extractImages(gltf, buffers, warnings);
    const textures = [];
    const textureIdByIndex = new Map();
    const gltfTextures = Array.isArray(gltf.textures) ? gltf.textures : [];

    for (let i = 0; i < gltfTextures.length; i += 1) {
      const tex = gltfTextures[i];
      const sourceIdx = tex && Number.isInteger(tex.source) ? tex.source : -1;
      const img = imageMap.get(sourceIdx);
      if (!img) {
        warnings.push(`Textures: texture ${i} references missing or unsupported image source ${tex ? tex.source : undefined}`);
        continue;
      }
      const texId = `${idPrefix}_tex_${i}`;
      textures.push({
        id: texId,
        name: (tex.name || img.name || `Texture ${i}`).slice(0, LIMITS.maxStringLength),
        mimeType: img.mimeType,
        bytes: img.bytes,
        dataUri: img.dataUri,
      });
      textureIdByIndex.set(i, texId);
    }

    if (Array.isArray(gltf.images) && gltf.images.length > 0 && gltfTextures.length === 0) {
      warnings.push(`Textures: ${gltf.images.length} image(s) present without glTF texture definitions`);
    }
    stats.textures = textures.length;

    // Extract materials (base colour + baseColorTexture)
    const materials = [];
    const gltfMats = Array.isArray(gltf.materials) ? gltf.materials : [];
    for (let i = 0; i < gltfMats.length; i += 1) {
      const m = gltfMats[i];
      const pbr = m.pbrMetallicRoughness || {};
      const factor = Array.isArray(pbr.baseColorFactor) ? pbr.baseColorFactor : [0.82, 0.84, 0.92, 1];
      const mat = {
        id: `${idPrefix}_mat_${i}`,
        kind: 'lit',
        color: rgbToHex(factor[0], factor[1], factor[2]),
        roughness: Number.isFinite(pbr.roughnessFactor) ? Math.max(0, Math.min(1, pbr.roughnessFactor)) : 0.7,
      };

      if (pbr.baseColorTexture && Number.isInteger(pbr.baseColorTexture.index)) {
        const resolvedTexId = textureIdByIndex.get(pbr.baseColorTexture.index);
        if (resolvedTexId) {
          mat.textureId = resolvedTexId;
        } else {
          warnings.push(`Textures: material ${i} baseColorTexture ${pbr.baseColorTexture.index} could not be resolved`);
        }
      }

      const unsupportedMaps = [];
      if (pbr.metallicRoughnessTexture) unsupportedMaps.push('metallicRoughnessTexture');
      if (m.normalTexture) unsupportedMaps.push('normalTexture');
      if (m.occlusionTexture) unsupportedMaps.push('occlusionTexture');
      if (m.emissiveTexture) unsupportedMaps.push('emissiveTexture');
      if (unsupportedMaps.length > 0) {
        warnings.push(`Textures: material ${i} uses unsupported texture map(s): ${unsupportedMaps.join(', ')}`);
      }

      materials.push(mat);
    }
    if (materials.length === 0) {
      materials.push({ id: `${idPrefix}_mat_default`, kind: 'lit', color: '#cfd6ee', roughness: 0.7 });
    }

    // Extract triangle meshes
    const meshes = [];
    const meshPrimMap = new Map(); // gltfMeshIdx -> Array<{ meshId, materialId, colorOverride? }>
    const gltfMeshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];

    for (let mIdx = 0; mIdx < gltfMeshes.length; mIdx += 1) {
      const gm = gltfMeshes[mIdx];
      const prims = Array.isArray(gm.primitives) ? gm.primitives : [];
      const created = [];

      for (let pIdx = 0; pIdx < prims.length; pIdx += 1) {
        const prim = prims[pIdx];
        const mode = prim.mode === undefined ? 4 : prim.mode;
        if (mode !== 4) {
          warnings.push(`Mesh ${mIdx} primitive ${pIdx} uses non-triangle mode ${mode} (skipped)`);
          continue;
        }
        if (prim.attributes.POSITION === undefined) {
          throw new Error(`Mesh ${mIdx} primitive ${pIdx} is missing POSITION attribute`);
        }

        const posAcc = readAccessor(gltf, buffers, prim.attributes.POSITION, warnings);
        if (posAcc.count > LIMITS.maxVerticesPerMesh) {
          throw new Error(`Mesh ${mIdx} primitive ${pIdx} has ${posAcc.count} vertices (exceeds max ${LIMITS.maxVerticesPerMesh})`);
        }
        if (posAcc.count > LIMITS.recommendedVerticesPerMesh) {
          warnings.push(`Mesh ${mIdx} primitive ${pIdx} has ${posAcc.count} vertices (recommended <= ${LIMITS.recommendedVerticesPerMesh})`);
        }

        let normals = 'auto';
        if (prim.attributes.NORMAL !== undefined) {
          normals = readAccessor(gltf, buffers, prim.attributes.NORMAL, warnings).data;
        }

        let uvs;
        if (prim.attributes.TEXCOORD_0 !== undefined) {
          const uvAcc = readAccessor(gltf, buffers, prim.attributes.TEXCOORD_0, warnings);
          if (uvAcc.components === 2) {
            uvs = uvAcc.data;
            if (uvAcc.count !== posAcc.count) {
              warnings.push(`Mesh ${mIdx} primitive ${pIdx} TEXCOORD_0 count (${uvAcc.count}) does not match POSITION count (${posAcc.count})`);
            }
          } else {
            warnings.push(`Mesh ${mIdx} primitive ${pIdx} TEXCOORD_0 has ${uvAcc.components} components (expected 2)`);
          }
        }

        let colorOverride;
        if (prim.attributes.COLOR_0 !== undefined) {
          const colAcc = readAccessor(gltf, buffers, prim.attributes.COLOR_0, warnings);
          if (colAcc.count > 0 && colAcc.components >= 3) {
            colorOverride = rgbToHex(colAcc.data[0], colAcc.data[1], colAcc.data[2]);
          }
        }

        let indices;
        if (prim.indices !== undefined) {
          indices = readAccessor(gltf, buffers, prim.indices, warnings).data;
        } else {
          indices = Array.from({ length: posAcc.count }, (_, k) => k);
        }

        const triCount = Math.floor(indices.length / 3);
        stats.meshes += 1;
        stats.vertices += posAcc.count;
        stats.triangles += triCount;

        if (stats.meshes > LIMITS.maxMeshes) {
          throw new Error(`Imported mesh count exceeds hard limit (${LIMITS.maxMeshes})`);
        }
        if (stats.triangles > LIMITS.maxTotalTriangles) {
          throw new Error(`Imported triangle count (${stats.triangles}) exceeds hard limit (${LIMITS.maxTotalTriangles})`);
        }

        const meshId = `${idPrefix}_mesh_${mIdx}_${pIdx}`;
        const meshObj = {
          id: meshId,
          positions: posAcc.data,
          normals,
          indices,
        };
        if (uvs) meshObj.uvs = uvs;
        meshes.push(meshObj);

        const matId = prim.material !== undefined && materials[prim.material]
          ? materials[prim.material].id
          : materials[0].id;
        created.push({ meshId, materialId: matId, colorOverride });
      }
      meshPrimMap.set(mIdx, created);
    }

    if (stats.triangles > LIMITS.recommendedTotalTriangles) {
      warnings.push(`Triangle budget warning: ${stats.triangles} triangles exceeds recommended ${LIMITS.recommendedTotalTriangles}`);
    }

    // Build node hierarchy with TRS transforms
    const entities = [];
    const gltfNodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];
    const parentOfNode = new Map();
    for (let i = 0; i < gltfNodes.length; i += 1) {
      const ch = gltfNodes[i].children;
      if (Array.isArray(ch)) {
        for (const cIdx of ch) parentOfNode.set(cIdx, i);
      }
    }

    for (let nIdx = 0; nIdx < gltfNodes.length; nIdx += 1) {
      const node = gltfNodes[nIdx];
      stats.nodes += 1;
      const prims = node.mesh !== undefined ? (meshPrimMap.get(node.mesh) || []) : [];
      if (prims.length === 0) continue;

      const parentNodeIdx = parentOfNode.get(nIdx);
      const parentEntityId = parentNodeIdx !== undefined && entities.some((e) => e.id === `${idPrefix}_node_${parentNodeIdx}_0`)
        ? `${idPrefix}_node_${parentNodeIdx}_0`
        : undefined;

      for (let p = 0; p < prims.length; p += 1) {
        const entry = prims[p];
        const ent = {
          id: `${idPrefix}_node_${nIdx}_${p}`,
          name: (node.name || `Object ${nIdx}`).slice(0, LIMITS.maxStringLength),
          prim: 'mesh',
          mesh: entry.meshId,
          material: entry.materialId,
          position: Array.isArray(node.translation) ? node.translation.slice(0, 3) : [0, 0, 0],
          rotation: Array.isArray(node.rotation) ? node.rotation.slice(0, 4) : [0, 0, 0, 1],
          scale: Array.isArray(node.scale) ? node.scale.slice(0, 3) : [1, 1, 1],
        };
        if (parentEntityId) ent.parent = parentEntityId;
        if (entry.colorOverride) ent.color = entry.colorOverride;
        entities.push(ent);
      }
    }

    // If glTF had meshes but no nodes referencing them, create default root entities
    if (entities.length === 0 && meshes.length > 0) {
      for (let i = 0; i < meshes.length; i += 1) {
        entities.push({
          id: `${idPrefix}_ent_${i}`,
          name: meshes[i].id,
          prim: 'mesh',
          mesh: meshes[i].id,
          material: materials[0].id,
          position: [0, 0, 0],
          rotation: [0, 0, 0, 1],
          scale: [1, 1, 1],
        });
      }
    }

    // Auto-group all top-level imported entities under ONE clean root parent
    if (groupUnderRoot && entities.length > 0) {
      const rootId = `${idPrefix}_root`;
      const rootEntity = {
        id: rootId,
        name: (modelName || `${idPrefix} Group`).slice(0, LIMITS.maxStringLength),
        prim: 'box',
        material: materials[0].id,
        color: '#ffffff',
        position: [0, 0, 0],
        rotation: [0, 0, 0, 1],
        scale: [1, 1, 1],
        isGroupRoot: true,
      };
      for (let i = 0; i < entities.length; i += 1) {
        if (!entities[i].parent) {
          entities[i].parent = rootId;
        }
      }
      entities.unshift(rootEntity);
    }

    return { ok: true, errors, warnings, meshes, materials, textures, entities, stats };
  } catch (error) {
    errors.push(error.message);
    return { ok: false, errors, warnings, meshes: [], materials: [], textures: [], entities: [], stats };
  }
}
