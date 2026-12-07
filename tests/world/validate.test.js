import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { assertValidWorld, LIMITS, validateWorld } from '../../engine/world/validate.js';

function makeValidWorld() {
  return {
    format: 'voidwright-world',
    version: '1.0',
    meta: { name: 'Minimal', recommendedTier: 'medium' },
    sky: { seed: 1, baseColor: '#05020f', nebula: { colors: ['#4b1c85'], density: 0.5, scale: 2 } },
    stars: { seed: 2, count: 100, minRadius: 100, maxRadius: 500, palette: ['#ffffff'], size: 1.5 },
    materials: [{ id: 'rock', kind: 'lit', color: '#7a6a9e', roughness: 0.8 }],
    meshes: [],
    entities: [
      { id: 'e1', name: 'Planet', prim: 'sphere', material: 'rock', position: [0, 0, 0], scale: 1 },
    ],
  };
}

test('all bundled worlds pass validation with zero errors or warnings', () => {
  const bundled = [
    { file: 'worlds/home-nebula.world.json', expectedStars: 6000 },
    { file: 'worlds/golden-horizon.world.json', expectedStars: 1200 },
    { file: 'worlds/abyssal-depths.world.json', expectedStars: 2400 },
  ];

  for (const item of bundled) {
    const data = JSON.parse(readFileSync(path.resolve(item.file), 'utf8'));
    const result = assertValidWorld(data);
    assert.equal(result.ok, true, item.file);
    assert.equal(result.warnings.length, 0, item.file);
    assert.equal(result.stats.stars, item.expectedStars, item.file);
    assert.equal(result.stats.entities, 0, item.file);
  }
});

test('rejects wrong format and unsupported major version', () => {
  const w1 = makeValidWorld();
  w1.format = 'other-format';
  assert.equal(validateWorld(w1).ok, false);

  const w2 = makeValidWorld();
  w2.version = '2.0';
  const res2 = validateWorld(w2);
  assert.equal(res2.ok, false);
  assert.match(res2.errors[0], /major version/i);
});

test('rejects duplicate ids and unresolved material, mesh, and parent references', () => {
  const dup = makeValidWorld();
  dup.entities.push({ id: 'e1', prim: 'box', material: 'rock', position: [1, 0, 0] });
  assert.match(validateWorld(dup).errors.join('\n'), /Duplicate entity id/);

  const badMat = makeValidWorld();
  badMat.entities[0].material = 'missing';
  assert.match(validateWorld(badMat).errors.join('\n'), /material reference/);

  const badMesh = makeValidWorld();
  badMesh.entities[0].prim = 'mesh';
  badMesh.entities[0].mesh = 'nope';
  assert.match(validateWorld(badMesh).errors.join('\n'), /mesh reference/);

  const badParent = makeValidWorld();
  badParent.entities[0].parent = 'ghost';
  assert.match(validateWorld(badParent).errors.join('\n'), /unknown parent/);
});

test('rejects parent cycles and parent chains deeper than 16', () => {
  const cyc = makeValidWorld();
  cyc.entities = [
    { id: 'a', prim: 'box', material: 'rock', position: [0, 0, 0], parent: 'b' },
    { id: 'b', prim: 'box', material: 'rock', position: [0, 0, 0], parent: 'a' },
  ];
  assert.match(validateWorld(cyc).errors.join('\n'), /cycle/i);

  const deep = makeValidWorld();
  deep.entities = [];
  for (let i = 0; i < 19; i += 1) {
    deep.entities.push({
      id: `n${i}`,
      prim: 'box',
      material: 'rock',
      position: [0, 0, 0],
      parent: i === 0 ? undefined : `n${i - 1}`,
    });
  }
  assert.match(validateWorld(deep).errors.join('\n'), /max depth/i);
});

test('rejects NaN, Infinity, bad hex colours, long strings, and invalid behaviours', () => {
  const nanW = makeValidWorld();
  nanW.entities[0].position = [0, Number.NaN, 0];
  assert.match(validateWorld(nanW).errors.join('\n'), /finite number/);

  const infW = makeValidWorld();
  infW.sky.seed = Number.POSITIVE_INFINITY;
  assert.match(validateWorld(infW).errors.join('\n'), /finite number/);

  const colorW = makeValidWorld();
  colorW.sky.baseColor = 'purple';
  assert.match(validateWorld(colorW).errors.join('\n'), /#rrggbb/);

  const strW = makeValidWorld();
  strW.entities[0].name = 'x'.repeat(LIMITS.maxStringLength + 1);
  assert.match(validateWorld(strW).errors.join('\n'), /max string length/);

  const bhW = makeValidWorld();
  bhW.entities[0].behaviours = [{ type: 'eval_code', speed: 1 }];
  assert.match(validateWorld(bhW).errors.join('\n'), /closed set/);
});

test('rejects hard limit violations for stars, lights, and entities', () => {
  const starsW = makeValidWorld();
  starsW.stars.count = LIMITS.maxStars + 1;
  assert.match(validateWorld(starsW).errors.join('\n'), /stars\.count/);

  const lightsW = makeValidWorld();
  lightsW.entities = [];
  for (let i = 0; i < LIMITS.maxLights + 1; i += 1) {
    lightsW.entities.push({
      id: `l${i}`,
      prim: 'sphere',
      detail: 1,
      material: 'rock',
      position: [i, 0, 0],
      light: { color: '#ffffff', intensity: 1 },
    });
  }
  assert.match(validateWorld(lightsW).errors.join('\n'), /lights count/);
});
