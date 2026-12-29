// NivasDesk: local Node server + shared Vercel API handler.
// Cloud demo mode intentionally keeps data in memory; do not store real records.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');

const routes = new Set(['enquiries', 'login', 'me', 'logout', 'state']);
const initialDB = () => ({ version: 0, state: null, leads: [] });
const MAX_BODY = 5_000_000;
const json = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers }
});

function createApplication({ cloud = false, env = process.env } = {}) {
  const production = cloud || env.NODE_ENV === 'production';
  let configError = '';
  if (production && (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 10)) {
    configError = 'Set ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters).';
  } else if (cloud && env.DEMO_MODE !== 'true') {
    configError = 'This cloud patch is demo-only. Set DEMO_MODE=true for temporary synthetic test data.';
  }

  // No filesystem writes in any cloud invocation.
  let db = initialDB();
  let file;
  if (!cloud && !configError) {
    const data = env.DATA_DIR || path.join(__dirname, 'data');
    file = path.join(data, 'db.json');
    fs.mkdirSync(data, { recursive: true });
    if (fs.existsSync(file)) db = JSON.parse(fs.readFileSync(file, 'utf8'));
  }

  const persist = next => {
    if (file) {
      fs.writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 });
      if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak');
      fs.renameSync(file + '.tmp', file);
    }
    db = next;
  };

  const salt = crypto.randomBytes(16);
  const hash = p => crypto.scryptSync(String(p), salt, 32);
  const accounts = [];
  if (!configError) {
    const owner = { email: env.ADMIN_EMAIL || 'admin@localhost', password: env.ADMIN_PASSWORD || 'localhost-password', role: 'Owner' };
    const raw = [owner];
    // Preserve the original local-development demo roles, but NEVER enable them online.
    if (!production) {
      raw.push(
        { email: 'manager@localhost', password: 'manager-password', role: 'Property manager' },
        { email: 'frontdesk@localhost', password: 'frontdesk-password', role: 'Front desk' },
        { email: 'accountant@localhost', password: 'accountant-password', role: 'Accountant' },
        { email: 'security@localhost', password: 'security-password', role: 'Security' },
        { email: 'housekeeping@localhost', password: 'housekeeping-password', role: 'Housekeeping' },
        { email: 'kitchen@localhost', password: 'kitchen-password', role: 'Kitchen' },
        { email: 'tenant@localhost', password: 'tenant-password', role: 'Resident' }
      );
      if (env.USERS_JSON) {
        try {
          const extra = JSON.parse(env.USERS_JSON);
          if (!Array.isArray(extra)) throw new Error('not an array');
          raw.push(...extra);
        } catch { configError = 'USERS_JSON must contain a valid JSON array.'; }
      }
    }
    if (!configError) {
      for (const account of raw) {
        if (!account || !account.email || !account.password || !account.role) {
          configError = 'Invalid user configuration.'; break;
        }
        accounts.push({ email: String(account.email).toLowerCase(), hash: hash(account.password), role: String(account.role) });
      }
    }
  }

  const sessions = new Map(), hits = new Map();
  function limited(key, max, ms) {
    const now = Date.now();
    const list = (hits.get(key) || []).filter(t => now - t < ms);
    if (list.length >= max) return true;
    list.push(now); hits.set(key, list); return false;
  }
  function prune() {
    const now = Date.now();
    for (const [key, session] of sessions) if (session.expiresAt <= now) sessions.delete(key);
    for (const [key, times] of hits) if (!times.some(t => now - t < 3_600_000)) hits.delete(key);
  }
  const cookie = (value, age) => `sid=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${production ? '; Secure' : ''}`;
  const token = req => (/(?:^|;\s*)sid=([a-f0-9]{64})(?:;|$)/.exec(req.headers.get('cookie') || '') || [])[1];

  async function readJSON(req) {
    if (!String(req.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
      return { error: json(415, { error: 'JSON only' }) };
    }
    if (Number(req.headers.get('content-length')) > MAX_BODY) return { error: json(413, { error: 'Request too large' }) };
    if (!req.body) return { error: json(400, { error: 'Bad request' }) };
    const reader = req.body.getReader();
    let size = 0; const chunks = [];
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BODY) { await reader.cancel(); return { error: json(413, { error: 'Request too large' }) }; }
        chunks.push(Buffer.from(value));
      }
      return { body: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
    } catch { return { error: json(400, { error: 'Bad request' }) }; }
  }

  async function api(req, endpoint, remoteAddress = '') {
    const route = req.method + ' /api/' + endpoint;
    if (!routes.has(endpoint)) return json(404, { error: 'Not found' });
    if (configError) {
      console.error(configError);
      return json(503, { error: 'Server configuration incomplete. Check runtime logs.' });
    }
    prune();
    const forwarded = req.headers.get('x-forwarded-for') || '';
    const ip = (cloud || env.TRUST_PROXY ? forwarded.split(',').pop().trim() : '') || remoteAddress || 'unknown';
    let body = null;
    if (req.method !== 'GET' && route !== 'POST /api/logout') {
      const parsed = await readJSON(req);
      if (parsed.error) return parsed.error;
      body = parsed.body;
    }

    try {
      if (route === 'POST /api/enquiries') {
        if (limited('e' + ip, 5, 36e5) || db.leads.length >= 2000) return json(429, { error: 'Please try again later' });
        const { name, phone, branch, date } = body || {};
        if (typeof name !== 'string' || !name.trim() || name.length > 60 || !/^\d{10}$/.test(String(phone || '')) ||
            typeof branch !== 'string' || branch.length > 40 || !/^\d{4}-\d\d-\d\d$/.test(String(date || ''))) {
          return json(400, { error: 'Check the details' });
        }
        persist({ ...db, leads: [...db.leads, { ref: crypto.randomUUID(), name: name.trim(), phone: String(phone), branch, date }] });
        return json(201, { ok: true });
      }
      if (route === 'POST /api/login') {
        if (limited('l' + ip, 10, 9e5)) return json(429, { error: 'Too many attempts. Wait 15 minutes.' });
        const email = String(body?.email || '').toLowerCase();
        const account = accounts.find(a => a.email === email);
        const candidate = hash(body?.password);
        if (!account || !crypto.timingSafeEqual(candidate, account.hash)) return json(401, { error: 'Wrong email or password' });
        const id = crypto.randomBytes(32).toString('hex');
        sessions.set(id, { expiresAt: Date.now() + 288e5, role: account.role });
        return json(200, { ok: true, role: account.role }, { 'Set-Cookie': cookie(id, 28800) });
      }
      const session = sessions.get(token(req));
      if (!session || session.expiresAt <= Date.now()) return json(401, { error: 'Sign in first' });
      if (route === 'GET /api/me') return json(200, { role: session.role });
      if (route === 'POST /api/logout') {
        sessions.delete(token(req)); return json(200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
      }
      if (route === 'GET /api/state') return json(200, { version: db.version, state: db.state });
      if (route === 'GET /api/enquiries') return json(200, db.leads);
      if (route === 'PUT /api/state') {
        if (body?.version !== db.version) return json(409, { error: 'Data changed elsewhere' });
        if (!body.state || !['props', 'rooms', 'res', 'inv', 'pay', 'log'].every(k => Array.isArray(body.state[k]))) {
          return json(400, { error: 'Invalid data' });
        }
        persist({ ...db, state: body.state, version: db.version + 1 });
        return json(200, { version: db.version });
      }
      return json(404, { error: 'Not found' });
    } catch (error) {
      // Avoid logging secrets or user payloads.
      console.error('API error:', error.code || error.name);
      return json(500, { error: 'Internal server error. Check runtime logs.' });
    }
  }
  return { api };
}

function createLocalServer(env = process.env) {
  const app = createApplication({ env });
  const PUBLIC = path.join(__dirname, 'public');
  const TYPES = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
    '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2'
  };
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) {
        const headers = new Headers();
        for (const [key, value] of Object.entries(req.headers)) {
          if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
        }
        const init = { method: req.method, headers };
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          init.body = Readable.toWeb(req); init.duplex = 'half';
        }
        const result = await app.api(new Request(url, init), url.pathname.slice(5).replace(/\/$/, ''), req.socket.remoteAddress);
        res.writeHead(result.status, Object.fromEntries(result.headers));
        return res.end(Buffer.from(await result.arrayBuffer()));
      }
      if (url.pathname === '/erp') { res.writeHead(301, { Location: '/erp/' }); return res.end(); }
      const pathname = decodeURIComponent(url.pathname);
      const file = path.resolve(PUBLIC, '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname));
      if (!file.startsWith(PUBLIC + path.sep) || !TYPES[path.extname(file).toLowerCase()]) {
        res.writeHead(404); return res.end('Not found');
      }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end('Not found'); }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()], 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' });
        res.end(req.method === 'HEAD' ? undefined : data);
      });
    } catch (err) {
      console.error('HTTP error:', err.code || err.name);
      if (!res.headersSent) res.writeHead(400);
      res.end('Bad request');
    }
  });
}
if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createLocalServer().listen(port, () => console.log(`Website http://localhost:${port}  ERP http://localhost:${port}/erp/`));
}
module.exports = { createApplication, createLocalServer, routes };
