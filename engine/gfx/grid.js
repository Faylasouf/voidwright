import { GRID_FRAGMENT_SHADER, GRID_VERTEX_SHADER } from './shaders/grid.js';

/**
 * Creates a Unity-style infinite anti-aliased XZ ground grid renderer (1 draw call).
 * @param {object} backend WebGL2 backend from createBackend.
 */
export function createGroundGrid(backend) {
  const program = backend.createProgram(GRID_VERTEX_SHADER, GRID_FRAGMENT_SHADER, 'ground-grid');
  const emptyVao = backend.createVertexArray({ attributes: [] });

  const uViewProj = backend.getUniformLocation(program, 'uViewProj');
  const uCamPosRelGrid = backend.getUniformLocation(program, 'uCamPosRelGrid');
  const uGridExtent = backend.getUniformLocation(program, 'uGridExtent');
  const uFadeDistance = backend.getUniformLocation(program, 'uFadeDistance');

  /**
   * Draws the infinite ground grid at y = 0 with zero per-frame allocations.
   * @param {Float32Array} viewProj Camera-relative view-projection matrix.
   * @param {Float64Array} camPos 64-bit camera world position.
   */
  function draw(viewProj, camPos) {
    const height = Math.max(4, Math.abs(camPos[1]));
    const fadeDist = Math.min(260, Math.max(55, height * 6.5));
    const extent = fadeDist * 1.25;

    backend.setDepthTest(true, false);
    backend.setCullFace(false);
    backend.setBlend('alpha');
    backend.useProgram(program);
    backend.setUniformMat4(uViewProj, viewProj);
    backend.setUniformVec3(uCamPosRelGrid, camPos[0], camPos[1], camPos[2]);
    backend.setUniformFloat(uGridExtent, extent);
    backend.setUniformFloat(uFadeDistance, fadeDist);
    backend.bindVertexArray(emptyVao);
    backend.drawArrays('triangles', 6, true);
  }

  return { draw };
}
