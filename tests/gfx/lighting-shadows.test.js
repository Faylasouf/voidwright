import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createLightRig,
  LIGHT_TYPE_POINT,
  LIGHT_TYPE_SPOT,
  LIGHT_TYPE_SUN,
  MAX_LIGHTS,
  packSceneLights,
} from '../../engine/gfx/lighting.js';
import {
  computeSunLightMatrix,
  createShadowController,
  DEFAULT_SHADOW_CONFIG,
  normalizeShadowConfig,
  SHADOW_FRAGMENT_SHADER,
  SHADOW_QUALITY_SIZES,
  SHADOW_VERTEX_SHADER,
} from '../../engine/gfx/shadows.js';
import { LIT_FRAGMENT_SHADER, LIT_VERTEX_SHADER } from '../../engine/gfx/shaders/lit.js';
import { buildScene, updateTransforms } from '../../engine/scene/scene.js';

function assertAllFinite(typedArray, label) {
  for (let i = 0; i < typedArray.length; i += 1) {
    assert.ok(Number.isFinite(typedArray[i]), `${label}[${i}] must be finite (got ${typedArray[i]})`);
  }
}

function makeBaseWorld(entities, extraMaterials = []) {
  return {
    format: 'voidwright-world',
    version: '1.0',
    sky: { seed: 1, baseColor: '#05020f' },
    stars: { seed: 1, count: 0, minRadius: 50, maxRadius: 100, size: 1, palette: ['#ffffff'] },
    materials: [
      { id: 'mat-lit', kind: 'lit', color: '#cccccc' },
      { id: 'mat-lamp', kind: 'emissive', color: '#ffaa44' },
      { id: 'mat-neon', kind: 'emissive', color: '#00ffff' },
      ...extraMaterials,
    ],
    meshes: [],
    entities,
  };
}

function createMockWebGL2Backend() {
  let nextId = 1;
  const deleted = { textures: 0, framebuffers: 0, programs: 0 };
  const texSizes = [];
  const gl = {
    TEXTURE_2D: 0x0de1,
    TEXTURE0: 0x84c0,
    DEPTH_COMPONENT24: 0x81a6,
    DEPTH_COMPONENT: 0x1902,
    UNSIGNED_INT: 0x1405,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    NEAREST: 0x2600,
    CLAMP_TO_EDGE: 0x812f,
    FRAMEBUFFER: 0x8d40,
    DEPTH_ATTACHMENT: 0x8d00,
    NONE: 0,
    DEPTH_TEST: 0x0b71,
    DEPTH_BUFFER_BIT: 0x0100,
    isContextLost: () => false,
    createTexture: () => ({ id: nextId++ }),
    bindTexture: () => {},
    texImage2D: (_t, _l, _if, w, h) => { texSizes.push([w, h]); },
    texParameteri: () => {},
    deleteTexture: () => { deleted.textures += 1; },
    createFramebuffer: () => ({ id: nextId++ }),
    bindFramebuffer: () => {},
    framebufferTexture2D: () => {},
    drawBuffers: () => {},
    readBuffer: () => {},
    deleteFramebuffer: () => { deleted.framebuffers += 1; },
    viewport: () => {},
    enable: () => {},
    depthMask: () => {},
    clear: () => {},
    activeTexture: () => {},
  };

  return {
    gl,
    deleted,
    texSizes,
    createProgram: (_vs, _fs, label) => ({ id: nextId++, label }),
    getUniformLocation: (_p, name) => ({ name }),
    useProgram: () => {},
    setUniformMat4: () => {},
    restoreViewport: () => {},
    deleteProgram: () => { deleted.programs += 1; },
  };
}

test('createLightRig allocates fixed typed arrays and packSceneLights packs Sun, Point, and Spot lights', () => {
  const rig = createLightRig();
  assert.equal(rig.maxLights, MAX_LIGHTS);
  assert.equal(rig.positions.length, MAX_LIGHTS * 3);
  assert.equal(rig.directions.length, MAX_LIGHTS * 3);
  assert.equal(rig.colors.length, MAX_LIGHTS * 3);
  assert.equal(rig.params.length, MAX_LIGHTS * 4);

  const world = makeBaseWorld([
    {
      id: 'sun-1',
      prim: 'sphere',
      material: 'mat-lit',
      position: [0, 50, 0],
      light: {
        type: 'sun',
        color: '#ffffff',
        intensity: 2.0,
        direction: [0, -3, -4],
      },
    },
    {
      id: 'point-1',
      prim: 'sphere',
      material: 'mat-lit',
      position: [10, 5, -2],
      light: {
        type: 'point',
        color: '#ff0000',
        intensity: 3.0,
        range: 30,
      },
    },
    {
      id: 'spot-1',
      prim: 'box',
      material: 'mat-lit',
      position: [-4, 8, 6],
      light: {
        type: 'spot',
        color: '#00ff00',
        intensity: 1.5,
        direction: [0, -1, 0],
        range: 25,
        spotAngle: Math.PI / 6,
      },
    },
  ]);

  const scene = buildScene(world);
  const cameraPos = [2, 1, 3];
  updateTransforms(scene, cameraPos);

  const summary = packSceneLights(rig, world, scene, cameraPos);
  assert.equal(summary.count, 3);
  assert.equal(summary.hasSun, true);

  // Sun direction normalized: (0, -3/5, -4/5) = (0, -0.6, -0.8)
  assert.ok(Math.abs(summary.sunDirection[0] - 0) < 1e-5);
  assert.ok(Math.abs(summary.sunDirection[1] - -0.6) < 1e-5);
  assert.ok(Math.abs(summary.sunDirection[2] - -0.8) < 1e-5);

  // Slot 0: Sun
  assert.equal(rig.params[0], LIGHT_TYPE_SUN);
  assert.ok(Math.abs(rig.directions[1] - -0.6) < 1e-5);
  assert.ok(Math.abs(rig.directions[2] - -0.8) < 1e-5);
  assert.ok(Math.abs(rig.colors[0] - 2.0) < 1e-5);
  assert.ok(Math.abs(rig.colors[1] - 2.0) < 1e-5);
  assert.ok(Math.abs(rig.colors[2] - 2.0) < 1e-5);

  // Slot 1: Point (camera-relative: [10-2, 5-1, -2-3] = [8, 4, -5])
  assert.equal(rig.params[4], LIGHT_TYPE_POINT);
  assert.equal(rig.params[5], 30);
  assert.equal(rig.positions[3], 8);
  assert.equal(rig.positions[4], 4);
  assert.equal(rig.positions[5], -5);
  assert.ok(Math.abs(rig.colors[3] - 3.0) < 1e-5);
  assert.equal(rig.colors[4], 0);
  assert.equal(rig.colors[5], 0);

  // Slot 2: Spot (camera-relative: [-4-2, 8-1, 6-3] = [-6, 7, 3])
  assert.equal(rig.params[8], LIGHT_TYPE_SPOT);
  assert.equal(rig.params[9], 25);
  assert.ok(rig.params[11] >= rig.params[10], 'spotCosInner must be >= spotCosOuter');
  assert.ok(Math.abs(rig.params[10] - Math.cos(Math.PI / 6)) < 1e-5);
  assert.equal(rig.positions[6], -6);
  assert.equal(rig.positions[7], 7);
  assert.equal(rig.positions[8], 3);
  assert.equal(rig.directions[7], -1);

  assertAllFinite(rig.positions, 'positions');
  assertAllFinite(rig.directions, 'directions');
  assertAllFinite(rig.colors, 'colors');
  assertAllFinite(rig.params, 'params');
});

test('emissive entities automatically emit real lamp point-light illumination into the rig', () => {
  const rig = createLightRig();
  const world = makeBaseWorld([
    {
      id: 'lit-floor',
      prim: 'box',
      material: 'mat-lit',
      position: [0, 0, 0],
    },
    {
      id: 'lamp-orb',
      prim: 'sphere',
      material: 'mat-lamp',
      position: [4, 2, -3],
    },
    {
      id: 'neon-bar',
      prim: 'box',
      material: 'mat-neon',
      position: [-5, 3, 1],
      emissionStrength: 2.5,
    },
    {
      id: 'explicit-emissive-sun',
      prim: 'sphere',
      material: 'mat-lamp',
      position: [0, 20, 0],
      light: {
        type: 'sun',
        color: '#ffffff',
        intensity: 1.2,
        direction: [0, -1, 0],
      },
    },
  ]);

  const scene = buildScene(world);
  updateTransforms(scene, [0, 0, 0]);
  const summary = packSceneLights(rig, world, scene, [0, 0, 0]);

  // 1 explicit sun + 2 auto emissive lamps = 3 (explicit-emissive-sun must NOT be double-counted)
  assert.equal(summary.count, 3);
  assert.equal(summary.hasSun, true);

  // Slot 0: explicit sun
  assert.equal(rig.params[0], LIGHT_TYPE_SUN);

  // Slot 1: lamp-orb auto emissive point light (default emissionStrength 1.8, range 24)
  assert.equal(rig.params[4], LIGHT_TYPE_POINT);
  assert.equal(rig.params[5], 24);
  assert.equal(rig.positions[3], 4);
  assert.equal(rig.positions[4], 2);
  assert.equal(rig.positions[5], -3);
  assert.ok(rig.colors[3] > 1.7, 'warm lamp red channel should be scaled by 1.8');

  // Slot 2: neon-bar auto emissive point light (#00ffff * 2.5 -> R=0, G=2.5, B=2.5)
  assert.equal(rig.params[8], LIGHT_TYPE_POINT);
  assert.equal(rig.params[9], 24);
  assert.equal(rig.colors[6], 0);
  assert.ok(Math.abs(rig.colors[7] - 2.5) < 1e-4);
  assert.ok(Math.abs(rig.colors[8] - 2.5) < 1e-4);
});

test('packSceneLights caps at MAX_LIGHTS (8), produces zero NaNs, and clears stale slots', () => {
  const rig = createLightRig();
  const entities = [];
  for (let i = 0; i < 12; i += 1) {
    entities.push({
      id: `lamp-${i}`,
      prim: 'sphere',
      material: 'mat-lamp',
      position: [i * 2, 1, 0],
    });
  }
  const world = makeBaseWorld(entities);
  const res1 = packSceneLights(rig, world, null, [0, 0, 0]);
  assert.equal(res1.count, MAX_LIGHTS);
  assert.equal(res1.hasSun, false);
  assertAllFinite(rig.positions, 'positions');
  assertAllFinite(rig.directions, 'directions');
  assertAllFinite(rig.colors, 'colors');
  assertAllFinite(rig.params, 'params');

  // Packing an empty world must zero out all previously occupied slots
  const res2 = packSceneLights(rig, makeBaseWorld([]), null, [0, 0, 0]);
  assert.equal(res2.count, 0);
  for (let i = 0; i < rig.colors.length; i += 1) {
    assert.equal(rig.colors[i], 0);
  }
});

test('shadow config normalization and quality-to-resolution mapping', () => {
  assert.deepEqual(SHADOW_QUALITY_SIZES, { off: 0, low: 512, medium: 1024, high: 2048 });
  assert.deepEqual(normalizeShadowConfig(undefined), { ...DEFAULT_SHADOW_CONFIG });

  const clamped = normalizeShadowConfig({
    enabled: true,
    quality: 'high',
    intensity: 2.5,
    bias: -1,
    softness: 99,
    range: 0,
  });
  assert.equal(clamped.enabled, true);
  assert.equal(clamped.quality, 'high');
  assert.equal(clamped.intensity, 1);
  assert.equal(clamped.bias, 0);
  assert.equal(clamped.softness, 4);
  assert.equal(clamped.range, 1);

  const offCfg = normalizeShadowConfig({ enabled: true, quality: 'off', intensity: Number.NaN });
  assert.equal(offCfg.enabled, false);
  assert.equal(offCfg.quality, 'off');
  assert.equal(offCfg.intensity, DEFAULT_SHADOW_CONFIG.intensity);

  const badQuality = normalizeShadowConfig({ quality: 'ultra' });
  assert.equal(badQuality.quality, 'medium');
});

test('computeSunLightMatrix produces valid orthographic lightViewProj with zero NaNs', () => {
  const mat = new Float32Array(16);
  const focus = [5, 2, -3];

  // Diagonal sun direction
  computeSunLightMatrix(mat, [-0.5, -1, -0.3], focus, 40);
  assertAllFinite(mat, 'lightViewProj diagonal');

  // Transform focusCenter by mat -> clip-space should be centered at (0, 0, z) with |z| <= 1
  const cx = mat[0] * focus[0] + mat[4] * focus[1] + mat[8] * focus[2] + mat[12];
  const cy = mat[1] * focus[0] + mat[5] * focus[1] + mat[9] * focus[2] + mat[13];
  const cz = mat[2] * focus[0] + mat[6] * focus[1] + mat[10] * focus[2] + mat[14];
  const cw = mat[3] * focus[0] + mat[7] * focus[1] + mat[11] * focus[2] + mat[15];
  assert.ok(Math.abs(cx / cw) < 1e-4, `focus clip X should be ~0 (got ${cx / cw})`);
  assert.ok(Math.abs(cy / cw) < 1e-4, `focus clip Y should be ~0 (got ${cy / cw})`);
  assert.ok(cz / cw >= -1 && cz / cw <= 1, `focus clip Z should be in [-1, 1] (got ${cz / cw})`);

  // Vertical sun direction [0, -1, 0] and degenerate [0, 0, 0] must not produce NaNs
  computeSunLightMatrix(mat, [0, -1, 0], [0, 0, 0], 25);
  assertAllFinite(mat, 'lightViewProj vertical');

  computeSunLightMatrix(mat, [0, 0, 0], [0, 0, 0], 25);
  assertAllFinite(mat, 'lightViewProj degenerate');
});

test('createShadowController degrades cleanly in headless Node and manages WebGL2 FBO resizing', () => {
  // Headless / null backend
  const headless = createShadowController(null, { quality: 'medium', intensity: 0.7 });
  assert.equal(headless.isSupported(), false);
  assert.equal(headless.isEnabled(), true);
  assert.equal(headless.isActive(), false);
  assert.equal(headless.getResolution(), 1024);
  assert.equal(headless.beginShadowPass(), false);
  headless.endShadowPass();
  assert.equal(headless.bindShadowMap(1), false);
  headless.updateLightMatrix([0, -1, 0], [0, 0, 0]);
  assertAllFinite(headless.getLightMatrix(), 'headless lightViewProj');
  headless.setQuality('off');
  assert.equal(headless.getResolution(), 0);
  assert.equal(headless.isEnabled(), false);
  headless.dispose();

  // Mock WebGL2 backend
  const mockBackend = createMockWebGL2Backend();
  const ctrl = createShadowController(mockBackend, { quality: 'low', intensity: 0.65 });
  assert.equal(ctrl.isSupported(), true);
  assert.equal(ctrl.isActive(), true);
  assert.equal(ctrl.getResolution(), 512);
  assert.deepEqual(mockBackend.texSizes[0], [512, 512]);
  assert.equal(ctrl.beginShadowPass(), true);
  ctrl.endShadowPass();
  assert.equal(ctrl.bindShadowMap(1), true);

  // Resize quality low -> high
  ctrl.setQuality('high');
  assert.equal(ctrl.getResolution(), 2048);
  assert.deepEqual(mockBackend.texSizes[1], [2048, 2048]);
  assert.equal(mockBackend.deleted.textures, 1);
  assert.equal(mockBackend.deleted.framebuffers, 1);

  // Disable via quality 'off' releases FBO + depth texture
  ctrl.setQuality('off');
  assert.equal(ctrl.isActive(), false);
  assert.equal(ctrl.getResolution(), 0);
  assert.equal(mockBackend.deleted.textures, 2);
  assert.equal(mockBackend.deleted.framebuffers, 2);

  ctrl.dispose();
  assert.equal(mockBackend.deleted.programs, 1);
});

test('lit and shadow GLSL ES 3.00 shaders include required uniforms, UVs, multi-light, emissive, and PCF shadows', () => {
  // Shadow shaders
  assert.match(SHADOW_VERTEX_SHADER, /#version 300 es/);
  assert.match(SHADOW_VERTEX_SHADER, /uniform mat4 uLightViewProj;/);
  assert.match(SHADOW_VERTEX_SHADER, /uniform mat4 uModel;/);
  assert.match(SHADOW_FRAGMENT_SHADER, /#version 300 es/);

  // Lit vertex shader
  assert.match(LIT_VERTEX_SHADER, /#version 300 es/);
  assert.match(LIT_VERTEX_SHADER, /layout\(location = 0\) in vec3 aPosition;/);
  assert.match(LIT_VERTEX_SHADER, /layout\(location = 1\) in vec3 aNormal;/);
  assert.match(LIT_VERTEX_SHADER, /layout\(location = 2\) in vec2 aUv;/);
  assert.match(LIT_VERTEX_SHADER, /out vec2 vUv;/);
  assert.match(LIT_VERTEX_SHADER, /uniform mat4 uLightViewProj;/);

  // Lit fragment shader: backward compatibility + multi-light + texture + emissive + PCF shadow
  assert.match(LIT_FRAGMENT_SHADER, /#version 300 es/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform vec3 uBaseColor;/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform vec3 uLightPosRel;/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform vec3 uAmbientColor;/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform vec3 uRimColor;/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform float uEmissive;/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform float uEmissionStrength;/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform float uHasTexture;/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform sampler2D uBaseMap;/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform int uLightCount;/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform vec3 uLightPos\[8\];/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform vec3 uLightDir\[8\];/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform vec3 uLightColor\[8\];/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform vec4 uLightParams\[8\];/);
  assert.match(LIT_FRAGMENT_SHADER, /uLightCount\s*<=\s*0/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform float uShadowEnabled;/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform float uShadowIntensity;/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform float uShadowBias;/);
  assert.match(LIT_FRAGMENT_SHADER, /uniform sampler2D uShadowMap;/);
});
