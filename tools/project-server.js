import { cp, mkdir, readdir, readFile, rm, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { validateWorld } from '../engine/world/validate.js';

const MAX_SLUG_LENGTH = 64;
const MAX_BODY_BYTES = 16 * 1024 * 1024;
const SAFE_SCRIPT_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.js$/;
const SAFE_ASSET_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;

export const ASSET_CATEGORIES = Object.freeze(['models', 'textures', 'audio', 'prefabs']);
const ASSET_CATEGORY_SET = new Set(ASSET_CATEGORIES);

/**
 * Creates an Error annotated with an HTTP status code and optional details.
 * @param {number} statusCode
 * @param {string} message
 * @param {Record<string, unknown>} [extra]
 * @returns {Error & { statusCode: number }}
 */
function httpError(statusCode, message, extra = {}) {
  const err = /** @type {Error & { statusCode: number }} */ (new Error(message));
  err.statusCode = statusCode;
  Object.assign(err, extra);
  return err;
}

/**
 * Ensures a resolved filesystem path remains strictly within rootDir.
 * @param {string} rootDir
 * @param {string} targetPath
 * @returns {string}
 */
function assertInsideDir(rootDir, targetPath) {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(targetPath);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(`${resolvedRoot}${path.sep}`)) {
    throw httpError(403, 'Path traversal is forbidden');
  }
  return resolvedTarget;
}

/**
 * Converts a project or scene name into a safe lowercase `[a-z0-9-]` slug.
 * Strictly rejects any input containing `..`, `/`, `\`, or null bytes.
 *
 * @param {string} name
 * @returns {string}
 */
export function sanitizeSlug(name) {
  if (typeof name !== 'string') {
    throw httpError(400, 'Slug name must be a string');
  }
  if (name.includes('\0') || name.includes('..') || name.includes('/') || name.includes('\\')) {
    throw httpError(400, 'Invalid name: path separators and ".." are forbidden');
  }
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  if (!slug || slug.length > MAX_SLUG_LENGTH || !/^[a-z0-9-]+$/.test(slug)) {
    throw httpError(400, 'Name must contain at least one alphanumeric character and be at most 64 characters');
  }
  return slug;
}

/**
 * Validates a script filename, strictly enforcing `.js` extension only and no traversal.
 * @param {string} filename
 * @returns {string}
 */
function sanitizeScriptFilename(filename) {
  if (typeof filename !== 'string') {
    throw httpError(400, 'Script filename must be a string');
  }
  const trimmed = filename.trim();
  if (
    !trimmed ||
    trimmed.includes('\0') ||
    trimmed.includes('..') ||
    trimmed.includes('/') ||
    trimmed.includes('\\')
  ) {
    throw httpError(400, 'Invalid script filename: path separators and ".." are forbidden');
  }
  if (!trimmed.toLowerCase().endsWith('.js')) {
    throw httpError(400, 'Only .js script files are allowed');
  }
  if (!SAFE_SCRIPT_RE.test(trimmed)) {
    throw httpError(400, 'Script filename contains disallowed characters');
  }
  return trimmed;
}

/**
 * Validates an asset filename, rejecting traversal and disallowed characters.
 * @param {string} filename
 * @returns {string}
 */
function sanitizeAssetFilename(filename) {
  if (typeof filename !== 'string') {
    throw httpError(400, 'Asset filename must be a string');
  }
  const trimmed = filename.trim();
  if (
    !trimmed ||
    trimmed.includes('\0') ||
    trimmed.includes('..') ||
    trimmed.includes('/') ||
    trimmed.includes('\\')
  ) {
    throw httpError(400, 'Invalid asset filename: path separators and ".." are forbidden');
  }
  if (!SAFE_ASSET_RE.test(trimmed)) {
    throw httpError(400, 'Asset filename contains disallowed characters');
  }
  return trimmed;
}

/**
 * Clamps a metadata string to Voidwright's 128-char world limit.
 * @param {string} value
 * @param {string} fallback
 * @returns {string}
 */
function clampMeta(value, fallback) {
  const s = typeof value === 'string' && value.trim() ? value.trim() : fallback;
  return s.length > 128 ? s.slice(0, 128) : s;
}

const STARTER_PLAYER_CONTROLLER_JS = `/**
 * Starter Player Controller script for Voidwright v1.0.
 * Moves the "player" entity smoothly using read-only input state.
 */
export const apiVersion = '1.0';

let moveSpeed = 6.0;

/** @param {object} api */
export function onStart(api) {
  const player = api.entities.get('player');
  if (!player) return;
  moveSpeed = 6.0;
}

/**
 * @param {object} api
 * @param {number} dtSec
 */
export function onUpdate(api, dtSec) {
  const player = api.entities.get('player');
  if (!player) return;
  const [x, y, z] = player.position;
  const dx = api.input.panDeltaX * moveSpeed * dtSec;
  const dz = api.input.panDeltaY * moveSpeed * dtSec;
  if (dx !== 0 || dz !== 0) {
    api.entities.setPosition('player', x + dx, y, z + dz);
  }
}

/** @param {object} _api */
export function onDestroy(_api) {}
`;

const STARTER_TARGET_HEALTH_JS = `/**
 * Starter Target Health script for Voidwright v1.0.
 * Tracks health points for target entities and pulses scale on tap.
 */
export const apiVersion = '1.0';

const targetHp = new Map();

/** @param {object} api */
export function onStart(api) {
  targetHp.clear();
  for (const id of api.entities.list()) {
    if (id.startsWith('target')) {
      targetHp.set(id, 100);
    }
  }
}

/**
 * @param {object} api
 * @param {number} _dtSec
 */
export function onUpdate(api, _dtSec) {
  if (!api.input.hasTap) return;
  for (const [id, hp] of targetHp.entries()) {
    if (hp <= 0) continue;
    const nextHp = Math.max(0, hp - 25);
    targetHp.set(id, nextHp);
    const scale = nextHp > 0 ? 0.5 + (nextHp / 100) * 0.5 : 0.01;
    api.entities.setScale(id, scale, scale, scale);
  }
}

/** @param {object} _api */
export function onDestroy(_api) {
  targetHp.clear();
}
`;

/**
 * Shared starter scripts bundled into every new Voidwright project.
 * @returns {Record<string, string>}
 */
function createStarterScripts() {
  return {
    'player-controller.js': STARTER_PLAYER_CONTROLLER_JS,
    'target-health.js': STARTER_TARGET_HEALTH_JS,
  };
}

/**
 * Built-in Voidwright v1.0 project templates.
 * Each template generates a valid `main.world.json` and starter `.js` scripts.
 */
export const PROJECT_TEMPLATES = Object.freeze({
  empty: Object.freeze({
    id: 'empty',
    name: 'Empty Void',
    description: 'Clean dark-purple galactic nebula ready for custom imports and scenes.',
    createWorld({ name, slug, description }) {
      return {
        format: 'voidwright-world',
        version: '1.0',
        meta: {
          name: clampMeta(name, 'Empty Project'),
          author: 'Voidwright',
          description: clampMeta(description, 'Empty Voidwright v1.0 starter scene.'),
          tags: ['starter', 'empty'],
          worldId: clampMeta(`project-${slug}`, 'project-empty'),
          version: '1.0.0',
          authorId: 'local-creator',
          license: 'CC0-1.0',
          engineMin: '1.0',
          recommendedTier: 'medium',
        },
        extensions: {},
        sky: {
          seed: 1337,
          baseColor: '#05020f',
          nebula: {
            colors: ['#4b1c85', '#8c1f6a'],
            density: 0.72,
            scale: 2.4,
          },
        },
        stars: {
          seed: 42,
          count: 4000,
          minRadius: 500,
          maxRadius: 1400,
          palette: ['#cfd8ff', '#ffffff', '#e6c8ff', '#ffd9b3'],
          size: 2.0,
        },
        materials: [
          { id: 'mat-default', kind: 'lit', color: '#8a94b8', roughness: 0.55 },
        ],
        meshes: [],
        entities: [],
      };
    },
    createScripts: createStarterScripts,
  }),

  'space-arena': Object.freeze({
    id: 'space-arena',
    name: 'Space Arena',
    description: 'Orbital combat deck with central energy ring, perimeter pylons, and targets.',
    createWorld({ name, slug, description }) {
      return {
        format: 'voidwright-world',
        version: '1.0',
        meta: {
          name: clampMeta(name, 'Space Arena'),
          author: 'Voidwright',
          description: clampMeta(description, 'Orbital space arena with central ring and target beacons.'),
          tags: ['starter', 'space-arena', 'sci-fi'],
          worldId: clampMeta(`project-${slug}`, 'project-space-arena'),
          version: '1.0.0',
          authorId: 'local-creator',
          license: 'CC0-1.0',
          engineMin: '1.0',
          recommendedTier: 'medium',
        },
        extensions: {},
        sky: {
          seed: 2048,
          baseColor: '#040614',
          nebula: {
            colors: ['#1a2e7a', '#6b1d8c', '#0e6e8a'],
            density: 0.82,
            scale: 2.8,
          },
        },
        stars: {
          seed: 108,
          count: 6000,
          minRadius: 500,
          maxRadius: 1500,
          palette: ['#cfe4ff', '#ffffff', '#9ee6ff', '#ffd6a5'],
          size: 2.2,
        },
        materials: [
          { id: 'arena-deck', kind: 'lit', color: '#2b3348', roughness: 0.6 },
          { id: 'energy-cyan', kind: 'emissive', color: '#38e8ff', roughness: 0.2 },
          { id: 'target-crimson', kind: 'emissive', color: '#ff4d6d', roughness: 0.25 },
          { id: 'player-gold', kind: 'lit', color: '#f4c542', roughness: 0.35 },
        ],
        meshes: [],
        entities: [
          {
            id: 'arena-floor',
            name: 'Arena Deck',
            prim: 'box',
            material: 'arena-deck',
            position: [0, -1, 0],
            scale: [24, 1, 24],
          },
          {
            id: 'energy-ring',
            name: 'Energy Ring',
            prim: 'torus',
            material: 'energy-cyan',
            position: [0, 4, 0],
            scale: [6, 6, 6],
            light: { color: '#38e8ff', intensity: 1.4 },
            behaviours: [{ type: 'spin', axis: [0, 1, 0], speed: 0.6 }],
          },
          {
            id: 'player',
            name: 'Player Ship',
            prim: 'sphere',
            detail: 2,
            material: 'player-gold',
            position: [0, 0.8, 8],
            scale: [1, 1, 1],
          },
          {
            id: 'target-alpha',
            name: 'Target Alpha',
            prim: 'sphere',
            detail: 2,
            material: 'target-crimson',
            position: [-6, 1.5, -6],
            scale: [1.2, 1.2, 1.2],
            behaviours: [{ type: 'bob', axis: [0, 1, 0], amplitude: 0.5, speed: 1.8, phase: 0 }],
          },
          {
            id: 'target-beta',
            name: 'Target Beta',
            prim: 'sphere',
            detail: 2,
            material: 'target-crimson',
            position: [6, 1.5, -6],
            scale: [1.2, 1.2, 1.2],
            behaviours: [{ type: 'bob', axis: [0, 1, 0], amplitude: 0.5, speed: 1.8, phase: 1.5 }],
          },
        ],
      };
    },
    createScripts: createStarterScripts,
  }),

  'action-sandbox': Object.freeze({
    id: 'action-sandbox',
    name: 'Action Sandbox',
    description: 'Open playground with ground plane, cover crates, and bobbing targets.',
    createWorld({ name, slug, description }) {
      return {
        format: 'voidwright-world',
        version: '1.0',
        meta: {
          name: clampMeta(name, 'Action Sandbox'),
          author: 'Voidwright',
          description: clampMeta(description, 'Open action sandbox with cover blocks and practice targets.'),
          tags: ['starter', 'sandbox', 'action'],
          worldId: clampMeta(`project-${slug}`, 'project-action-sandbox'),
          version: '1.0.0',
          authorId: 'local-creator',
          license: 'CC0-1.0',
          engineMin: '1.0',
          recommendedTier: 'medium',
        },
        extensions: {},
        sky: {
          seed: 777,
          baseColor: '#0e1628',
          nebula: {
            colors: ['#2b4c7e', '#d97742'],
            density: 0.55,
            scale: 2.0,
          },
        },
        stars: {
          seed: 77,
          count: 2500,
          minRadius: 500,
          maxRadius: 1300,
          palette: ['#ffffff', '#ffe4b5', '#c8e0ff'],
          size: 1.8,
        },
        materials: [
          { id: 'ground-slate', kind: 'lit', color: '#3b4252', roughness: 0.8 },
          { id: 'crate-amber', kind: 'lit', color: '#d08770', roughness: 0.65 },
          { id: 'beacon-sun', kind: 'emissive', color: '#fff0c2', roughness: 0.1 },
          { id: 'player-teal', kind: 'lit', color: '#4cc9f0', roughness: 0.4 },
          { id: 'target-orange', kind: 'emissive', color: '#ff7b00', roughness: 0.3 },
        ],
        meshes: [],
        entities: [
          {
            id: 'sandbox-ground',
            name: 'Sandbox Ground',
            prim: 'box',
            material: 'ground-slate',
            position: [0, -0.5, 0],
            scale: [32, 1, 32],
          },
          {
            id: 'sun-beacon',
            name: 'Key Light',
            prim: 'sphere',
            detail: 1,
            material: 'beacon-sun',
            position: [12, 18, 10],
            scale: [1.5, 1.5, 1.5],
            light: { color: '#fff3d6', intensity: 1.8 },
          },
          {
            id: 'player',
            name: 'Player Avatar',
            prim: 'box',
            material: 'player-teal',
            position: [0, 1, 10],
            scale: [1, 2, 1],
          },
          {
            id: 'cover-left',
            name: 'Cover Crate Left',
            prim: 'box',
            material: 'crate-amber',
            position: [-4, 1, 2],
            scale: [2.5, 2, 1.5],
          },
          {
            id: 'cover-right',
            name: 'Cover Crate Right',
            prim: 'box',
            material: 'crate-amber',
            position: [4, 1, -1],
            scale: [2.5, 2, 1.5],
          },
          {
            id: 'target-01',
            name: 'Target 01',
            prim: 'sphere',
            detail: 2,
            material: 'target-orange',
            position: [0, 2, -8],
            scale: [1, 1, 1],
            behaviours: [{ type: 'bob', axis: [0, 1, 0], amplitude: 0.4, speed: 2.0, phase: 0 }],
          },
        ],
      };
    },
    createScripts: createStarterScripts,
  }),

  'fps-room': Object.freeze({
    id: 'fps-room',
    name: 'FPS Training Room',
    description: 'Enclosed indoor firing range with ceiling lamps and moving target dummies.',
    createWorld({ name, slug, description }) {
      return {
        format: 'voidwright-world',
        version: '1.0',
        meta: {
          name: clampMeta(name, 'FPS Training Room'),
          author: 'Voidwright',
          description: clampMeta(description, 'Indoor FPS range with walls, overhead lighting, and targets.'),
          tags: ['starter', 'fps', 'room'],
          worldId: clampMeta(`project-${slug}`, 'project-fps-room'),
          version: '1.0.0',
          authorId: 'local-creator',
          license: 'CC0-1.0',
          engineMin: '1.0',
          recommendedTier: 'low',
        },
        extensions: {},
        sky: {
          seed: 9001,
          baseColor: '#090b10',
          nebula: {
            colors: ['#1b2030', '#2b344a'],
            density: 0.35,
            scale: 1.8,
          },
        },
        stars: {
          seed: 90,
          count: 500,
          minRadius: 500,
          maxRadius: 1200,
          palette: ['#ffffff', '#dbeafe'],
          size: 1.5,
        },
        materials: [
          { id: 'room-floor', kind: 'lit', color: '#2e3440', roughness: 0.75 },
          { id: 'room-wall', kind: 'lit', color: '#4c566a', roughness: 0.85 },
          { id: 'lamp-white', kind: 'emissive', color: '#e5f4ff', roughness: 0.1 },
          { id: 'target-red', kind: 'emissive', color: '#ef4444', roughness: 0.3 },
          { id: 'player-blue', kind: 'lit', color: '#3b82f6', roughness: 0.4 },
        ],
        meshes: [],
        entities: [
          {
            id: 'room-floor',
            name: 'Floor',
            prim: 'box',
            material: 'room-floor',
            position: [0, -0.5, 0],
            scale: [16, 1, 24],
          },
          {
            id: 'wall-north',
            name: 'Back Wall',
            prim: 'box',
            material: 'room-wall',
            position: [0, 3, -12],
            scale: [16, 6, 1],
          },
          {
            id: 'wall-west',
            name: 'Left Wall',
            prim: 'box',
            material: 'room-wall',
            position: [-8, 3, 0],
            scale: [1, 6, 24],
          },
          {
            id: 'wall-east',
            name: 'Right Wall',
            prim: 'box',
            material: 'room-wall',
            position: [8, 3, 0],
            scale: [1, 6, 24],
          },
          {
            id: 'ceiling-lamp',
            name: 'Ceiling Lamp',
            prim: 'box',
            material: 'lamp-white',
            position: [0, 5.8, -2],
            scale: [4, 0.2, 1.5],
            light: { color: '#e5f4ff', intensity: 1.6 },
          },
          {
            id: 'player',
            name: 'Player Spawn',
            prim: 'box',
            material: 'player-blue',
            position: [0, 1, 9],
            scale: [0.8, 1.8, 0.8],
          },
          {
            id: 'target-left',
            name: 'Target Dummy Left',
            prim: 'box',
            material: 'target-red',
            position: [-4, 1.4, -8],
            scale: [1, 2, 0.4],
            behaviours: [{ type: 'spin', axis: [0, 1, 0], speed: 0.9 }],
          },
          {
            id: 'target-center',
            name: 'Target Dummy Center',
            prim: 'box',
            material: 'target-red',
            position: [0, 1.4, -9],
            scale: [1, 2, 0.4],
            behaviours: [{ type: 'bob', axis: [1, 0, 0], amplitude: 1.5, speed: 1.4, phase: 0 }],
          },
          {
            id: 'target-right',
            name: 'Target Dummy Right',
            prim: 'box',
            material: 'target-red',
            position: [4, 1.4, -8],
            scale: [1, 2, 0.4],
            behaviours: [{ type: 'spin', axis: [0, 1, 0], speed: -0.9 }],
          },
        ],
      };
    },
    createScripts: createStarterScripts,
  }),
});

/**
 * Resolves a project directory safely inside projectsDir.
 * @param {string} projectsDir
 * @param {string} slug
 * @returns {{ safeSlug: string, projectDir: string }}
 */
function resolveProjectDir(projectsDir, slug) {
  const safeSlug = sanitizeSlug(slug);
  const projectDir = assertInsideDir(projectsDir, path.join(projectsDir, safeSlug));
  return { safeSlug, projectDir };
}

/**
 * Checks whether a path exists on disk.
 * @param {string} targetPath
 * @returns {Promise<boolean>}
 */
async function exists(targetPath) {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Updates `updatedAt` in a project's `project.json`.
 * @param {string} projectDir
 */
async function touchProjectMeta(projectDir) {
  const metaPath = path.join(projectDir, 'project.json');
  try {
    const raw = await readFile(metaPath, 'utf8');
    const meta = JSON.parse(raw);
    meta.updatedAt = new Date().toISOString();
    await writeFile(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  } catch {
    // Ignore if metadata is missing
  }
}

/**
 * Lists all valid Voidwright projects inside `projectsDir`.
 * @param {string} projectsDir
 * @returns {Promise<Array<object>>}
 */
export async function listProjects(projectsDir) {
  if (!(await exists(projectsDir))) {
    return [];
  }
  const entries = await readdir(projectsDir, { withFileTypes: true });
  const projects = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const metaPath = path.join(projectsDir, entry.name, 'project.json');
    try {
      const raw = await readFile(metaPath, 'utf8');
      const meta = JSON.parse(raw);
      projects.push(meta);
    } catch {
      // Skip folders without valid project.json
    }
  }
  projects.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  return projects;
}

/**
 * Creates a new Voidwright project on disk from a starter template.
 * @param {string} projectsDir
 * @param {{ name: string, description?: string, template?: string }} options
 * @returns {Promise<object>}
 */
export async function createProject(projectsDir, { name, description = '', template = 'empty' }) {
  const safeSlug = sanitizeSlug(name);
  const templateKey = typeof template === 'string' && template.trim() ? template.trim() : 'empty';
  const tpl = PROJECT_TEMPLATES[templateKey];
  if (!tpl) {
    throw httpError(400, `Unknown project template "${templateKey}"`);
  }

  const projectDir = assertInsideDir(projectsDir, path.join(projectsDir, safeSlug));
  if (await exists(projectDir)) {
    throw httpError(409, `Project "${safeSlug}" already exists`);
  }

  const world = tpl.createWorld({ name: name.trim(), slug: safeSlug, description });
  const validation = validateWorld(world);
  if (!validation.ok) {
    throw httpError(500, `Template "${templateKey}" produced invalid world: ${validation.errors.join('; ')}`);
  }

  await mkdir(path.join(projectDir, 'scenes'), { recursive: true });
  await mkdir(path.join(projectDir, 'scripts'), { recursive: true });
  for (const cat of ASSET_CATEGORIES) {
    await mkdir(path.join(projectDir, 'assets', cat), { recursive: true });
  }

  const now = new Date().toISOString();
  const meta = {
    slug: safeSlug,
    name: name.trim(),
    description: typeof description === 'string' ? description.trim() : '',
    template: templateKey,
    mainScene: 'main',
    version: '1.0',
    createdAt: now,
    updatedAt: now,
  };

  await writeFile(path.join(projectDir, 'project.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  await writeFile(path.join(projectDir, 'scenes', 'main.world.json'), `${JSON.stringify(world, null, 2)}\n`, 'utf8');

  const scripts = tpl.createScripts();
  for (const [filename, code] of Object.entries(scripts)) {
    const safeFile = sanitizeScriptFilename(filename);
    await writeFile(path.join(projectDir, 'scripts', safeFile), code, 'utf8');
  }

  return meta;
}

/**
 * Lists scene names inside a project (without `.world.json` suffix).
 * @param {string} projectDir
 * @returns {Promise<string[]>}
 */
async function listScenesInDir(projectDir) {
  const scenesDir = path.join(projectDir, 'scenes');
  if (!(await exists(scenesDir))) return [];
  const entries = await readdir(scenesDir, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && e.name.endsWith('.world.json'))
    .map((e) => e.name.slice(0, -'.world.json'.length))
    .sort();
}

/**
 * Retrieves full metadata, scenes, scripts, and assets for a project.
 * @param {string} projectsDir
 * @param {string} slug
 * @returns {Promise<{ project: object, scenes: string[], scripts: string[], assets: Record<string, string[]> }>}
 */
export async function getProject(projectsDir, slug) {
  const { safeSlug, projectDir } = resolveProjectDir(projectsDir, slug);
  const metaPath = path.join(projectDir, 'project.json');
  if (!(await exists(metaPath))) {
    throw httpError(404, `Project "${safeSlug}" not found`);
  }
  const project = JSON.parse(await readFile(metaPath, 'utf8'));
  const [scenes, scripts, assets] = await Promise.all([
    listScenesInDir(projectDir),
    listScripts(projectsDir, safeSlug),
    listAssets(projectsDir, safeSlug),
  ]);
  return { project, scenes, scripts, assets };
}

/**
 * Duplicates an existing project folder under a new sanitized slug.
 * @param {string} projectsDir
 * @param {string} slug
 * @param {string} newName
 * @returns {Promise<object>}
 */
export async function duplicateProject(projectsDir, slug, newName) {
  const { safeSlug: srcSlug, projectDir: srcDir } = resolveProjectDir(projectsDir, slug);
  if (!(await exists(path.join(srcDir, 'project.json')))) {
    throw httpError(404, `Project "${srcSlug}" not found`);
  }

  const newSlug = sanitizeSlug(newName);
  const dstDir = assertInsideDir(projectsDir, path.join(projectsDir, newSlug));
  if (await exists(dstDir)) {
    throw httpError(409, `Project "${newSlug}" already exists`);
  }

  await cp(srcDir, dstDir, { recursive: true });
  const metaPath = path.join(dstDir, 'project.json');
  const meta = JSON.parse(await readFile(metaPath, 'utf8'));
  const now = new Date().toISOString();
  const updated = {
    ...meta,
    slug: newSlug,
    name: newName.trim(),
    createdAt: now,
    updatedAt: now,
  };
  await writeFile(metaPath, `${JSON.stringify(updated, null, 2)}\n`, 'utf8');
  return updated;
}

/**
 * Deletes a project directory recursively.
 * @param {string} projectsDir
 * @param {string} slug
 * @returns {Promise<{ deleted: boolean, slug: string }>}
 */
export async function deleteProject(projectsDir, slug) {
  const { safeSlug, projectDir } = resolveProjectDir(projectsDir, slug);
  if (!(await exists(projectDir))) {
    throw httpError(404, `Project "${safeSlug}" not found`);
  }
  await rm(projectDir, { recursive: true, force: true });
  return { deleted: true, slug: safeSlug };
}

/**
 * Reads and parses a scene JSON file from a project.
 * @param {string} projectsDir
 * @param {string} slug
 * @param {string} [sceneName='main']
 * @returns {Promise<object>}
 */
export async function readScene(projectsDir, slug, sceneName = 'main') {
  const { safeSlug, projectDir } = resolveProjectDir(projectsDir, slug);
  const safeScene = sanitizeSlug(sceneName);
  const scenePath = assertInsideDir(path.join(projectDir, 'scenes'), path.join(projectDir, 'scenes', `${safeScene}.world.json`));
  if (!(await exists(scenePath))) {
    throw httpError(404, `Scene "${safeScene}" not found in project "${safeSlug}"`);
  }
  return JSON.parse(await readFile(scenePath, 'utf8'));
}

/**
 * Validates a world spec with `validateWorld` and writes it to disk.
 * Never writes invalid world specs.
 *
 * @param {string} projectsDir
 * @param {string} slug
 * @param {string} sceneName
 * @param {unknown} worldSpec
 * @returns {Promise<{ scene: string, validation: ReturnType<typeof validateWorld> }>}
 */
export async function writeScene(projectsDir, slug, sceneName, worldSpec) {
  const { safeSlug, projectDir } = resolveProjectDir(projectsDir, slug);
  if (!(await exists(path.join(projectDir, 'project.json')))) {
    throw httpError(404, `Project "${safeSlug}" not found`);
  }
  const safeScene = sanitizeSlug(sceneName);
  const validation = validateWorld(worldSpec);
  if (!validation.ok) {
    throw httpError(400, `Invalid world specification: ${validation.errors.join('; ')}`, {
      errors: validation.errors,
      warnings: validation.warnings,
    });
  }

  const scenesDir = path.join(projectDir, 'scenes');
  await mkdir(scenesDir, { recursive: true });
  const scenePath = assertInsideDir(scenesDir, path.join(scenesDir, `${safeScene}.world.json`));
  await writeFile(scenePath, `${JSON.stringify(worldSpec, null, 2)}\n`, 'utf8');
  await touchProjectMeta(projectDir);
  return { scene: safeScene, validation };
}

/**
 * Lists all `.js` script filenames in a project's `scripts/` directory.
 * @param {string} projectsDir
 * @param {string} slug
 * @returns {Promise<string[]>}
 */
export async function listScripts(projectsDir, slug) {
  const { safeSlug, projectDir } = resolveProjectDir(projectsDir, slug);
  if (!(await exists(path.join(projectDir, 'project.json')))) {
    throw httpError(404, `Project "${safeSlug}" not found`);
  }
  const scriptsDir = path.join(projectDir, 'scripts');
  if (!(await exists(scriptsDir))) return [];
  const entries = await readdir(scriptsDir, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.js'))
    .map((e) => e.name)
    .sort();
}

/**
 * Reads a `.js` script file from a project.
 * @param {string} projectsDir
 * @param {string} slug
 * @param {string} filename
 * @returns {Promise<string>}
 */
export async function readScript(projectsDir, slug, filename) {
  const { safeSlug, projectDir } = resolveProjectDir(projectsDir, slug);
  const safeFile = sanitizeScriptFilename(filename);
  const scriptPath = assertInsideDir(path.join(projectDir, 'scripts'), path.join(projectDir, 'scripts', safeFile));
  if (!(await exists(scriptPath))) {
    throw httpError(404, `Script "${safeFile}" not found in project "${safeSlug}"`);
  }
  return readFile(scriptPath, 'utf8');
}

/**
 * Writes a `.js` script file into a project. Strictly rejects non-`.js` files.
 * @param {string} projectsDir
 * @param {string} slug
 * @param {string} filename
 * @param {string} code
 * @returns {Promise<{ filename: string, bytes: number }>}
 */
export async function writeScript(projectsDir, slug, filename, code) {
  const { safeSlug, projectDir } = resolveProjectDir(projectsDir, slug);
  if (!(await exists(path.join(projectDir, 'project.json')))) {
    throw httpError(404, `Project "${safeSlug}" not found`);
  }
  const safeFile = sanitizeScriptFilename(filename);
  if (typeof code !== 'string') {
    throw httpError(400, 'Script code must be a string');
  }
  const scriptsDir = path.join(projectDir, 'scripts');
  await mkdir(scriptsDir, { recursive: true });
  const scriptPath = assertInsideDir(scriptsDir, path.join(scriptsDir, safeFile));
  await writeFile(scriptPath, code, 'utf8');
  await touchProjectMeta(projectDir);
  return { filename: safeFile, bytes: Buffer.byteLength(code, 'utf8') };
}

/**
 * Deletes a `.js` script file from a project.
 * @param {string} projectsDir
 * @param {string} slug
 * @param {string} filename
 * @returns {Promise<{ deleted: boolean, filename: string }>}
 */
export async function deleteScript(projectsDir, slug, filename) {
  const { safeSlug, projectDir } = resolveProjectDir(projectsDir, slug);
  const safeFile = sanitizeScriptFilename(filename);
  const scriptPath = assertInsideDir(path.join(projectDir, 'scripts'), path.join(projectDir, 'scripts', safeFile));
  if (!(await exists(scriptPath))) {
    throw httpError(404, `Script "${safeFile}" not found in project "${safeSlug}"`);
  }
  await unlink(scriptPath);
  await touchProjectMeta(projectDir);
  return { deleted: true, filename: safeFile };
}

/**
 * Saves a binary asset buffer into `assets/<category>/<filename>`.
 * @param {string} projectsDir
 * @param {string} slug
 * @param {'models' | 'textures' | 'audio' | 'prefabs'} category
 * @param {string} filename
 * @param {Buffer | Uint8Array} buffer
 * @returns {Promise<{ category: string, filename: string, bytes: number, path: string }>}
 */
export async function saveAsset(projectsDir, slug, category, filename, buffer) {
  const { safeSlug, projectDir } = resolveProjectDir(projectsDir, slug);
  if (!(await exists(path.join(projectDir, 'project.json')))) {
    throw httpError(404, `Project "${safeSlug}" not found`);
  }
  if (!ASSET_CATEGORY_SET.has(category)) {
    throw httpError(400, `Invalid asset category "${category}". Must be one of: ${ASSET_CATEGORIES.join(', ')}`);
  }
  const safeFile = sanitizeAssetFilename(filename);
  const buf = Buffer.isBuffer(buffer) ? buffer : (buffer instanceof Uint8Array ? Buffer.from(buffer) : null);
  if (!buf) {
    throw httpError(400, 'Asset data must be a Buffer or Uint8Array');
  }

  const categoryDir = assertInsideDir(path.join(projectDir, 'assets'), path.join(projectDir, 'assets', category));
  await mkdir(categoryDir, { recursive: true });
  const assetPath = assertInsideDir(categoryDir, path.join(categoryDir, safeFile));
  await writeFile(assetPath, buf);
  await touchProjectMeta(projectDir);
  return {
    category,
    filename: safeFile,
    bytes: buf.length,
    path: `assets/${category}/${safeFile}`,
  };
}

/**
 * Lists all saved assets grouped by category.
 * @param {string} projectsDir
 * @param {string} slug
 * @returns {Promise<{ models: string[], textures: string[], audio: string[], prefabs: string[] }>}
 */
export async function listAssets(projectsDir, slug) {
  const { safeSlug, projectDir } = resolveProjectDir(projectsDir, slug);
  if (!(await exists(path.join(projectDir, 'project.json')))) {
    throw httpError(404, `Project "${safeSlug}" not found`);
  }
  const result = { models: [], textures: [], audio: [], prefabs: [] };
  for (const cat of ASSET_CATEGORIES) {
    const dir = path.join(projectDir, 'assets', cat);
    if (!(await exists(dir))) continue;
    const entries = await readdir(dir, { withFileTypes: true });
    result[cat] = entries.filter((e) => e.isFile()).map((e) => e.name).sort();
  }
  return result;
}

/**
 * Reads the full request body up to MAX_BODY_BYTES.
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<string>}
 */
function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(httpError(413, 'Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', (err) => reject(err));
  });
}

/**
 * Parses a JSON request body.
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<any>}
 */
async function readJsonBody(req) {
  const raw = await readRequestBody(req);
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw httpError(400, 'Invalid JSON body');
  }
}

/**
 * Sends a JSON HTTP response.
 * @param {import('node:http').ServerResponse} res
 * @param {number} statusCode
 * @param {unknown} payload
 */
function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Cache-Control': 'no-cache',
    'Content-Type': 'application/json; charset=utf-8',
  });
  res.end(body);
}

/**
 * Decodes either a `data:...;base64,<data>` URI or raw base64 string into a Buffer.
 * @param {string} input
 * @returns {Buffer}
 */
function decodeBase64Payload(input) {
  if (typeof input !== 'string' || !input.trim()) {
    throw httpError(400, 'Asset payload requires a non-empty dataUri or base64 string');
  }
  let b64 = input.trim();
  if (b64.startsWith('data:')) {
    const commaIdx = b64.indexOf(',');
    if (commaIdx < 0) {
      throw httpError(400, 'Malformed dataUri');
    }
    const header = b64.slice(0, commaIdx);
    const body = b64.slice(commaIdx + 1);
    if (header.includes(';base64')) {
      b64 = body;
    } else {
      return Buffer.from(decodeURIComponent(body), 'utf8');
    }
  }
  return Buffer.from(b64, 'base64');
}

/**
 * Checks raw request URL path (before URL normalization) for path traversal attempts.
 * @param {string} rawUrl
 */
function guardRawUrlTraversal(rawUrl) {
  const pathOnly = rawUrl.split('?')[0];
  let decoded;
  try {
    decoded = decodeURIComponent(pathOnly);
  } catch {
    throw httpError(400, 'Malformed URL encoding');
  }
  if (
    pathOnly.includes('..') ||
    pathOnly.includes('\\') ||
    decoded.includes('..') ||
    decoded.includes('\\') ||
    decoded.includes('\0')
  ) {
    throw httpError(403, 'Path traversal is forbidden');
  }
}

/**
 * Handles REST API requests under `/api/projects`.
 *
 * Supported routes:
 * - `GET /api/projects`
 * - `POST /api/projects`
 * - `GET /api/projects/:slug`
 * - `DELETE /api/projects/:slug`
 * - `POST /api/projects/:slug/duplicate`
 * - `GET /api/projects/:slug/scenes/:name`
 * - `PUT /api/projects/:slug/scenes/:name`
 * - `GET /api/projects/:slug/scripts`
 * - `GET /api/projects/:slug/scripts/:file` (`?raw=1` serves `text/javascript; charset=utf-8`)
 * - `PUT /api/projects/:slug/scripts/:file`
 * - `DELETE /api/projects/:slug/scripts/:file`
 * - `GET /api/projects/:slug/assets`
 * - `POST /api/projects/:slug/assets/:category`
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {string} projectsDir
 * @returns {Promise<void>}
 */
export async function handleApiRequest(req, res, projectsDir) {
  try {
    const rawUrl = req.url || '/';
    guardRawUrlTraversal(rawUrl);

    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const rawPathPart = rawUrl.split('?')[0];
    const segments = rawPathPart
      .split('/')
      .filter(Boolean)
      .map((seg) => {
        const decoded = decodeURIComponent(seg);
        if (decoded.includes('/') || decoded.includes('\\') || decoded.includes('..')) {
          throw httpError(403, 'Path traversal is forbidden');
        }
        return decoded;
      });

    if (segments[0] !== 'api' || segments[1] !== 'projects') {
      sendJson(res, 404, { ok: false, error: 'Not found' });
      return;
    }

    const method = (req.method || 'GET').toUpperCase();
    const tail = segments.slice(2);

    // /api/projects
    if (tail.length === 0) {
      if (method === 'GET') {
        const projects = await listProjects(projectsDir);
        sendJson(res, 200, { ok: true, projects });
        return;
      }
      if (method === 'POST') {
        const body = await readJsonBody(req);
        const project = await createProject(projectsDir, {
          name: body.name,
          description: body.description,
          template: body.template,
        });
        sendJson(res, 201, { ok: true, project });
        return;
      }
      sendJson(res, 405, { ok: false, error: 'Method not allowed' });
      return;
    }

    const slug = tail[0];

    // /api/projects/:slug
    if (tail.length === 1) {
      if (method === 'GET') {
        const data = await getProject(projectsDir, slug);
        sendJson(res, 200, { ok: true, ...data });
        return;
      }
      if (method === 'DELETE') {
        const result = await deleteProject(projectsDir, slug);
        sendJson(res, 200, { ok: true, ...result });
        return;
      }
      sendJson(res, 405, { ok: false, error: 'Method not allowed' });
      return;
    }

    const resource = tail[1];

    // /api/projects/:slug/duplicate
    if (tail.length === 2 && resource === 'duplicate') {
      if (method !== 'POST') {
        sendJson(res, 405, { ok: false, error: 'Method not allowed' });
        return;
      }
      const body = await readJsonBody(req);
      const newName = body.name ?? body.newName;
      const project = await duplicateProject(projectsDir, slug, newName);
      sendJson(res, 201, { ok: true, project });
      return;
    }

    // /api/projects/:slug/scenes/:name
    if (tail.length === 3 && resource === 'scenes') {
      const sceneName = tail[2];
      if (method === 'GET') {
        const world = await readScene(projectsDir, slug, sceneName);
        sendJson(res, 200, { ok: true, scene: sanitizeSlug(sceneName), world });
        return;
      }
      if (method === 'PUT') {
        const body = await readJsonBody(req);
        const worldSpec = body && typeof body === 'object' && 'world' in body && body.format !== 'voidwright-world'
          ? body.world
          : body;
        const result = await writeScene(projectsDir, slug, sceneName, worldSpec);
        sendJson(res, 200, { ok: true, ...result });
        return;
      }
      sendJson(res, 405, { ok: false, error: 'Method not allowed' });
      return;
    }

    // /api/projects/:slug/scripts
    if (tail.length === 2 && resource === 'scripts') {
      if (method === 'GET') {
        const scripts = await listScripts(projectsDir, slug);
        sendJson(res, 200, { ok: true, scripts });
        return;
      }
      sendJson(res, 405, { ok: false, error: 'Method not allowed' });
      return;
    }

    // /api/projects/:slug/scripts/:file
    if (tail.length === 3 && resource === 'scripts') {
      const filename = tail[2];
      if (method === 'GET') {
        const code = await readScript(projectsDir, slug, filename);
        const rawParam = parsedUrl.searchParams.get('raw');
        if (rawParam === '1' || rawParam === 'true') {
          res.writeHead(200, {
            'Cache-Control': 'no-cache',
            'Content-Type': 'text/javascript; charset=utf-8',
          });
          res.end(code);
          return;
        }
        sendJson(res, 200, { ok: true, filename: sanitizeScriptFilename(filename), code });
        return;
      }
      if (method === 'PUT') {
        const ct = String(req.headers['content-type'] || '').toLowerCase();
        let code;
        if (ct.includes('application/json') || ct === '') {
          const raw = await readRequestBody(req);
          if (ct.includes('application/json')) {
            let parsed;
            try {
              parsed = JSON.parse(raw);
            } catch {
              throw httpError(400, 'Invalid JSON body');
            }
            code = parsed.code;
          } else {
            try {
              const parsed = JSON.parse(raw);
              code = parsed && typeof parsed === 'object' && typeof parsed.code === 'string' ? parsed.code : raw;
            } catch {
              code = raw;
            }
          }
        } else {
          code = await readRequestBody(req);
        }
        const result = await writeScript(projectsDir, slug, filename, code);
        sendJson(res, 200, { ok: true, ...result });
        return;
      }
      if (method === 'DELETE') {
        const result = await deleteScript(projectsDir, slug, filename);
        sendJson(res, 200, { ok: true, ...result });
        return;
      }
      sendJson(res, 405, { ok: false, error: 'Method not allowed' });
      return;
    }

    // /api/projects/:slug/assets
    if (tail.length === 2 && resource === 'assets') {
      if (method === 'GET') {
        const assets = await listAssets(projectsDir, slug);
        sendJson(res, 200, { ok: true, assets });
        return;
      }
      sendJson(res, 405, { ok: false, error: 'Method not allowed' });
      return;
    }

    // /api/projects/:slug/assets/:category
    if (tail.length === 3 && resource === 'assets') {
      if (method !== 'POST') {
        sendJson(res, 405, { ok: false, error: 'Method not allowed' });
        return;
      }
      const category = tail[2];
      const body = await readJsonBody(req);
      const buffer = decodeBase64Payload(body.dataUri ?? body.base64);
      const asset = await saveAsset(projectsDir, slug, /** @type {any} */ (category), body.filename, buffer);
      sendJson(res, 201, { ok: true, asset });
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Not found' });
  } catch (err) {
    const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
    const payload = {
      ok: false,
      error: err instanceof Error ? err.message : 'Internal server error',
    };
    if (Array.isArray(err?.errors)) payload.errors = err.errors;
    if (Array.isArray(err?.warnings)) payload.warnings = err.warnings;
    sendJson(res, status, payload);
  }
}
