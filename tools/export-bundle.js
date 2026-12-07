import { cpSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { createBundleManifest } from '../engine/export/manifest.js';
import { compileWorld } from '../engine/world/compile.js';
import { assertValidWorld } from '../engine/world/validate.js';

function directorySizeBytes(dirPath) {
  let total = 0;
  for (const entry of readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) total += directorySizeBytes(full);
    else total += statSync(full).size;
  }
  return total;
}

/**
 * Exports a validated `.world.json` project into a self-contained, publishable
 * web game bundle directory (index.html, runtime JS, compiled .vwld scene, manifest.json).
 * No editor UI, no copy protection, no platform dependency.
 *
 * @param {string} worldJsonPath
 * @param {string} outDir
 * @param {string} [repoRoot]
 */
export function exportGameBundle(worldJsonPath, outDir, repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')) {
  const source = JSON.parse(readFileSync(worldJsonPath, 'utf8'));
  assertValidWorld(source);

  const compiledScene = compileWorld(source);
  const sceneName = `${((source.meta && source.meta.name) || 'main').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.vwld`;
  const entryScene = `scenes/${sceneName}`;

  mkdirSync(path.join(outDir, 'scenes'), { recursive: true });
  writeFileSync(path.join(outDir, entryScene), compiledScene);

  // Copy standalone runtime engine modules (no editor, no tests, no docs)
  cpSync(path.join(repoRoot, 'engine'), path.join(outDir, 'engine'), { recursive: true });

  const title = (source.meta && source.meta.name) || 'Voidwright Game';
  const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'">
    <title>${title.replace(/</g, '&lt;')}</title>
    <style>
      html, body, #app, canvas { width: 100%; height: 100%; margin: 0; overflow: hidden; background: #05020f; touch-action: none; display: block; }
    </style>
  </head>
  <body>
    <main id="app"><canvas data-engine-canvas aria-label="${title.replace(/"/g, '&quot;')}"></canvas></main>
    <script type="module">
      import { createEngine } from './engine/app/engine.js';
      const engine = createEngine({ canvas: document.querySelector('[data-engine-canvas]') });
      engine.setGridVisible(false);
      await engine.loadScene('./${entryScene}');
      engine.start();
    </script>
  </body>
</html>
`;
  writeFileSync(path.join(outDir, 'index.html'), indexHtml, 'utf8');

  // Compute total size and write manifest.json
  const baseSize = directorySizeBytes(outDir);
  const draftManifest = createBundleManifest({
    gameId: (source.meta && source.meta.worldId) || 'voidwright-game',
    version: (source.meta && source.meta.version) || '1.0.0',
    authorId: (source.meta && source.meta.authorId) || 'author',
    license: (source.meta && source.meta.license) || 'CC0-1.0',
    entryScene,
    totalSizeBytes: baseSize,
    recommendedTier: (source.meta && source.meta.recommendedTier) || 'medium',
  });
  const manifestPath = path.join(outDir, 'manifest.json');
  writeFileSync(manifestPath, JSON.stringify(draftManifest, null, 2), 'utf8');

  const finalSize = directorySizeBytes(outDir);
  draftManifest.totalSizeBytes = finalSize;
  writeFileSync(manifestPath, JSON.stringify(draftManifest, null, 2), 'utf8');

  return draftManifest;
}

// CLI entry point
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    process.stderr.write('Usage: node tools/export-bundle.js <world.json> [-o <outDir>]\n');
    process.exit(1);
  }
  const input = args[0];
  const oIdx = args.indexOf('-o');
  const outDir = oIdx >= 0 && args[oIdx + 1] ? args[oIdx + 1] : 'dist-bundle';
  const manifest = exportGameBundle(input, outDir);
  process.stdout.write(`Exported self-contained bundle to ${outDir} (${manifest.totalSizeBytes} bytes, entry=${manifest.entryScene})\n`);
}
