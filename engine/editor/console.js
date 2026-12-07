/**
 * Enterprise editor console and structured ring-buffer log store.
 * Pure ES module with zero DOM dependencies and deterministic monotonic IDs.
 */

const VALID_LEVELS = new Set(['info', 'warn', 'error']);

/**
 * @typedef {'info' | 'warn' | 'error'} ConsoleLogLevel
 * @typedef {{ id: number, timestamp: number, level: ConsoleLogLevel, category: string, message: string, details: unknown }} ConsoleLogEntry
 */

/**
 * Safely converts arbitrary details into a lowercase searchable string.
 * @param {unknown} details
 * @returns {string}
 */
function stringifyDetails(details) {
  if (details === null || details === undefined) return '';
  if (typeof details === 'string') return details.toLowerCase();
  if (typeof details === 'number' || typeof details === 'boolean') return String(details).toLowerCase();
  try {
    return JSON.stringify(details).toLowerCase();
  } catch (_) {
    return String(details).toLowerCase();
  }
}

/**
 * Creates a bounded structured console log store with filtering and pub/sub.
 * @param {{ maxEntries?: number }} [options]
 */
export function createConsoleStore({ maxEntries = 250 } = {}) {
  const cap = Number.isInteger(maxEntries) && maxEntries > 0 ? maxEntries : 250;
  /** @type {ConsoleLogEntry[]} */
  const entries = [];
  /** @type {Set<(entries: ConsoleLogEntry[]) => void>} */
  const listeners = new Set();
  let nextId = 1;

  function notify() {
    const snapshot = entries.slice();
    for (const fn of listeners) {
      fn(snapshot);
    }
  }

  /**
   * Appends a structured log entry to the ring buffer.
   * @param {ConsoleLogLevel} level
   * @param {string} category
   * @param {string} message
   * @param {unknown} [details=null]
   * @returns {ConsoleLogEntry}
   */
  function log(level, category, message, details = null) {
    const normalizedLevel = typeof level === 'string' ? level.toLowerCase() : '';
    if (!VALID_LEVELS.has(normalizedLevel)) {
      throw new RangeError(`Invalid console log level "${String(level)}"; expected "info", "warn", or "error"`);
    }

    /** @type {ConsoleLogEntry} */
    const entry = Object.freeze({
      id: nextId,
      timestamp: Date.now(),
      level: /** @type {ConsoleLogLevel} */ (normalizedLevel),
      category: typeof category === 'string' && category.trim().length > 0 ? category.trim() : 'general',
      message: message === undefined || message === null ? '' : String(message),
      details: details === undefined ? null : details,
    });
    nextId += 1;

    entries.push(entry);
    if (entries.length > cap) {
      entries.splice(0, entries.length - cap);
    }

    notify();
    return entry;
  }

  /**
   * Queries entries filtered by level, category, and free-text search.
   * @param {{ level?: 'all' | ConsoleLogLevel, category?: string, search?: string }} [filter]
   * @returns {ConsoleLogEntry[]}
   */
  function query({ level = 'all', category = 'all', search = '' } = {}) {
    const levelFilter = typeof level === 'string' ? level.toLowerCase() : 'all';
    const catFilter = typeof category === 'string' ? category.trim().toLowerCase() : 'all';
    const needle = typeof search === 'string' ? search.trim().toLowerCase() : '';

    return entries.filter((entry) => {
      if (levelFilter !== 'all' && entry.level !== levelFilter) return false;
      if (catFilter !== 'all' && catFilter.length > 0 && entry.category.toLowerCase() !== catFilter) return false;
      if (needle.length > 0) {
        const hayMessage = entry.message.toLowerCase();
        const hayCategory = entry.category.toLowerCase();
        const hayDetails = stringifyDetails(entry.details);
        if (!hayMessage.includes(needle) && !hayCategory.includes(needle) && !hayDetails.includes(needle)) {
          return false;
        }
      }
      return true;
    });
  }

  /**
   * Returns aggregate counts for all entries currently retained in the store.
   * @returns {{ total: number, info: number, warn: number, error: number }}
   */
  function getCounts() {
    let info = 0;
    let warn = 0;
    let error = 0;
    for (let i = 0; i < entries.length; i += 1) {
      const lvl = entries[i].level;
      if (lvl === 'info') info += 1;
      else if (lvl === 'warn') warn += 1;
      else if (lvl === 'error') error += 1;
    }
    return { total: entries.length, info, warn, error };
  }

  /**
   * Clears all stored entries and notifies subscribers.
   */
  function clear() {
    entries.length = 0;
    notify();
  }

  /**
   * Subscribes to store mutations. Returns an unsubscribe function.
   * @param {(entries: ConsoleLogEntry[]) => void} fn
   * @returns {() => void}
   */
  function subscribe(fn) {
    if (typeof fn !== 'function') {
      throw new TypeError('subscribe listener must be a function');
    }
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }

  return {
    log,
    info(category, message, details = null) {
      return log('info', category, message, details);
    },
    warn(category, message, details = null) {
      return log('warn', category, message, details);
    },
    error(category, message, details = null) {
      return log('error', category, message, details);
    },
    query,
    getCounts,
    clear,
    subscribe,
  };
}
