import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const FUNCTIONS_DIR = path.join(__dirname, 'functions');
const PORT = Number(process.env.PORT || 8788);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

async function handleApiRoute(req, res, urlObj) {
  const relPath = urlObj.pathname.replace(/^\/+/, '');
  const fnFile = path.join(FUNCTIONS_DIR, `${relPath}.js`);
  try {
    await fs.access(fnFile);
  } catch {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'API route not found' }));
    return;
  }

  try {
    const mod = await import(`${pathToFileURL(fnFile).href}?t=${Date.now()}`);
    const handler = mod.onRequestGet || mod.onRequest;
    if (typeof handler !== 'function') {
      res.writeHead(405, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Method not allowed' }));
      return;
    }

    const request = new Request(urlObj.toString(), {
      method: req.method,
      headers: req.headers,
    });

    const cfResponse = await handler({
      request,
      env: process.env,
      params: {},
      waitUntil: () => {},
    });

    const headers = {};
    cfResponse.headers.forEach((v, k) => {
      headers[k] = v;
    });
    const body = Buffer.from(await cfResponse.arrayBuffer());
    res.writeHead(cfResponse.status, headers);
    res.end(body);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: String(err?.message || err) }));
  }
}

async function handleStatic(req, res, urlObj) {
  let reqPath = decodeURIComponent(urlObj.pathname);
  if (reqPath === '/') reqPath = '/index.html';

  const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(filePath);
    const target = stat.isDirectory() ? path.join(filePath, 'index.html') : filePath;
    const content = await fs.readFile(target);
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(content);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://localhost:${PORT}`);
  if (urlObj.pathname.startsWith('/api/')) {
    await handleApiRoute(req, res, urlObj);
  } else {
    await handleStatic(req, res, urlObj);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Lake WA Wind dev server running at http://localhost:${PORT}`);
});
