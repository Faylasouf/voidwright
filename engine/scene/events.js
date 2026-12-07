/**
 * Lightweight deterministic synchronous event bus & proximity trigger checker.
 */

export function createEventBus() {
  const listeners = new Map();

  function on(type, handler) {
    if (typeof type !== 'string' || !type) throw new TypeError('Event type must be a non-empty string');
    if (typeof handler !== 'function') throw new TypeError('Event handler must be a function');
    let list = listeners.get(type);
    if (!list) { list = []; listeners.set(type, list); }
    if (list.indexOf(handler) === -1) list.push(handler);
    return () => off(type, handler);
  }

  function off(type, handler) {
    const list = listeners.get(type);
    if (!list) return;
    const idx = list.indexOf(handler);
    if (idx !== -1) {
      list.splice(idx, 1);
      if (list.length === 0) listeners.delete(type);
    }
  }

  function emit(type, payload) {
    const list = listeners.get(type);
    if (!list || list.length === 0) return 0;
    const snap = list.slice();
    for (let i = 0; i < snap.length; i += 1) snap[i](payload);
    return snap.length;
  }

  function clear(type) {
    if (typeof type === 'string') listeners.delete(type);
    else listeners.clear();
  }

  return {
    on,
    off,
    emit,
    clear,
    listenerCount: (type) => (listeners.get(type) ? listeners.get(type).length : 0),
  };
}

/**
 * Checks proximity triggers on a Voidwright SoA runtime scene (`scene.ids`, `scene.worldPosition`, `scene.scale`).
 * @param {object} scene SoA runtime scene from buildScene.
 * @param {string} sourceEntityId Source entity ID (e.g. "player-ship").
 * @param {string} targetPrefix Target ID prefix (e.g. "crystal-").
 * @param {number} radius Trigger radius in world units.
 * @param {(event: { sourceId: string, targetId: string, distance: number }) => void} [onTrigger]
 * @returns {string[]}
 */
export function checkProximityTriggers(scene, sourceEntityId, targetPrefix, radius, onTrigger) {
  const triggered = [];
  if (!scene || !scene.entityIndexById || !(radius >= 0)) return triggered;
  const srcIdx = scene.entityIndexById.get(sourceEntityId);
  if (srcIdx === undefined) return triggered;

  const pos = scene.worldPosition || scene.position;
  const scl = scene.scale;
  const sx = pos[srcIdx * 3];
  const sy = pos[srcIdx * 3 + 1];
  const sz = pos[srcIdx * 3 + 2];
  const rSq = radius * radius;

  for (let i = 0; i < scene.count; i += 1) {
    if (i === srcIdx) continue;
    const id = scene.ids[i];
    if (!id.startsWith(targetPrefix)) continue;
    if (scl && scl[i * 3] === 0 && scl[i * 3 + 1] === 0 && scl[i * 3 + 2] === 0) continue;

    const dx = pos[i * 3] - sx;
    const dy = pos[i * 3 + 1] - sy;
    const dz = pos[i * 3 + 2] - sz;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq <= rSq) {
      triggered.push(id);
      if (typeof onTrigger === 'function') {
        onTrigger({ sourceId: sourceEntityId, targetId: id, distance: Math.sqrt(distSq) });
      }
    }
  }
  return triggered;
}
