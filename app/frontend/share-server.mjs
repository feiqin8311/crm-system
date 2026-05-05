import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildSessionCookie,
  clearSessionCookie,
  isAuthenticatedRequest,
  renderLoginPage
} from './share-auth.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOST = process.env.SHARE_HOST || '0.0.0.0';
const PORT = Number(process.env.SHARE_PORT || 6180);
const BACKEND_ORIGIN = process.env.BACKEND_ORIGIN || 'http://127.0.0.1:7241';
const BASIC_AUTH_USER = process.env.BASIC_AUTH_USER || '';
const BASIC_AUTH_PASSWORD = process.env.BASIC_AUTH_PASSWORD || '';
const AUTH_SESSION_SECRET = process.env.BASIC_AUTH_SECRET || BASIC_AUTH_PASSWORD;
const AUTH_SESSION_TTL_SECONDS = Number(process.env.BASIC_AUTH_TTL_SECONDS || 43200);
const DIST_DIR = path.join(__dirname, 'dist');

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

function sendFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable'
  });
  createReadStream(filePath).pipe(res);
}

function sendHtml(res, statusCode, html, headers = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers
  });
  res.end(html);
}

function redirect(res, location, headers = {}) {
  res.writeHead(302, {
    Location: location,
    'Cache-Control': 'no-store',
    ...headers
  });
  res.end();
}

async function readRequestBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

async function proxyRequest(req, res) {
  const upstreamUrl = `${BACKEND_ORIGIN}${req.url}`;
  const headers = { ...req.headers };
  delete headers.host;
  delete headers.connection;

  const body = ['GET', 'HEAD'].includes(req.method || 'GET')
    ? undefined
    : await readRequestBody(req);

  const upstream = await fetch(upstreamUrl, {
    method: req.method,
    headers,
    body
  });

  const responseHeaders = {};
  upstream.headers.forEach((value, key) => {
    const normalizedKey = key.toLowerCase();
    if (normalizedKey === 'transfer-encoding' || normalizedKey === 'www-authenticate') return;
    responseHeaders[key] = value;
  });

  res.writeHead(upstream.status, responseHeaders);
  const arrayBuffer = await upstream.arrayBuffer();
  res.end(Buffer.from(arrayBuffer));
}

function sendLoginPage(res, options = {}) {
  sendHtml(res, options.statusCode || 200, renderLoginPage({
    title: 'CRM Secure Access',
    subtitle: '请输入共享账号密码进入系统',
    errorMessage: options.errorMessage || '',
    username: options.username || ''
  }));
}

function isValidCredentialPair(username, password) {
  return username === BASIC_AUTH_USER && password === BASIC_AUTH_PASSWORD;
}

async function handleLogin(req, res) {
  if (!BASIC_AUTH_USER || !BASIC_AUTH_PASSWORD) {
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ message: 'Login credentials are not configured.' }));
    return;
  }

  const bodyBuffer = await readRequestBody(req);
  const bodyText = bodyBuffer?.toString('utf8') || '';
  const form = new URLSearchParams(bodyText);
  const username = String(form.get('username') || '').trim();
  const password = String(form.get('password') || '');

  if (!isValidCredentialPair(username, password)) {
    sendLoginPage(res, {
      statusCode: 401,
      errorMessage: '账号或密码错误，请重新输入。',
      username
    });
    return;
  }

  const cookie = buildSessionCookie({
    secret: AUTH_SESSION_SECRET,
    ttlSeconds: AUTH_SESSION_TTL_SECONDS
  });
  redirect(res, '/', {
    'Set-Cookie': cookie
  });
}

function requireSession(req, res) {
  if (isAuthenticatedRequest({
    cookieHeader: req.headers.cookie || '',
    secret: AUTH_SESSION_SECRET
  })) {
    return true;
  }

  if ((req.url || '').startsWith('/api/v1') || (req.url || '').startsWith('/static')) {
    res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ message: 'Authentication required.' }));
    return false;
  }

  sendLoginPage(res);
  return false;
}

function resolveStaticFile(urlPath) {
  const safePath = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  const targetPath = path.join(DIST_DIR, safePath);
  if (existsSync(targetPath) && statSync(targetPath).isFile()) {
    return targetPath;
  }
  return path.join(DIST_DIR, 'index.html');
}

const server = createServer(async (req, res) => {
  try {
    const urlPath = req.url || '/';

    if (urlPath === '/login' && req.method === 'POST') {
      await handleLogin(req, res);
      return;
    }

    if (urlPath === '/logout') {
      redirect(res, '/login', {
        'Set-Cookie': clearSessionCookie()
      });
      return;
    }

    if (urlPath === '/login') {
      sendLoginPage(res);
      return;
    }

    if (urlPath.startsWith('/api/v1') || urlPath.startsWith('/static')) {
      if (!requireSession(req, res)) return;
      await proxyRequest(req, res);
      return;
    }

    if (urlPath === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (!requireSession(req, res)) return;

    const filePath = resolveStaticFile(urlPath === '/' ? '/index.html' : urlPath);
    sendFile(res, filePath);
  } catch (error) {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ message: error instanceof Error ? error.message : 'share server failed' }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Share server running at http://${HOST}:${PORT}`);
});
