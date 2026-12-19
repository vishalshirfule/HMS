// WardWise HMS server: serves the built web app and the JSON API, with live updates over
// server-sent events. Node.js standard library only (node:http, node:sqlite, node:crypto).
import http from 'node:http';
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ADMIN, HttpError, Hospital, ROLES, openDb} from './db.js';
import {opsFor, stateFor} from './perms.js';
import {Auth, COOKIE} from './auth.js';
import {createPortal} from './portal.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(here, '..', 'data'));
const DIST = path.resolve(process.env.DIST_DIR || path.join(here, '..', 'dist'));
const TRUST_PROXY = process.env.TRUST_PROXY === 'true';
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true';
const MAX_BODY = 4 * 1024 * 1024;

const db = openDb(path.join(DATA_DIR, 'hms.db'));
const hospital = new Hospital(db);
const auth = new Auth(db);

const created = auth.seedUsers();
if (!created && (process.env.ADMIN_PASSWORD || process.env.STAFF_PASSWORD)) {
  console.log('Note: ADMIN_PASSWORD / STAFF_PASSWORD are only used when the accounts are first created. The accounts already exist,');
  console.log('so they keep their current passwords. To set one now: docker compose exec app node server/cli.js reset-password <username> <password>');
}
if (COOKIE_SECURE && !TRUST_PROXY) console.log('Note: COOKIE_SECURE=true without the HTTPS proxy. Sign-in only works if this server is reached over https.');
if (created) {
  const line = '='.repeat(64);
  console.log(`\n${line}\n First start: user accounts created\n${line}`);
  for (const [u, r] of created.people) console.log(`  ${u.padEnd(10)} ${r}`);
  console.log(`\n  admin password:  ${created.adminFromEnv ? '(from ADMIN_PASSWORD)' : created.adminPw}`);
  console.log(`  staff password:  ${created.staffFromEnv ? '(from STAFF_PASSWORD)' : created.staffPw}   (all non-admin users)`);
  console.log(`\n  Change them after signing in. Lost them? Run:\n  docker compose exec app node server/cli.js reset-password admin\n${line}\n`);
}

// ---------- helpers ----------

const acceptsGzip = req => /\bgzip\b/.test(String(req?.headers['accept-encoding'] || ''));

const send = (res, status, body, headers = {}) => {
  let data = Buffer.from(body === undefined ? '' : JSON.stringify(body));
  const h = {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding', ...headers};
  if (data.length > 8192 && acceptsGzip(res.req)) {
    data = zlib.gzipSync(data, {level: 6});
    h['Content-Encoding'] = 'gzip';
  }
  h['Content-Length'] = data.length;
  res.writeHead(status, h);
  res.end(data);
};

const clientIp = req => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';
// Behind the HTTPS proxy, mark the cookie Secure exactly when the browser used https; a Secure cookie sent
// over plain http is dropped by the browser, which looks like a sign-in that silently fails.
const isHttps = req => (TRUST_PROXY ? req.headers['x-forwarded-proto'] === 'https' : COOKIE_SECURE);

function cookieHeader(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}
const cookieToken = req => cookieHeader(req, COOKIE);

function sessionCookie(req, token, maxAgeSec) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${isHttps(req) ? '; Secure' : ''}`;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new HttpError(413, 'Request too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new HttpError(400, 'Body is not valid JSON'));
      }
    });
    req.on('error', reject);
  });
}

// ---------- live updates ----------

const streams = new Set();
function broadcast(event) {
  const msg = `event: change\ndata: ${JSON.stringify(event)}\n\n`;
  for (const s of streams) s.write(msg);
}
setInterval(() => {
  for (const s of streams) s.write(': ping\n\n');
}, 25_000).unref();

// ---------- API ----------

let portalApi = null; // created below, once broadcast and the helpers exist

async function api(req, res, url) {
  const route = `${req.method} ${url.pathname}`;
  const token = cookieToken(req);

  if (route === 'GET /api/health') return send(res, 200, {ok: true, version: hospital.version});
  // Shown on the sign-in page: the details printed on every bill anyway.
  if (route === 'GET /api/branding') {
    const h = hospital.state.hosp || {};
    return send(res, 200, {name: h.name, tag: h.tag, addr: h.addr, phone: h.phone, hfr: h.hfr});
  }

  // Sign-in dropdown: active staff accounts (username, name, role). SHOW_USER_LIST=false hides it and staff type their username.
  if (route === 'GET /api/login-users') {
    if (process.env.SHOW_USER_LIST === 'false') return send(res, 200, {users: []});
    return send(res, 200, {users: auth.list().filter(u => u.active).map(u => ({username: u.username, name: u.name, role: u.role}))});
  }

  // Mutating requests must carry this header: browsers cannot add it cross-site without CORS, which we never grant.
  if (req.method !== 'GET' && req.headers['x-hms'] !== '1') throw new HttpError(403, 'Missing request header');

  if (url.pathname.startsWith('/api/portal/')) return portalApi(req, res, url);

  if (route === 'POST /api/login') {
    const {username, password} = await readJson(req);
    const {token: t, user} = auth.login(username, password, clientIp(req));
    return send(res, 200, {user, roles: ROLES}, {'Set-Cookie': sessionCookie(req, t, Number(process.env.SESSION_HOURS || 12) * 3600)});
  }
  if (route === 'POST /api/logout') {
    auth.logout(token);
    return send(res, 200, {ok: true}, {'Set-Cookie': sessionCookie(req, '', 0)});
  }

  const me = auth.userFor(token);
  if (!me) throw new HttpError(401, 'Please sign in');
  const isAdmin = me.role === ADMIN;
  const needAdmin = () => {
    if (!isAdmin) throw new HttpError(403, 'Only the owner/admin can do this');
  };

  if (route === 'GET /api/me') return send(res, 200, {user: me, roles: ROLES});
  if (route === 'POST /api/me/password') {
    const {current, next} = await readJson(req);
    auth.changeOwnPassword(me, current, next, token);
    return send(res, 200, {ok: true});
  }

  if (route === 'GET /api/state') return send(res, 200, {v: hospital.version, state: stateFor(hospital.state, me.role)});
  if (route === 'GET /api/changes') {
    const since = Number(url.searchParams.get('since'));
    if (!Number.isInteger(since) || since < 0) throw new HttpError(400, 'since must be a version number');
    const changes = hospital.changesSince(since);
    return send(
      res,
      200,
      changes
        ? {v: hospital.version, changes: changes.map(ch => ({...ch, ops: opsFor(ch.ops, me.role)}))}
        : {v: hospital.version, state: stateFor(hospital.state, me.role)},
    );
  }
  if (route === 'POST /api/changes') {
    const {base, ops, message} = await readJson(req);
    const v = hospital.apply(Number(base), ops, me, message);
    broadcast({v, by: me.name, role: me.role, message: String(message || '').slice(0, 200)});
    return send(res, 200, {v});
  }
  if (route === 'POST /api/reset') {
    needAdmin();
    const v = hospital.reset(me, 'Reset to sample data');
    broadcast({v, by: me.name, role: me.role, message: 'Reset to sample data', full: true});
    return send(res, 200, {v});
  }

  if (route === 'GET /api/events') {
    res.writeHead(200, {'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no'});
    res.write(`retry: 3000\nevent: hello\ndata: ${JSON.stringify({v: hospital.version})}\n\n`);
    streams.add(res);
    req.on('close', () => streams.delete(res));
    return;
  }

  if (route === 'GET /api/audit') {
    needAdmin();
    return send(res, 200, {entries: hospital.audit(Number(url.searchParams.get('limit')) || 200)});
  }
  if (route === 'GET /api/users') {
    needAdmin();
    return send(res, 200, {users: auth.list(), roles: ROLES});
  }
  if (route === 'POST /api/users') {
    needAdmin();
    return send(res, 201, {user: auth.create(await readJson(req))});
  }
  const m = url.pathname.match(/^\/api\/users\/(\d+)$/);
  if (m && req.method === 'PATCH') {
    needAdmin();
    return send(res, 200, {user: auth.edit(me, Number(m[1]), await readJson(req))});
  }

  throw new HttpError(404, 'Not found');
}

portalApi = createPortal({db, hospital, broadcast, send, readJson, clientIp, cookieHeader});

// ---------- static files ----------

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.svg', '.json']);
const gzCache = new Map();
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, {error: 'Method not allowed'});
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || !path.extname(rel)) rel = '/index.html';
  const file = path.resolve(DIST, '.' + rel);
  if (!file.startsWith(DIST + path.sep)) return send(res, 404, {error: 'Not found'});
  fs.readFile(file, (err, raw) => {
    if (err) return send(res, 404, {error: 'Not found'});
    const ext = path.extname(file);
    const headers = {'Content-Type': TYPES[ext] || 'application/octet-stream', Vary: 'Accept-Encoding'};
    if (ext === '.html') {
      headers['Cache-Control'] = 'no-cache';
      headers['Content-Security-Policy'] = CSP;
    } else if (rel.startsWith('/assets/')) headers['Cache-Control'] = 'public, max-age=31536000, immutable';
    let data = raw;
    if (COMPRESSIBLE.has(ext) && acceptsGzip(req)) {
      const key = file + ':' + raw.length;
      if (!gzCache.has(key)) gzCache.set(key, zlib.gzipSync(raw, {level: 9}));
      data = gzCache.get(key);
      headers['Content-Encoding'] = 'gzip';
    }
    headers['Content-Length'] = data.length;
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}

// ---------- server ----------

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  if (isHttps(req)) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  const url = new URL(req.url || '/', 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else serveStatic(req, res, url);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) send(res, status, {error: status === 500 ? 'Server error' : e.message, v: hospital.version});
    else res.end();
  }
});

server.listen(PORT, () => console.log(`WardWise HMS listening on port ${PORT} (data in ${DATA_DIR})`));

const stop = () => {
  for (const s of streams) s.end();
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
