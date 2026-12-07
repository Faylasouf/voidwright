import { GIZMO_FRAGMENT_SHADER, GIZMO_VERTEX_SHADER } from './shaders/gizmos.js';

const COLOR_X = [0.96, 0.28, 0.34];
const COLOR_Y = [0.32, 0.92, 0.48];
const COLOR_Z = [0.30, 0.62, 1.0];
const COLOR_ACTIVE = [1.0, 0.96, 0.42];

const ROTATE_RING_SEGMENTS = 24;
const ROTATE_RING_RADIUS = 0.88;

/**
 * Snaps a scalar value to the nearest increment when snapping is enabled.
 * @param {number} value
 * @param {number} step
 * @returns {number}
 */
export function snapValue(value, step) {
  if (!Number.isFinite(step) || step <= 0) return value;
  return Math.round(value / step) * step;
}

/**
 * Computes closest distance from a camera-origin ray to a 3D line segment (A -> B)
 * for touch-friendly gizmo axis hit testing.
 * @returns {number}
 */
export function raySegmentDistance(dirX, dirY, dirZ, ax, ay, az, bx, by, bz) {
  const ux = bx - ax;
  const uy = by - ay;
  const uz = bz - az;
  const uLenSq = ux * ux + uy * uy + uz * uz || 1;
  // Project midpoint/samples along the segment for simple, robust hit distance
  let best = Infinity;
  for (let i = 1; i <= 6; i += 1) {
    const t = i / 6;
    const px = ax + ux * t;
    const py = ay + uy * t;
    const pz = az + uz * t;
    const proj = px * dirX + py * dirY + pz * dirZ;
    if (proj <= 0) continue;
    const cx = px - dirX * proj;
    const cy = py - dirY * proj;
    const cz = pz - dirZ * proj;
    const d = Math.hypot(cx, cy, cz);
    if (d < best) best = d;
  }
  return best / Math.sqrt(uLenSq);
}

/**
 * Tests which gizmo axis ('x' | 'y' | 'z') is hit by a camera-relative unit ray.
 * Uses a generous normalized threshold for touch-friendly >= 44 px hit areas.
 * @param {number} ox Entity camera-relative X
 * @param {number} oy Entity camera-relative Y
 * @param {number} oz Entity camera-relative Z
 * @param {number} dx Ray unit X
 * @param {number} dy Ray unit Y
 * @param {number} dz Ray unit Z
 * @param {number} scale Constant-screen-size gizmo world scale
 * @returns {'x' | 'y' | 'z' | null}
 */
export function pickGizmoAxis(ox, oy, oz, dx, dy, dz, scale) {
  const hitThreshold = 0.22;
  const distX = raySegmentDistance(dx, dy, dz, ox, oy, oz, ox + scale, oy, oz);
  const distY = raySegmentDistance(dx, dy, dz, ox, oy, oz, ox, oy + scale, oz);
  const distZ = raySegmentDistance(dx, dy, dz, ox, oy, oz, ox, oy, oz + scale);

  let axis = null;
  let best = hitThreshold;
  if (distX < best) { best = distX; axis = 'x'; }
  if (distY < best) { best = distY; axis = 'y'; }
  if (distZ < best) { best = distZ; axis = 'z'; }
  return axis;
}

/**
 * Appends a single colored line segment (2 vertices x 6 floats) into a destination array.
 * @param {number[]} out
 * @param {number} ax
 * @param {number} ay
 * @param {number} az
 * @param {number} bx
 * @param {number} by
 * @param {number} bz
 * @param {number[]} color
 */
function pushSegment(out, ax, ay, az, bx, by, bz, color) {
  out.push(
    ax, ay, az, color[0], color[1], color[2],
    bx, by, bz, color[0], color[1], color[2],
  );
}

/**
 * Builds move-mode axis arrows (18 vertices: 3 shafts + 6 arrowhead barbs).
 * @param {'x' | 'y' | 'z' | null} activeAxis
 * @returns {Float32Array}
 */
function buildMoveVertices(activeAxis) {
  const cx = activeAxis === 'x' ? COLOR_ACTIVE : COLOR_X;
  const cy = activeAxis === 'y' ? COLOR_ACTIVE : COLOR_Y;
  const cz = activeAxis === 'z' ? COLOR_ACTIVE : COLOR_Z;
  const out = [];

  // X axis arrow
  pushSegment(out, 0, 0, 0, 1, 0, 0, cx);
  pushSegment(out, 1, 0, 0, 0.85, 0.09, 0, cx);
  pushSegment(out, 1, 0, 0, 0.85, -0.09, 0, cx);

  // Y axis arrow
  pushSegment(out, 0, 0, 0, 0, 1, 0, cy);
  pushSegment(out, 0, 1, 0, 0.09, 0.85, 0, cy);
  pushSegment(out, 0, 1, 0, -0.09, 0.85, 0, cy);

  // Z axis arrow
  pushSegment(out, 0, 0, 0, 0, 0, 1, cz);
  pushSegment(out, 0, 0, 1, 0, 0.09, 0.85, cz);
  pushSegment(out, 0, 0, 1, 0, -0.09, 0.85, cz);

  return new Float32Array(out);
}

/**
 * Builds scale-mode axis handles (3 shafts + diamond/box tip caps).
 * @param {'x' | 'y' | 'z' | null} activeAxis
 * @returns {Float32Array}
 */
function buildScaleVertices(activeAxis) {
  const cx = activeAxis === 'x' ? COLOR_ACTIVE : COLOR_X;
  const cy = activeAxis === 'y' ? COLOR_ACTIVE : COLOR_Y;
  const cz = activeAxis === 'z' ? COLOR_ACTIVE : COLOR_Z;
  const out = [];
  const cap = 0.09;

  // X axis shaft + tip box cross
  pushSegment(out, 0, 0, 0, 1, 0, 0, cx);
  pushSegment(out, 1 - cap, -cap, 0, 1 + cap, -cap, 0, cx);
  pushSegment(out, 1 + cap, -cap, 0, 1 + cap, cap, 0, cx);
  pushSegment(out, 1 + cap, cap, 0, 1 - cap, cap, 0, cx);
  pushSegment(out, 1 - cap, cap, 0, 1 - cap, -cap, 0, cx);

  // Y axis shaft + tip box cross
  pushSegment(out, 0, 0, 0, 0, 1, 0, cy);
  pushSegment(out, -cap, 1 - cap, 0, cap, 1 - cap, 0, cy);
  pushSegment(out, cap, 1 - cap, 0, cap, 1 + cap, 0, cy);
  pushSegment(out, cap, 1 + cap, 0, -cap, 1 + cap, 0, cy);
  pushSegment(out, -cap, 1 + cap, 0, -cap, 1 - cap, 0, cy);

  // Z axis shaft + tip box cross
  pushSegment(out, 0, 0, 0, 0, 0, 1, cz);
  pushSegment(out, 0, -cap, 1 - cap, 0, -cap, 1 + cap, cz);
  pushSegment(out, 0, -cap, 1 + cap, 0, cap, 1 + cap, cz);
  pushSegment(out, 0, cap, 1 + cap, 0, cap, 1 - cap, cz);
  pushSegment(out, 0, cap, 1 - cap, 0, -cap, 1 - cap, cz);

  return new Float32Array(out);
}

/**
 * Builds rotate-mode orthogonal rings (YZ ring for X, XZ ring for Y, XY ring for Z).
 * @param {'x' | 'y' | 'z' | null} activeAxis
 * @returns {Float32Array}
 */
function buildRotateVertices(activeAxis) {
  const cx = activeAxis === 'x' ? COLOR_ACTIVE : COLOR_X;
  const cy = activeAxis === 'y' ? COLOR_ACTIVE : COLOR_Y;
  const cz = activeAxis === 'z' ? COLOR_ACTIVE : COLOR_Z;
  const out = [];
  const step = (Math.PI * 2) / ROTATE_RING_SEGMENTS;
  const r = ROTATE_RING_RADIUS;

  for (let i = 0; i < ROTATE_RING_SEGMENTS; i += 1) {
    const a0 = i * step;
    const a1 = (i + 1) * step;
    const c0 = Math.cos(a0) * r;
    const s0 = Math.sin(a0) * r;
    const c1 = Math.cos(a1) * r;
    const s1 = Math.sin(a1) * r;

    // X rotation ring in YZ plane
    pushSegment(out, 0, c0, s0, 0, c1, s1, cx);
    // Y rotation ring in XZ plane
    pushSegment(out, c0, 0, s0, c1, 0, s1, cy);
    // Z rotation ring in XY plane
    pushSegment(out, c0, s0, 0, c1, s1, 0, cz);
  }

  return new Float32Array(out);
}

/**
 * Creates the M7.2 constant-screen-size 3-axis transform gizmo renderer (overlay pass, depth test off).
 * Supports automatic distance-compensated scaling, activeAxis highlighting, and move/rotate/scale modes
 * with zero per-frame allocations.
 * @param {object} backend WebGL2 backend.
 */
export function createTransformGizmo(backend) {
  const program = backend.createProgram(GIZMO_VERTEX_SHADER, GIZMO_FRAGMENT_SHADER, 'gizmo');
  const uViewProj = backend.getUniformLocation(program, 'uViewProj');
  const uOriginRel = backend.getUniformLocation(program, 'uOriginRel');
  const uScale = backend.getUniformLocation(program, 'uScale');

  const stride = 6 * 4;

  function buildMesh(verts) {
    const vbo = backend.createBuffer('array', verts, 'static');
    const vao = backend.createVertexArray({
      attributes: [
        { location: 0, buffer: vbo, size: 3, stride, offset: 0 },
        { location: 1, buffer: vbo, size: 3, stride, offset: 3 * 4 },
      ],
    });
    return { vao, count: verts.length / 6 };
  }

  const meshes = {
    move: {
      none: buildMesh(buildMoveVertices(null)),
      x: buildMesh(buildMoveVertices('x')),
      y: buildMesh(buildMoveVertices('y')),
      z: buildMesh(buildMoveVertices('z')),
    },
    rotate: {
      none: buildMesh(buildRotateVertices(null)),
      x: buildMesh(buildRotateVertices('x')),
      y: buildMesh(buildRotateVertices('y')),
      z: buildMesh(buildRotateVertices('z')),
    },
    scale: {
      none: buildMesh(buildScaleVertices(null)),
      x: buildMesh(buildScaleVertices('x')),
      y: buildMesh(buildScaleVertices('y')),
      z: buildMesh(buildScaleVertices('z')),
    },
  };

  /**
   * Draws the gizmo at a camera-relative position with automatic distance-compensated scale.
   * @param {Float32Array} viewProj
   * @param {number} relX
   * @param {number} relY
   * @param {number} relZ
   * @param {{ activeAxis?: 'x' | 'y' | 'z' | null, mode?: 'move' | 'rotate' | 'scale', scale?: number }} [options]
   */
  function draw(viewProj, relX, relY, relZ, options) {
    const dist = Math.hypot(relX, relY, relZ);
    const gizmoScale = options && Number.isFinite(options.scale) && options.scale > 0
      ? options.scale
      : Math.max(0.8, dist * 0.16);
    const mode = options && (options.mode === 'rotate' || options.mode === 'scale')
      ? options.mode
      : 'move';
    const axisKey = options && (options.activeAxis === 'x' || options.activeAxis === 'y' || options.activeAxis === 'z')
      ? options.activeAxis
      : 'none';
    const mesh = meshes[mode][axisKey];

    backend.setDepthTest(false, false);
    backend.setCullFace(false);
    backend.setBlend('none');
    backend.useProgram(program);
    backend.setUniformMat4(uViewProj, viewProj);
    backend.setUniformVec3(uOriginRel, relX, relY, relZ);
    backend.setUniformFloat(uScale, gizmoScale);
    backend.bindVertexArray(mesh.vao);
    backend.drawArrays('lines', mesh.count, true);
  }

  return { draw };
}
