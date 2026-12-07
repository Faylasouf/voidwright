/**
 * Multi-scene project format (`voidwright-project` v1.0) creation, validation, and serialization.
 */

export const PROJECT_FORMAT = 'voidwright-project';
export const PROJECT_VERSION = '1.0';

export const DEFAULT_PROJECT_LIMITS = Object.freeze({
  maxEntitiesPerScene: 4096,
  maxScenes: 64,
  maxLightsPerScene: 8,
  maxScriptsPerScene: 128,
});

const SCENE_ID_RE = /^[a-zA-Z0-9_-]+$/;
const SCRIPT_PATH_RE = /\.(?:m?js)$/i;

function isSafeScriptPath(p) {
  if (typeof p !== 'string' || p.length === 0 || p.trim() !== p) return false;
  if (p.startsWith('/') || p.includes('\\') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(p)) return false;
  const parts = p.split('/');
  if (parts.some((s) => s === '' || s === '.' || s === '..')) return false;
  return SCRIPT_PATH_RE.test(p);
}

export function createProject({ name = 'Untitled Project', author = 'Unknown', entryScene = 'main', scenes, limits } = {}) {
  const resolvedEntry = typeof entryScene === 'string' && entryScene.trim() ? entryScene.trim() : 'main';
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    name: typeof name === 'string' && name.trim() ? name.trim() : 'Untitled Project',
    author: typeof author === 'string' && author.trim() ? author.trim() : 'Unknown',
    entryScene: resolvedEntry,
    limits: { ...DEFAULT_PROJECT_LIMITS, ...(limits && typeof limits === 'object' ? limits : {}) },
    scenes: Array.isArray(scenes) ? scenes : [{ id: resolvedEntry, name: 'Main Scene', worldFile: `worlds/${resolvedEntry}.world.json`, scripts: [] }],
  };
}

export function validateProject(proj) {
  const errors = [];
  if (!proj || typeof proj !== 'object' || Array.isArray(proj)) {
    return { ok: false, errors: ['Project must be a JSON object'] };
  }
  if (proj.format !== PROJECT_FORMAT) errors.push(`format must be "${PROJECT_FORMAT}"`);
  if (proj.version !== PROJECT_VERSION) errors.push(`version must be "${PROJECT_VERSION}"`);
  if (typeof proj.name !== 'string' || proj.name.trim().length === 0) errors.push('name must be a non-empty string');

  const maxScenes = proj.limits && Number.isInteger(proj.limits.maxScenes) && proj.limits.maxScenes > 0
    ? proj.limits.maxScenes : DEFAULT_PROJECT_LIMITS.maxScenes;
  const maxScripts = proj.limits && Number.isInteger(proj.limits.maxScriptsPerScene) && proj.limits.maxScriptsPerScene > 0
    ? proj.limits.maxScriptsPerScene : DEFAULT_PROJECT_LIMITS.maxScriptsPerScene;

  if (!Array.isArray(proj.scenes) || proj.scenes.length === 0) {
    errors.push('scenes must be a non-empty array');
  } else {
    if (proj.scenes.length > maxScenes) errors.push(`scenes count exceeds limit (${maxScenes})`);
    const seen = new Set();
    for (let i = 0; i < proj.scenes.length; i += 1) {
      const s = proj.scenes[i];
      if (!s || typeof s !== 'object') { errors.push(`scenes[${i}] must be an object`); continue; }
      if (typeof s.id !== 'string' || !SCENE_ID_RE.test(s.id)) errors.push(`scenes[${i}].id is invalid`);
      else if (seen.has(s.id)) errors.push(`Duplicate scene id "${s.id}"`);
      else seen.add(s.id);

      if (s.scripts !== undefined) {
        if (!Array.isArray(s.scripts)) errors.push(`scenes[${i}].scripts must be an array`);
        else {
          if (s.scripts.length > maxScripts) errors.push(`scenes[${i}].scripts exceeds limit (${maxScripts})`);
          for (let k = 0; k < s.scripts.length; k += 1) {
            if (!isSafeScriptPath(s.scripts[k])) errors.push(`scenes[${i}].scripts[${k}] is not a safe relative ES module path`);
          }
        }
      }
    }
    if (!seen.has(proj.entryScene)) errors.push(`entryScene "${proj.entryScene}" does not exist in scenes`);
  }

  return { ok: errors.length === 0, errors };
}

export function serializeProject(proj) {
  const res = validateProject(proj);
  if (!res.ok) throw new Error(`Invalid project: ${res.errors.join('; ')}`);
  return JSON.stringify(proj, null, 2);
}
