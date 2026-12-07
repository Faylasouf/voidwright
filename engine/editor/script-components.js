/**
 * Unity-style Entity Script Components & Script Studio engine module for Voidwright.
 * Provides built-in behavior templates, CSP-safe static syntax/security validation,
 * JS-file-only attachment, pure CRUD operations on `worldSpec` entity scripts, and
 * error-isolated compilation compatible with `engine/scripting/runner.js`.
 *
 * Plain ES module, zero dependencies, pure Node-runnable, deterministic.
 */

function cloneValue(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Built-in catalog of Unity-style entity script templates.
 * Each entry provides `{ id, name, description, defaultParams, code }`.
 *
 * @type {readonly Array<{
 *   id: string,
 *   name: string,
 *   description: string,
 *   defaultParams: Readonly<Record<string, unknown>>,
 *   code: string,
 * }>}
 */
export const SCRIPT_TEMPLATES = Object.freeze([
  Object.freeze({
    id: 'rotator',
    name: 'Rotator',
    description: 'Smoothly rotates the entity around the Y axis.',
    defaultParams: Object.freeze({ speed: 1.0 }),
    code: [
      'let angle = 0;',
      '',
      'function onStart(api, entity, params) {',
      '  angle = 0;',
      '}',
      '',
      'function onUpdate(api, entity, dt, params) {',
      '  const speed = Number.isFinite(params.speed) ? params.speed : 1.0;',
      '  angle += speed * dt;',
      '  const half = angle * 0.5;',
      '  api.entities.setRotation(entity.id, 0, Math.sin(half), 0, Math.cos(half));',
      '}',
    ].join('\n'),
  }),
  Object.freeze({
    id: 'floating-bob',
    name: 'Floating Bob',
    description: 'Gentle vertical hover bobbing motion around the starting height.',
    defaultParams: Object.freeze({ amplitude: 0.5, speed: 2.0 }),
    code: [
      'let origin = null;',
      'let elapsed = 0;',
      '',
      'function onStart(api, entity, params) {',
      '  origin = [entity.position[0], entity.position[1], entity.position[2]];',
      '  elapsed = 0;',
      '}',
      '',
      'function onUpdate(api, entity, dt, params) {',
      '  if (!origin) {',
      '    origin = [entity.position[0], entity.position[1], entity.position[2]];',
      '  }',
      '  const amplitude = Number.isFinite(params.amplitude) ? params.amplitude : 0.5;',
      '  const speed = Number.isFinite(params.speed) ? params.speed : 2.0;',
      '  elapsed += dt;',
      '  const offsetY = Math.sin(elapsed * speed) * amplitude;',
      '  api.entities.setPosition(entity.id, origin[0], origin[1] + offsetY, origin[2]);',
      '}',
    ].join('\n'),
  }),
  Object.freeze({
    id: 'patrol-loop',
    name: 'Patrol Loop',
    description: 'Moves back and forth along the X or Z axis around the starting point.',
    defaultParams: Object.freeze({ distance: 4.0, speed: 1.5, axis: 'x' }),
    code: [
      'let origin = null;',
      'let elapsed = 0;',
      '',
      'function onStart(api, entity, params) {',
      '  origin = [entity.position[0], entity.position[1], entity.position[2]];',
      '  elapsed = 0;',
      '}',
      '',
      'function onUpdate(api, entity, dt, params) {',
      '  if (!origin) {',
      '    origin = [entity.position[0], entity.position[1], entity.position[2]];',
      '  }',
      '  const distance = Number.isFinite(params.distance) ? params.distance : 4.0;',
      '  const speed = Number.isFinite(params.speed) ? params.speed : 1.5;',
      "  const axis = params.axis === 'z' || params.axis === 'Z' ? 'z' : 'x';",
      '  elapsed += dt;',
      '  const offset = Math.sin(elapsed * speed) * distance;',
      "  const x = axis === 'x' ? origin[0] + offset : origin[0];",
      "  const z = axis === 'z' ? origin[2] + offset : origin[2];",
      '  api.entities.setPosition(entity.id, x, origin[1], z);',
      '}',
    ].join('\n'),
  }),
  Object.freeze({
    id: 'player-wasd',
    name: 'Player WASD',
    description: 'WASD and Arrow key movement controller reading api.input.',
    defaultParams: Object.freeze({ moveSpeed: 5.0 }),
    code: [
      'function isPressed(input, keys) {',
      '  if (!input) return false;',
      '  for (let i = 0; i < keys.length; i += 1) {',
      '    const key = keys[i];',
      "    if (typeof input.isKeyDown === 'function' && input.isKeyDown(key)) return true;",
      "    if (typeof input.isDown === 'function' && input.isDown(key)) return true;",
      '    if (input.keys) {',
      "      if (typeof input.keys.has === 'function' && input.keys.has(key)) return true;",
      '      if (input.keys[key]) return true;',
      '    }',
      '  }',
      '  return false;',
      '}',
      '',
      'function onStart(api, entity, params) {',
      '  // Ready for WASD / Arrow movement input',
      '}',
      '',
      'function onUpdate(api, entity, dt, params) {',
      '  const moveSpeed = Number.isFinite(params.moveSpeed) ? params.moveSpeed : 5.0;',
      '  const input = api.input || {};',
      '  let dx = 0;',
      '  let dz = 0;',
      '',
      "  if (isPressed(input, ['KeyD', 'd', 'D', 'ArrowRight'])) dx += 1;",
      "  if (isPressed(input, ['KeyA', 'a', 'A', 'ArrowLeft'])) dx -= 1;",
      "  if (isPressed(input, ['KeyS', 's', 'S', 'ArrowDown'])) dz += 1;",
      "  if (isPressed(input, ['KeyW', 'w', 'W', 'ArrowUp'])) dz -= 1;",
      '',
      '  if (dx === 0 && dz === 0) {',
      '    if (Number.isFinite(input.moveX) && input.moveX !== 0) dx = input.moveX;',
      '    if (Number.isFinite(input.moveZ) && input.moveZ !== 0) dz = input.moveZ;',
      '  }',
      '  if (dx === 0 && dz === 0) {',
      '    if (Number.isFinite(input.panDeltaX) && input.panDeltaX !== 0) dx = input.panDeltaX;',
      '    if (Number.isFinite(input.panDeltaY) && input.panDeltaY !== 0) dz = input.panDeltaY;',
      '  }',
      '',
      '  const len = Math.hypot(dx, dz);',
      '  if (len > 1) {',
      '    dx /= len;',
      '    dz /= len;',
      '  }',
      '  if (dx === 0 && dz === 0) return;',
      '',
      '  const pos = entity.position;',
      '  api.entities.setPosition(',
      '    entity.id,',
      '    pos[0] + dx * moveSpeed * dt,',
      '    pos[1],',
      '    pos[2] + dz * moveSpeed * dt,',
      '  );',
      '}',
    ].join('\n'),
  }),
  Object.freeze({
    id: 'orbit-anchor',
    name: 'Orbit Anchor',
    description: 'Orbits around the entity starting position in the XZ plane.',
    defaultParams: Object.freeze({ radius: 3.0, speed: 1.0 }),
    code: [
      'let anchor = null;',
      'let angle = 0;',
      '',
      'function onStart(api, entity, params) {',
      '  anchor = [entity.position[0], entity.position[1], entity.position[2]];',
      '  angle = 0;',
      '}',
      '',
      'function onUpdate(api, entity, dt, params) {',
      '  if (!anchor) {',
      '    anchor = [entity.position[0], entity.position[1], entity.position[2]];',
      '  }',
      '  const radius = Number.isFinite(params.radius) ? params.radius : 3.0;',
      '  const speed = Number.isFinite(params.speed) ? params.speed : 1.0;',
      '  angle += speed * dt;',
      '  const x = anchor[0] + Math.cos(angle) * radius;',
      '  const z = anchor[2] + Math.sin(angle) * radius;',
      '  api.entities.setPosition(entity.id, x, anchor[1], z);',
      '}',
    ].join('\n'),
  }),
  Object.freeze({
    id: 'custom',
    name: 'Custom Script',
    description: 'Clean starter template with onStart and onUpdate lifecycle hooks.',
    defaultParams: Object.freeze({}),
    code: [
      'function onStart(api, entity, params) {',
      '  // Runs once when the scene enters Play mode.',
      '}',
      '',
      'function onUpdate(api, entity, dt, params) {',
      '  // Runs every frame with delta time (dt) in seconds.',
      '}',
    ].join('\n'),
  }),
  Object.freeze({
    id: 'shooter-turret',
    name: 'Shooter Turret',
    description: 'Periodically fires at the closest entity tagged "target" within range using api.sendMessage.',
    defaultParams: Object.freeze({ range: 15.0, fireInterval: 1.0, damage: 25, targetTag: 'target' }),
    code: [
      'let cooldown = 0;',
      '',
      'function onStart(api, entity, params) {',
      '  cooldown = 0;',
      '}',
      '',
      'function onUpdate(api, entity, dt, params) {',
      '  const range = Number.isFinite(params.range) ? params.range : 15.0;',
      '  const fireInterval = Number.isFinite(params.fireInterval) && params.fireInterval > 0 ? params.fireInterval : 1.0;',
      '  const damage = Number.isFinite(params.damage) ? params.damage : 25;',
      "  const targetTag = typeof params.targetTag === 'string' && params.targetTag.length > 0 ? params.targetTag : 'target';",
      '',
      '  cooldown += dt;',
      '  if (cooldown + 1e-9 < fireInterval) return;',
      '',
      "  const nearby = typeof api.getNearbyEntities === 'function'",
      '    ? api.getNearbyEntities(entity.id, range, { tag: targetTag })',
      '    : [];',
      '  if (nearby.length === 0) return;',
      '',
      '  const target = nearby[0];',
      '  cooldown = 0;',
      "  if (typeof api.sendMessage === 'function') {",
      "    api.sendMessage(target.id, 'onHit', { damage, from: entity.id });",
      '  }',
      '}',
    ].join('\n'),
  }),
  Object.freeze({
    id: 'destructible-target',
    name: 'Destructible Target',
    description: 'Listens for onHit messages to decrement HP, flash tint, and broadcast onDestroyed at 0 HP.',
    defaultParams: Object.freeze({ maxHp: 100, flashDuration: 0.15, flashColor: '#ff3333', baseColor: '#ffffff' }),
    code: [
      'let hp = 100;',
      'let destroyed = false;',
      'let flashTimer = 0;',
      'let unsubscribeHit = null;',
      '',
      'function applyTint(api, entityId, colorHex) {',
      '  if (!api || !api.entities) return;',
      "  if (typeof api.entities.setTint === 'function') {",
      '    api.entities.setTint(entityId, colorHex);',
      "  } else if (typeof api.entities.setColor === 'function') {",
      '    api.entities.setColor(entityId, colorHex);',
      '  }',
      '}',
      '',
      'function onStart(api, entity, params) {',
      '  hp = Number.isFinite(params.maxHp) ? params.maxHp : 100;',
      '  destroyed = false;',
      '  flashTimer = 0;',
      '  const flashDuration = Number.isFinite(params.flashDuration) ? params.flashDuration : 0.15;',
      "  const flashColor = typeof params.flashColor === 'string' ? params.flashColor : '#ff3333';",
      '',
      "  if (typeof api.onMessage === 'function') {",
      "    unsubscribeHit = api.onMessage('onHit', ({ damage = 0, from = null } = {}) => {",
      '      if (destroyed) return;',
      '      const amount = Number.isFinite(damage) ? damage : 0;',
      '      hp = Math.max(0, hp - amount);',
      '      flashTimer = flashDuration;',
      '      applyTint(api, entity.id, flashColor);',
      '      if (hp <= 0) {',
      '        destroyed = true;',
      "        if (typeof api.broadcast === 'function') {",
      "          api.broadcast('onDestroyed', { entityId: entity.id, by: from });",
      '        }',
      '      }',
      '    });',
      '  }',
      '}',
      '',
      'function onUpdate(api, entity, dt, params) {',
      '  if (flashTimer > 0) {',
      '    flashTimer -= dt;',
      '    if (flashTimer <= 0) {',
      '      flashTimer = 0;',
      "      const baseColor = typeof params.baseColor === 'string' ? params.baseColor : '#ffffff';",
      '      applyTint(api, entity.id, baseColor);',
      '    }',
      '  }',
      '}',
      '',
      'function onDestroy(api, entity, params) {',
      "  if (typeof unsubscribeHit === 'function') {",
      '    unsubscribeHit();',
      '    unsubscribeHit = null;',
      '  }',
      '}',
    ].join('\n'),
  }),
]);

const TEMPLATE_BY_ID = new Map(SCRIPT_TEMPLATES.map((tpl) => [tpl.id, tpl]));

/**
 * Forbidden patterns rejected by `validateScriptCode` to keep user scripts
 * isolated from browser navigation, network, storage, and dynamic code eval.
 * @type {readonly Array<{ pattern: RegExp, label: string }>}
 */
const FORBIDDEN_PATTERNS = Object.freeze([
  { pattern: /\bwindow\s*\.\s*location\b/, label: 'window.location' },
  { pattern: /\bwindow\s*(?:\.|\[)/, label: 'window' },
  { pattern: /\bdocument\s*(?:\.|\[)/, label: 'document' },
  { pattern: /\bglobalThis\s*(?:\.|\[)/, label: 'globalThis' },
  { pattern: /\bfetch\b/, label: 'fetch' },
  { pattern: /\beval\b/, label: 'eval' },
  { pattern: /\bnew\s+Function\b|\bFunction\s*\(/, label: 'Function constructor' },
  { pattern: /\b(?:XMLHttpRequest|WebSocket|EventSource|Worker|SharedWorker|ServiceWorker|importScripts)\b/, label: 'network/worker global' },
  { pattern: /\b(?:localStorage|sessionStorage|indexedDB)\b/, label: 'storage API' },
  { pattern: /\b(?:process|require)\b/, label: 'Node runtime global' },
  { pattern: /\bimport\s*\(/, label: 'dynamic import()' },
]);

const REGEX_PREV_KEYWORDS = new Set([
  'return', 'case', 'throw', 'delete', 'void', 'typeof', 'instanceof', 'in', 'of', 'new', 'else', 'do', 'yield', 'await',
]);

const EXPECT_EXPR_OPS = new Set([
  '=', '+=', '-=', '*=', '/=', '%=', '**=', '&&=', '||=', '??=',
  '==', '===', '!=', '!==', '<', '>', '<=', '>=',
  '&&', '||', '??', '+', '-', '*', '/', '%', '**', '=>',
]);

const DECL_KEYWORDS = new Set(['const', 'let', 'var']);
const NON_EMPTY_PAREN_KEYWORDS = new Set(['if', 'while', 'with', 'switch']);

function isIdentStart(ch) {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_' || ch === '$';
}

function isIdentPart(ch) {
  return isIdentStart(ch) || (ch >= '0' && ch <= '9');
}

function isDigit(ch) {
  return ch >= '0' && ch <= '9';
}

/**
 * Fast, CSP-safe static JS scanner that checks balanced `()`, `{}`, `[]`,
 * unclosed strings/templates/comments/regexes, and obvious syntax errors
 * without calling `eval` or `new Function`.
 *
 * @param {string} source
 * @returns {{ ok: boolean, scrubbed: string, error: string | null }}
 */
function staticScanJavaScript(source) {
  const len = source.length;
  /** @type {Array<{ open: string, close: string, isTemplateExpr?: boolean }>} */
  const stack = [];
  /** @type {Array<{ kind: string, value: string }>} */
  const tokens = [];
  const scrubbedChars = [];
  let inTemplate = false;
  let i = 0;

  function canStartRegex() {
    if (tokens.length === 0) return true;
    const prev = tokens[tokens.length - 1];
    if (prev.kind === 'ident') return REGEX_PREV_KEYWORDS.has(prev.value);
    if (prev.kind === 'number' || prev.kind === 'string') return false;
    if (prev.value === ')' || prev.value === ']' || prev.value === '++' || prev.value === '--') return false;
    return true;
  }

  while (i < len) {
    if (inTemplate) {
      const ch = source[i];
      if (ch === '\\') {
        if (i + 1 >= len) {
          return { ok: false, scrubbed: '', error: 'Syntax error: Unclosed template literal' };
        }
        i += 2;
        continue;
      }
      if (ch === '`') {
        inTemplate = false;
        scrubbedChars.push('""');
        tokens.push({ kind: 'string', value: '`' });
        i += 1;
        continue;
      }
      if (ch === '$' && source[i + 1] === '{') {
        stack.push({ open: '${', close: '}', isTemplateExpr: true });
        scrubbedChars.push(' ');
        tokens.push({ kind: 'punct', value: '${' });
        inTemplate = false;
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    const ch = source[i];
    const next = i + 1 < len ? source[i + 1] : '';

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v') {
      scrubbedChars.push(ch);
      i += 1;
      continue;
    }

    // Single-line comment
    if (ch === '/' && next === '/') {
      scrubbedChars.push(' ');
      i += 2;
      while (i < len && source[i] !== '\n' && source[i] !== '\r') {
        i += 1;
      }
      continue;
    }

    // Block comment
    if (ch === '/' && next === '*') {
      scrubbedChars.push(' ');
      i += 2;
      let closed = false;
      while (i < len - 1) {
        if (source[i] === '*' && source[i + 1] === '/') {
          i += 2;
          closed = true;
          break;
        }
        i += 1;
      }
      if (!closed) {
        return { ok: false, scrubbed: '', error: 'Syntax error: Unclosed block comment' };
      }
      continue;
    }

    // Single or double-quoted string literal
    if (ch === "'" || ch === '"') {
      const quote = ch;
      i += 1;
      let closed = false;
      while (i < len) {
        const c = source[i];
        if (c === '\\') {
          if (i + 1 >= len) break;
          i += 2;
          continue;
        }
        if (c === '\n' || c === '\r') {
          return { ok: false, scrubbed: '', error: 'Syntax error: Unclosed string literal' };
        }
        if (c === quote) {
          i += 1;
          closed = true;
          break;
        }
        i += 1;
      }
      if (!closed) {
        return { ok: false, scrubbed: '', error: 'Syntax error: Unclosed string literal' };
      }
      scrubbedChars.push('""');
      tokens.push({ kind: 'string', value: quote });
      continue;
    }

    // Template literal start
    if (ch === '`') {
      inTemplate = true;
      i += 1;
      continue;
    }

    // Regex literal
    if (ch === '/' && canStartRegex()) {
      i += 1;
      let inCharClass = false;
      let closed = false;
      while (i < len) {
        const c = source[i];
        if (c === '\\') {
          if (i + 1 >= len) break;
          i += 2;
          continue;
        }
        if (c === '\n' || c === '\r') break;
        if (c === '[') inCharClass = true;
        else if (c === ']') inCharClass = false;
        else if (c === '/' && !inCharClass) {
          i += 1;
          while (i < len && isIdentStart(source[i])) i += 1;
          closed = true;
          break;
        }
        i += 1;
      }
      if (!closed) {
        return { ok: false, scrubbed: '', error: 'Syntax error: Unclosed regular expression' };
      }
      scrubbedChars.push('/_/');
      tokens.push({ kind: 'string', value: '/' });
      continue;
    }

    // Delimiters
    if (ch === '(' || ch === '{' || ch === '[') {
      const close = ch === '(' ? ')' : (ch === '{' ? '}' : ']');
      stack.push({ open: ch, close });
      scrubbedChars.push(ch);
      tokens.push({ kind: 'punct', value: ch });
      i += 1;
      continue;
    }

    if (ch === ')' || ch === '}' || ch === ']') {
      if (stack.length === 0) {
        return { ok: false, scrubbed: '', error: `Syntax error: Unexpected closing "${ch}"` };
      }
      const top = stack.pop();
      if (top.close !== ch) {
        return {
          ok: false,
          scrubbed: '',
          error: `Syntax error: Mismatched delimiter "${ch}" (expected "${top.close}")`,
        };
      }
      scrubbedChars.push(ch);
      tokens.push({ kind: 'punct', value: ch });
      if (top.isTemplateExpr) {
        inTemplate = true;
      }
      i += 1;
      continue;
    }

    // Identifiers & keywords
    if (isIdentStart(ch)) {
      const start = i;
      i += 1;
      while (i < len && isIdentPart(source[i])) i += 1;
      const ident = source.slice(start, i);
      scrubbedChars.push(ident);
      tokens.push({ kind: 'ident', value: ident });
      continue;
    }

    // Numbers
    if (isDigit(ch)) {
      const start = i;
      i += 1;
      while (i < len && (isIdentPart(source[i]) || source[i] === '.')) i += 1;
      const num = source.slice(start, i);
      scrubbedChars.push(num);
      tokens.push({ kind: 'number', value: num });
      continue;
    }

    // Multi-character operators
    const three = source.slice(i, i + 3);
    if (three === '===' || three === '!==' || three === '...' || three === '**=' || three === '&&=' || three === '||=' || three === '??=') {
      scrubbedChars.push(three);
      tokens.push({ kind: 'op', value: three });
      i += 3;
      continue;
    }

    const two = source.slice(i, i + 2);
    if (
      two === '==' || two === '!=' || two === '<=' || two === '>='
      || two === '&&' || two === '||' || two === '??' || two === '=>'
      || two === '++' || two === '--' || two === '**'
      || two === '+=' || two === '-=' || two === '*=' || two === '/=' || two === '%='
    ) {
      scrubbedChars.push(two);
      tokens.push({ kind: 'op', value: two });
      i += 2;
      continue;
    }

    // Single-character punctuation / operators
    scrubbedChars.push(ch);
    tokens.push({ kind: 'op', value: ch });
    i += 1;
  }

  if (inTemplate) {
    return { ok: false, scrubbed: '', error: 'Syntax error: Unclosed template literal' };
  }
  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1];
    return { ok: false, scrubbed: '', error: `Syntax error: Unclosed "${unclosed.open}"` };
  }

  // Lightweight structural checks on the token stream to catch broken expressions (e.g. `const x = ;`, `if ()`)
  for (let t = 0; t < tokens.length - 1; t += 1) {
    const cur = tokens[t];
    const nxt = tokens[t + 1];

    if (EXPECT_EXPR_OPS.has(cur.value) && (nxt.value === ';' || nxt.value === ')' || nxt.value === ']' || nxt.value === ',' || nxt.value === '}')) {
      return { ok: false, scrubbed: '', error: `Syntax error: Unexpected token "${nxt.value}" after "${cur.value}"` };
    }

    if (cur.kind === 'ident' && DECL_KEYWORDS.has(cur.value)) {
      const validNext = nxt.kind === 'ident' || nxt.value === '{' || nxt.value === '[';
      if (!validNext) {
        return { ok: false, scrubbed: '', error: `Syntax error: Unexpected token "${nxt.value}" after "${cur.value}"` };
      }
    }

    if (
      cur.kind === 'ident'
      && NON_EMPTY_PAREN_KEYWORDS.has(cur.value)
      && nxt.value === '('
      && t + 2 < tokens.length
      && tokens[t + 2].value === ')'
    ) {
      return { ok: false, scrubbed: '', error: `Syntax error: Empty condition in "${cur.value} ()"` };
    }
  }

  if (tokens.length > 0) {
    const last = tokens[tokens.length - 1];
    if (EXPECT_EXPR_OPS.has(last.value)) {
      return { ok: false, scrubbed: '', error: `Syntax error: Unexpected end of input after "${last.value}"` };
    }
  }

  return { ok: true, scrubbed: scrubbedChars.join(''), error: null };
}

/**
 * Safely validates script source code without executing it and without calling
 * `eval` or `new Function` (100% CSP-safe under `default-src 'self'`).
 * Checks balanced `()`, `{}`, `[]`, unclosed strings/comments, structural
 * syntax errors, and forbidden globals (`window.location`, `fetch`, `eval`, etc.).
 *
 * @param {string} code
 * @returns {{ ok: boolean, error: string | null }}
 */
export function validateScriptCode(code) {
  if (typeof code !== 'string') {
    return { ok: false, error: 'Script code must be a string' };
  }
  if (code.trim().length === 0) {
    return { ok: false, error: 'Script code must not be empty' };
  }

  const scan = staticScanJavaScript(code);
  if (!scan.ok) {
    return { ok: false, error: scan.error };
  }

  for (let i = 0; i < FORBIDDEN_PATTERNS.length; i += 1) {
    const rule = FORBIDDEN_PATTERNS[i];
    if (rule.pattern.test(scan.scrubbed)) {
      return { ok: false, error: `Forbidden identifier or API in script: "${rule.label}"` };
    }
  }

  return { ok: true, error: null };
}

/**
 * Generates a deterministic unique script ID across all entities in `worldSpec`.
 * @param {object} worldSpec
 * @param {string} templateId
 * @returns {string}
 */
function allocateScriptId(worldSpec, templateId) {
  const used = new Set();
  if (Array.isArray(worldSpec.entities)) {
    for (let i = 0; i < worldSpec.entities.length; i += 1) {
      const ent = worldSpec.entities[i];
      if (!ent || !Array.isArray(ent.scripts)) continue;
      for (let j = 0; j < ent.scripts.length; j += 1) {
        if (ent.scripts[j] && typeof ent.scripts[j].id === 'string') {
          used.add(ent.scripts[j].id);
        }
      }
    }
  }

  const safeTemplate = String(templateId || 'custom').replace(/[^a-zA-Z0-9_-]/g, '_');
  let index = 1;
  while (used.has(`script_${safeTemplate}_${index}`)) {
    index += 1;
  }
  return `script_${safeTemplate}_${index}`;
}

/**
 * Pure function attaching a script component entry onto `entity.scripts`.
 *
 * @param {object} worldSpec
 * @param {string} entityId
 * @param {{
 *   templateId?: string,
 *   name?: string,
 *   code?: string,
 *   params?: Record<string, unknown>,
 *   enabled?: boolean,
 * }} [options]
 * @returns {{ ok: boolean, worldSpec: object, script: object | null, error: string | null }}
 */
export function attachScriptToEntity(
  worldSpec,
  entityId,
  { templateId = 'custom', name, code, params, enabled = true } = {},
) {
  if (!isPlainObject(worldSpec) || !Array.isArray(worldSpec.entities)) {
    return { ok: false, worldSpec, script: null, error: 'worldSpec must be an object with an entities array' };
  }

  const template = TEMPLATE_BY_ID.get(templateId);
  if (!template) {
    return { ok: false, worldSpec, script: null, error: `Unknown script template "${String(templateId)}"` };
  }

  const finalCode = code !== undefined ? code : template.code;
  const validation = validateScriptCode(finalCode);
  if (!validation.ok) {
    return { ok: false, worldSpec, script: null, error: validation.error };
  }

  const nextWorld = cloneValue(worldSpec);
  const entity = nextWorld.entities.find((e) => e && e.id === entityId);
  if (!entity) {
    return { ok: false, worldSpec, script: null, error: `Entity "${String(entityId)}" not found` };
  }

  if (params !== undefined && !isPlainObject(params)) {
    return { ok: false, worldSpec, script: null, error: 'Script params must be a plain object' };
  }

  const finalName = typeof name === 'string' && name.trim().length > 0 ? name.trim() : template.name;
  const finalParams = {
    ...cloneValue(template.defaultParams),
    ...(params ? cloneValue(params) : {}),
  };

  if (!Array.isArray(entity.scripts)) {
    entity.scripts = [];
  }

  const script = {
    id: allocateScriptId(nextWorld, template.id),
    templateId: template.id,
    name: finalName,
    code: finalCode,
    params: finalParams,
    enabled: Boolean(enabled),
  };

  entity.scripts.push(script);
  return { ok: true, worldSpec: nextWorld, script: cloneValue(script), error: null };
}

/**
 * Pure function attaching a real `.js` script file reference onto `entity.scripts`.
 * Strictly enforces the `.js` file extension (rejects `.png`, `.txt`, `.glb`, etc.).
 *
 * @param {object} worldSpec
 * @param {string} entityId
 * @param {{
 *   filePath: string,
 *   name?: string,
 *   params?: Record<string, unknown>,
 *   code?: string,
 *   enabled?: boolean,
 * }} options
 * @returns {{ ok: boolean, worldSpec: object, script: object | null, error: string | null }}
 */
export function attachJsFileToEntity(
  worldSpec,
  entityId,
  { filePath, name, params, code, enabled = true } = {},
) {
  if (!isPlainObject(worldSpec) || !Array.isArray(worldSpec.entities)) {
    return { ok: false, worldSpec, script: null, error: 'worldSpec must be an object with an entities array' };
  }

  if (typeof filePath !== 'string' || filePath.trim().length === 0) {
    return { ok: false, worldSpec, script: null, error: 'Script filePath must be a non-empty .js file path' };
  }

  const trimmedPath = filePath.trim();
  const segments = trimmedPath.split(/[\\/]/);
  const basename = segments[segments.length - 1] || '';

  if (!/\.js$/i.test(basename) || basename.length <= 3) {
    return {
      ok: false,
      worldSpec,
      script: null,
      error: `Only .js script files can be attached (received "${trimmedPath}")`,
    };
  }

  if (params !== undefined && !isPlainObject(params)) {
    return { ok: false, worldSpec, script: null, error: 'Script params must be a plain object' };
  }

  let finalCode = '';
  if (code !== undefined) {
    const validation = validateScriptCode(code);
    if (!validation.ok) {
      return { ok: false, worldSpec, script: null, error: validation.error };
    }
    finalCode = code;
  }

  const nextWorld = cloneValue(worldSpec);
  const entity = nextWorld.entities.find((e) => e && e.id === entityId);
  if (!entity) {
    return { ok: false, worldSpec, script: null, error: `Entity "${String(entityId)}" not found` };
  }

  const finalName = typeof name === 'string' && name.trim().length > 0 ? name.trim() : basename;
  const finalParams = params ? cloneValue(params) : {};

  if (!Array.isArray(entity.scripts)) {
    entity.scripts = [];
  }

  const script = {
    id: allocateScriptId(nextWorld, 'file'),
    templateId: 'js-file',
    filePath: trimmedPath,
    name: finalName,
    code: finalCode,
    params: finalParams,
    enabled: Boolean(enabled),
  };

  entity.scripts.push(script);
  return { ok: true, worldSpec: nextWorld, script: cloneValue(script), error: null };
}

/**
 * Pure function updating `name`, `code`, `params`, or `enabled` on an attached entity script.
 *
 * @param {object} worldSpec
 * @param {string} entityId
 * @param {string} scriptId
 * @param {{ name?: string, code?: string, params?: Record<string, unknown>, enabled?: boolean }} patch
 * @returns {{ ok: boolean, worldSpec: object, script: object | null, error: string | null }}
 */
export function updateEntityScript(worldSpec, entityId, scriptId, patch) {
  if (!isPlainObject(worldSpec) || !Array.isArray(worldSpec.entities)) {
    return { ok: false, worldSpec, script: null, error: 'worldSpec must be an object with an entities array' };
  }
  if (!isPlainObject(patch)) {
    return { ok: false, worldSpec, script: null, error: 'patch must be a plain object' };
  }

  if (patch.code !== undefined) {
    const validation = validateScriptCode(patch.code);
    if (!validation.ok) {
      return { ok: false, worldSpec, script: null, error: validation.error };
    }
  }
  if (patch.name !== undefined && (typeof patch.name !== 'string' || patch.name.trim().length === 0)) {
    return { ok: false, worldSpec, script: null, error: 'Script name must be a non-empty string' };
  }
  if (patch.params !== undefined && !isPlainObject(patch.params)) {
    return { ok: false, worldSpec, script: null, error: 'Script params must be a plain object' };
  }

  const nextWorld = cloneValue(worldSpec);
  const entity = nextWorld.entities.find((e) => e && e.id === entityId);
  if (!entity) {
    return { ok: false, worldSpec, script: null, error: `Entity "${String(entityId)}" not found` };
  }
  if (!Array.isArray(entity.scripts)) {
    return { ok: false, worldSpec, script: null, error: `Script "${String(scriptId)}" not found on entity "${String(entityId)}"` };
  }

  const script = entity.scripts.find((s) => s && s.id === scriptId);
  if (!script) {
    return { ok: false, worldSpec, script: null, error: `Script "${String(scriptId)}" not found on entity "${String(entityId)}"` };
  }

  if (patch.name !== undefined) script.name = patch.name.trim();
  if (patch.code !== undefined) script.code = patch.code;
  if (patch.params !== undefined) {
    script.params = {
      ...(isPlainObject(script.params) ? script.params : {}),
      ...cloneValue(patch.params),
    };
  }
  if (patch.enabled !== undefined) script.enabled = Boolean(patch.enabled);

  return { ok: true, worldSpec: nextWorld, script: cloneValue(script), error: null };
}

/**
 * Pure function removing an attached script from an entity.
 *
 * @param {object} worldSpec
 * @param {string} entityId
 * @param {string} scriptId
 * @returns {{ ok: boolean, worldSpec: object, removed: object | null, error: string | null }}
 */
export function removeEntityScript(worldSpec, entityId, scriptId) {
  if (!isPlainObject(worldSpec) || !Array.isArray(worldSpec.entities)) {
    return { ok: false, worldSpec, removed: null, error: 'worldSpec must be an object with an entities array' };
  }

  const nextWorld = cloneValue(worldSpec);
  const entity = nextWorld.entities.find((e) => e && e.id === entityId);
  if (!entity) {
    return { ok: false, worldSpec, removed: null, error: `Entity "${String(entityId)}" not found` };
  }
  if (!Array.isArray(entity.scripts)) {
    return { ok: false, worldSpec, removed: null, error: `Script "${String(scriptId)}" not found on entity "${String(entityId)}"` };
  }

  const idx = entity.scripts.findIndex((s) => s && s.id === scriptId);
  if (idx < 0) {
    return { ok: false, worldSpec, removed: null, error: `Script "${String(scriptId)}" not found on entity "${String(entityId)}"` };
  }

  const [removed] = entity.scripts.splice(idx, 1);
  return { ok: true, worldSpec: nextWorld, removed: cloneValue(removed), error: null };
}

/**
 * Returns a flat deterministic list of all attached entity scripts across the scene.
 *
 * @param {object} worldSpec
 * @returns {Array<{
 *   entityId: string,
 *   entityName: string,
 *   id: string,
 *   templateId: string,
 *   filePath?: string,
 *   name: string,
 *   code: string,
 *   params: Record<string, unknown>,
 *   enabled: boolean,
 * }>}
 */
export function listSceneScripts(worldSpec) {
  if (!isPlainObject(worldSpec) || !Array.isArray(worldSpec.entities)) {
    return [];
  }

  const list = [];
  for (let i = 0; i < worldSpec.entities.length; i += 1) {
    const entity = worldSpec.entities[i];
    if (!entity || !Array.isArray(entity.scripts)) continue;
    const entityId = typeof entity.id === 'string' ? entity.id : '';
    const entityName = typeof entity.name === 'string' && entity.name.length > 0 ? entity.name : entityId;

    for (let j = 0; j < entity.scripts.length; j += 1) {
      const script = entity.scripts[j];
      if (!isPlainObject(script)) continue;
      const entry = {
        entityId,
        entityName,
        id: typeof script.id === 'string' ? script.id : '',
        templateId: typeof script.templateId === 'string' ? script.templateId : 'custom',
        name: typeof script.name === 'string' && script.name.length > 0 ? script.name : (script.id || 'Script'),
        code: typeof script.code === 'string' ? script.code : '',
        params: isPlainObject(script.params) ? cloneValue(script.params) : {},
        enabled: script.enabled !== false,
      };
      if (typeof script.filePath === 'string' && script.filePath.length > 0) {
        entry.filePath = script.filePath;
      }
      list.push(entry);
    }
  }
  return list;
}

/**
 * Compiles all enabled `entity.scripts` into safe executable `{ id, entityId, onStart, onUpdate }`
 * handlers compatible with `engine/scripting/runner.js`.
 * Runtime and compile errors are caught and isolated per script so a buggy script never crashes the editor.
 *
 * @param {object} worldSpec
 * @param {{
 *   onError?: (info: { id: string, scriptId: string, entityId: string, phase: 'compile' | 'onStart' | 'onUpdate' | 'onDestroy', error: Error }) => void,
 *   worldContext?: object,
 * }} [options]
 * @returns {Array<{
 *   id: string,
 *   scriptId: string,
 *   entityId: string,
 *   name: string,
 *   onStart: (api: object) => void,
 *   onUpdate: (api: object, dt: number) => void,
 *   onDestroy: (api: object) => void,
 *   isFaulted: () => boolean,
 *   getError: () => Error | null,
 * }>}
 */
export function compileEntityScripts(worldSpec, options = {}) {
  if (!isPlainObject(worldSpec) || !Array.isArray(worldSpec.entities)) {
    return [];
  }

  const onError = typeof options.onError === 'function' ? options.onError : null;
  const worldContext = options.worldContext || null;
  const compiled = [];

  for (let i = 0; i < worldSpec.entities.length; i += 1) {
    const entity = worldSpec.entities[i];
    if (!entity || typeof entity.id !== 'string' || !Array.isArray(entity.scripts)) continue;
    const entityId = entity.id;
    const entityName = typeof entity.name === 'string' && entity.name.length > 0 ? entity.name : entityId;

    for (let j = 0; j < entity.scripts.length; j += 1) {
      const script = entity.scripts[j];
      if (!isPlainObject(script) || script.enabled === false) continue;

      const scriptId = typeof script.id === 'string' && script.id.length > 0 ? script.id : `script_${j + 1}`;
      const handlerId = `${entityId}:${scriptId}`;
      const scriptName = typeof script.name === 'string' && script.name.length > 0 ? script.name : scriptId;

      const validation = validateScriptCode(script.code);
      if (!validation.ok) {
        if (onError) {
          onError({
            id: handlerId,
            scriptId,
            entityId,
            phase: 'compile',
            error: new Error(validation.error || 'Invalid script code'),
          });
        }
        continue;
      }

      let hooks = null;
      try {
        // Shadow browser/network globals as defense-in-depth alongside static validation.
        // eslint-disable-next-line no-new-func
        const factory = new Function(
          'window',
          'document',
          'globalThis',
          'fetch',
          'XMLHttpRequest',
          'WebSocket',
          'localStorage',
          'sessionStorage',
          [
            "'use strict';",
            script.code,
            'return {',
            "  onStart: typeof onStart === 'function' ? onStart : null,",
            "  onUpdate: typeof onUpdate === 'function' ? onUpdate : null,",
            "  onDestroy: typeof onDestroy === 'function' ? onDestroy : null,",
            '};',
          ].join('\n'),
        );
        hooks = factory(
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
        );
      } catch (err) {
        if (onError) {
          onError({
            id: handlerId,
            scriptId,
            entityId,
            phase: 'compile',
            error: err instanceof Error ? err : new Error(String(err)),
          });
        }
        continue;
      }

      const params = Object.freeze(isPlainObject(script.params) ? cloneValue(script.params) : {});
      let faulted = false;
      let lastError = null;
      /** @type {Array<() => void>} */
      const unsubscribers = [];

      function resolveApi(api) {
        const ctx = worldContext || (api && api.world) || null;
        const rawOnMessage = ctx && typeof ctx.onMessage === 'function'
          ? ctx.onMessage
          : (api && typeof api.onMessage === 'function' ? api.onMessage : null);

        if (!ctx && !rawOnMessage) return api;

        const scopedOnMessage = rawOnMessage
          ? function onMessage(arg1, arg2, arg3) {
            const unsub = typeof arg2 === 'function'
              ? rawOnMessage(entityId, arg1, arg2)
              : rawOnMessage(arg1, arg2, arg3);
            if (typeof unsub === 'function') {
              unsubscribers.push(unsub);
            }
            return unsub;
          }
          : undefined;

        return Object.freeze({
          ...api,
          ...(ctx ? {
            sendMessage: ctx.sendMessage,
            broadcast: ctx.broadcast,
            findEntityByName: ctx.findEntityByName,
            findEntitiesByTag: ctx.findEntitiesByTag,
            getDistance: ctx.getDistance,
            getNearbyEntities: ctx.getNearbyEntities,
          } : {}),
          ...(scopedOnMessage ? { onMessage: scopedOnMessage } : {}),
        });
      }

      function resolveEntity(api) {
        const live = api && api.entities && typeof api.entities.get === 'function'
          ? api.entities.get(entityId)
          : null;
        if (live) {
          return Object.freeze({
            id: entityId,
            name: entityName,
            position: live.position,
            rotation: live.rotation,
            scale: live.scale,
          });
        }
        return Object.freeze({
          id: entityId,
          name: entityName,
          position: Object.freeze([0, 0, 0]),
          rotation: Object.freeze([0, 0, 0, 1]),
          scale: Object.freeze([1, 1, 1]),
        });
      }

      function handleFailure(phase, err) {
        faulted = true;
        lastError = err instanceof Error ? err : new Error(String(err));
        if (onError) {
          onError({ id: handlerId, scriptId, entityId, phase, error: lastError });
        }
      }

      compiled.push({
        id: handlerId,
        scriptId,
        entityId,
        name: scriptName,
        onStart(api) {
          if (faulted || !hooks || !hooks.onStart) return;
          try {
            const scopedApi = resolveApi(api);
            hooks.onStart(scopedApi, resolveEntity(scopedApi), params);
          } catch (err) {
            handleFailure('onStart', err);
          }
        },
        onUpdate(api, dt) {
          if (faulted || !hooks || !hooks.onUpdate) return;
          try {
            const scopedApi = resolveApi(api);
            hooks.onUpdate(scopedApi, resolveEntity(scopedApi), dt, params);
          } catch (err) {
            handleFailure('onUpdate', err);
          }
        },
        onDestroy(api) {
          try {
            if (!faulted && hooks && hooks.onDestroy) {
              const scopedApi = resolveApi(api);
              hooks.onDestroy(scopedApi, resolveEntity(scopedApi), params);
            }
          } catch (err) {
            handleFailure('onDestroy', err);
          } finally {
            while (unsubscribers.length > 0) {
              const unsub = unsubscribers.pop();
              try {
                unsub();
              } catch {
                // Ignore cleanup errors
              }
            }
          }
        },
        isFaulted() {
          return faulted;
        },
        getError() {
          return lastError;
        },
      });
    }
  }

  return compiled;
}
