import assert from 'node:assert/strict';
import test from 'node:test';

import { createDebugHud } from '../../engine/app/debug-hud.js';

function createMockElement(tagName) {
  const listeners = new Map();
  const children = [];
  const attrs = new Map();
  const el = {
    tagName: tagName.toUpperCase(),
    className: '',
    textContent: '',
    hidden: false,
    parentNode: null,
    children,
    setAttribute(name, value) { attrs.set(name, String(value)); },
    getAttribute(name) { return attrs.get(name) ?? null; },
    appendChild(child) {
      child.parentNode = el;
      children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx >= 0) {
        children.splice(idx, 1);
        child.parentNode = null;
      }
    },
    addEventListener(type, fn) { listeners.set(type, fn); },
    removeEventListener(type, fn) { if (listeners.get(type) === fn) listeners.delete(type); },
    dispatch(type, event) {
      const fn = listeners.get(type);
      if (fn) fn(event);
    },
  };
  return el;
}

function createMockEnvironment() {
  const winListeners = new Map();
  const win = {
    addEventListener(type, fn) { winListeners.set(type, fn); },
    removeEventListener(type, fn) { if (winListeners.get(type) === fn) winListeners.delete(type); },
    dispatch(type, event) {
      const fn = winListeners.get(type);
      if (fn) fn(event);
    },
  };
  const doc = {
    defaultView: win,
    createElement(tag) { return createMockElement(tag); },
  };
  const container = createMockElement('main');
  container.ownerDocument = doc;
  return { container, doc, win };
}

test('debug HUD tracks rolling average and max frame time and throttles updates to 4 Hz', () => {
  const { container, doc, win } = createMockEnvironment();
  const hud = createDebugHud({ container, doc, win, initiallyVisible: true, sampleWindow: 4 });

  hud.recordFrame(10);
  hud.recordFrame(20);
  hud.recordFrame(30);
  assert.equal(hud.averageFrameMs, 20);
  assert.equal(hud.maxFrameMs, 30);

  const stats = { drawCalls: 12, triangles: 4500, renderScale: 0.8, tier: 'medium' };
  assert.equal(hud.refresh(1000, stats), true);
  assert.equal(hud.refresh(1100, stats), false);
  assert.equal(hud.refresh(1249, stats), false);
  assert.equal(hud.refresh(1250, stats), true);

  const aside = container.children[0];
  assert.equal(aside.children.length, 6);
  assert.equal(aside.children[0].children[1].textContent, '50.0');
  assert.equal(aside.children[1].children[1].textContent, '20.0 / 30.0');
  assert.equal(aside.children[2].children[1].textContent, '12');
  assert.equal(aside.children[3].children[1].textContent, '4500');
  assert.equal(aside.children[4].children[1].textContent, '0.80');
  assert.equal(aside.children[5].children[1].textContent, 'medium');

  hud.destroy();
  assert.equal(container.children.length, 0);
});

test('debug HUD toggles on H key and 3-finger tap, ignoring modified keys and dragged touches', () => {
  const { container, doc, win } = createMockEnvironment();
  const hud = createDebugHud({ container, doc, win, initiallyVisible: false });

  assert.equal(hud.isVisible(), false);
  win.dispatch('keydown', { key: 'h', ctrlKey: true });
  assert.equal(hud.isVisible(), false);

  win.dispatch('keydown', { key: 'h' });
  assert.equal(hud.isVisible(), true);
  win.dispatch('keydown', { key: 'H' });
  assert.equal(hud.isVisible(), false);

  const threeTouches = [
    { clientX: 100, clientY: 100 },
    { clientX: 150, clientY: 100 },
    { clientX: 200, clientY: 100 },
  ];
  container.dispatch('touchstart', { touches: threeTouches, timeStamp: 1000 });
  container.dispatch('touchend', { touches: [], timeStamp: 1120 });
  assert.equal(hud.isVisible(), true);

  // Dragging 3 fingers should not toggle
  container.dispatch('touchstart', { touches: threeTouches, timeStamp: 2000 });
  container.dispatch('touchmove', {
    touches: [
      { clientX: 140, clientY: 100 },
      { clientX: 150, clientY: 100 },
      { clientX: 200, clientY: 100 },
    ],
    timeStamp: 2050,
  });
  container.dispatch('touchend', { touches: [], timeStamp: 2100 });
  assert.equal(hud.isVisible(), true);

  hud.destroy();
});
