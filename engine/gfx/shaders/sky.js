/**
 * GLSL ES 3.00 shaders for M4.2 baked cubemap sky:
 * 1) Bake shader: deterministic 5-octave 3D value-noise FBM rendered once into a 6-face cubemap
 *    using exact texel-center UVs (gl_FragCoord) to eliminate cubemap edge seams.
 * 2) Sky pass shader: single fullscreen triangle computing the world ray direction in highp
 *    at z = 0.0 (mid-frustum) to avoid mediump far-plane precision artifacts.
 */

export const SKY_FULLSCREEN_VERT = `#version 300 es
precision highp float;

out vec2 vUv;

void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  vUv = vec2(x, y);
  gl_Position = vec4(x, y, 0.9999, 1.0);
}
`;

export const SKY_BAKE_FRAG = `#version 300 es
precision highp float;

uniform int uFace;
uniform float uBakeSize;
uniform float uSeed;
uniform vec3 uBaseColor;
uniform vec3 uNebulaColorA;
uniform vec3 uNebulaColorB;
uniform float uDensity;
uniform float uScale;

out vec4 outColor;

vec3 faceDir(int face, vec2 uv) {
  if (face == 0) return normalize(vec3( 1.0, -uv.y, -uv.x));
  if (face == 1) return normalize(vec3(-1.0, -uv.y,  uv.x));
  if (face == 2) return normalize(vec3( uv.x,  1.0,  uv.y));
  if (face == 3) return normalize(vec3( uv.x, -1.0, -uv.y));
  if (face == 4) return normalize(vec3( uv.x, -uv.y,  1.0));
  return normalize(vec3(-uv.x, -uv.y, -1.0));
}

float hash3(vec3 p) {
  vec3 q = fract(p * vec3(0.1031, 0.1030, 0.0973) + vec3(uSeed * 0.0017));
  q += dot(q, q.yxz + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

  float n000 = hash3(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash3(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash3(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash3(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash3(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash3(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash3(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash3(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);

  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

float fbm(vec3 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 5; i++) {
    value += amp * noise3(p);
    p = p * 2.03 + vec3(1.7, -2.3, 1.1);
    amp *= 0.5;
  }
  return value;
}

void main() {
  // Exact texel-center UV in [-1, 1] for seamless cubemap edges
  vec2 uv = (gl_FragCoord.xy / uBakeSize) * 2.0 - 1.0;
  vec3 dir = faceDir(uFace, uv);

  // Tilted atmospheric / galactic band
  vec3 planeNormal = normalize(vec3(0.18, 0.92, -0.34));
  float planeDist = abs(dot(dir, planeNormal));
  float band = exp(-planeDist * 3.4);

  // Domain-warped volumetric clouds
  vec3 p = dir * uScale;
  float warp = fbm(p + vec3(3.1, -1.7, 2.4));
  float cloudA = fbm(p * 1.15 + vec3(warp * 1.35));
  float cloudB = fbm(p * 2.05 - vec3(warp * 1.05) + vec3(4.2, 1.9, -3.5));

  float maskA = smoothstep(0.30, 0.82, cloudA) * (0.38 + 0.82 * band);
  float maskB = smoothstep(0.40, 0.86, cloudB) * (0.28 + 0.90 * band);

  // Subtle horizon / zenith gradient for non-galaxy worlds as well as nebulae
  float horizon = exp(-abs(dir.y) * 2.8);

  vec3 col = uBaseColor;
  col += uNebulaColorA * maskA * uDensity * 0.85;
  col += uNebulaColorB * maskB * uDensity * 0.72;
  col += mix(uNebulaColorA, uNebulaColorB, 0.5) * horizon * uDensity * 0.22;

  outColor = vec4(col, 1.0);
}
`;

export const SKY_PASS_VERT = `#version 300 es
precision highp float;

uniform mat4 uInvViewProj;

out vec3 vRayDir;

void main() {
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  // Evaluate at z = 0.0 (mid-frustum) in highp for well-conditioned w and zero artifacts
  vec4 midPoint = uInvViewProj * vec4(x, y, 0.0, 1.0);
  vRayDir = midPoint.xyz / midPoint.w;
  gl_Position = vec4(x, y, 0.9999, 1.0);
}
`;

export const SKY_PASS_FRAG = `#version 300 es
precision highp float;

in vec3 vRayDir;

uniform samplerCube uSkyCube;
uniform float uDriftAngle;

out vec4 outColor;

void main() {
  vec3 dir = normalize(vRayDir);
  float c = cos(uDriftAngle);
  float s = sin(uDriftAngle);
  vec3 rotatedDir = vec3(dir.x * c - dir.z * s, dir.y, dir.x * s + dir.z * c);
  outColor = texture(uSkyCube, rotatedDir);
}
`;
