/**
 * Command Registry & Fuzzy Command Palette for the Voidwright editor.
 * Pure ES module with deterministic scoring and zero DOM dependencies.
 */

const BOUNDARY_CHARS = new Set([' ', '-', '_', '.', '/', ':']);

/**
 * Checks whether index `i` in `rawText` starts a word boundary (start of string,
 * immediately after a separator, or camelCase transition).
 * @param {string} rawText
 * @param {number} i
 * @returns {boolean}
 */
function isWordBoundary(rawText, i) {
  if (i === 0) return true;
  const prev = rawText[i - 1];
  if (BOUNDARY_CHARS.has(prev)) return true;
  const curr = rawText[i];
  const isCurrUpper = curr >= 'A' && curr <= 'Z';
  const isPrevLower = prev >= 'a' && prev <= 'z';
  return isCurrUpper && isPrevLower;
}

/**
 * Deterministic subsequence + word-boundary bonus fuzzy score.
 * Returns 0 when `query` is empty or is not a subsequence of `text`.
 * Higher positive scores indicate better matches.
 * @param {string} query
 * @param {string} text
 * @returns {number}
 */
export function fuzzyScore(query, text) {
  if (typeof query !== 'string' || typeof text !== 'string') return 0;
  const q = query.trim().toLowerCase();
  const raw = text.trim();
  if (q.length === 0 || raw.length === 0) return 0;

  const t = raw.toLowerCase();
  const qLen = q.length;
  const tLen = t.length;
  if (qLen > tLen) return 0;

  // Dynamic programming over (qi, ti) to find the highest-scoring subsequence alignment.
  // bestEnding[qi][ti] = best score matching q[0..qi] ending exactly at t[ti], or -1.
  const NEG_INF = -1e9;
  const boundary = new Uint8Array(tLen);
  for (let i = 0; i < tLen; i += 1) {
    boundary[i] = isWordBoundary(raw, i) ? 1 : 0;
  }

  let prevRow = new Float64Array(tLen);
  prevRow.fill(NEG_INF);

  let foundFirst = false;
  for (let ti = 0; ti < tLen; ti += 1) {
    if (t[ti] === q[0]) {
      let s = 10;
      if (ti === 0) s += 15;
      if (boundary[ti]) s += 20;
      prevRow[ti] = s;
      foundFirst = true;
    }
  }
  if (!foundFirst) return 0;

  for (let qi = 1; qi < qLen; qi += 1) {
    const currRow = new Float64Array(tLen);
    currRow.fill(NEG_INF);
    let bestPrev = NEG_INF;
    let matchedAny = false;

    for (let ti = 0; ti < tLen; ti += 1) {
      if (ti > 0 && prevRow[ti - 1] > bestPrev) {
        bestPrev = prevRow[ti - 1];
      }
      if (t[ti] !== q[qi]) continue;

      let candidate = NEG_INF;
      // Consecutive continuation from ti - 1
      if (ti > 0 && prevRow[ti - 1] > NEG_INF) {
        candidate = prevRow[ti - 1] + 10 + 18 + (boundary[ti] ? 12 : 0);
      }
      // Non-consecutive continuation from best prior position < ti
      if (bestPrev > NEG_INF) {
        const jumpScore = bestPrev + 10 + (boundary[ti] ? 20 : 0);
        if (jumpScore > candidate) candidate = jumpScore;
      }

      if (candidate > NEG_INF) {
        currRow[ti] = candidate;
        matchedAny = true;
      }
    }

    if (!matchedAny) return 0;
    prevRow = currRow;
  }

  let best = NEG_INF;
  for (let ti = 0; ti < tLen; ti += 1) {
    if (prevRow[ti] > best) best = prevRow[ti];
  }
  if (best <= NEG_INF) return 0;

  // Bonuses for exact, prefix, and contiguous substring matches
  if (t === q) best += 100;
  else if (t.startsWith(q)) best += 40;
  else if (t.includes(q)) best += 20;

  // Mild length-compactness tie-breaker so shorter exact targets rank higher
  const lengthPenalty = (tLen - qLen) * 0.25;
  return Math.max(1, Math.round((best - lengthPenalty) * 100) / 100);
}

/**
 * Creates a Command Registry with fuzzy command palette search.
 */
export function createCommandRegistry() {
  /** @type {Map<string, { id: string, label: string, category: string, shortcut: string, keywords: string[], run: (ctx?: unknown) => unknown }>} */
  const commands = new Map();

  function cloneDescriptor(cmd) {
    return {
      id: cmd.id,
      label: cmd.label,
      category: cmd.category,
      shortcut: cmd.shortcut,
      keywords: [...cmd.keywords],
      run: cmd.run,
    };
  }

  return {
    /**
     * Registers (or replaces) a command in the registry.
     * @param {{ id: string, label: string, category?: string, shortcut?: string, keywords?: string[], run: (ctx?: unknown) => unknown }} spec
     */
    register({ id, label, category = 'General', shortcut = '', keywords = [], run }) {
      if (typeof id !== 'string' || id.trim().length === 0) {
        throw new TypeError('Command id must be a non-empty string');
      }
      if (typeof label !== 'string' || label.trim().length === 0) {
        throw new TypeError('Command label must be a non-empty string');
      }
      if (typeof category !== 'string' || category.trim().length === 0) {
        throw new TypeError('Command category must be a non-empty string');
      }
      if (typeof run !== 'function') {
        throw new TypeError('Command run must be a function');
      }

      const cleanId = id.trim();
      const entry = {
        id: cleanId,
        label: label.trim(),
        category: category.trim(),
        shortcut: typeof shortcut === 'string' ? shortcut.trim() : '',
        keywords: Array.isArray(keywords)
          ? keywords.filter((k) => typeof k === 'string' && k.trim().length > 0).map((k) => k.trim())
          : [],
        run,
      };
      commands.set(cleanId, entry);
      return cloneDescriptor(entry);
    },

    /**
     * Unregisters a command by ID.
     * @param {string} id
     * @returns {boolean}
     */
    unregister(id) {
      return commands.delete(id);
    },

    /**
     * Lists all registered commands in deterministic order.
     * @returns {Array<{ id: string, label: string, category: string, shortcut: string, keywords: string[], run: (ctx?: unknown) => unknown }>}
     */
    list() {
      return Array.from(commands.values())
        .sort((a, b) => a.category.localeCompare(b.category) || a.label.localeCompare(b.label) || a.id.localeCompare(b.id))
        .map(cloneDescriptor);
    },

    /**
     * Executes a registered command by ID.
     * @param {string} id
     * @param {unknown} [ctx]
     * @returns {unknown}
     */
    execute(id, ctx) {
      const cmd = commands.get(id);
      if (!cmd) {
        throw new Error(`Unknown command: "${String(id)}"`);
      }
      return cmd.run(ctx);
    },

    /**
     * Searches commands using deterministic fuzzy scoring and returns top matches.
     * @param {string} query
     * @param {number} [limit=12]
     * @returns {Array<{ id: string, label: string, category: string, shortcut: string, keywords: string[], run: (ctx?: unknown) => unknown, score: number }>}
     */
    search(query = '', limit = 12) {
      const maxResults = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 12;
      if (maxResults === 0) return [];

      const q = typeof query === 'string' ? query.trim() : '';
      if (q.length === 0) {
        return this.list()
          .slice(0, maxResults)
          .map((cmd) => ({ ...cmd, score: 0 }));
      }

      const scored = [];
      for (const cmd of commands.values()) {
        const labelScore = fuzzyScore(q, cmd.label);
        const comboScore = fuzzyScore(q, `${cmd.category} ${cmd.label}`) * 0.9;
        const idScore = fuzzyScore(q, cmd.id) * 0.85;
        const categoryScore = fuzzyScore(q, cmd.category) * 0.7;
        let keywordScore = 0;
        for (let i = 0; i < cmd.keywords.length; i += 1) {
          const ks = fuzzyScore(q, cmd.keywords[i]) * 0.8;
          if (ks > keywordScore) keywordScore = ks;
        }

        const bestScore = Math.max(labelScore, comboScore, idScore, categoryScore, keywordScore);
        if (bestScore > 0) {
          scored.push({
            ...cloneDescriptor(cmd),
            score: Math.round(bestScore * 100) / 100,
          });
        }
      }

      scored.sort((a, b) => (
        b.score - a.score
        || a.label.localeCompare(b.label)
        || a.id.localeCompare(b.id)
      ));

      return scored.slice(0, maxResults);
    },
  };
}
