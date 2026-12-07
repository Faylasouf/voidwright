/**
 * @fileoverview GLSL ES 3.00 shaders for soft circular glowing particles.
 */

export const PARTICLES_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in highp vec3 aPosition;
layout(location = 1) in mediump vec3 aColor;
layout(location = 2) in highp float aSize;
layout(location = 3) in mediump float aAlpha;

uniform highp mat4 uViewProj;
uniform highp float uPointScale;
uniform highp float uMinPointSize;
uniform highp float uMaxPointSize;

out mediump vec3 vColor;
out mediump float vAlpha;

void main() {
  highp vec4 clipPos = uViewProj * vec4(aPosition, 1.0);
  gl_Position = clipPos;
  highp float invW = 1.0 / max(clipPos.w, 0.001);
  gl_PointSize = clamp(aSize * uPointScale * invW, uMinPointSize, uMaxPointSize);
  vColor = aColor;
  vAlpha = aAlpha;
}
`;

export const PARTICLES_FRAGMENT_SHADER = `#version 300 es
precision mediump float;

in mediump vec3 vColor;
in mediump float vAlpha;

uniform mediump float uGlowIntensity;

out mediump vec4 fragColor;

void main() {
  mediump vec2 centered = gl_PointCoord - vec2(0.5);
  mediump float distSq = dot(centered, centered) * 4.0;
  if (distSq > 1.0) discard;
  mediump float dist = sqrt(distSq);
  mediump float halo = smoothstep(1.0, 0.0, dist);
  mediump float core = exp(-distSq * 4.5);
  mediump float alpha = clamp((halo * halo * 0.65 + core * 0.75) * vAlpha, 0.0, 1.0);
  mediump vec3 rgb = vColor * (1.0 + core * uGlowIntensity);
  fragColor = vec4(rgb * alpha, alpha);
}
`;
