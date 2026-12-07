import { now } from '../core/timing.js';
import { createBackend } from '../gfx/backend-gl2.js';
import { classifyWorldDiff, cloneLightSpec } from '../editor/fast-state.js';
import { createGizmoController } from '../editor/gizmo-controller.js';
import { getMainCameraEntity } from '../editor/scene-objects.js';
import { compileEntityScripts } from '../editor/script-components.js';
import { createTransformGizmo } from '../gfx/gizmos.js';
import { createGroundGrid } from '../gfx/grid.js';
import { createLightRig, packSceneLights } from '../gfx/lighting.js';
import { computeSunLightMatrix, createShadowController, normalizeShadowConfig } from '../gfx/shadows.js';
import { createTextureManager, generateProceduralTexture } from '../gfx/textures.js';
import { createBox, createCubeSphere, createTorus } from '../gfx/primitives.js';
import { LIT_FRAGMENT_SHADER, LIT_VERTEX_SHADER } from '../gfx/shaders/lit.js';
import { STARS_FRAGMENT_SHADER, STARS_VERTEX_SHADER } from '../gfx/shaders/stars.js';
import { createBakedSky } from '../gfx/sky.js';
import { generateStarfieldData } from '../gfx/stars.js';
import { createOrbitCamera } from '../input/camera.js';
import { createPointerInput } from '../input/pointer.js';
import { fromViewProj } from '../math/frustum.js';
import { invert } from '../math/mat4.js';
import { buildRenderQueue } from '../scene/culling.js';
import { pickEntity } from '../scene/picking.js';
import { buildScene, PRIM_BOX, PRIM_MESH, PRIM_SPHERE, PRIM_TORUS, stepScene, updateTransforms } from '../scene/scene.js';
import { createScriptApi } from '../scripting/api.js';
import { createScriptWorldContext } from '../scripting/messaging.js';
import { createScriptRunner } from '../scripting/runner.js';
import { importGltf } from '../world/gltf-import.js';
import { isVwldBuffer, readCompiledWorld } from '../world/read.js';
import { HOME_NEBULA_WORLD } from '../world/starter-world.js';
import { validateWorld } from '../world/validate.js';
import { createDebugHud } from './debug-hud.js';
import { createQualityGovernor } from './governor.js';
import { createLoop } from './loop.js';

const DEFAULT_WORLD_STORAGE_KEY = 'voidwright.defaultWorld.v1';

function parseHexColorRgb(hex) {
  const value = Number.parseInt((hex || '#05020f').slice(1), 16);
  return [
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  ];
}

function computeMeshNormals(positions, indices) {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 3;
    const i1 = indices[i + 1] * 3;
    const i2 = indices[i + 2] * 3;
    const ax = positions[i1] - positions[i0];
    const ay = positions[i1 + 1] - positions[i0 + 1];
    const az = positions[i1 + 2] - positions[i0 + 2];
    const bx = positions[i2] - positions[i0];
    const by = positions[i2 + 1] - positions[i0 + 1];
    const bz = positions[i2 + 2] - positions[i0 + 2];
    const cx = ay * bz - az * by;
    const cy = az * bx - ax * bz;
    const cz = ax * by - ay * bx;
    normals[i0] += cx; normals[i0 + 1] += cy; normals[i0 + 2] += cz;
    normals[i1] += cx; normals[i1 + 1] += cy; normals[i1 + 2] += cz;
    normals[i2] += cx; normals[i2 + 1] += cy; normals[i2 + 2] += cz;
  }
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }
  return normals;
}

function readSavedDefaultWorld() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(DEFAULT_WORLD_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const check = validateWorld(parsed);
    return check.ok ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Creates the engine surface around a canvas (M1–M7, M9).
 * @param {{
 *   canvas: HTMLCanvasElement,
 *   onSceneLoaded?: (meta: object) => void,
 *   onSceneError?: (errors: string[]) => void,
 *   onEntityPicked?: (entityId: string | null) => void,
 *   onScriptError?: (scriptId: string, phase: string, error: Error) => void,
 *   enableGovernor?: boolean,
 * }} options
 */
export function createEngine({
  canvas,
  onSceneLoaded = null,
  onSceneError = null,
  onEntityPicked = null,
  onScriptError = null,
  onGizmoChange = null,
  onGizmoCommit = null,
  enableGovernor = true,
}) {
  const governor = createQualityGovernor({ initialTier: 'medium' });

  let fps = 0;
  let frameMs = 0;
  let frameMsMax = 0;
  let drawCalls = 0;
  let triangles = 0;
  let renderScale = enableGovernor ? governor.renderScale : 1;
  let tier = governor.tier;

  const stats = Object.freeze({
    get fps() { return fps; },
    get frameMs() { return frameMs; },
    get frameMsMax() { return frameMsMax; },
    get drawCalls() { return drawCalls; },
    get triangles() { return triangles; },
    get renderScale() { return renderScale; },
    get tier() { return tier; },
  });

  let loop = null;
  let requestedRunning = false;
  let pausedByContextLoss = false;
  let simulationPaused = false;
  let previousWidth = 0;
  let previousHeight = 0;
  let elapsedSec = 0;
  let gridVisible = true;
  let importCounter = 0;
  let selectedEntityId = null;
  const gizmoController = createGizmoController();
  let gizmoMode = 'move';
  let gizmoSpace = 'world';
  let gizmoSnapConfig = { enabled: false, translateStep: 1, rotateDeg: 15, scaleStep: 0.25 };

  const savedDefault = readSavedDefaultWorld();
  let isCustomDefaultActive = Boolean(savedDefault);
  let worldSpec = savedDefault || HOME_NEBULA_WORLD;
  let scene = buildScene(worldSpec);
  let materialEmissive = buildMaterialEmissiveFlags(worldSpec);
  let materialEmissionStrength = buildMaterialEmissionStrengths(worldSpec);
  let materialTextureIds = buildMaterialTextureIds(worldSpec);
  const lightRig = createLightRig();
  const lightViewProj = new Float32Array(16);
  let textureManager = null;
  let shadowController = null;
  let starfield = generateStarfieldData(worldSpec.stars);

  let renderQueue = allocateRenderQueue(Math.max(1, scene.count));

  const sphereMesh = createCubeSphere(3);
  const boxMesh = createBox();
  const torusMesh = createTorus(1.0, 0.16, 12, 48);

  const invViewProj = new Float32Array(16);
  const frustum = new Float32Array(24);
  const entityMatrixView = new Float32Array(16);

  let sky = null;
  let grid = null;
  let gizmo = null;
  let litProgram = null;
  let starsProgram = null;
  let sphereVao = null;
  let boxVao = null;
  let torusVao = null;
  let starsVao = null;
  let customMeshVaos = [];
  let customMeshIndexCounts = [];

  let uLitViewProj = null;
  let uLitModel = null;
  let uLitBaseColor = null;
  let uLitLightPosRel = null;
  let uLitLightColor = null;
  let uLitAmbientColor = null;
  let uLitRimColor = null;
  let uLitEmissive = null;
  let uLitEmissionStrength = null;
  let uLitHasTexture = null;
  let uLitBaseMap = null;
  let uLitLightCount = null;
  let uLitLightPosArr = null;
  let uLitLightDirArr = null;
  let uLitLightColorArr = null;
  let uLitLightParamsArr = null;
  let uLitLightViewProj = null;
  let uLitShadowEnabled = null;
  let uLitShadowIntensity = null;
  let uLitShadowBias = null;
  let uLitShadowMap = null;

  let uStarsViewProj = null;
  let uStarsTimeSec = null;
  let uStarsBaseSize = null;

  function allocateRenderQueue(capacity) {
    return {
      ids: new Int32Array(capacity),
      lods: new Uint8Array(capacity),
      keys: new Uint32Array(capacity),
    };
  }

  function buildMaterialEmissiveFlags(spec) {
    const flags = new Uint8Array(spec.materials.length);
    for (let i = 0; i < spec.materials.length; i += 1) {
      flags[i] = spec.materials[i].kind === 'emissive' ? 1 : 0;
    }
    return flags;
  }

  function buildMaterialEmissionStrengths(spec) {
    const arr = new Float32Array(spec.materials.length);
    for (let i = 0; i < spec.materials.length; i += 1) {
      const m = spec.materials[i];
      arr[i] = Number.isFinite(m.emissionStrength) ? m.emissionStrength : (m.kind === 'emissive' ? 1.8 : 0);
    }
    return arr;
  }

  function buildMaterialTextureIds(spec) {
    return spec.materials.map((m) => (typeof m.textureId === 'string' && m.textureId ? m.textureId : null));
  }

  function uploadPrimitive(mesh) {
    const posBuf = backend.createBuffer('array', mesh.positions, 'static');
    const normBuf = backend.createBuffer('array', mesh.normals, 'static');
    const idxBuf = backend.createBuffer('element', mesh.indices, 'static');
    const attributes = [
      { location: 0, buffer: posBuf, size: 3 },
      { location: 1, buffer: normBuf, size: 3 },
    ];
    if (mesh.uvs && mesh.uvs.length > 0) {
      const uvArr = mesh.uvs instanceof Float32Array ? mesh.uvs : new Float32Array(mesh.uvs);
      const uvBuf = backend.createBuffer('array', uvArr, 'static');
      attributes.push({ location: 2, buffer: uvBuf, size: 2 });
    }
    return backend.createVertexArray({
      attributes,
      indexBuffer: idxBuf,
    });
  }

  function applySkyClearColor() {
    const rgb = parseHexColorRgb(worldSpec.sky && worldSpec.sky.baseColor);
    backend.setClearColor(rgb[0], rgb[1], rgb[2]);
  }

  function buildGpuResources() {
    backend.releaseAllResources();
    applySkyClearColor();

    sky = createBakedSky(backend, worldSpec.sky, 256);
    grid = createGroundGrid(backend);
    gizmo = createTransformGizmo(backend);

    litProgram = backend.createProgram(LIT_VERTEX_SHADER, LIT_FRAGMENT_SHADER, 'lit');
    uLitViewProj = backend.getUniformLocation(litProgram, 'uViewProj');
    uLitModel = backend.getUniformLocation(litProgram, 'uModel');
    uLitBaseColor = backend.getUniformLocation(litProgram, 'uBaseColor');
    uLitLightPosRel = backend.getUniformLocation(litProgram, 'uLightPosRel');
    uLitLightColor = backend.getUniformLocation(litProgram, 'uLightColor');
    uLitAmbientColor = backend.getUniformLocation(litProgram, 'uAmbientColor');
    uLitRimColor = backend.getUniformLocation(litProgram, 'uRimColor');
    uLitEmissive = backend.getUniformLocation(litProgram, 'uEmissive');
    uLitEmissionStrength = backend.getUniformLocation(litProgram, 'uEmissionStrength');
    uLitHasTexture = backend.getUniformLocation(litProgram, 'uHasTexture');
    uLitBaseMap = backend.getUniformLocation(litProgram, 'uBaseMap');
    uLitLightCount = backend.getUniformLocation(litProgram, 'uLightCount');
    uLitLightPosArr = backend.getUniformLocation(litProgram, 'uLightPos[0]');
    uLitLightDirArr = backend.getUniformLocation(litProgram, 'uLightDir[0]');
    uLitLightColorArr = backend.getUniformLocation(litProgram, 'uLightColor[0]');
    uLitLightParamsArr = backend.getUniformLocation(litProgram, 'uLightParams[0]');
    uLitLightViewProj = backend.getUniformLocation(litProgram, 'uLightViewProj');
    uLitShadowEnabled = backend.getUniformLocation(litProgram, 'uShadowEnabled');
    uLitShadowIntensity = backend.getUniformLocation(litProgram, 'uShadowIntensity');
    uLitShadowBias = backend.getUniformLocation(litProgram, 'uShadowBias');
    uLitShadowMap = backend.getUniformLocation(litProgram, 'uShadowMap');

    if (textureManager) textureManager.disposeAll();
    textureManager = createTextureManager(backend);
    for (const mat of worldSpec.materials) {
      const tid = mat.textureId;
      if (!tid || textureManager.hasTexture(tid)) continue;
      if (tid.startsWith('proc:')) {
        const kind = tid.slice(5);
        const rgba = generateProceduralTexture(kind, 64);
        textureManager.uploadRgba(tid, 64, 64, rgba);
      } else if (Array.isArray(worldSpec.textures)) {
        const texEntry = worldSpec.textures.find((t) => t.id === tid);
        if (texEntry && texEntry.dataUri && typeof Image !== 'undefined') {
          const img = new Image();
          img.onload = () => {
            if (textureManager) textureManager.uploadImage(tid, img);
          };
          img.src = texEntry.dataUri;
        }
      }
    }

    if (shadowController) shadowController.dispose();
    shadowController = createShadowController(backend, normalizeShadowConfig(worldSpec.shadows));

    sphereVao = uploadPrimitive(sphereMesh);
    boxVao = uploadPrimitive(boxMesh);
    torusVao = uploadPrimitive(torusMesh);

    customMeshVaos = [];
    customMeshIndexCounts = [];
    const meshes = Array.isArray(worldSpec.meshes) ? worldSpec.meshes : [];
    for (let i = 0; i < meshes.length; i += 1) {
      const m = meshes[i];
      const posArr = m.positions instanceof Float32Array ? m.positions : new Float32Array(m.positions);
      const idxArr = m.indices instanceof Uint16Array ? m.indices : new Uint16Array(m.indices);
      const normArr = Array.isArray(m.normals)
        ? new Float32Array(m.normals)
        : m.normals instanceof Float32Array
          ? m.normals
          : computeMeshNormals(posArr, idxArr);
      customMeshVaos.push(uploadPrimitive({ positions: posArr, normals: normArr, uvs: m.uvs || null, indices: idxArr }));
      customMeshIndexCounts.push(idxArr.length);
    }

    starsProgram = backend.createProgram(STARS_VERTEX_SHADER, STARS_FRAGMENT_SHADER, 'stars');
    uStarsViewProj = backend.getUniformLocation(starsProgram, 'uViewProj');
    uStarsTimeSec = backend.getUniformLocation(starsProgram, 'uTimeSec');
    uStarsBaseSize = backend.getUniformLocation(starsProgram, 'uBaseSize');

    if (starfield.count > 0) {
      const starBuf = backend.createBuffer('array', starfield.data, 'static');
      const stride = 8 * 4;
      starsVao = backend.createVertexArray({
        attributes: [
          { location: 0, buffer: starBuf, size: 3, stride, offset: 0 },
          { location: 1, buffer: starBuf, size: 3, stride, offset: 3 * 4 },
          { location: 2, buffer: starBuf, size: 2, stride, offset: 6 * 4 },
        ],
      });
    } else {
      starsVao = null;
    }
  }

  const backend = createBackend(canvas, {
    onContextLost() {
      pausedByContextLoss = requestedRunning;
      sky = null;
      grid = null;
      gizmo = null;
      litProgram = null;
      starsProgram = null;
      sphereVao = null;
      boxVao = null;
      torusVao = null;
      starsVao = null;
      customMeshVaos = [];
      customMeshIndexCounts = [];
      if (loop) loop.stop();
    },
    onContextRestored() {
      resizeCanvas();
      buildGpuResources();
      if (pausedByContextLoss && loop) loop.start();
      pausedByContextLoss = false;
    },
  });

  if (!backend) {
    const message = canvas.ownerDocument.createElement('p');
    message.className = 'webgl2-error';
    message.setAttribute('role', 'alert');
    message.textContent = 'This browser does not support WebGL2.';
    if (canvas.parentNode) canvas.replaceWith(message);
    else canvas.hidden = true;
    const noop = () => {};
    return Object.freeze({
      start: noop,
      stop: noop,
      forceContextLoss: () => false,
      toggleHud: () => false,
      setHudVisible: noop,
      toggleGrid: () => false,
      setGridVisible: noop,
      isGridVisible: () => false,
      loadScene: async () => ({ ok: false, errors: ['WebGL2 unavailable'] }),
      importModel: async () => ({ ok: false, errors: ['WebGL2 unavailable'], warnings: [] }),
      resetToStarter: () => ({ ok: false, errors: ['WebGL2 unavailable'] }),
      setAsDefault: () => false,
      clearDefault: () => false,
      getCurrentWorldMeta: () => ({ name: 'Unavailable', entities: 0, meshes: 0, stars: 0, isCustomDefault: false }),
      getWorldSpec: () => HOME_NEBULA_WORLD,
      selectEntity: noop,
      getSelectedEntityId: () => null,
      setSimulationPaused: noop,
      isSimulationPaused: () => false,
      registerScript: noop,
      clearScripts: noop,
      getResourceCounts: () => ({ programs: 0, buffers: 0, vaos: 0, textures: 0, framebuffers: 0 }),
      stats,
    });
  }

  const container = canvas.parentElement || canvas;
  const pointer = createPointerInput(canvas);
  const camera = createOrbitCamera({ radius: 18, theta: 0.72, phi: 1.15, near: 0.2, far: 3000 });
  const hud = createDebugHud({
    container,
    doc: canvas.ownerDocument,
    win: canvas.ownerDocument ? canvas.ownerDocument.defaultView : null,
    initiallyVisible: false,
  });

  const scriptApi = createScriptApi({
    getScene: () => scene,
    getInputState: () => pointer.state,
  });
  const scriptRunner = createScriptRunner({ api: scriptApi, onScriptError });

  function resizeCanvas(force = false) {
    const cssRect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { width: 800, height: 600 };
    const maxDpr = enableGovernor ? governor.preset.maxDpr : 2;
    const pixelRatio = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, maxDpr);
    const width = Math.max(1, Math.round(cssRect.width * pixelRatio * renderScale));
    const height = Math.max(1, Math.round(cssRect.height * pixelRatio * renderScale));
    if (!force && width === previousWidth && height === previousHeight) return;
    canvas.width = width;
    canvas.height = height;
    backend.resize(width, height);
    camera.setAspect(width / height);
    previousWidth = width;
    previousHeight = height;
  }

  if (typeof ResizeObserver === 'function' && container) {
    const resizeObserver = new ResizeObserver(() => resizeCanvas(false));
    resizeObserver.observe(container);
  } else if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => resizeCanvas(false));
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('orientationchange', () => resizeCanvas(true));
  }
  resizeCanvas(true);
  buildGpuResources();

  function getCurrentWorldMeta() {
    return {
      name: (worldSpec.meta && worldSpec.meta.name) || 'Untitled World',
      author: (worldSpec.meta && worldSpec.meta.author) || 'Unknown',
      entities: scene.count,
      meshes: Array.isArray(worldSpec.meshes) ? worldSpec.meshes.length : 0,
      stars: starfield.count,
      isCustomDefault: isCustomDefaultActive,
    };
  }

  function getWorldSpec() {
    return cloneLightSpec(worldSpec);
  }

  function getWorldSpecRef() {
    return worldSpec;
  }

  function syncMaterialArraysFromSpec(spec) {
    materialEmissive = buildMaterialEmissiveFlags(spec);
    materialEmissionStrength = buildMaterialEmissionStrengths(spec);
    materialTextureIds = buildMaterialTextureIds(spec);
  }

  function ensureMaterialTexturesLoaded(spec) {
    if (!textureManager) return;
    for (const mat of spec.materials) {
      const tid = mat.textureId;
      if (!tid || textureManager.hasTexture(tid)) continue;
      if (tid.startsWith('proc:')) {
        const kind = tid.slice(5);
        const rgba = generateProceduralTexture(kind, 64);
        textureManager.uploadRgba(tid, 64, 64, rgba);
      } else if (Array.isArray(spec.textures)) {
        const texEntry = spec.textures.find((t) => t.id === tid);
        if (texEntry && texEntry.dataUri && typeof Image !== 'undefined') {
          const img = new Image();
          img.onload = () => {
            if (textureManager) textureManager.uploadImage(tid, img);
          };
          img.src = texEntry.dataUri;
        }
      }
    }
  }

  function swapValidatedWorld(candidate) {
    const validation = validateWorld(candidate);
    if (!validation.ok) {
      if (onSceneError) onSceneError(validation.errors);
      return { ok: false, errors: validation.errors, warnings: validation.warnings };
    }

    const prevSpec = worldSpec;
    const sameMeshes = prevSpec.meshes === candidate.meshes && (prevSpec.meshes?.length ?? 0) === (candidate.meshes?.length ?? 0);
    const sameSky = JSON.stringify(prevSpec.sky) === JSON.stringify(candidate.sky);
    const sameStars = JSON.stringify(prevSpec.stars) === JSON.stringify(candidate.stars);
    const sameShadows = JSON.stringify(prevSpec.shadows) === JSON.stringify(candidate.shadows);
    const diffKind = classifyWorldDiff(prevSpec, candidate);
    const needsFullGpuRebuild = !(sameMeshes && sameSky && sameStars && sameShadows && diffKind !== 'structural');

    const nextScene = buildScene(candidate);
    worldSpec = candidate;
    scene = nextScene;
    syncMaterialArraysFromSpec(candidate);
    if (!sameStars) {
      starfield = generateStarfieldData(candidate.stars);
    }
    if (renderQueue.ids.length < Math.max(1, scene.count)) {
      renderQueue = allocateRenderQueue(Math.max(1, scene.count));
    }
    if (selectedEntityId && !scene.entityIndexById.has(selectedEntityId)) {
      selectedEntityId = null;
    }

    if (!backend.isContextLost()) {
      if (needsFullGpuRebuild) {
        buildGpuResources();
      } else {
        ensureMaterialTexturesLoaded(candidate);
      }
    }

    const meta = getCurrentWorldMeta();
    if (onSceneLoaded) onSceneLoaded(meta);
    return { ok: true, errors: [], warnings: validation.warnings, meta };
  }

  async function loadScene(input) {
    try {
      if (input === undefined || input === null) {
        return swapValidatedWorld(HOME_NEBULA_WORLD);
      }
      if (input instanceof ArrayBuffer || input instanceof Uint8Array) {
        if (isVwldBuffer(input)) {
          const decoded = readCompiledWorld(input);
          return swapValidatedWorld(decoded.world);
        }
        const text = new TextDecoder('utf-8').decode(input instanceof Uint8Array ? input : new Uint8Array(input));
        return swapValidatedWorld(JSON.parse(text));
      }
      if (typeof Blob !== 'undefined' && input instanceof Blob) {
        const buf = await input.arrayBuffer();
        return loadScene(buf);
      }
      if (typeof input === 'string') {
        const trimmed = input.trim();
        if (trimmed.startsWith('{')) {
          return swapValidatedWorld(JSON.parse(trimmed));
        }
        if (typeof window !== 'undefined' && typeof fetch === 'function') {
          const resolved = new URL(trimmed, window.location.href);
          if (resolved.origin !== window.location.origin) {
            const errors = ['Cross-origin world URLs are blocked by self-hosting policy.'];
            if (onSceneError) onSceneError(errors);
            return { ok: false, errors, warnings: [] };
          }
          const resp = await fetch(resolved.href, { cache: 'no-cache' });
          if (!resp.ok) {
            const errors = [`Failed to fetch world (${resp.status} ${resp.statusText})`];
            if (onSceneError) onSceneError(errors);
            return { ok: false, errors, warnings: [] };
          }
          const buf = await resp.arrayBuffer();
          return loadScene(buf);
        }
      }
      if (typeof input === 'object') {
        return swapValidatedWorld(input);
      }
      const errors = ['Unsupported world input type.'];
      if (onSceneError) onSceneError(errors);
      return { ok: false, errors, warnings: [] };
    } catch (error) {
      const errors = [error.message || 'Failed to load world'];
      if (onSceneError) onSceneError(errors);
      return { ok: false, errors, warnings: [] };
    }
  }

  async function importModel(input) {
    try {
      let payload = input;
      let modelName = '';
      if (typeof Blob !== 'undefined' && input instanceof Blob) {
        if (typeof input.name === 'string') {
          modelName = input.name.replace(/\.(glb|gltf)$/i, '');
        }
        payload = await input.arrayBuffer();
      }
      importCounter += 1;
      const report = importGltf(payload, {
        idPrefix: `m${importCounter}`,
        modelName: modelName || `Model ${importCounter}`,
        groupUnderRoot: true,
      });
      if (!report.ok) {
        if (onSceneError) onSceneError(report.errors);
        return report;
      }

      const existingTextures = Array.isArray(worldSpec.textures) ? worldSpec.textures : [];
      const newTextures = Array.isArray(report.textures) ? report.textures : [];
      const merged = {
        ...worldSpec,
        materials: [...worldSpec.materials, ...report.materials],
        meshes: [...worldSpec.meshes, ...report.meshes],
        textures: [...existingTextures, ...newTextures],
        entities: [...worldSpec.entities, ...report.entities],
      };

      const swap = swapValidatedWorld(merged);
      if (!swap.ok) {
        return { ok: false, errors: swap.errors, warnings: report.warnings, stats: report.stats };
      }
      if (report.entities.length > 0) {
        selectedEntityId = report.entities[0].id;
      }
      return { ok: true, errors: [], warnings: report.warnings, stats: report.stats, meta: swap.meta, entities: report.entities };
    } catch (error) {
      const errors = [error.message || 'Failed to import glTF model'];
      if (onSceneError) onSceneError(errors);
      return { ok: false, errors, warnings: [] };
    }
  }

  function setAsDefault() {
    try {
      if (typeof localStorage === 'undefined') return false;
      localStorage.setItem(DEFAULT_WORLD_STORAGE_KEY, JSON.stringify(worldSpec));
      isCustomDefaultActive = true;
      if (onSceneLoaded) onSceneLoaded(getCurrentWorldMeta());
      return true;
    } catch {
      return false;
    }
  }

  function clearDefault() {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(DEFAULT_WORLD_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    isCustomDefaultActive = false;
    return true;
  }

  function resetToStarter() {
    clearDefault();
    return swapValidatedWorld(HOME_NEBULA_WORLD);
  }

  function toggleGrid() {
    gridVisible = !gridVisible;
    return gridVisible;
  }

  function setGridVisible(visible) {
    gridVisible = Boolean(visible);
  }

  function isGridVisible() {
    return gridVisible;
  }

  function selectEntity(entityId) {
    selectedEntityId = entityId && scene.entityIndexById.has(entityId) ? entityId : null;
  }

  function setGizmoConfig({ mode, space, snapConfig } = {}) {
    if (mode === 'select' || mode === 'move' || mode === 'rotate' || mode === 'scale') gizmoMode = mode;
    if (space === 'world' || space === 'local') gizmoSpace = space;
    if (snapConfig) gizmoSnapConfig = { ...gizmoSnapConfig, ...snapConfig };
  }

  function updateEntityTransformLive(entityId, { position, rotation, scale }) {
    const idx = scene.entityIndexById.get(entityId);
    const ent = worldSpec.entities.find((e) => e.id === entityId);
    if (idx === undefined || !ent) return false;
    if (Array.isArray(position) && position.length === 3) {
      ent.position = [position[0], position[1], position[2]];
      scene.position[idx * 3] = position[0];
      scene.position[idx * 3 + 1] = position[1];
      scene.position[idx * 3 + 2] = position[2];
    }
    if (Array.isArray(rotation) && rotation.length === 4) {
      ent.rotation = [rotation[0], rotation[1], rotation[2], rotation[3]];
      scene.rotation[idx * 4] = rotation[0];
      scene.rotation[idx * 4 + 1] = rotation[1];
      scene.rotation[idx * 4 + 2] = rotation[2];
      scene.rotation[idx * 4 + 3] = rotation[3];
    }
    if (Array.isArray(scale) && scale.length === 3) {
      ent.scale = [scale[0], scale[1], scale[2]];
      scene.scale[idx * 3] = scale[0];
      scene.scale[idx * 3 + 1] = scale[1];
      scene.scale[idx * 3 + 2] = scale[2];
    }
    updateTransforms(scene, camera.position[0], camera.position[1], camera.position[2]);
    return true;
  }

  let scriptMessaging = null;
  function compileAndRegisterSceneScripts() {
    scriptRunner.destroy();
    if (scriptMessaging) scriptMessaging.clear();
    scriptMessaging = createScriptWorldContext(scene, worldSpec);
    const compiled = compileEntityScripts(worldSpec, { messaging: scriptMessaging });
    for (const sc of compiled) {
      scriptRunner.register(sc.id, { onStart: sc.onStart, onUpdate: sc.onUpdate });
    }
    return compiled.length;
  }

  // Interactive 3D Gizmo pointer capture on canvas (runs before orbit camera pointer listener)
  if (typeof canvas.addEventListener === 'function') {
    const getCanvasNdc = (ev) => {
      const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      if (!rect || rect.width <= 0 || rect.height <= 0) return null;
      return {
        ndcX: ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        ndcY: 1 - ((ev.clientY - rect.top) / rect.height) * 2,
      };
    };

    const getSelectedGizmoPos = () => {
      if (!selectedEntityId || !scene.entityIndexById.has(selectedEntityId)) return null;
      const idx = scene.entityIndexById.get(selectedEntityId);
      const off = idx * 3;
      const relX = scene.worldPosition[off] - camera.position[0];
      const relY = scene.worldPosition[off + 1] - camera.position[1];
      const relZ = scene.worldPosition[off + 2] - camera.position[2];
      const dist = Math.hypot(relX, relY, relZ);
      return {
        relPos: [relX, relY, relZ],
        size: Math.max(0.8, dist * 0.16),
      };
    };

    canvas.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || !selectedEntityId || !invert(invViewProj, camera.viewProjMatrix)) return;
      const ndc = getCanvasNdc(ev);
      const gp = getSelectedGizmoPos();
      if (!ndc || !gp) return;
      const hitAxis = gizmoController.hitTestAxis(ndc.ndcX, ndc.ndcY, invViewProj, gp.relPos, gp.size);
      if (!hitAxis) return;
      const ent = worldSpec.entities.find((e) => e.id === selectedEntityId);
      if (!ent) return;
      ev.stopImmediatePropagation();
      if (typeof canvas.setPointerCapture === 'function') {
        try { canvas.setPointerCapture(ev.pointerId); } catch (_) {}
      }
      const mode = gizmoMode === 'select' ? 'move' : gizmoMode;
      const scArr = Array.isArray(ent.scale) ? ent.scale : [ent.scale ?? 1, ent.scale ?? 1, ent.scale ?? 1];
      const rotArr = Array.isArray(ent.rotation) && ent.rotation.length === 4 ? ent.rotation : [0, 0, 0, 1];
      gizmoController.beginDrag({
        axis: hitAxis,
        mode,
        space: gizmoSpace,
        entityId: ent.id,
        startPosition: [...ent.position],
        startRotation: [...rotArr],
        startScale: [...scArr],
        startNdcX: ndc.ndcX,
        startNdcY: ndc.ndcY,
        gizmoWorldPos: gp.relPos,
        invViewProj,
      });
    }, true);

    canvas.addEventListener('pointermove', (ev) => {
      const ndc = getCanvasNdc(ev);
      if (!ndc || !invert(invViewProj, camera.viewProjMatrix)) return;
      if (gizmoController.isDragging()) {
        ev.stopImmediatePropagation();
        const res = gizmoController.updateDrag({
          ndcX: ndc.ndcX,
          ndcY: ndc.ndcY,
          invViewProj,
          cameraPos: [0, 0, 0],
          snapConfig: gizmoSnapConfig,
        });
        if (res && selectedEntityId) {
          updateEntityTransformLive(selectedEntityId, res);
          if (onGizmoChange) onGizmoChange(selectedEntityId, res);
        }
      } else if (selectedEntityId) {
        const gp = getSelectedGizmoPos();
        if (gp) {
          const hovered = gizmoController.hitTestAxis(ndc.ndcX, ndc.ndcY, invViewProj, gp.relPos, gp.size);
          gizmoController.setHoverAxis(hovered);
          canvas.style.cursor = hovered ? 'grab' : '';
        }
      }
    }, true);

    const finishDrag = (ev) => {
      if (!gizmoController.isDragging()) return;
      ev.stopImmediatePropagation();
      const summary = gizmoController.endDrag();
      canvas.style.cursor = '';
      if (summary && summary.committed && onGizmoCommit) {
        onGizmoCommit(summary);
      }
    };
    canvas.addEventListener('pointerup', finishDrag, true);
    canvas.addEventListener('pointercancel', finishDrag, true);
  }

  function getSelectedEntityId() {
    return selectedEntityId;
  }

  function setSimulationPaused(paused) {
    simulationPaused = Boolean(paused);
  }

  function isSimulationPaused() {
    return simulationPaused;
  }

  function registerScript(id, hooks, options) {
    scriptRunner.register(id, hooks, options);
  }

  function clearScripts() {
    scriptRunner.destroy();
  }

  function getResourceCounts() {
    return backend.getResourceCounts();
  }

  const ownerWin = canvas.ownerDocument ? canvas.ownerDocument.defaultView : null;
  if (ownerWin && typeof ownerWin.addEventListener === 'function') {
    ownerWin.addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const tag = event.target && event.target.tagName ? event.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (event.key === 'g' || event.key === 'G') toggleGrid();
    });
  }

  function update(stepSec) {
    elapsedSec += stepSec;

    // CPU tap-to-pick (M7.1)
    if (pointer.state.hasTap && scene.count > 0 && canvas.getBoundingClientRect) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && invert(invViewProj, camera.viewProjMatrix)) {
        const ndcX = ((pointer.state.tapX - rect.left) / rect.width) * 2 - 1;
        const ndcY = 1 - ((pointer.state.tapY - rect.top) / rect.height) * 2;
        const hit = pickEntity(scene, invViewProj, camera.position, ndcX, ndcY);
        selectedEntityId = hit ? hit.entityId : null;
        if (onEntityPicked) onEntityPicked(selectedEntityId);
      }
    }

    camera.applyInput(pointer.state);
    pointer.resetDeltas();
    camera.update(stepSec);

    if (scene.count > 0) {
      if (!simulationPaused) {
        scriptRunner.update(stepSec);
        stepScene(scene, stepSec, camera.position[0], camera.position[1], camera.position[2]);
        const mainCam = getMainCameraEntity(worldSpec);
        if (mainCam && scene.entityIndexById.has(mainCam.id)) {
          const cIdx = scene.entityIndexById.get(mainCam.id);
          const cx = scene.worldPosition[cIdx * 3];
          const cy = scene.worldPosition[cIdx * 3 + 1];
          const cz = scene.worldPosition[cIdx * 3 + 2];
          camera.setView({ target: [cx, cy, cz] });
        }
      } else {
        updateTransforms(scene, camera.position[0], camera.position[1], camera.position[2]);
      }
    }
  }

  function render(dtSec) {
    const dtMs = dtSec * 1000;
    if (dtMs > 0) {
      hud.recordFrame(dtMs);
      frameMs = hud.averageFrameMs;
      frameMsMax = hud.maxFrameMs;
      fps = frameMs > 0 ? 1000 / frameMs : 0;

      if (enableGovernor && governor.update(dtMs)) {
        renderScale = governor.renderScale;
        tier = governor.tier;
        resizeCanvas(true);
      }
    }

    backend.clear();

    if (sky && invert(invViewProj, camera.viewProjMatrix)) {
      sky.draw(invViewProj, elapsedSec * 0.008);
    }

    if (scene.count > 0 && litProgram && sphereVao && boxVao && torusVao) {
      fromViewProj(frustum, camera.viewProjMatrix);
      const visibleCount = buildRenderQueue(
        scene,
        frustum,
        camera.position[0],
        camera.position[1],
        camera.position[2],
        Math.max(1, canvas.height),
        Math.PI / 3,
        renderQueue,
      );

      let lightRelX = 20 - camera.position[0];
      let lightRelY = 30 - camera.position[1];
      let lightRelZ = 20 - camera.position[2];
      for (let i = 0; i < scene.count; i += 1) {
        if (scene.flags[i] & 1) {
          lightRelX = scene.worldPosition[i * 3] - camera.position[0];
          lightRelY = scene.worldPosition[i * 3 + 1] - camera.position[1];
          lightRelZ = scene.worldPosition[i * 3 + 2] - camera.position[2];
          break;
        }
      }

      const packedLights = packSceneLights(lightRig, worldSpec, scene, camera.position);
      const shadowCfg = normalizeShadowConfig(worldSpec.shadows);
      const shadowActive = Boolean(shadowCfg.enabled && shadowCfg.quality !== 'off' && shadowCfg.intensity > 0 && packedLights.hasSun);
      if (shadowActive) {
        computeSunLightMatrix(lightViewProj, packedLights.sunDirection, [0, 0, 0], shadowCfg.range);
      }

      const ambHex = worldSpec.lighting && worldSpec.lighting.ambient;
      const rawAmb = ambHex ? parseHexColorRgb(ambHex) : [0.28, 0.26, 0.36];
      const ambRgb = [
        Math.max(0.24, rawAmb[0]),
        Math.max(0.22, rawAmb[1]),
        Math.max(0.30, rawAmb[2]),
      ];

      backend.setDepthTest(true, true);
      backend.setCullFace(true);
      backend.setBlend('none');
      backend.useProgram(litProgram);
      backend.setUniformMat4(uLitViewProj, camera.viewProjMatrix);
      backend.setUniformMat4(uLitLightViewProj, lightViewProj);
      backend.setUniformVec3(uLitLightPosRel, lightRelX, lightRelY, lightRelZ);
      backend.setUniformVec3(uLitLightColor, 1.0, 0.90, 0.72);
      backend.setUniformVec3(uLitAmbientColor, ambRgb[0], ambRgb[1], ambRgb[2]);
      backend.setUniformInt(uLitLightCount, packedLights.count);
      if (packedLights.count > 0) {
        backend.setUniformVec3Array(uLitLightPosArr, lightRig.positions);
        backend.setUniformVec3Array(uLitLightDirArr, lightRig.directions);
        backend.setUniformVec3Array(uLitLightColorArr, lightRig.colors);
        backend.setUniformVec4Array(uLitLightParamsArr, lightRig.params);
      }
      backend.setUniformFloat(uLitShadowEnabled, shadowActive && shadowController && typeof shadowController.isReady === 'function' && shadowController.isReady() ? 1.0 : 0.0);
      backend.setUniformFloat(uLitShadowIntensity, shadowCfg.intensity);
      backend.setUniformFloat(uLitShadowBias, shadowCfg.bias);
      backend.setUniformInt(uLitBaseMap, 0);
      backend.setUniformInt(uLitShadowMap, 1);

      const colors = scene.color;
      const kinds = scene.kind;
      const matIds = scene.materialId;
      const meshIds = scene.meshId;
      const wMat = scene.worldMatrix;
      const queueIds = renderQueue.ids;

      for (let v = 0; v < visibleCount; v += 1) {
        const i = queueIds[v];
        const specEnt = worldSpec.entities[i];
        if (specEnt && (specEnt.isGroupRoot || specEnt.hidden)) continue;
        const mOff = i * 16;
        for (let k = 0; k < 16; k += 1) entityMatrixView[k] = wMat[mOff + k];

        const cOff = i * 3;
        const r = colors[cOff];
        const g = colors[cOff + 1];
        const b = colors[cOff + 2];
        const matIdx = matIds[i];
        const isEmissive = materialEmissive[matIdx];
        const emissionStr = materialEmissionStrength[matIdx] || 1.0;
        const texId = materialTextureIds[matIdx];
        const hasTex = Boolean(texId && textureManager && textureManager.bind(texId, 0));

        backend.setUniformMat4(uLitModel, entityMatrixView);
        backend.setUniformVec3(uLitBaseColor, r, g, b);
        backend.setUniformFloat(uLitEmissive, isEmissive);
        backend.setUniformFloat(uLitEmissionStrength, emissionStr);
        backend.setUniformFloat(uLitHasTexture, hasTex ? 1.0 : 0.0);
        backend.setUniformVec3(
          uLitRimColor,
          isEmissive ? 1.0 : 0.72,
          isEmissive ? 0.92 : 0.50,
          isEmissive ? 0.72 : 1.0,
        );

        const primKind = kinds[i];
        if (primKind === PRIM_MESH) {
          const mIdx = meshIds[i];
          if (mIdx >= 0 && customMeshVaos[mIdx]) {
            backend.setCullFace(false);
            backend.bindVertexArray(customMeshVaos[mIdx]);
            backend.drawTrianglesIndexed(customMeshIndexCounts[mIdx]);
            backend.setCullFace(true);
          }
        } else if (primKind === PRIM_BOX) {
          backend.bindVertexArray(boxVao);
          backend.drawTrianglesIndexed(boxMesh.indexCount);
        } else if (primKind === PRIM_TORUS) {
          backend.setCullFace(false);
          backend.bindVertexArray(torusVao);
          backend.drawTrianglesIndexed(torusMesh.indexCount);
          backend.setCullFace(true);
        } else if (primKind === PRIM_SPHERE) {
          backend.bindVertexArray(sphereVao);
          backend.drawTrianglesIndexed(sphereMesh.indexCount);
        }
      }
    }

    if (starsProgram && starsVao && starfield.count > 0) {
      const starCountToDraw = Math.max(1, Math.round(starfield.count * governor.preset.starFraction));
      backend.setDepthTest(true, false);
      backend.setCullFace(false);
      backend.setBlend('additive');
      backend.useProgram(starsProgram);
      backend.setUniformMat4(uStarsViewProj, camera.viewProjMatrix);
      backend.setUniformFloat(uStarsTimeSec, elapsedSec);
      backend.setUniformFloat(uStarsBaseSize, starfield.baseSize);
      backend.bindVertexArray(starsVao);
      backend.drawArrays('points', starCountToDraw, true);
    }

    if (gridVisible && grid) {
      grid.draw(camera.viewProjMatrix, camera.position);
    }

    // M7.2 overlay transform gizmo for selected entity
    if (selectedEntityId && gizmo && scene.entityIndexById.has(selectedEntityId)) {
      const sIdx = scene.entityIndexById.get(selectedEntityId);
      const pOff = sIdx * 3;
      gizmo.draw(
        camera.viewProjMatrix,
        scene.worldPosition[pOff] - camera.position[0],
        scene.worldPosition[pOff + 1] - camera.position[1],
        scene.worldPosition[pOff + 2] - camera.position[2],
        {
          activeAxis: gizmoController.getActiveAxis() || gizmoController.getHoverAxis(),
          mode: gizmoMode === 'select' ? 'move' : gizmoMode,
        },
      );
    }

    drawCalls = backend.getFrameDrawCalls();
    triangles = backend.getFrameTriangles();
    hud.refresh(now(), stats);
  }

  loop = createLoop(update, render);

  function start() {
    requestedRunning = true;
    if (!backend.isContextLost()) loop.start();
  }

  function stop() {
    requestedRunning = false;
    pausedByContextLoss = false;
    loop.stop();
  }

  function forceContextLoss() {
    return backend.forceContextLoss();
  }

  function toggleHud() {
    return hud.toggle();
  }

  function setHudVisible(visible) {
    hud.setVisible(visible);
  }

  function setCameraView(view) {
    if (camera && typeof camera.setView === 'function') camera.setView(view);
  }

  function getCameraView() {
    return camera && typeof camera.getView === 'function' ? camera.getView() : null;
  }

  return Object.freeze({
    start,
    stop,
    forceContextLoss,
    toggleHud,
    setHudVisible,
    toggleGrid,
    setGridVisible,
    isGridVisible,
    loadScene,
    importModel,
    resetToStarter,
    setAsDefault,
    clearDefault,
    getCurrentWorldMeta,
    getWorldSpec,
    getWorldSpecRef,
    updateEntityTransformLive,
    setGizmoConfig,
    compileAndRegisterSceneScripts,
    selectEntity,
    getSelectedEntityId,
    setSimulationPaused,
    isSimulationPaused,
    registerScript,
    clearScripts,
    setCameraView,
    getCameraView,
    getResourceCounts,
    stats,
  });
}