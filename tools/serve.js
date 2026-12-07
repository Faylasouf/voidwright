import { createReadStream, stat } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { handleApiRequest } from './project-server.js';

const repoRoot = path.resolve(path.dirname(process.argv[1]), '..');
const webRoot = path.join(repoRoot, 'web');
const engineRoot = path.join(repoRoot, 'engine');
const worldsRoot = path.join(repoRoot, 'worlds');
const projectsRoot = process.env.VOIDWRIGHT_PROJECTS_DIR
  ? path.resolve(process.env.VOIDWRIGHT_PROJECTS_DIR)
  : path.join(repoRoot, 'projects');
const host = '0.0.0.0';
const port = Number(process.env.PORT ?? 8080);
const mimeTypes = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.glb', 'model/gltf-binary'],
  ['.gltf', 'model/gltf+json'],
  ['.vwld', 'application/octet-stream'],
]);

function sendError(response, statusCode, message) {
  response.writeHead(statusCode, {
    'Cache-Control': 'no-cache',
    'Content-Type': 'text/plain; charset=utf-8',
  });
  response.end(message);
}

function sendRedirect(response, location) {
  response.writeHead(302, {
    'Cache-Control': 'no-cache',
    Location: location,
  });
  response.end();
}

const server = createServer((request, response) => {
  const rawUrl = request.url || '/';
  const rawPath = rawUrl.split('?')[0];

  if (rawPath === '/api/projects' || rawPath.startsWith('/api/projects/')) {
    const method = (request.method || 'GET').toUpperCase();
    if (!['GET', 'POST', 'PUT', 'DELETE'].includes(method)) {
      sendError(response, 405, 'Method not allowed');
      return;
    }
    void handleApiRequest(request, response, projectsRoot);
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendError(response, 405, 'Method not allowed');
    return;
  }

  let parsedUrl;
  let pathname;
  try {
    parsedUrl = new URL(rawUrl, 'http://localhost');
    pathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    sendError(response, 400, 'Bad request');
    return;
  }

  if (pathname === '/' || pathname === '/hub') {
    sendRedirect(response, '/hub/');
    return;
  }

  const isEditorEntry = pathname === '/editor' || pathname === '/editor/' || pathname === '/editor/index.html';
  if (isEditorEntry) {
    const projectSlug = parsedUrl.searchParams.get('project');
    if (!projectSlug || !projectSlug.trim()) {
      sendRedirect(response, '/hub/');
      return;
    }
  }

  const isEnginePath = pathname === '/engine' || pathname.startsWith('/engine/');
  const isWorldsPath = pathname === '/worlds' || pathname.startsWith('/worlds/');
  const root = isEnginePath ? engineRoot : isWorldsPath ? worldsRoot : webRoot;
  const relativePath = (pathname === '/viewer' || pathname === '/viewer/') ? 'index.html'
    : isEditorEntry ? 'editor/index.html'
      : pathname === '/hub/' ? 'hub/index.html'
        : isEnginePath ? pathname.slice('/engine/'.length)
          : isWorldsPath ? pathname.slice('/worlds/'.length)
            : pathname.slice(1);
  const filePath = path.resolve(root, relativePath);
  if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
    sendError(response, 403, 'Forbidden');
    return;
  }

  stat(filePath, (error, fileInfo) => {
    if (error || !fileInfo.isFile()) {
      sendError(response, 404, 'Not found');
      return;
    }

    response.writeHead(200, {
      'Cache-Control': 'no-cache',
      'Content-Type': mimeTypes.get(path.extname(filePath).toLowerCase()) ?? 'application/octet-stream',
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    createReadStream(filePath).pipe(response);
  });
});

server.listen(port, host, () => {
  process.stdout.write(`Voidwright server listening on http://${host}:${port}\n`);
});