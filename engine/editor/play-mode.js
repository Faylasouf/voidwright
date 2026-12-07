/**
 * Unity/Unreal/Godot-style Play-in-Editor lifecycle controller.
 * Snapshots the authored `worldSpec` before entering Play mode and restores
 * a clean deep clone on Stop so runtime physics, scripts, or edits during
 * Play mode never corrupt the authored scene.
 *
 * Plain ES module, zero dependencies, pure Node-runnable.
 */

export const PLAY_STATES = Object.freeze({
  EDIT: 'edit',
  PLAYING: 'playing',
  PAUSED: 'paused',
});

function cloneValue(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

/**
 * Creates a Play-in-Editor lifecycle controller managing `'edit' | 'playing' | 'paused'`
 * transitions and immutable pre-play world snapshots.
 */
export function createPlayModeController() {
  /** @type {'edit' | 'playing' | 'paused'} */
  let state = PLAY_STATES.EDIT;
  /** @type {object | null} */
  let prePlaySnapshot = null;
  /** @type {Set<(event: { state: 'edit' | 'playing' | 'paused', prevState: 'edit' | 'playing' | 'paused' }) => void>} */
  const listeners = new Set();

  function notify(prevState) {
    const event = { state, prevState };
    for (const fn of listeners) {
      fn(event);
    }
  }

  return {
    /**
     * Deep-clones and stores the pre-play `worldSpec`, then enters `'playing'` state.
     * If already in play or paused mode, preserves the original pre-play snapshot.
     *
     * @param {object} worldSpec
     * @returns {{ state: 'edit' | 'playing' | 'paused', snapshotSaved: boolean }}
     */
    enterPlay(worldSpec) {
      if (!worldSpec || typeof worldSpec !== 'object' || Array.isArray(worldSpec)) {
        throw new TypeError('worldSpec must be a non-null object');
      }
      if (state !== PLAY_STATES.EDIT) {
        return { state, snapshotSaved: false };
      }

      const prevState = state;
      prePlaySnapshot = cloneValue(worldSpec);
      state = PLAY_STATES.PLAYING;
      notify(prevState);
      return { state, snapshotSaved: true };
    },

    /**
     * Pauses an active Play session (`'playing'` -> `'paused'`).
     * @returns {'edit' | 'playing' | 'paused'}
     */
    pause() {
      if (state !== PLAY_STATES.PLAYING) {
        return state;
      }
      const prevState = state;
      state = PLAY_STATES.PAUSED;
      notify(prevState);
      return state;
    },

    /**
     * Resumes a paused Play session (`'paused'` -> `'playing'`).
     * @returns {'edit' | 'playing' | 'paused'}
     */
    resume() {
      if (state !== PLAY_STATES.PAUSED) {
        return state;
      }
      const prevState = state;
      state = PLAY_STATES.PLAYING;
      notify(prevState);
      return state;
    },

    /**
     * Exits Play mode (`'playing' | 'paused'` -> `'edit'`) and returns a clean deep clone
     * of the exact pre-play `worldSpec`, or `null` if not currently in Play mode.
     *
     * @returns {object | null}
     */
    stopPlay() {
      if (state === PLAY_STATES.EDIT || prePlaySnapshot === null) {
        return null;
      }
      const prevState = state;
      const restored = cloneValue(prePlaySnapshot);
      prePlaySnapshot = null;
      state = PLAY_STATES.EDIT;
      notify(prevState);
      return restored;
    },

    /**
     * Returns the current lifecycle state (`'edit' | 'playing' | 'paused'`).
     * @returns {'edit' | 'playing' | 'paused'}
     */
    getState() {
      return state;
    },

    /**
     * Returns true when actively playing (`state === 'playing'`).
     * @returns {boolean}
     */
    isPlaying() {
      return state === PLAY_STATES.PLAYING;
    },

    /**
     * Returns true when paused in play mode (`state === 'paused'`).
     * @returns {boolean}
     */
    isPaused() {
      return state === PLAY_STATES.PAUSED;
    },

    /**
     * Subscribes to state transitions. Returns an unsubscribe function.
     * @param {(event: { state: 'edit' | 'playing' | 'paused', prevState: 'edit' | 'playing' | 'paused' }) => void} fn
     * @returns {() => void}
     */
    subscribe(fn) {
      if (typeof fn !== 'function') {
        throw new TypeError('PlayMode subscriber must be a function');
      }
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}
