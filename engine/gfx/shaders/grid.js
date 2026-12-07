/**
 * GLSL ES 3.00 Unity-style infinite anti-aliased XZ ground grid (y = 0).
 * Renders on a single large camera-centered quad with fwidth() anti-aliasing,
 * 1-unit minor lines, 10-unit major lines, red X-axis, blue Z-axis, and smooth distance fade.
 */

export const GRID_VERTEX_SHADER = `#version 300 es
precision highp float;

uniform mat4 uViewProj;
uniform vec3 uCamPosRelGrid; // camera world XZ modulo/offset for grid alignment, Y = camera world Y
uniform float uGridExtent;

out vec3 vWorldPos;
out vec3 vRelPos;

void main() {
  // 2 triangles (6 vertices) forming a large XZ plane at y = 0 in world space
  int id = gl_VertexID;
  vec2 corner = vec2(
    (id == 1 || id == 2 || id == 4) ? 1.0 : -1.0,
    (id == 2 || id == 4 || id == 5) ? 1.0 : -1.0
  );

  vec3 rel = vec3(corner.x * uGridExtent, -uCamPosRelGrid.y, corner.y * uGridExtent);
  vRelPos = rel;
  vWorldPos = vec3(uCamPosRelGrid.x + rel.x, 0.0, uCamPosRelGrid.z + rel.z);
  gl_Position = uViewProj * vec4(rel, 1.0);
}
`;

export const GRID_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vRelPos;

uniform float uFadeDistance;

out vec4 outColor;

float gridLine(vec2 coord, float scale) {
  vec2 p = coord / scale;
  vec2 grid = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(0.0001));
  float line = min(grid.x, grid.y);
  return 1.0 - min(line, 1.0);
}

void main() {
  vec2 coord = vWorldPos.xz;
  float dist = length(vRelPos.xz);
  float fade = 1.0 - smoothstep(uFadeDistance * 0.25, uFadeDistance, dist);
  if (fade <= 0.001) discard;

  float minor = gridLine(coord, 1.0) * 0.24;
  float major = gridLine(coord, 10.0) * 0.48;

  vec2 axisWidth = max(fwidth(coord), vec2(0.0001));
  float xAxis = (1.0 - min(abs(coord.y) / (axisWidth.y * 1.6), 1.0)) * 0.85;
  float zAxis = (1.0 - min(abs(coord.x) / (axisWidth.x * 1.6), 1.0)) * 0.85;

  float alpha = max(max(minor, major), max(xAxis, zAxis)) * fade;
  if (alpha <= 0.002) discard;

  vec3 color = vec3(0.62, 0.66, 0.78);
  if (major > minor) color = vec3(0.78, 0.82, 0.94);
  if (xAxis > major && xAxis >= zAxis) color = vec3(0.92, 0.30, 0.34);
  else if (zAxis > major && zAxis > xAxis) color = vec3(0.28, 0.56, 0.98);

  outColor = vec4(color, alpha);
}
`;
