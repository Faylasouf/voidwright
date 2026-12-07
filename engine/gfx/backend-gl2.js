/**
 * Displays a plain readable error overlay next to or over the canvas.
 * @param {HTMLCanvasElement} canvas
 * @param {string} message
 */
export function showShaderErrorOverlay(canvas, message) {
  const doc = canvas && canvas.ownerDocument;
  if (!doc) return;
  const host = canvas.parentElement || doc.body;
  if (!host) return;
  let pre = host.querySelector ? host.querySelector('.vw-shader-error') : null;
  if (!pre) {
    pre = doc.createElement('pre');
    pre.className = 'vw-shader-error';
    pre.setAttribute('role', 'alert');
    host.appendChild(pre);
  }
  pre.textContent = message;
}

/**
 * Clears any displayed shader error overlay.
 * @param {HTMLCanvasElement} canvas
 */
export function clearShaderErrorOverlay(canvas) {
  const host = canvas && (canvas.parentElement || (canvas.ownerDocument && canvas.ownerDocument.body));
  if (!host || !host.querySelector) return;
  const pre = host.querySelector('.vw-shader-error');
  if (pre && pre.parentNode) pre.parentNode.removeChild(pre);
}

/**
 * Creates the WebGL2 backend wrapper keeping the GL context private to gfx.
 * @param {HTMLCanvasElement} canvas Canvas that owns the context.
 * @param {{ onContextLost?: () => void, onContextRestored?: () => void }} [lifecycle]
 */
export function createBackend(canvas, lifecycle = {}) {
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    powerPreference: 'default',
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  let viewportWidth = 0;
  let viewportHeight = 0;
  let clearRed = 0;
  let clearGreen = 0;
  let clearBlue = 0;

  let frameDrawCalls = 0;
  let frameTriangles = 0;

  const programs = new Set();
  const buffers = new Set();
  const vaos = new Set();
  const textures = new Set();
  const framebuffers = new Set();

  /** @param {number} width @param {number} height */
  function resize(width, height) {
    viewportWidth = width;
    viewportHeight = height;
    if (!gl.isContextLost()) gl.viewport(0, 0, width, height);
  }

  /** @param {number} width @param {number} height */
  function setViewport(width, height) {
    if (!gl.isContextLost()) gl.viewport(0, 0, width, height);
  }

  function restoreViewport() {
    if (!gl.isContextLost() && viewportWidth > 0 && viewportHeight > 0) {
      gl.viewport(0, 0, viewportWidth, viewportHeight);
    }
  }

  /** @param {number} red @param {number} green @param {number} blue */
  function setClearColor(red, green, blue) {
    clearRed = red;
    clearGreen = green;
    clearBlue = blue;
    if (!gl.isContextLost()) gl.clearColor(red, green, blue, 1);
  }

  function clear() {
    if (gl.isContextLost()) return;
    frameDrawCalls = 0;
    frameTriangles = 0;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  function compileShader(type, source, label) {
    const stageName = type === gl.VERTEX_SHADER ? 'vertex' : 'fragment';
    const shader = gl.createShader(type);
    if (!shader) {
      throw new Error(`Failed to allocate ${stageName} shader "${label}"`);
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const infoLog = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
      gl.deleteShader(shader);
      const message = `Shader compile failed (${label} / ${stageName}):\n${infoLog}`;
      showShaderErrorOverlay(canvas, message);
      throw new Error(message);
    }
    return shader;
  }

  function createProgram(vertexSource, fragmentSource, label = 'unnamed') {
    const vert = compileShader(gl.VERTEX_SHADER, vertexSource, label);
    let frag = null;
    try {
      frag = compileShader(gl.FRAGMENT_SHADER, fragmentSource, label);
    } catch (error) {
      gl.deleteShader(vert);
      throw error;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      throw new Error(`Failed to allocate program "${label}"`);
    }

    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const infoLog = gl.getProgramInfoLog(program) || 'Unknown program link error';
      gl.deleteProgram(program);
      const message = `Program link failed (${label}):\n${infoLog}`;
      showShaderErrorOverlay(canvas, message);
      throw new Error(message);
    }

    clearShaderErrorOverlay(canvas);
    programs.add(program);
    return program;
  }

  function createBuffer(kind, data, usage = 'static') {
    const target = kind === 'element' ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER;
    const glUsage = usage === 'dynamic' ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;
    const buffer = gl.createBuffer();
    if (!buffer) throw new Error('Failed to create WebGL2 buffer');
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, data, glUsage);
    gl.bindBuffer(target, null);
    buffers.add(buffer);
    return buffer;
  }

  function createVertexArray(descriptor) {
    const vao = gl.createVertexArray();
    if (!vao) throw new Error('Failed to create WebGL2 VAO');
    gl.bindVertexArray(vao);
    const attrs = descriptor.attributes || [];
    for (let i = 0; i < attrs.length; i += 1) {
      const attr = attrs[i];
      gl.bindBuffer(gl.ARRAY_BUFFER, attr.buffer);
      gl.enableVertexAttribArray(attr.location);
      gl.vertexAttribPointer(
        attr.location,
        attr.size,
        gl.FLOAT,
        Boolean(attr.normalized),
        attr.stride || 0,
        attr.offset || 0,
      );
    }
    if (descriptor.indexBuffer) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, descriptor.indexBuffer);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    vaos.add(vao);
    return vao;
  }

  /** Creates a 6-face RGBA8 cubemap texture of `size x size` per face. */
  function createCubemap(size) {
    const tex = gl.createTexture();
    if (!tex) throw new Error('Failed to create WebGL2 cubemap texture');
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
    for (let face = 0; face < 6; face += 1) {
      gl.texImage2D(
        gl.TEXTURE_CUBE_MAP_POSITIVE_X + face,
        0,
        gl.RGBA,
        size,
        size,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
    }
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
    textures.add(tex);
    return tex;
  }

  function createFramebuffer() {
    const fb = gl.createFramebuffer();
    if (!fb) throw new Error('Failed to create WebGL2 framebuffer');
    framebuffers.add(fb);
    return fb;
  }

  function bindFramebufferCubemapFace(fb, cubemap, faceIndex) {
    if (gl.isContextLost()) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_CUBE_MAP_POSITIVE_X + faceIndex,
      cubemap,
      0,
    );
  }

  function unbindFramebuffer() {
    if (!gl.isContextLost()) gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function bindTextureCube(unit, cubemap) {
    if (gl.isContextLost()) return;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, cubemap);
  }

  function getUniformLocation(program, name) {
    return gl.getUniformLocation(program, name);
  }

  function useProgram(program) {
    if (!gl.isContextLost()) gl.useProgram(program);
  }

  function bindVertexArray(vao) {
    if (!gl.isContextLost()) gl.bindVertexArray(vao);
  }

  function setUniformMat4(location, matrix) {
    if (location !== null && !gl.isContextLost()) {
      gl.uniformMatrix4fv(location, false, matrix);
    }
  }

  function setUniformVec3(location, x, y, z) {
    if (location !== null && !gl.isContextLost()) {
      gl.uniform3f(location, x, y, z);
    }
  }

  function setUniformFloat(location, value) {
    if (location !== null && !gl.isContextLost()) {
      gl.uniform1f(location, value);
    }
  }

  function setUniformInt(location, value) {
    if (location !== null && !gl.isContextLost()) {
      gl.uniform1i(location, value);
    }
  }

  function setUniformVec3Array(location, values) {
    if (location !== null && !gl.isContextLost() && typeof gl.uniform3fv === 'function') {
      gl.uniform3fv(location, values);
    }
  }

  function setUniformVec4Array(location, values) {
    if (location !== null && !gl.isContextLost() && typeof gl.uniform4fv === 'function') {
      gl.uniform4fv(location, values);
    }
  }

  function setDepthTest(enabled, writeMask = true) {
    if (gl.isContextLost()) return;
    if (enabled) gl.enable(gl.DEPTH_TEST);
    else gl.disable(gl.DEPTH_TEST);
    gl.depthMask(writeMask);
  }

  function setCullFace(enabled) {
    if (gl.isContextLost()) return;
    if (enabled) gl.enable(gl.CULL_FACE);
    else gl.disable(gl.CULL_FACE);
  }

  /** @param {'none' | 'additive' | 'alpha'} mode */
  function setBlend(mode) {
    if (gl.isContextLost()) return;
    if (mode === 'none') {
      gl.disable(gl.BLEND);
    } else if (mode === 'additive') {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    } else {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
  }

  function drawTrianglesIndexed(indexCount) {
    if (gl.isContextLost() || indexCount <= 0) return;
    gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
    frameDrawCalls += 1;
    frameTriangles += (indexCount / 3) | 0;
  }

  /** @param {'triangles' | 'points'} mode @param {number} count @param {boolean} [countStats=true] */
  function drawArrays(mode, count, countStats = true) {
    if (gl.isContextLost() || count <= 0) return;
    const glMode = mode === 'points' ? gl.POINTS : mode === 'lines' ? gl.LINES : gl.TRIANGLES;
    gl.drawArrays(glMode, 0, count);
    if (countStats) {
      frameDrawCalls += 1;
      if (mode === 'triangles') frameTriangles += (count / 3) | 0;
    }
  }

  function deleteProgram(program) {
    if (!program) return;
    programs.delete(program);
    if (!gl.isContextLost()) gl.deleteProgram(program);
  }

  function deleteBuffer(buffer) {
    if (!buffer) return;
    buffers.delete(buffer);
    if (!gl.isContextLost()) gl.deleteBuffer(buffer);
  }

  function deleteVertexArray(vao) {
    if (!vao) return;
    vaos.delete(vao);
    if (!gl.isContextLost()) gl.deleteVertexArray(vao);
  }

  function deleteTexture(tex) {
    if (!tex) return;
    textures.delete(tex);
    if (!gl.isContextLost()) gl.deleteTexture(tex);
  }

  function deleteFramebuffer(fb) {
    if (!fb) return;
    framebuffers.delete(fb);
    if (!gl.isContextLost()) gl.deleteFramebuffer(fb);
  }

  function releaseAllResources() {
    const lost = gl.isContextLost();
    for (const fb of framebuffers) {
      if (!lost) gl.deleteFramebuffer(fb);
    }
    framebuffers.clear();
    for (const tex of textures) {
      if (!lost) gl.deleteTexture(tex);
    }
    textures.clear();
    for (const vao of vaos) {
      if (!lost) gl.deleteVertexArray(vao);
    }
    vaos.clear();
    for (const buffer of buffers) {
      if (!lost) gl.deleteBuffer(buffer);
    }
    buffers.clear();
    for (const program of programs) {
      if (!lost) gl.deleteProgram(program);
    }
    programs.clear();
  }

  function getResourceCounts() {
    return {
      programs: programs.size,
      buffers: buffers.size,
      vaos: vaos.size,
      textures: textures.size,
      framebuffers: framebuffers.size,
    };
  }

  function getFrameDrawCalls() {
    return frameDrawCalls;
  }

  function getFrameTriangles() {
    return frameTriangles;
  }

  function onContextLost(event) {
    event.preventDefault();
    programs.clear();
    buffers.clear();
    vaos.clear();
    textures.clear();
    framebuffers.clear();
    if (lifecycle.onContextLost) lifecycle.onContextLost();
  }

  function onContextRestored() {
    gl.clearColor(clearRed, clearGreen, clearBlue, 1);
    if (viewportWidth > 0 && viewportHeight > 0) {
      gl.viewport(0, 0, viewportWidth, viewportHeight);
    }
    if (lifecycle.onContextRestored) lifecycle.onContextRestored();
  }

  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  function forceContextLoss() {
    if (gl.isContextLost()) return false;
    const loseContext = gl.getExtension('WEBGL_lose_context');
    if (!loseContext) return false;
    loseContext.loseContext();
    return true;
  }

  function isContextLost() {
    return gl.isContextLost();
  }

  return {
    resize,
    setViewport,
    restoreViewport,
    setClearColor,
    clear,
    createProgram,
    createBuffer,
    createVertexArray,
    createCubemap,
    createFramebuffer,
    bindFramebufferCubemapFace,
    unbindFramebuffer,
    bindTextureCube,
    getUniformLocation,
    useProgram,
    bindVertexArray,
    setUniformMat4,
    setUniformVec3,
    setUniformFloat,
    setUniformInt,
    setUniformVec3Array,
    setUniformVec4Array,
    gl,
    setDepthTest,
    setCullFace,
    setBlend,
    drawTrianglesIndexed,
    drawArrays,
    deleteProgram,
    deleteBuffer,
    deleteVertexArray,
    deleteTexture,
    deleteFramebuffer,
    releaseAllResources,
    getResourceCounts,
    getFrameDrawCalls,
    getFrameTriangles,
    forceContextLoss,
    isContextLost,
  };
}