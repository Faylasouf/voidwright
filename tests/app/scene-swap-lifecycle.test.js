import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { createEngine } from '../../engine/app/engine.js';
import { compileWorld } from '../../engine/world/compile.js';

function createHeadlessMockCanvas() {
  let nextId = 1;
  const gl = {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    ARRAY_BUFFER: 0x8892,
    ELEMENT_ARRAY_BUFFER: 0x8893,
    STATIC_DRAW: 0x88e4,
    DYNAMIC_DRAW: 0x88e8,
    FLOAT: 0x1406,
    TRIANGLES: 0x0004,
    POINTS: 0x0000,
    UNSIGNED_SHORT: 0x1403,
    UNSIGNED_BYTE: 0x1401,
    RGBA: 0x1908,
    TEXTURE_CUBE_MAP: 0x8513,
    TEXTURE_CUBE_MAP_POSITIVE_X: 0x8515,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    TEXTURE_WRAP_R: 0x8072,
    LINEAR: 0x2601,
    CLAMP_TO_EDGE: 0x812f,
    TEXTURE0: 0x84c0,
    FRAMEBUFFER: 0x8d40,
    COLOR_ATTACHMENT0: 0x8ce0,
    DEPTH_TEST: 0x0b71,
    CULL_FACE: 0x0b44,
    BLEND: 0x0be2,
    SRC_ALPHA: 0x0302,
    ONE: 1,
    ONE_MINUS_SRC_ALPHA: 0x0303,
    COLOR_BUFFER_BIT: 0x4000,
    DEPTH_BUFFER_BIT: 0x0100,
    isContextLost: () => false,
    viewport: () => {},
    clearColor: () => {},
    clear: () => {},
    enable: () => {},
    disable: () => {},
    depthMask: () => {},
    blendFunc: () => {},
    createShader: (type) => ({ id: nextId++, type }),
    shaderSource: () => {},
    compileShader: () => {},
    getShaderParameter: () => true,
    getShaderInfoLog: () => '',
    deleteShader: () => {},
    createProgram: () => ({ id: nextId++ }),
    attachShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => true,
    getProgramInfoLog: () => '',
    deleteProgram: () => {},
    useProgram: () => {},
    getUniformLocation: (_p, name) => ({ name }),
    uniformMatrix4fv: () => {},
    uniform3f: () => {},
    uniform1f: () => {},
    uniform1i: () => {},
    createBuffer: () => ({ id: nextId++ }),
    bindBuffer: () => {},
    bufferData: () => {},
    deleteBuffer: () => {},
    createVertexArray: () => ({ id: nextId++ }),
    bindVertexArray: () => {},
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    deleteVertexArray: () => {},
    createTexture: () => ({ id: nextId++ }),
    bindTexture: () => {},
    activeTexture: () => {},
    texImage2D: () => {},
    texParameteri: () => {},
    deleteTexture: () => {},
    createFramebuffer: () => ({ id: nextId++ }),
    bindFramebuffer: () => {},
    framebufferTexture2D: () => {},
    deleteFramebuffer: () => {},
    drawElements: () => {},
    drawArrays: () => {},
    getExtension: () => null,
  };

  return {
    width: 0,
    height: 0,
    ownerDocument: null,
    parentElement: null,
    getBoundingClientRect: () => ({ width: 800, height: 600 }),
    getContext: (type) => (type === 'webgl2' ? gl : null),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}

test('M5.4: 50 swaps A->B->A with .vwld and .world.json keep GPU resource counts stable and reject invalid input cleanly', async () => {
  // Minimal browser global stubs for loop initialization in Node
  const prevDoc = globalThis.document;
  globalThis.document = {
    hidden: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  try {
    const worldA = JSON.parse(readFileSync(path.resolve('worlds/home-nebula.world.json'), 'utf8'));
    const worldB = JSON.parse(readFileSync(path.resolve('worlds/golden-horizon.world.json'), 'utf8'));
    const compiledA = compileWorld(worldA);
    const compiledB = compileWorld(worldB);

    const canvas = createHeadlessMockCanvas();
    const engine = createEngine({ canvas });
    const initialCounts = engine.getResourceCounts();

    for (let i = 0; i < 50; i += 1) {
      const resB = await engine.loadScene(i % 2 === 0 ? compiledB : worldB);
      assert.equal(resB.ok, true);
      assert.equal(engine.getCurrentWorldMeta().name, 'Golden Horizon');

      const resA = await engine.loadScene(i % 2 === 0 ? compiledA : worldA);
      assert.equal(resA.ok, true);
      assert.equal(engine.getCurrentWorldMeta().name, 'Home nebula');
    }

    assert.deepEqual(engine.getResourceCounts(), initialCounts);

    // Invalid input must leave the current scene and GPU resources completely untouched
    const badRes = await engine.loadScene({ format: 'wrong', version: '9.0' });
    assert.equal(badRes.ok, false);
    assert.equal(engine.getCurrentWorldMeta().name, 'Home nebula');
    assert.deepEqual(engine.getResourceCounts(), initialCounts);
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});
