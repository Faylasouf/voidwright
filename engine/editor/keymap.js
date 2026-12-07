/**
 * Unity/Unreal/Blender-style Keymap & Shortcut Registry for the Voidwright editor.
 * Pure ES module with zero DOM globals required.
 */

const MODIFIER_ALIASES = Object.freeze({
  ctrl: 'ctrl',
  control: 'ctrl',
  meta: 'ctrl',
  cmd: 'ctrl',
  command: 'ctrl',
  super: 'ctrl',
  mod: 'ctrl',
  alt: 'alt',
  option: 'alt',
  opt: 'alt',
  shift: 'shift',
});

const KEY_ALIASES = Object.freeze({
  ' ': 'space',
  spacebar: 'space',
  space: 'space',
  esc: 'escape',
  escape: 'escape',
  del: 'delete',
  delete: 'delete',
  return: 'enter',
  enter: 'enter',
  up: 'arrowup',
  arrowup: 'arrowup',
  down: 'arrowdown',
  arrowdown: 'arrowdown',
  left: 'arrowleft',
  arrowleft: 'arrowleft',
  right: 'arrowright',
  arrowright: 'arrowright',
  plus: '+',
  add: '+',
  minus: '-',
  subtract: '-',
});

const BARE_MODIFIER_KEYS = new Set([
  'control',
  'ctrl',
  'meta',
  'os',
  'super',
  'command',
  'cmd',
  'shift',
  'alt',
  'altgraph',
]);

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/**
 * Normalizes a single non-modifier key token to canonical lowercase form.
 * @param {string} rawKey
 * @returns {string}
 */
function normalizeKeyToken(rawKey) {
  if (typeof rawKey !== 'string') return '';
  if (rawKey === ' ') return 'space';
  const trimmed = rawKey.trim().toLowerCase();
  if (trimmed.length === 0) return '';
  if (Object.prototype.hasOwnProperty.call(KEY_ALIASES, trimmed)) {
    return KEY_ALIASES[trimmed];
  }
  return trimmed;
}

/**
 * Normalizes a shortcut chord string (e.g. 'Ctrl+Shift+Z', 'Meta+K') into a
 * canonical cross-platform form ('ctrl+shift+z', 'ctrl+k').
 * Modifier order is always `ctrl`, `alt`, `shift`, followed by the key.
 * @param {string} chord
 * @returns {string}
 */
export function normalizeChord(chord) {
  if (typeof chord !== 'string') return '';
  if (chord === ' ') return 'space';
  const trimmed = chord.trim();
  if (trimmed.length === 0) return '';

  // Split on '+' while preserving literal '+' key (e.g. 'Ctrl++' or '+')
  const rawParts = [];
  let token = '';
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === '+') {
      if (token.trim().length > 0) {
        rawParts.push(token.trim());
        token = '';
      } else if (i === trimmed.length - 1 || trimmed[i + 1] === '+') {
        rawParts.push('+');
      }
    } else {
      token += ch;
    }
  }
  if (token.trim().length > 0) {
    rawParts.push(token.trim());
  }

  let hasCtrl = false;
  let hasAlt = false;
  let hasShift = false;
  let mainKey = '';

  for (let i = 0; i < rawParts.length; i += 1) {
    const raw = rawParts[i];
    const lower = raw.toLowerCase();
    const mod = Object.prototype.hasOwnProperty.call(MODIFIER_ALIASES, lower)
      ? MODIFIER_ALIASES[lower]
      : null;

    if (mod && i < rawParts.length - 1) {
      if (mod === 'ctrl') hasCtrl = true;
      else if (mod === 'alt') hasAlt = true;
      else if (mod === 'shift') hasShift = true;
    } else if (mod && rawParts.length === 1) {
      // Bare modifier chord is not a valid shortcut
      return '';
    } else {
      mainKey = normalizeKeyToken(raw);
    }
  }

  if (!mainKey || BARE_MODIFIER_KEYS.has(mainKey)) return '';

  const parts = [];
  if (hasCtrl) parts.push('ctrl');
  if (hasAlt) parts.push('alt');
  if (hasShift) parts.push('shift');
  parts.push(mainKey);
  return parts.join('+');
}

/**
 * Converts a KeyboardEvent-like object into a canonical chord string.
 * Returns '' for bare modifier key presses or invalid events.
 * @param {{ key?: string, ctrlKey?: boolean, metaKey?: boolean, shiftKey?: boolean, altKey?: boolean } | null | undefined} evt
 * @returns {string}
 */
export function eventToChord(evt) {
  if (!evt || typeof evt !== 'object' || typeof evt.key !== 'string') return '';
  const mainKey = normalizeKeyToken(evt.key);
  if (!mainKey || BARE_MODIFIER_KEYS.has(mainKey)) return '';

  const parts = [];
  if (evt.ctrlKey || evt.metaKey) parts.push('ctrl');
  if (evt.altKey) parts.push('alt');
  if (evt.shiftKey) parts.push('shift');
  parts.push(mainKey);
  return parts.join('+');
}

/**
 * Returns true when an event target is an editable form control or contentEditable region.
 * Safe in plain Node environments without DOM globals.
 * @param {{ tagName?: string, nodeName?: string, isContentEditable?: boolean, contentEditable?: string } | null | undefined} target
 * @returns {boolean}
 */
export function isEditableTarget(target) {
  if (!target || typeof target !== 'object') return false;
  if (target.isContentEditable === true) return true;
  if (typeof target.contentEditable === 'string') {
    const ce = target.contentEditable.toLowerCase();
    if (ce === 'true' || ce === 'plaintext-only') return true;
  }
  const tag = typeof target.tagName === 'string'
    ? target.tagName
    : (typeof target.nodeName === 'string' ? target.nodeName : '');
  return EDITABLE_TAGS.has(tag.toUpperCase());
}

/**
 * Creates a Keymap & Shortcut Registry.
 */
export function createKeymap() {
  /** @type {Map<string, Array<{ chord: string, commandId: string, allowInInput: boolean }>>} */
  const bindingsByChord = new Map();

  return {
    /**
     * Binds a shortcut chord to a command ID.
     * @param {string} chord
     * @param {string} commandId
     * @param {{ allowInInput?: boolean }} [options]
     * @returns {string} Canonical normalized chord
     */
    bind(chord, commandId, { allowInInput = false } = {}) {
      const normalized = normalizeChord(chord);
      if (!normalized) {
        throw new TypeError(`Invalid shortcut chord: "${String(chord)}"`);
      }
      if (typeof commandId !== 'string' || commandId.trim().length === 0) {
        throw new TypeError('commandId must be a non-empty string');
      }
      const cleanId = commandId.trim();
      const entry = { chord: normalized, commandId: cleanId, allowInInput: Boolean(allowInInput) };

      const existing = bindingsByChord.get(normalized);
      if (!existing) {
        bindingsByChord.set(normalized, [entry]);
      } else {
        const idx = existing.findIndex((b) => b.commandId === cleanId);
        if (idx >= 0) {
          existing[idx] = entry;
        } else {
          existing.push(entry);
        }
      }
      return normalized;
    },

    /**
     * Removes bindings for a chord (or a specific commandId on that chord).
     * @param {string} chord
     * @param {string} [commandId]
     * @returns {boolean}
     */
    unbind(chord, commandId) {
      const normalized = normalizeChord(chord);
      if (!normalized) return false;
      const existing = bindingsByChord.get(normalized);
      if (!existing) return false;

      if (commandId === undefined) {
        return bindingsByChord.delete(normalized);
      }

      const next = existing.filter((b) => b.commandId !== commandId);
      if (next.length === existing.length) return false;
      if (next.length === 0) {
        bindingsByChord.delete(normalized);
      } else {
        bindingsByChord.set(normalized, next);
      }
      return true;
    },

    /**
     * Resolves a KeyboardEvent-like object to a bound commandId, or null if unmatched
     * or suppressed because the event target is an editable input.
     * @param {{ key?: string, ctrlKey?: boolean, metaKey?: boolean, shiftKey?: boolean, altKey?: boolean, target?: unknown }} evt
     * @returns {string | null}
     */
    resolve(evt) {
      const chord = eventToChord(evt);
      if (!chord) return null;
      const list = bindingsByChord.get(chord);
      if (!list || list.length === 0) return null;

      const active = list[list.length - 1];
      if (isEditableTarget(evt?.target) && !active.allowInInput) {
        return null;
      }
      return active.commandId;
    },

    /**
     * Returns all active bindings sorted deterministically by chord.
     * @returns {Array<{ chord: string, commandId: string, allowInInput: boolean }>}
     */
    getBindings() {
      const result = [];
      const chords = Array.from(bindingsByChord.keys()).sort();
      for (const chord of chords) {
        const list = bindingsByChord.get(chord);
        for (const entry of list) {
          result.push({
            chord: entry.chord,
            commandId: entry.commandId,
            allowInInput: entry.allowInInput,
          });
        }
      }
      return result;
    },

    /**
     * Detects chords that have more than one command bound to them.
     * @returns {Array<{ chord: string, commands: string[] }>}
     */
    detectConflicts() {
      const conflicts = [];
      const chords = Array.from(bindingsByChord.keys()).sort();
      for (const chord of chords) {
        const list = bindingsByChord.get(chord);
        if (list.length > 1) {
          conflicts.push({
            chord,
            commands: list.map((entry) => entry.commandId),
          });
        }
      }
      return conflicts;
    },
  };
}
