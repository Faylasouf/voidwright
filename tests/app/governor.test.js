import assert from 'node:assert/strict';
import test from 'node:test';

import { createQualityGovernor, probeInitialTier } from '../../engine/app/governor.js';

test('quality governor drops renderScale then tier under load and recovers cleanly without flapping', () => {
  const gov = createQualityGovernor({ initialTier: 'high', sampleWindow: 10 });
  assert.equal(gov.tier, 'high');
  assert.equal(gov.renderScale, 1.0);

  // Sustained 25 ms frames (> 18 ms) for ~1.5 s should step renderScale down
  let changed = false;
  for (let i = 0; i < 60; i += 1) {
    if (gov.update(25)) changed = true;
  }
  assert.equal(changed, true);
  assert.ok(gov.renderScale < 1.0 || gov.tier !== 'high');

  // Deadband frames (15 ms, between 12 and 18 ms) must never flap
  const scaleBefore = gov.renderScale;
  const tierBefore = gov.tier;
  for (let i = 0; i < 300; i += 1) {
    assert.equal(gov.update(15), false);
  }
  assert.equal(gov.renderScale, scaleBefore);
  assert.equal(gov.tier, tierBefore);

  // Sustained fast frames (8 ms < 12 ms) for > 5 s should step back up
  let recovered = false;
  for (let i = 0; i < 700; i += 1) {
    if (gov.update(8)) recovered = true;
  }
  assert.equal(recovered, true);
  assert.equal(gov.tier, 'high');
  assert.equal(gov.renderScale, 1.0);
});

test('probeInitialTier classifies low, medium, and high devices', () => {
  assert.equal(probeInitialTier({ renderer: 'SwiftShader', hardwareConcurrency: 4 }), 'low');
  assert.equal(probeInitialTier({ renderer: 'Adreno 618', hardwareConcurrency: 8 }), 'medium');
  assert.equal(probeInitialTier({ renderer: 'Apple M3', hardwareConcurrency: 8 }), 'high');
});
