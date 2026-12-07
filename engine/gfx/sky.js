import { SKY_BAKE_FRAG, SKY_FULLSCREEN_VERT, SKY_PASS_FRAG, SKY_PASS_VERT } from './shaders/sky.js';

function parseHex(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  ];
}

/**
 * Bakes the deterministic sky once into a 6-face cubemap (ADR 0006)
 * and provides a 1-draw-call fullscreen sky pass with rotational drift.
 *
 * @param {object} backend WebGL2 backend from createBackend.
 * @param {{ seed: number, baseColor: string, nebula?: { colors?: string[], density?: number, scale?: number } }} skySpec
 * @param {number} [cubemapSize=256]
 */
export function createBakedSky(backend, skySpec, cubemapSize = 256) {
  const bakeProgram = backend.createProgram(SKY_FULLSCREEN_VERT, SKY_BAKE_FRAG, 'sky-bake');
  const passProgram = backend.createProgram(SKY_PASS_VERT, SKY_PASS_FRAG, 'sky-pass');
  const emptyVao = backend.createVertexArray({ attributes: [] });
  const cubemap = backend.createCubemap(cubemapSize);
  const fb = backend.createFramebuffer();

  const baseColor = parseHex(skySpec.baseColor || '#05020f');
  const nebColors = skySpec.nebula && Array.isArray(skySpec.nebula.colors) ? skySpec.nebula.colors : ['#4b1c85', '#8c1f6a'];
  const colorA = parseHex(nebColors[0] || '#4b1c85');
  const colorB = parseHex(nebColors[1] || nebColors[0] || '#8c1f6a');
  const density = skySpec.nebula && Number.isFinite(skySpec.nebula.density) ? skySpec.nebula.density : 0.7;
  const scale = skySpec.nebula && Number.isFinite(skySpec.nebula.scale) ? skySpec.nebula.scale : 2.4;

  // Bake all 6 cubemap faces once
  backend.setDepthTest(false, false);
  backend.setCullFace(false);
  backend.setBlend('none');
  backend.useProgram(bakeProgram);
  backend.bindVertexArray(emptyVao);
  backend.setViewport(cubemapSize, cubemapSize);

  const uFace = backend.getUniformLocation(bakeProgram, 'uFace');
  backend.setUniformFloat(backend.getUniformLocation(bakeProgram, 'uBakeSize'), cubemapSize);
  backend.setUniformFloat(backend.getUniformLocation(bakeProgram, 'uSeed'), skySpec.seed || 1337);
  backend.setUniformVec3(backend.getUniformLocation(bakeProgram, 'uBaseColor'), baseColor[0], baseColor[1], baseColor[2]);
  backend.setUniformVec3(backend.getUniformLocation(bakeProgram, 'uNebulaColorA'), colorA[0], colorA[1], colorA[2]);
  backend.setUniformVec3(backend.getUniformLocation(bakeProgram, 'uNebulaColorB'), colorB[0], colorB[1], colorB[2]);
  backend.setUniformFloat(backend.getUniformLocation(bakeProgram, 'uDensity'), density);
  backend.setUniformFloat(backend.getUniformLocation(bakeProgram, 'uScale'), scale);

  for (let face = 0; face < 6; face += 1) {
    backend.bindFramebufferCubemapFace(fb, cubemap, face);
    backend.setUniformInt(uFace, face);
    backend.drawArrays('triangles', 3, false);
  }

  backend.unbindFramebuffer();
  backend.restoreViewport();
  backend.deleteFramebuffer(fb);
  backend.deleteProgram(bakeProgram);

  const uSkyCube = backend.getUniformLocation(passProgram, 'uSkyCube');
  const uInvViewProj = backend.getUniformLocation(passProgram, 'uInvViewProj');
  const uDriftAngle = backend.getUniformLocation(passProgram, 'uDriftAngle');

  /**
   * Draws the baked sky as a single fullscreen triangle.
   * @param {Float32Array} invViewProj Inverse view-projection matrix.
   * @param {number} driftAngle Gentle rotation angle in radians.
   */
  function draw(invViewProj, driftAngle) {
    backend.setDepthTest(false, false);
    backend.setCullFace(false);
    backend.setBlend('none');
    backend.useProgram(passProgram);
    backend.bindTextureCube(0, cubemap);
    backend.setUniformInt(uSkyCube, 0);
    backend.setUniformMat4(uInvViewProj, invViewProj);
    backend.setUniformFloat(uDriftAngle, driftAngle);
    backend.bindVertexArray(emptyVao);
    backend.drawArrays('triangles', 3, true);
  }

  return { draw };
}
