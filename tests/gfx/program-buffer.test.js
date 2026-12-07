import assert from 'node:assert/strict';
import test from 'node:test';

import { createBackend } from '../../engine/gfx/backend-gl2.js';

function createMockGl({ compileFail = false, linkFail = false } = {}) {
  let nextId = 1;
  let lost = false;
  const calls = [];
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
    DEPTH_TEST: 0x0b71,
    CULL_FACE: 0x0b44,
    COLOR_BUFFER_BIT: 0x4000,
    DEPTH_BUFFER_BIT: 0x0100,
    isContextLost: () => lost,
    viewport: () => {},
    clearColor: () => {},
    clear: () => {},
    enable: (cap) => calls.push(['enable', cap]),
    disable: (cap) => calls.push(['disable', cap]),
    depthMask: (flag) => calls.push(['depthMask', flag]),
    createShader: (type) => ({ id: nextId++, type }),
    shaderSource: () => {},
    compileShader: () => {},
    getShaderParameter: (shader) => !(compileFail && shader.type === 0x8b30),
    getShaderInfoLog: () => 'ERROR: 0:4: undeclared identifier',
    deleteShader: (shader) => calls.push(['deleteShader', shader.id]),
    createProgram: () => ({ id: nextId++ }),
    attachShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => !linkFail,
    getProgramInfoLog: () => 'ERROR: varying mismatch',
    deleteProgram: (p) => calls.push(['deleteProgram', p.id]),
    useProgram: (p) => calls.push(['useProgram', p ? p.id : null]),
    getUniformLocation: (_p, name) => ({ name }),
    uniformMatrix4fv: () => {},
    uniform3f: () => {},
    uniform1f: () => {},
    uniform1i: () => {},
    createBuffer: () => ({ id: nextId++ }),
    bindBuffer: () => {},
    bufferData: () => {},
    deleteBuffer: (b) => calls.push(['deleteBuffer', b.id]),
    createVertexArray: () => ({ id: nextId++ }),
    bindVertexArray: () => {},
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    deleteVertexArray: (v) => calls.push(['deleteVertexArray', v.id]),
    drawElements: (_mode, count) => calls.push(['drawElements', count]),
    drawArrays: (_mode, _first, count) => calls.push(['drawArrays', count]),
    getExtension: () => null,
    _setLost: (v) => { lost = v; },
    _calls: calls,
  };
  return gl;
}

function createMockCanvas(gl) {
  const overlays = [];
  const parent = {
    querySelector: (sel) => (sel === '.vw-shader-error' ? overlays[0] || null : null),
    appendChild: (el) => { el.parentNode = parent; overlays.push(el); return el; },
    removeChild: (el) => {
      const idx = overlays.indexOf(el);
      if (idx >= 0) overlays.splice(idx, 1);
    },
  };
  const doc = {
    createElement: (tag) => ({
      tagName: tag.toUpperCase(),
      className: '',
      textContent: '',
      setAttribute() {},
    }),
  };
  return {
    ownerDocument: doc,
    parentElement: parent,
    overlays,
    getContext: (type) => (type === 'webgl2' ? gl : null),
    addEventListener() {},
  };
}

test('broken fragment shader shows readable error overlay and throws', () => {
  const gl = createMockGl({ compileFail: true });
  const canvas = createMockCanvas(gl);
  const backend = createBackend(canvas);

  assert.throws(
    () => backend.createProgram('#version 300 es\nvoid main(){}', 'broken', 'lit'),
    /Shader compile failed \(lit \/ fragment\)/,
  );
  assert.equal(canvas.overlays.length, 1);
  assert.match(canvas.overlays[0].textContent, /undeclared identifier/);
  assert.deepEqual(backend.getResourceCounts(), { programs: 0, buffers: 0, vaos: 0, textures: 0, framebuffers: 0 });
});

test('program, buffers, VAO, draw stats and resource release track counts cleanly', () => {
  const gl = createMockGl();
  const canvas = createMockCanvas(gl);
  const backend = createBackend(canvas);

  const program = backend.createProgram('#version 300 es\nvoid main(){}', '#version 300 es\nvoid main(){}', 'lit');
  const vbo = backend.createBuffer('array', new Float32Array(9));
  const ibo = backend.createBuffer('element', new Uint16Array([0, 1, 2]));
  const vao = backend.createVertexArray({
    attributes: [{ location: 0, buffer: vbo, size: 3 }],
    indexBuffer: ibo,
  });

  assert.deepEqual(backend.getResourceCounts(), { programs: 1, buffers: 2, vaos: 1, textures: 0, framebuffers: 0 });

  backend.clear();
  backend.useProgram(program);
  backend.bindVertexArray(vao);
  backend.drawTrianglesIndexed(12);
  assert.equal(backend.getFrameDrawCalls(), 1);
  assert.equal(backend.getFrameTriangles(), 4);

  backend.releaseAllResources();
  assert.deepEqual(backend.getResourceCounts(), { programs: 0, buffers: 0, vaos: 0, textures: 0, framebuffers: 0 });
});
