import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { exportGameBundle } from '../../tools/export-bundle.js';

test('M10.1 & M10.2: exportGameBundle produces a self-contained bundle with valid manifest, compiled .vwld, and no copy protection', () => {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'vw-bundle-'));
  try {
    const manifest = exportGameBundle(path.resolve('worlds/home-nebula.world.json'), tmpDir);

    assert.equal(manifest.format, 'voidwright-bundle');
    assert.equal(manifest.copyProtection, false);
    assert.equal(manifest.entryScene, 'scenes/home-nebula.vwld');
    assert.ok(manifest.totalSizeBytes > 0 && manifest.totalSizeBytes < 1024 * 1024);

    assert.equal(existsSync(path.join(tmpDir, 'index.html')), true);
    assert.equal(existsSync(path.join(tmpDir, 'manifest.json')), true);
    assert.equal(existsSync(path.join(tmpDir, manifest.entryScene)), true);
    assert.equal(existsSync(path.join(tmpDir, 'engine/app/engine.js')), true);

    const savedManifest = JSON.parse(readFileSync(path.join(tmpDir, 'manifest.json'), 'utf8'));
    assert.equal(savedManifest.gameId, manifest.gameId);
    assert.equal(savedManifest.entryScene, manifest.entryScene);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
