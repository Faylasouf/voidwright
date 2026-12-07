/**
 * GLSL ES 3.00 shaders for M4.1 deterministic seeded starfield (1 gl.POINTS draw call).
 * Per-star twinkle runs in the vertex shader; gl_PointSize is clamped for mobile GPUs.
 */

export const STARS_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aColor;
layout(location = 2) in vec2 aSizePhase;

uniform mat4 uViewProj;
uniform float uTimeSec;
uniform float uBaseSize;

out vec3 vColor;
out float vAlpha;

void main() {
  vec4 clip = uViewProj * vec4(aPosition, 1.0);
  gl_Position = clip;

  float twinkle = 0.68 + 0.32 * sin(uTimeSec * 2.1 + aSizePhase.y);
  vColor = aColor;
  vAlpha = twinkle;

  float ptSize = clamp(aSizePhase.x * uBaseSize * (0.85 + 0.25 * twinkle), 1.0, 6.0);
  gl_PointSize = ptSize;
}
`;

export const STARS_FRAGMENT_SHADER = `#version 300 es
precision mediump float;

in vec3 vColor;
in float vAlpha;

out vec4 outColor;

void main() {
  vec2 d = gl_PointCoord - vec2(0.5);
  float dist2 = dot(d, d);
  if (dist2 > 0.25) discard;
  float glow = exp(-dist2 * 14.0);
  outColor = vec4(vColor * glow, glow * vAlpha);
}
`;
