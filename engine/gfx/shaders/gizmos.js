/**
 * GLSL ES 3.00 overlay shader for M7.2 constant-screen-size transform gizmos
 * and selection highlight wireframe/axes (depth test off).
 */

export const GIZMO_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aColor;

uniform mat4 uViewProj;
uniform vec3 uOriginRel;
uniform float uScale;

out vec3 vColor;

void main() {
  vec3 rel = uOriginRel + aPosition * uScale;
  vColor = aColor;
  gl_Position = uViewProj * vec4(rel, 1.0);
}
`;

export const GIZMO_FRAGMENT_SHADER = `#version 300 es
precision mediump float;

in vec3 vColor;
out vec4 outColor;

void main() {
  outColor = vec4(vColor, 1.0);
}
`;
