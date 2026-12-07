/**
 * @fileoverview GLSL ES 3.00 shaders for high-tier bloom-lite post-processing.
 */

export const BLOOM_FULLSCREEN_VERT = `#version 300 es
precision highp float;

out highp vec2 vUv;

void main() {
  highp float x = float((gl_VertexID & 1) << 2) - 1.0;
  highp float y = float((gl_VertexID & 2) << 1) - 1.0;
  vUv = vec2(x, y) * 0.5 + 0.5;
  gl_Position = vec4(x, y, 0.0, 1.0);
}
`;

export const BLOOM_BRIGHT_FRAG = `#version 300 es
precision mediump float;

in highp vec2 vUv;
uniform mediump sampler2D uSceneTex;
uniform mediump float uThreshold;
uniform mediump float uKnee;
out mediump vec4 fragColor;

void main() {
  mediump vec3 color = texture(uSceneTex, vUv).rgb;
  mediump float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  mediump float soft = clamp(luma - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = (soft * soft) / max(4.0 * uKnee, 0.0001);
  mediump float contrib = max(soft, luma - uThreshold) / max(luma, 0.0001);
  fragColor = vec4(color * max(contrib, 0.0), 1.0);
}
`;

export const BLOOM_BLUR_FRAG = `#version 300 es
precision mediump float;

in highp vec2 vUv;
uniform mediump sampler2D uSourceTex;
uniform highp vec2 uDirection;
out mediump vec4 fragColor;

void main() {
  mediump vec3 acc = texture(uSourceTex, vUv).rgb * 0.2270270270;
  highp vec2 off1 = uDirection * 1.3846153846;
  highp vec2 off2 = uDirection * 3.2307692308;
  acc += texture(uSourceTex, vUv + off1).rgb * 0.3162162162;
  acc += texture(uSourceTex, vUv - off1).rgb * 0.3162162162;
  acc += texture(uSourceTex, vUv + off2).rgb * 0.0702702703;
  acc += texture(uSourceTex, vUv - off2).rgb * 0.0702702703;
  fragColor = vec4(acc, 1.0);
}
`;

export const BLOOM_COMPOSITE_FRAG = `#version 300 es
precision mediump float;

in highp vec2 vUv;
uniform mediump sampler2D uSceneTex;
uniform mediump sampler2D uBloomTex;
uniform mediump float uBloomIntensity;
uniform mediump float uExposure;
out mediump vec4 fragColor;

void main() {
  mediump vec3 scene = texture(uSceneTex, vUv).rgb;
  mediump vec3 bloom = texture(uBloomTex, vUv).rgb;
  mediump vec3 hdr = (scene + bloom * uBloomIntensity) * uExposure;
  mediump vec3 mapped = clamp((hdr * (2.51 * hdr + 0.03)) / (hdr * (2.43 * hdr + 0.59) + 0.14), 0.0, 1.0);
  fragColor = vec4(pow(mapped, vec3(1.0 / 2.2)), 1.0);
}
`;
