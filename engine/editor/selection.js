/**
 * Multi-selection state manager for the Voidwright editor.
 * Pure ES module with zero DOM dependencies and zero non-deterministic randomness.
 */

/**
 * @typedef {{ selectedIds: string[], primary: string | null }} SelectionSnapshot
 * @typedef {(snapshot: SelectionSnapshot) => void} SelectionListener
 */

/**
 * Checks whether an entity ID is a valid non-empty string.
 * @param {unknown} id
 * @returns {id is string}
 */
function isValidId(id) {
  return typeof id === 'string' && id.length > 0;
}

/**
 * Creates a multi-selection state manager for editor entities.
 */
export function createSelectionState() {
  /** @type {Set<string>} */
  const selected = new Set();
  /** @type {string | null} */
  let primary = null;
  /** @type {string | null} */
  let anchor = null;
  /** @type {Set<SelectionListener>} */
  const listeners = new Set();

  function notify() {
    if (listeners.size === 0) return;
    const snapshot = {
      selectedIds: Array.from(selected),
      primary,
    };
    for (const fn of listeners) {
      fn(snapshot);
    }
  }

  /**
   * Checks whether two selection states are identical.
   * @param {string[]} prevIds
   * @param {string | null} prevPrimary
   */
  function hasChanged(prevIds, prevPrimary) {
    if (prevPrimary !== primary || prevIds.length !== selected.size) return true;
    let i = 0;
    for (const id of selected) {
      if (prevIds[i] !== id) return true;
      i += 1;
    }
    return false;
  }

  return {
    /**
     * Replaces the current selection with a single entity ID (or clears if nullish/empty).
     * @param {string | null | undefined} id
     */
    select(id) {
      const prevIds = Array.from(selected);
      const prevPrimary = primary;
      selected.clear();
      if (isValidId(id)) {
        selected.add(id);
        primary = id;
        anchor = id;
      } else {
        primary = null;
        anchor = null;
      }
      if (hasChanged(prevIds, prevPrimary)) notify();
    },

    /**
     * Toggles an entity ID in or out of the current selection.
     * @param {string} id
     */
    toggle(id) {
      if (!isValidId(id)) return;
      if (selected.has(id)) {
        selected.delete(id);
        if (primary === id) {
          const remaining = Array.from(selected);
          primary = remaining.length > 0 ? remaining[remaining.length - 1] : null;
        }
        if (anchor === id) {
          anchor = primary;
        }
      } else {
        selected.add(id);
        primary = id;
        anchor = id;
      }
      notify();
    },

    /**
     * Selects a contiguous range of entity IDs from the current anchor/primary to `toId`.
     * @param {string[]} orderedIds
     * @param {string} toId
     */
    selectRange(orderedIds, toId) {
      if (!Array.isArray(orderedIds) || !isValidId(toId)) return;
      const toIndex = orderedIds.indexOf(toId);
      if (toIndex === -1) return;

      const prevIds = Array.from(selected);
      const prevPrimary = primary;

      let startId = anchor !== null && orderedIds.includes(anchor) ? anchor : primary;
      let fromIndex = startId !== null ? orderedIds.indexOf(startId) : -1;
      if (fromIndex === -1) {
        fromIndex = toIndex;
        anchor = toId;
      }

      const lo = Math.min(fromIndex, toIndex);
      const hi = Math.max(fromIndex, toIndex);
      selected.clear();
      for (let i = lo; i <= hi; i += 1) {
        if (isValidId(orderedIds[i])) {
          selected.add(orderedIds[i]);
        }
      }
      primary = toId;

      if (hasChanged(prevIds, prevPrimary)) notify();
    },

    /**
     * Selects all valid entity IDs in `ids`.
     * @param {string[]} ids
     */
    selectAll(ids) {
      if (!Array.isArray(ids)) return;
      const prevIds = Array.from(selected);
      const prevPrimary = primary;

      selected.clear();
      for (let i = 0; i < ids.length; i += 1) {
        if (isValidId(ids[i])) {
          selected.add(ids[i]);
        }
      }
      if (selected.size === 0) {
        primary = null;
        anchor = null;
      } else if (!selected.has(primary)) {
        const first = selected.values().next().value;
        primary = first;
        anchor = first;
      }

      if (hasChanged(prevIds, prevPrimary)) notify();
    },

    /**
     * Clears the current selection.
     */
    clear() {
      if (selected.size === 0 && primary === null) return;
      selected.clear();
      primary = null;
      anchor = null;
      notify();
    },

    /**
     * Returns the primary selected entity ID, or `null` if nothing is selected.
     * @returns {string | null}
     */
    getPrimary() {
      return primary;
    },

    /**
     * Returns a copy of the currently selected entity IDs.
     * @returns {string[]}
     */
    getSelectedIds() {
      return Array.from(selected);
    },

    /**
     * Returns true if `id` is currently selected.
     * @param {string} id
     * @returns {boolean}
     */
    has(id) {
      return selected.has(id);
    },

    /**
     * Returns the number of selected entities.
     * @returns {number}
     */
    count() {
      return selected.size;
    },

    /**
     * Computes the arithmetic centroid `[x, y, z]` of the selected entities, or `null` if none match.
     * @param {Array<{ id: string, position?: number[] }>} entities
     * @returns {[number, number, number] | null}
     */
    computeCentroid(entities) {
      if (selected.size === 0 || !Array.isArray(entities) || entities.length === 0) {
        return null;
      }
      let sx = 0;
      let sy = 0;
      let sz = 0;
      let matched = 0;

      for (let i = 0; i < entities.length; i += 1) {
        const ent = entities[i];
        if (!ent || !selected.has(ent.id)) continue;
        const pos = ent.position;
        if (
          Array.isArray(pos) &&
          pos.length === 3 &&
          Number.isFinite(pos[0]) &&
          Number.isFinite(pos[1]) &&
          Number.isFinite(pos[2])
        ) {
          sx += pos[0];
          sy += pos[1];
          sz += pos[2];
          matched += 1;
        }
      }

      if (matched === 0) return null;
      return [sx / matched, sy / matched, sz / matched];
    },

    /**
     * Subscribes a listener invoked whenever the selection changes.
     * @param {SelectionListener} fn
     * @returns {() => void} Unsubscribe callback.
     */
    subscribe(fn) {
      if (typeof fn !== 'function') {
        throw new TypeError('Selection subscriber must be a function');
      }
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}
