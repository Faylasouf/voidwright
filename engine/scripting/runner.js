import { isApiVersionSupported, SCRIPT_API_VERSION } from './api.js';

/**
 * Deterministic JavaScript script lifecycle runner (M9.1).
 * Executes onStart, onUpdate, and onDestroy in deterministic registration order,
 * isolating errors per script so a failing script never crashes the engine loop.
 *
 * @param {{
 *   api: Readonly<object>,
 *   onScriptError?: (scriptId: string, phase: string, error: Error) => void,
 * }} options
 */
export function createScriptRunner({ api, onScriptError = null }) {
  /** @type {Array<{ id: string, hooks: object, active: boolean, started: boolean }>} */
  const entries = [];
  let startedAll = false;

  /**
   * Registers a script with lifecycle hooks `{ onStart?, onUpdate?, onDestroy? }`.
   * @param {string} id Unique script identifier.
   * @param {{ onStart?: (api: object) => void, onUpdate?: (api: object, dtSec: number) => void, onDestroy?: (api: object) => void }} hooks
   * @param {{ apiVersion?: string }} [options]
   */
  function register(id, hooks, { apiVersion = SCRIPT_API_VERSION } = {}) {
    if (!id || typeof id !== 'string') {
      throw new Error('Script id must be a non-empty string');
    }
    if (!isApiVersionSupported(apiVersion)) {
      throw new Error(`Unsupported script API version "${apiVersion}" (engine supports ${SCRIPT_API_VERSION})`);
    }
    if (!hooks || typeof hooks !== 'object') {
      throw new Error(`Script "${id}" must provide a hooks object`);
    }
    if (entries.some((e) => e.id === id)) {
      throw new Error(`Duplicate script id "${id}"`);
    }

    const entry = { id, hooks, active: true, started: false };
    entries.push(entry);

    if (startedAll) {
      runHook(entry, 'onStart', null);
      entry.started = true;
    }
  }

  function runHook(entry, phase, dtSec) {
    if (!entry.active) return;
    const fn = entry.hooks[phase];
    if (typeof fn !== 'function') return;
    try {
      if (phase === 'onUpdate') fn(api, dtSec);
      else fn(api);
    } catch (error) {
      entry.active = false;
      if (onScriptError) onScriptError(entry.id, phase, error);
    }
  }

  function start() {
    startedAll = true;
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      if (!entry.started) {
        entry.started = true;
        runHook(entry, 'onStart', null);
      }
    }
  }

  /** @param {number} dtSec */
  function update(dtSec) {
    if (!startedAll) start();
    for (let i = 0; i < entries.length; i += 1) {
      runHook(entries[i], 'onUpdate', dtSec);
    }
  }

  function destroy() {
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      runHook(entries[i], 'onDestroy', null);
    }
    entries.length = 0;
    startedAll = false;
  }

  function getActiveCount() {
    let n = 0;
    for (let i = 0; i < entries.length; i += 1) {
      if (entries[i].active) n += 1;
    }
    return n;
  }

  return {
    register,
    start,
    update,
    destroy,
    getActiveCount,
  };
}
