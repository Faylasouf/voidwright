import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createKeymap } from '../../engine/editor/keymap.js';

const IMPORT_RE = /\bfrom\s+['"]([^'"]+)['"]/g;

function startServer(port) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['tools/serve.js'], {
      env: { ...process.env, PORT: String(port) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    child.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('listening')) resolve(child);
    });
    child.on('exit', (code) => reject(new Error(`serve.js exited early (${code}): ${stderr}`)));
  });
}

test('HTTP smoke test: redirects, hub, viewer, project-scoped editor, CSS, API, world presets, and ES module crawl (zero 404s)', async () => {
  const port = 18080 + Math.floor(Math.random() * 1000);
  const child = await startServer(port);
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const redirectChecks = [
      ['/', '/hub/'],
      ['/hub', '/hub/'],
      ['/editor', '/hub/'],
      ['/editor/', '/hub/'],
      ['/editor/index.html', '/hub/'],
      ['/editor/index.html?project=', '/hub/'],
    ];
    for (const [u, expectedLocation] of redirectChecks) {
      const resp = await fetch(`${baseUrl}${u}`, { redirect: 'manual' });
      assert.equal(resp.status, 302, `Expected 302 for ${u}, got ${resp.status}`);
      assert.equal(
        resp.headers.get('location'),
        expectedLocation,
        `Expected Location "${expectedLocation}" for ${u}, got "${resp.headers.get('location')}"`,
      );
    }

    const staticChecks = [
      ['/hub/', 'text/html; charset=utf-8'],
      ['/hub/index.html', 'text/html; charset=utf-8'],
      ['/hub/hub.css', 'text/css; charset=utf-8'],
      ['/hub/hub.js', 'text/javascript; charset=utf-8'],
      ['/viewer', 'text/html; charset=utf-8'],
      ['/viewer/', 'text/html; charset=utf-8'],
      ['/index.html', 'text/html; charset=utf-8'],
      ['/editor/index.html?project=demo', 'text/html; charset=utf-8'],
      ['/editor/editor.css', 'text/css; charset=utf-8'],
      ['/api/projects', 'application/json; charset=utf-8'],
      ['/worlds/home-nebula.vwld', 'application/octet-stream'],
      ['/worlds/golden-horizon.vwld', 'application/octet-stream'],
      ['/worlds/abyssal-depths.vwld', 'application/octet-stream'],
      ['/worlds/nebula-drift.vwld', 'application/octet-stream'],
    ];
    for (const [u, expectedMime] of staticChecks) {
      const resp = await fetch(`${baseUrl}${u}`, { redirect: 'manual' });
      assert.equal(resp.status, 200, `Expected 200 for ${u}, got ${resp.status}`);
      const ct = resp.headers.get('content-type') || '';
      assert.equal(ct, expectedMime, `Expected exact Content-Type "${expectedMime}" for ${u}, got "${ct}"`);
    }

    const visited = new Set();
    const queue = ['/viewer.js', '/editor/editor.js', '/hub/hub.js'];

    while (queue.length > 0) {
      const urlPath = queue.shift();
      if (visited.has(urlPath)) continue;
      visited.add(urlPath);

      const resp = await fetch(`${baseUrl}${urlPath}`);
      assert.equal(resp.status, 200, `404 or error fetching ES module ${urlPath} (status ${resp.status})`);
      const ct = resp.headers.get('content-type') || '';
      assert.equal(ct, 'text/javascript; charset=utf-8', `Expected JS Content-Type for ${urlPath}, got "${ct}"`);
      const code = await resp.text();

      for (const match of code.matchAll(IMPORT_RE)) {
        const spec = match[1];
        if (!spec.startsWith('.')) continue;
        const resolved = new URL(spec, `${baseUrl}${urlPath}`);
        assert.equal(resolved.origin, baseUrl, `Cross-origin import disallowed: ${spec}`);
        if (!visited.has(resolved.pathname)) {
          queue.push(resolved.pathname);
        }
      }
    }

    // Verify all core runtime, E1, E2, E3, and E4 modules in live HTTP module graph
    for (const required of [
      '/engine/app/governor.js',
      '/engine/math/euler.js',
      '/engine/gfx/gizmos.js',
      '/engine/gfx/lighting.js',
      '/engine/gfx/shadows.js',
      '/engine/gfx/textures.js',
      '/engine/scene/picking.js',
      '/engine/scripting/api.js',
      '/engine/scripting/runner.js',
      '/engine/scripting/messaging.js',
      '/engine/editor/fast-state.js',
      '/engine/editor/perf-profiler.js',
      '/engine/editor/gizmo-controller.js',
      '/engine/editor/script-components.js',
      '/engine/editor/scene-objects.js',
      '/engine/editor/history.js',
      '/engine/editor/prefabs.js',
      '/engine/editor/user-prefabs.js',
      '/engine/editor/components.js',
      '/engine/editor/play-mode.js',
      '/engine/editor/audio-studio.js',
      '/engine/editor/lighting-controls.js',
      '/engine/editor/texture-library.js',
      '/engine/editor/autosave.js',
      '/engine/editor/selection.js',
      '/engine/editor/outliner.js',
      '/engine/editor/batch-ops.js',
      '/engine/editor/clipboard.js',
      '/engine/editor/keymap.js',
      '/engine/editor/commands.js',
      '/engine/editor/context-menu.js',
      '/engine/editor/presets.js',
      '/engine/editor/viewport-state.js',
      '/engine/editor/camera-bookmarks.js',
      '/engine/editor/materials.js',
      '/engine/editor/world-settings.js',
      '/engine/editor/console.js',
      '/engine/editor/scene-audit.js',
      '/engine/editor/layout.js',
      '/engine/editor/asset-browser.js',
      '/engine/editor/asset-folders.js',
    ]) {
      assert.equal(visited.has(required), true, `Expected ${required} in live module graph`);
    }
  } finally {
    child.kill('SIGTERM');
  }
});

test('Editor boot check: every keymap.bind() chord in web/editor/editor.js is valid and never throws', () => {
  const editorSrc = readFileSync(new URL('../../web/editor/editor.js', import.meta.url), 'utf8');
  const km = createKeymap();
  const bindRe = /keymap\.bind\(\s*['"]([^'"]*)['"]\s*,\s*['"]([^'"]+)['"]/g;
  let count = 0;
  for (const m of editorSrc.matchAll(bindRe)) {
    km.bind(m[1], m[2]);
    count += 1;
  }
  assert.ok(count >= 15, `Expected at least 15 keymap bindings in editor.js, found ${count}`);
});
