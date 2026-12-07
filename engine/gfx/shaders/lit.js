/**
 * GLSL ES 3.00 shader for lit & emissive Voidwright entities:
 * - Optional UV attribute (location = 2) + base albedo texture (uHasTexture / uBaseMap).
 * - Multi-light rig (up to 8 Sun, Point, and Spot lights) with 100% backward-compatible
 *   legacy single-light fallback when uLightCount <= 0.
 * - Enhanced emissive lamp mode (uEmissive > 0.5) scaled by uEmissionStrength (default 1.0).
 * - Configurable directional shadow mapping with 3x3 PCF soft filtering modulated by uShadowIntensity.
 */

export const LIT_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;

uniform mat4 uViewProj;
uniform mat4 uModel;
uniform mat4 uLightViewProj;

out vec3 vWorldNormal;
out vec3 vRelPos;
out vec2 vUv;
out vec4 vLightSpacePos;

void main() {
  vec4 relPos = uModel * vec4(aPosition, 1.0);
  vRelPos = relPos.xyz;
  vWorldNormal = normalize(mat3(uModel) * aNormal);
  vUv = aUv;
  vLightSpacePos = uLightViewProj * relPos;
  gl_Position = uViewProj * relPos;
}
`;

export const LIT_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec3 vWorldNormal;
in vec3 vRelPos;
in vec2 vUv;
in vec4 vLightSpacePos;

uniform vec3 uBaseColor;
uniform vec3 uLightPosRel;
uniform vec3 uAmbientColor;
uniform vec3 uRimColor;
uniform float uEmissive;
uniform float uEmissionStrength;

uniform float uHasTexture;
uniform sampler2D uBaseMap;

uniform int uLightCount;
uniform vec3 uLightPos[8];
uniform vec3 uLightDir[8];
uniform vec3 uLightColor[8];
uniform vec4 uLightParams[8];

uniform float uShadowEnabled;
uniform float uShadowIntensity;
uniform float uShadowBias;
uniform sampler2D uShadowMap;

out vec4 outColor;

float computeShadowFactor(vec4 lightSpacePos, vec3 normal, vec3 lightDir) {
  if (uShadowEnabled <= 0.5 || uShadowIntensity <= 0.0001) {
    return 1.0;
  }
  vec3 projCoords = lightSpacePos.xyz / max(lightSpacePos.w, 0.0001);
  projCoords = projCoords * 0.5 + 0.5;
  if (projCoords.z > 1.0 || projCoords.x < 0.0 || projCoords.x > 1.0 || projCoords.y < 0.0 || projCoords.y > 1.0) {
    return 1.0;
  }

  float bias = max(uShadowBias * (1.0 - dot(normal, lightDir)), uShadowBias * 0.5);
  vec2 texelSize = 1.0 / vec2(max(textureSize(uShadowMap, 0), ivec2(1)));
  float occluded = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      float closestDepth = texture(uShadowMap, projCoords.xy + vec2(float(x), float(y)) * texelSize).r;
      occluded += (projCoords.z - bias > closestDepth) ? 1.0 : 0.0;
    }
  }
  occluded /= 9.0;
  return 1.0 - occluded * clamp(uShadowIntensity, 0.0, 1.0);
}

void main() {
  vec3 n = normalize(vWorldNormal);
  vec3 v = normalize(-vRelPos);
  float ndv = max(dot(n, v), 0.0);

  vec3 albedo = uBaseColor;
  if (uHasTexture > 0.5) {
    albedo *= texture(uBaseMap, vUv).rgb;
  }

  if (uEmissive > 0.5) {
    float strength = uEmissionStrength > 0.0001 ? uEmissionStrength : 1.0;
    float core = 0.78 + 0.52 * pow(ndv, 1.5);
    float corona = pow(1.0 - ndv, 2.0) * 0.45;
    vec3 lampCore = mix(albedo, vec3(1.0), 0.25 * clamp(strength - 0.5, 0.0, 1.0));
    vec3 color = (lampCore * core + uRimColor * corona) * strength;
    outColor = vec4(color, 1.0);
    return;
  }

  vec3 lighting = uAmbientColor;

  if (uLightCount <= 0) {
    // Legacy single-light fallback (uLightColor[0] aliases uLightColor in WebGL2)
    vec3 toLight = uLightPosRel - vRelPos;
    float dist = max(length(toLight), 0.001);
    vec3 l = toLight / dist;
    float atten = 1.0 / (1.0 + 0.0018 * dist * dist);
    float ndl = max(dot(n, l), 0.0);
    float shadow = computeShadowFactor(vLightSpacePos, n, l);
    lighting += uLightColor[0] * ndl * (0.35 + 0.95 * atten) * shadow;
  } else {
    int count = min(uLightCount, 8);
    for (int i = 0; i < 8; i++) {
      if (i >= count) break;
      int lightType = int(uLightParams[i].x + 0.5);
      float range = max(uLightParams[i].y, 0.001);
      vec3 l;
      float atten = 1.0;
      float shadow = 1.0;

      if (lightType == 1) {
        // Directional Sun light
        l = normalize(-uLightDir[i]);
        shadow = computeShadowFactor(vLightSpacePos, n, l);
      } else {
        // Point (0) or Spot (2) light
        vec3 toLight = uLightPos[i] - vRelPos;
        float dist = max(length(toLight), 0.001);
        l = toLight / dist;
        float falloff = clamp(1.0 - dist / range, 0.0, 1.0);
        atten = (falloff * falloff) / (1.0 + 0.04 * dist * dist);
        if (lightType == 2) {
          vec3 spotDir = normalize(uLightDir[i]);
          float cosTheta = dot(-l, spotDir);
          float cosOuter = uLightParams[i].z;
          float cosInner = max(uLightParams[i].w, cosOuter + 0.0001);
          atten *= smoothstep(cosOuter, cosInner, cosTheta);
        }
      }

      float ndl = max(dot(n, l), 0.0);
      lighting += uLightColor[i] * ndl * atten * shadow;
    }
  }

  float rim = pow(1.0 - ndv, 2.8);
  vec3 color = albedo * lighting + uRimColor * rim * 0.48;
  outColor = vec4(color, 1.0);
}
`;
