/**
 * Procedural primitive geometry generators with u16 indices.
 * All vertices are generated in right-handed Y-up space.
 */

const CUBE_FACES = [
  { origin: [1, -1, 1], u: [0, 0, -2], v: [0, 2, 0] },
  { origin: [-1, -1, -1], u: [0, 0, 2], v: [0, 2, 0] },
  { origin: [-1, 1, 1], u: [2, 0, 0], v: [0, 0, -2] },
  { origin: [-1, -1, -1], u: [2, 0, 0], v: [0, 0, 2] },
  { origin: [-1, -1, 1], u: [2, 0, 0], v: [0, 2, 0] },
  { origin: [1, -1, -1], u: [-2, 0, 0], v: [0, 2, 0] },
];

/**
 * Generates a unit cube-sphere mesh with u16 indices.
 * @param {number} [detail=3] Detail level 1..4 (subdivisions per cube face edge: 4, 8, 16, 24).
 */
export function createCubeSphere(detail = 3) {
  const level = Math.max(1, Math.min(4, detail | 0));
  const segs = level === 1 ? 4 : level === 2 ? 8 : level === 3 ? 16 : 24;
  const vertsPerFace = (segs + 1) * (segs + 1);
  const vertexCount = 6 * vertsPerFace;
  const indexCount = 6 * segs * segs * 6;

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const indices = new Uint16Array(indexCount);

  let vOffset = 0;
  let iOffset = 0;

  for (let f = 0; f < 6; f += 1) {
    const face = CUBE_FACES[f];
    const baseVertex = f * vertsPerFace;

    for (let y = 0; y <= segs; y += 1) {
      const vt = y / segs;
      for (let x = 0; x <= segs; x += 1) {
        const ut = x / segs;
        const px = face.origin[0] + face.u[0] * ut + face.v[0] * vt;
        const py = face.origin[1] + face.u[1] * ut + face.v[1] * vt;
        const pz = face.origin[2] + face.u[2] * ut + face.v[2] * vt;
        const invLen = 1 / Math.hypot(px, py, pz);
        const nx = px * invLen;
        const ny = py * invLen;
        const nz = pz * invLen;

        positions[vOffset] = nx;
        positions[vOffset + 1] = ny;
        positions[vOffset + 2] = nz;
        normals[vOffset] = nx;
        normals[vOffset + 1] = ny;
        normals[vOffset + 2] = nz;
        vOffset += 3;
      }
    }

    const row = segs + 1;
    for (let y = 0; y < segs; y += 1) {
      for (let x = 0; x < segs; x += 1) {
        const a = baseVertex + y * row + x;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;

        indices[iOffset] = a;
        indices[iOffset + 1] = b;
        indices[iOffset + 2] = d;
        indices[iOffset + 3] = a;
        indices[iOffset + 4] = d;
        indices[iOffset + 5] = c;
        iOffset += 6;
      }
    }
  }

  return { positions, normals, indices, vertexCount, indexCount };
}

/**
 * Generates a unit box (-0.5..0.5) with flat face normals and u16 indices.
 */
export function createBox() {
  const faceNormals = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  ];
  const positions = new Float32Array(24 * 3);
  const normals = new Float32Array(24 * 3);
  const indices = new Uint16Array(36);

  let v = 0;
  let idx = 0;
  for (let f = 0; f < 6; f += 1) {
    const face = CUBE_FACES[f];
    const fn = faceNormals[f];
    const base = f * 4;
    for (let y = 0; y <= 1; y += 1) {
      for (let x = 0; x <= 1; x += 1) {
        positions[v] = (face.origin[0] + face.u[0] * x + face.v[0] * y) * 0.5;
        positions[v + 1] = (face.origin[1] + face.u[1] * x + face.v[1] * y) * 0.5;
        positions[v + 2] = (face.origin[2] + face.u[2] * x + face.v[2] * y) * 0.5;
        normals[v] = fn[0];
        normals[v + 1] = fn[1];
        normals[v + 2] = fn[2];
        v += 3;
      }
    }
    indices[idx] = base;
    indices[idx + 1] = base + 1;
    indices[idx + 2] = base + 3;
    indices[idx + 3] = base;
    indices[idx + 4] = base + 3;
    indices[idx + 5] = base + 2;
    idx += 6;
  }

  return { positions, normals, indices, vertexCount: 24, indexCount: 36 };
}

/**
 * Generates a torus in the XZ plane (Y up) for planetary rings, with u16 indices.
 * @param {number} [majorRadius=1]
 * @param {number} [tubeRadius=0.18]
 * @param {number} [radialSegments=12]
 * @param {number} [tubularSegments=48]
 */
export function createTorus(majorRadius = 1, tubeRadius = 0.18, radialSegments = 12, tubularSegments = 48) {
  const vertexCount = (radialSegments + 1) * (tubularSegments + 1);
  const indexCount = radialSegments * tubularSegments * 6;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const indices = new Uint16Array(indexCount);

  let v = 0;
  for (let j = 0; j <= radialSegments; j += 1) {
    const phi = (j / radialSegments) * Math.PI * 2;
    const cosPhi = Math.cos(phi);
    const sinPhi = Math.sin(phi);

    for (let i = 0; i <= tubularSegments; i += 1) {
      const theta = (i / tubularSegments) * Math.PI * 2;
      const cosTheta = Math.cos(theta);
      const sinTheta = Math.sin(theta);

      const r = majorRadius + tubeRadius * cosPhi;
      positions[v] = r * cosTheta;
      positions[v + 1] = tubeRadius * sinPhi;
      positions[v + 2] = r * sinTheta;

      normals[v] = cosPhi * cosTheta;
      normals[v + 1] = sinPhi;
      normals[v + 2] = cosPhi * sinTheta;
      v += 3;
    }
  }

  let idx = 0;
  const stride = tubularSegments + 1;
  for (let j = 0; j < radialSegments; j += 1) {
    for (let i = 0; i < tubularSegments; i += 1) {
      const a = j * stride + i;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;

      indices[idx] = a;
      indices[idx + 1] = b;
      indices[idx + 2] = d;
      indices[idx + 3] = b;
      indices[idx + 4] = c;
      indices[idx + 5] = d;
      idx += 6;
    }
  }

  return { positions, normals, indices, vertexCount, indexCount };
}
