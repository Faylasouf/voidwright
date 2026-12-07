import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer, request as httpRequest } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { validateWorld } from '../../engine/world/validate.js';
import {
  createProject,
  deleteProject,
  deleteScript,
  duplicateProject,
  getProject,
  handleApiRequest,
  listAssets,
  listProjects,
  listScripts,
  PROJECT_TEMPLATES,
  readScene,
  readScript,
  sanitizeSlug,
  saveAsset,
  writeScene,
  writeScript,
} from '../../tools/project-server.js';

async function withTempDir(fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'voidwright-proj-test-'));
  try {
    await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function startApiServer(projectsDir) {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      void handleApiRequest(req, res, projectsDir);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        port: addr.port,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

function rawHttpGet(port, rawPath) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path: rawPath, method: 'GET' }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

function startServeProcess(port, projectsDir) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['tools/serve.js'], {
      env: {
        ...process.env,
        PORT: String(port),
        VOIDWRIGHT_PROJECTS_DIR: projectsDir,
      },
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

test('sanitizeSlug converts names safely and strictly rejects .., /, and \\', () => {
  assert.equal(sanitizeSlug('My Space Game!'), 'my-space-game');
  assert.equal(sanitizeSlug('  Alpha_01 --- Beta  '), 'alpha-01-beta');
  assert.equal(sanitizeSlug('FPS Room 2026'), 'fps-room-2026');

  for (const bad of ['../secret', 'foo/../bar', 'a/b', 'a\\b', '..', '/', '\\', '', '   ', '!!!']) {
    assert.throws(() => sanitizeSlug(bad), /Invalid|alphanumeric|string/i, `Expected rejection for "${bad}"`);
  }
});

test('PROJECT_TEMPLATES exposes all 4 templates producing valid Voidwright v1.0 worlds and starter scripts', () => {
  const keys = ['empty', 'space-arena', 'action-sandbox', 'fps-room'];
  for (const key of keys) {
    assert.ok(PROJECT_TEMPLATES[key], `Missing template "${key}"`);
    const world = PROJECT_TEMPLATES[key].createWorld({
      name: `Test ${key}`,
      slug: `test-${key}`,
      description: `Starter world for ${key}`,
    });
    const result = validateWorld(world);
    assert.equal(result.ok, true, `Template "${key}" failed validation: ${result.errors.join(', ')}`);

    const scripts = PROJECT_TEMPLATES[key].createScripts();
    assert.equal(typeof scripts['player-controller.js'], 'string');
    assert.equal(typeof scripts['target-health.js'], 'string');
  }
});

test('Project lifecycle: create, list, get, duplicate, and delete in temp dir', async () => {
  await withTempDir(async (projectsDir) => {
    assert.deepEqual(await listProjects(projectsDir), []);

    const created = await createProject(projectsDir, {
      name: 'Nebula Strike',
      description: 'First orbital arena',
      template: 'space-arena',
    });
    assert.equal(created.slug, 'nebula-strike');
    assert.equal(created.template, 'space-arena');

    await assert.rejects(
      () => createProject(projectsDir, { name: 'Nebula Strike', template: 'empty' }),
      (err) => err.statusCode === 409,
    );

    const listed = await listProjects(projectsDir);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].slug, 'nebula-strike');

    const details = await getProject(projectsDir, 'nebula-strike');
    assert.equal(details.project.name, 'Nebula Strike');
    assert.deepEqual(details.scenes, ['main']);
    assert.deepEqual(details.scripts, ['player-controller.js', 'target-health.js']);
    assert.deepEqual(details.assets, { models: [], textures: [], audio: [], prefabs: [] });

    const copy = await duplicateProject(projectsDir, 'nebula-strike', 'Nebula Strike Copy');
    assert.equal(copy.slug, 'nebula-strike-copy');
    assert.equal(copy.name, 'Nebula Strike Copy');

    const listedAfterDup = await listProjects(projectsDir);
    assert.equal(listedAfterDup.length, 2);

    const del = await deleteProject(projectsDir, 'nebula-strike');
    assert.deepEqual(del, { deleted: true, slug: 'nebula-strike' });

    await assert.rejects(() => getProject(projectsDir, 'nebula-strike'), (err) => err.statusCode === 404);
    assert.equal((await listProjects(projectsDir)).length, 1);
  });
});

test('Scene read/write validates with validateWorld and rejects invalid worlds without overwriting', async () => {
  await withTempDir(async (projectsDir) => {
    await createProject(projectsDir, { name: 'Arena Lab', template: 'fps-room' });

    const initial = await readScene(projectsDir, 'arena-lab', 'main');
    assert.equal(initial.format, 'voidwright-world');
    assert.equal(validateWorld(initial).ok, true);

    const updated = structuredClone(initial);
    updated.meta.description = 'Updated scene description';
    const writeRes = await writeScene(projectsDir, 'arena-lab', 'main', updated);
    assert.equal(writeRes.scene, 'main');
    assert.equal(writeRes.validation.ok, true);

    const reread = await readScene(projectsDir, 'arena-lab', 'main');
    assert.equal(reread.meta.description, 'Updated scene description');

    const invalidWorld = { format: 'wrong-format', version: '99.0' };
    await assert.rejects(
      () => writeScene(projectsDir, 'arena-lab', 'main', invalidWorld),
      (err) => err.statusCode === 400 && Array.isArray(err.errors) && err.errors.length > 0,
    );

    const stillValid = await readScene(projectsDir, 'arena-lab', 'main');
    assert.equal(stillValid.meta.description, 'Updated scene description');
  });
});

test('Script CRUD enforces .js extension strictly and rejects .txt, .exe, and traversal', async () => {
  await withTempDir(async (projectsDir) => {
    await createProject(projectsDir, { name: 'Script Lab', template: 'action-sandbox' });

    const initialScripts = await listScripts(projectsDir, 'script-lab');
    assert.deepEqual(initialScripts, ['player-controller.js', 'target-health.js']);

    const starterCode = await readScript(projectsDir, 'script-lab', 'player-controller.js');
    assert.ok(starterCode.includes('onUpdate'));

    const customCode = 'export const apiVersion = "1.0";\nexport function onUpdate() {}\n';
    const written = await writeScript(projectsDir, 'script-lab', 'enemy-ai.js', customCode);
    assert.equal(written.filename, 'enemy-ai.js');
    assert.equal(await readScript(projectsDir, 'script-lab', 'enemy-ai.js'), customCode);

    for (const badFile of ['notes.txt', 'malware.exe', 'index.html', '../escape.js', 'sub/dir.js', 'a\\b.js']) {
      await assert.rejects(
        () => writeScript(projectsDir, 'script-lab', badFile, 'console.log(1);'),
        (err) => err.statusCode === 400,
        `Expected writeScript to reject "${badFile}"`,
      );
      await assert.rejects(
        () => readScript(projectsDir, 'script-lab', badFile),
        (err) => err.statusCode === 400,
      );
      await assert.rejects(
        () => deleteScript(projectsDir, 'script-lab', badFile),
        (err) => err.statusCode === 400,
      );
    }

    const removed = await deleteScript(projectsDir, 'script-lab', 'enemy-ai.js');
    assert.deepEqual(removed, { deleted: true, filename: 'enemy-ai.js' });
    await assert.rejects(() => readScript(projectsDir, 'script-lab', 'enemy-ai.js'), (err) => err.statusCode === 404);
  });
});

test('Asset saveAsset and listAssets handle valid categories and block invalid categories or traversal', async () => {
  await withTempDir(async (projectsDir) => {
    await createProject(projectsDir, { name: 'Asset Vault', template: 'empty' });

    const glbBytes = Buffer.from([0x67, 0x6c, 0x54, 0x46, 0x02, 0x00, 0x00, 0x00]);
    const savedModel = await saveAsset(projectsDir, 'asset-vault', 'models', 'ship.glb', glbBytes);
    assert.equal(savedModel.category, 'models');
    assert.equal(savedModel.filename, 'ship.glb');
    assert.equal(savedModel.bytes, glbBytes.length);

    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    await saveAsset(projectsDir, 'asset-vault', 'textures', 'albedo.png', pngBytes);

    const assets = await listAssets(projectsDir, 'asset-vault');
    assert.deepEqual(assets.models, ['ship.glb']);
    assert.deepEqual(assets.textures, ['albedo.png']);
    assert.deepEqual(assets.audio, []);
    assert.deepEqual(assets.prefabs, []);

    const diskBytes = await readFile(path.join(projectsDir, 'asset-vault', 'assets', 'models', 'ship.glb'));
    assert.deepEqual(diskBytes, glbBytes);

    await assert.rejects(
      () => saveAsset(projectsDir, 'asset-vault', /** @type {any} */ ('binaries'), 'x.bin', glbBytes),
      (err) => err.statusCode === 400,
    );
    await assert.rejects(
      () => saveAsset(projectsDir, 'asset-vault', 'models', '../escape.glb', glbBytes),
      (err) => err.statusCode === 400,
    );
  });
});

test('Live HTTP /api/projects endpoints cover CRUD, raw JS module serving, assets, validation, and path-traversal blocking', async () => {
  await withTempDir(async (projectsDir) => {
    const { server, port, baseUrl } = await startApiServer(projectsDir);
    try {
      // GET /api/projects (empty)
      let resp = await fetch(`${baseUrl}/api/projects`);
      assert.equal(resp.status, 200);
      let data = await resp.json();
      assert.equal(data.ok, true);
      assert.deepEqual(data.projects, []);

      // POST /api/projects
      resp = await fetch(`${baseUrl}/api/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Star Fighter',
          description: 'HTTP created project',
          template: 'space-arena',
        }),
      });
      assert.equal(resp.status, 201);
      data = await resp.json();
      assert.equal(data.ok, true);
      assert.equal(data.project.slug, 'star-fighter');

      // GET /api/projects/:slug
      resp = await fetch(`${baseUrl}/api/projects/star-fighter`);
      assert.equal(resp.status, 200);
      data = await resp.json();
      assert.equal(data.ok, true);
      assert.equal(data.project.slug, 'star-fighter');
      assert.deepEqual(data.scenes, ['main']);
      assert.deepEqual(data.scripts, ['player-controller.js', 'target-health.js']);

      // POST /api/projects/:slug/duplicate
      resp = await fetch(`${baseUrl}/api/projects/star-fighter/duplicate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Star Fighter V2' }),
      });
      assert.equal(resp.status, 201);
      data = await resp.json();
      assert.equal(data.project.slug, 'star-fighter-v2');

      // GET /api/projects/:slug/scenes/main
      resp = await fetch(`${baseUrl}/api/projects/star-fighter/scenes/main`);
      assert.equal(resp.status, 200);
      data = await resp.json();
      assert.equal(data.world.format, 'voidwright-world');

      // PUT /api/projects/:slug/scenes/main (valid)
      const modifiedWorld = structuredClone(data.world);
      modifiedWorld.meta.name = 'Star Fighter Arena';
      resp = await fetch(`${baseUrl}/api/projects/star-fighter/scenes/main`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ world: modifiedWorld }),
      });
      assert.equal(resp.status, 200);
      data = await resp.json();
      assert.equal(data.ok, true);
      assert.equal(data.validation.ok, true);

      // PUT /api/projects/:slug/scenes/main (invalid -> 400)
      resp = await fetch(`${baseUrl}/api/projects/star-fighter/scenes/main`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format: 'bad', version: '2.0' }),
      });
      assert.equal(resp.status, 400);
      data = await resp.json();
      assert.equal(data.ok, false);
      assert.ok(Array.isArray(data.errors) && data.errors.length > 0);

      // GET /api/projects/:slug/scripts
      resp = await fetch(`${baseUrl}/api/projects/star-fighter/scripts`);
      assert.equal(resp.status, 200);
      data = await resp.json();
      assert.deepEqual(data.scripts, ['player-controller.js', 'target-health.js']);

      // GET /api/projects/:slug/scripts/:file?raw=1 serves text/javascript; charset=utf-8
      resp = await fetch(`${baseUrl}/api/projects/star-fighter/scripts/player-controller.js?raw=1`);
      assert.equal(resp.status, 200);
      assert.equal(resp.headers.get('content-type'), 'text/javascript; charset=utf-8');
      const rawJs = await resp.text();
      assert.ok(rawJs.includes('export function onUpdate'));

      // PUT /api/projects/:slug/scripts/:file (valid .js)
      resp = await fetch(`${baseUrl}/api/projects/star-fighter/scripts/turret.js`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'export const apiVersion = "1.0";\n' }),
      });
      assert.equal(resp.status, 200);

      // PUT /api/projects/:slug/scripts/:file (invalid .exe -> 400)
      resp = await fetch(`${baseUrl}/api/projects/star-fighter/scripts/evil.exe`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'nope' }),
      });
      assert.equal(resp.status, 400);

      // DELETE /api/projects/:slug/scripts/:file
      resp = await fetch(`${baseUrl}/api/projects/star-fighter/scripts/turret.js`, {
        method: 'DELETE',
      });
      assert.equal(resp.status, 200);

      // POST /api/projects/:slug/assets/:category (dataUri)
      const payloadText = 'prefab-json-bytes';
      const dataUri = `data:application/json;base64,${Buffer.from(payloadText).toString('base64')}`;
      resp = await fetch(`${baseUrl}/api/projects/star-fighter/assets/prefabs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: 'crate.json', dataUri }),
      });
      assert.equal(resp.status, 201);
      data = await resp.json();
      assert.equal(data.asset.filename, 'crate.json');
      assert.equal(data.asset.bytes, payloadText.length);

      // Path traversal blocking via raw HTTP wire paths (400/403)
      for (const badPath of [
        '/api/projects/../secret',
        '/api/projects/%2e%2e/secret',
        '/api/projects/star-fighter/scripts/%2e%2e%2fproject.json',
        '/api/projects/star-fighter/scenes/..%2f..%2fetc',
      ]) {
        const rawResp = await rawHttpGet(port, badPath);
        assert.ok(
          rawResp.status === 400 || rawResp.status === 403,
          `Expected 400/403 for ${badPath}, got ${rawResp.status}`,
        );
      }

      // DELETE /api/projects/:slug
      resp = await fetch(`${baseUrl}/api/projects/star-fighter-v2`, { method: 'DELETE' });
      assert.equal(resp.status, 200);
      data = await resp.json();
      assert.equal(data.deleted, true);
    } finally {
      server.close();
    }
  });
});

test('tools/serve.js mounts /api/projects live alongside static routes', async () => {
  await withTempDir(async (projectsDir) => {
    const port = 19100 + Math.floor(Math.random() * 700);
    const child = await startServeProcess(port, projectsDir);
    const baseUrl = `http://127.0.0.1:${port}`;
    try {
      const postResp = await fetch(`${baseUrl}/api/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Serve Smoke Project', template: 'empty' }),
      });
      assert.equal(postResp.status, 201);

      const listResp = await fetch(`${baseUrl}/api/projects`);
      assert.equal(listResp.status, 200);
      const listData = await listResp.json();
      assert.equal(listData.ok, true);
      assert.equal(listData.projects.length, 1);
      assert.equal(listData.projects[0].slug, 'serve-smoke-project');

      const traversalResp = await rawHttpGet(port, '/api/projects/../etc/passwd');
      assert.ok(traversalResp.status === 400 || traversalResp.status === 403);

      const editorResp = await fetch(`${baseUrl}/editor`);
      assert.equal(editorResp.status, 200);
      assert.ok((editorResp.headers.get('content-type') || '').includes('text/html'));
    } finally {
      child.kill('SIGTERM');
    }
  });
});
