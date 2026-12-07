/**
 * Preallocated keyboard + Gamepad polling input handler with zero per-frame allocations.
 */

const BIT_LEFT = 1 << 0;
const BIT_RIGHT = 1 << 1;
const BIT_FORWARD = 1 << 2;
const BIT_BACKWARD = 1 << 3;
const BIT_UP = 1 << 4;
const BIT_DOWN = 1 << 5;
const BIT_BOOST = 1 << 6;
const BIT_ACTION = 1 << 7;
const BIT_PAUSE = 1 << 8;

function codeToBit(code) {
  switch (code) {
    case 'KeyA': case 'ArrowLeft': return BIT_LEFT;
    case 'KeyD': case 'ArrowRight': return BIT_RIGHT;
    case 'KeyW': case 'ArrowUp': return BIT_FORWARD;
    case 'KeyS': case 'ArrowDown': return BIT_BACKWARD;
    case 'KeyE': case 'PageUp': return BIT_UP;
    case 'KeyQ': case 'PageDown': return BIT_DOWN;
    case 'ShiftLeft': case 'ShiftRight': return BIT_BOOST;
    case 'Space': return BIT_ACTION;
    case 'Escape': case 'KeyP': return BIT_PAUSE;
    default: return 0;
  }
}

function applyDeadzone(value, deadzone) {
  const abs = value < 0 ? -value : value;
  if (abs <= deadzone) return 0;
  const scaled = Math.min(1, (abs - deadzone) / (1 - deadzone));
  return value < 0 ? -scaled : scaled;
}

export function createKeyboardInput(win = typeof globalThis !== 'undefined' ? globalThis : null, options = {}) {
  const deadzone = typeof options.deadzone === 'number' && options.deadzone >= 0 && options.deadzone < 1 ? options.deadzone : 0.15;
  const preventDefault = options.preventDefault === true;

  const state = { moveX: 0, moveY: 0, moveZ: 0, boost: false, action: false, pause: false };
  let keyMask = 0;

  function onKeyDown(event) {
    const bit = codeToBit(event.code);
    if (bit === 0) return;
    keyMask |= bit;
    if (preventDefault && typeof event.preventDefault === 'function') event.preventDefault();
  }

  function onKeyUp(event) {
    const bit = codeToBit(event.code);
    if (bit !== 0) keyMask &= ~bit;
  }

  function onBlur() { keyMask = 0; }

  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('keydown', onKeyDown);
    win.addEventListener('keyup', onKeyUp);
    win.addEventListener('blur', onBlur);
  }

  function poll() {
    let x = ((keyMask & BIT_RIGHT) ? 1 : 0) - ((keyMask & BIT_LEFT) ? 1 : 0);
    let y = ((keyMask & BIT_UP) ? 1 : 0) - ((keyMask & BIT_DOWN) ? 1 : 0);
    let z = ((keyMask & BIT_BACKWARD) ? 1 : 0) - ((keyMask & BIT_FORWARD) ? 1 : 0);
    let boost = (keyMask & BIT_BOOST) !== 0;
    let action = (keyMask & BIT_ACTION) !== 0;
    let pause = (keyMask & BIT_PAUSE) !== 0;

    const nav = win && win.navigator;
    if (nav && typeof nav.getGamepads === 'function') {
      const pads = nav.getGamepads();
      if (pads) {
        for (let i = 0; i < pads.length; i += 1) {
          const pad = pads[i];
          if (!pad || pad.connected === false) continue;
          if (pad.axes) {
            if (pad.axes.length > 0) x += applyDeadzone(pad.axes[0], deadzone);
            if (pad.axes.length > 1) z += applyDeadzone(pad.axes[1], deadzone);
            if (pad.axes.length > 3) y -= applyDeadzone(pad.axes[3], deadzone);
          }
          if (pad.buttons) {
            if (pad.buttons[0]?.pressed) action = true;
            if (pad.buttons[1]?.pressed || pad.buttons[4]?.pressed || pad.buttons[5]?.pressed) boost = true;
            if (pad.buttons[9]?.pressed) pause = true;
          }
          break;
        }
      }
    }

    const lenSq = x * x + y * y + z * z;
    if (lenSq > 1) {
      const inv = 1 / Math.sqrt(lenSq);
      x *= inv; y *= inv; z *= inv;
    }

    state.moveX = x; state.moveY = y; state.moveZ = z;
    state.boost = boost; state.action = action; state.pause = pause;
    return state;
  }

  function reset() {
    keyMask = 0;
    state.moveX = 0; state.moveY = 0; state.moveZ = 0;
    state.boost = false; state.action = false; state.pause = false;
  }

  function dispose() {
    if (win && typeof win.removeEventListener === 'function') {
      win.removeEventListener('keydown', onKeyDown);
      win.removeEventListener('keyup', onKeyUp);
      win.removeEventListener('blur', onBlur);
    }
    reset();
  }

  return { poll, getState: () => state, reset, dispose };
}
