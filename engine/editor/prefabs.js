/**
 * Built-in reusable Voidwright v1.0 entity + material prefab factories.
 */

export const PREFAB_CATALOG = Object.freeze({
  'player-ship': Object.freeze({ key: 'player-ship', label: 'Player Ship', prim: 'box', color: '#4fd1ff', kind: 'lit', scale: [1.1, 0.45, 1.8] }),
  'energy-crystal': Object.freeze({ key: 'energy-crystal', label: 'Energy Crystal', prim: 'box', color: '#5efce8', kind: 'emissive', scale: [0.45, 1.1, 0.45] }),
  asteroid: Object.freeze({ key: 'asteroid', label: 'Asteroid', prim: 'sphere', color: '#7a6e8c', kind: 'lit', scale: [1.6, 1.4, 1.5] }),
  'beacon-light': Object.freeze({ key: 'beacon-light', label: 'Beacon Light', prim: 'sphere', color: '#ffd08a', kind: 'emissive', scale: [0.8, 0.8, 0.8] }),
  platform: Object.freeze({ key: 'platform', label: 'Platform', prim: 'box', color: '#5b6478', kind: 'lit', scale: [6, 0.4, 6] }),
});

export function instantiatePrefab(prefabKey, id, position = [0, 0, 0]) {
  const spec = PREFAB_CATALOG[prefabKey];
  if (!spec) throw new Error(`Unknown prefab key: "${String(prefabKey)}"`);
  if (typeof id !== 'string' || id.trim().length === 0) throw new TypeError('id must be a non-empty string');
  if (!Array.isArray(position) || position.length !== 3 || !position.every(Number.isFinite)) {
    throw new RangeError('position must be a 3-element finite array');
  }

  const cleanId = id.trim();
  const matId = `mat_${cleanId}`;
  const material = {
    id: matId,
    kind: spec.kind,
    color: spec.color,
    roughness: spec.kind === 'emissive' ? 0.2 : 0.75,
  };

  const entity = {
    id: cleanId,
    name: `${spec.label} (${cleanId})`,
    prim: spec.prim,
    material: matId,
    color: spec.color,
    position: [position[0], position[1], position[2]],
    scale: [...spec.scale],
  };

  if (prefabKey === 'energy-crystal') {
    entity.behaviours = [
      { type: 'spin', axis: [0, 1, 0], speed: 1.5 },
      { type: 'bob', axis: [0, 1, 0], amplitude: 0.4, speed: 1.8 },
    ];
  } else if (prefabKey === 'asteroid') {
    entity.detail = 2;
    entity.behaviours = [{ type: 'spin', axis: [0.3, 1, 0.2], speed: 0.4 }];
  } else if (prefabKey === 'beacon-light') {
    entity.detail = 2;
    entity.light = { color: '#ffd08a', intensity: 1.6 };
  }

  return { entity, material };
}
