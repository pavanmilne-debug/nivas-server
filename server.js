// NivasDesk server. No packages needed. Node 18 or newer.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { ADMIN_EMAIL, ADMIN_PASSWORD, PORT = 3000, NODE_ENV, TRUST_PROXY, USERS_JSON } = process.env;
const ownerEmail = ADMIN_EMAIL || 'admin@localhost';
const ownerPassword = ADMIN_PASSWORD || 'localhost-password';
if (NODE_ENV === 'production' && (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 10)) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters).'); process.exit(1);
}
const PUBLIC = path.join(__dirname, 'public');
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DATA, 'db.json');
fs.mkdirSync(DATA, { recursive: true });
// A damaged file stops the server here, so it is never silently replaced.
const db = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE)) : { version: 0, state: null, leads: [] };
function persist() {
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(db));
  if (fs.existsSync(FILE)) fs.copyFileSync(FILE, FILE + '.bak');
  fs.renameSync(FILE + '.tmp', FILE);
}
const salt = crypto.randomBytes(16);
const hash = p => crypto.scryptSync(String(p), salt, 32);
const defaultAccounts = [
  { email: ownerEmail, password: ownerPassword, role: 'Owner' },
  { email: 'manager@localhost', password: 'manager-password', role: 'Property manager' },
  { email: 'frontdesk@localhost', password: 'frontdesk-password', role: 'Front desk' },
  { email: 'accountant@localhost', password: 'accountant-password', role: 'Accountant' },
  { email: 'security@localhost', password: 'security-password', role: 'Security' },
  { email: 'housekeeping@localhost', password: 'housekeeping-password', role: 'Housekeeping' },
  { email: 'kitchen@localhost', password: 'kitchen-password', role: 'Kitchen' },
  { email: 'tenant@localhost', password: 'tenant-password', role: 'Resident' }
];
let extraAccounts = [];
if (USERS_JSON) {
  try { extraAccounts = JSON.parse(USERS_JSON); }
  catch (e) { console.error('USERS_JSON must contain valid JSON.'); process.exit(1); }
}
const accounts = [...defaultAccounts, ...extraAccounts].map(account => ({
  email: String(account.email || '').toLowerCase(),
  hash: hash(String(account.password || '')),
  role: String(account.role || '')
}));
const sessions = new Map(), hits = new Map();
function limited(key, max, ms) {
  const now = Date.now(), list = (hits.get(key) || []).filter(t => now - t < ms);
  list.push(now); hits.set(key, list); return list.length > max;
}
const send = (res, code, body, headers = {}) => {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
};
const readBody = req => new Promise((ok, no) => {
  let size = 0; const parts = [];
  req.on('data', c => { size += c.length; if (size > 5e6) { no(new Error('large')); req.destroy(); } else parts.push(c); });
  req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString())); } catch (e) { no(e); } });
});
const token = req => (/(?:^|; )sid=([a-f0-9]+)/.exec(req.headers.cookie || '') || [])[1];
const currentSession = req => sessions.get(token(req));
const signedIn = req => (currentSession(req)?.expiresAt || 0) > Date.now();
const cookie = (value, age) => `sid=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${NODE_ENV === 'production' ? '; Secure' : ''}`;

async function api(req, res, url) {
  const route = req.method + ' ' + url;
  const ip = (TRUST_PROXY && (req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress;
  if (req.method !== 'GET' && !String(req.headers['content-type']).startsWith('application/json')) return send(res, 415, { error: 'JSON only' });
  const body = req.method === 'GET' ? null : await readBody(req);

  if (route === 'POST /api/enquiries') {           // public: used by the website
    if (limited('e' + ip, 5, 36e5) || db.leads.length >= 2000) return send(res, 429, { error: 'Please try again later' });
    const { name, phone, branch, date } = body || {};
    if (typeof name !== 'string' || !name.trim() || name.length > 60 || !/^\d{10}$/.test(phone) ||
        typeof branch !== 'string' || branch.length > 40 || !/^\d{4}-\d\d-\d\d$/.test(date)) return send(res, 400, { error: 'Check the details' });
    db.leads.push({ ref: crypto.randomUUID(), name: name.trim(), phone, branch, date }); persist();
    return send(res, 201, { ok: true });
  }
  if (route === 'POST /api/login') {
    if (limited('l' + ip, 10, 9e5)) return send(res, 429, { error: 'Too many attempts. Wait 15 minutes.' });
    const email = String(body?.email || '').toLowerCase();
    const account = accounts.find(a => a.email === email);
    const passwordMatches = account && crypto.timingSafeEqual(hash(body?.password), account.hash);
    if (!passwordMatches) return send(res, 401, { error: 'Wrong email or password' });
    const id = crypto.randomBytes(32).toString('hex');
    sessions.set(id, { expiresAt: Date.now() + 288e5, role: account.role });
    return send(res, 200, { ok: true, role: account.role }, { 'Set-Cookie': cookie(id, 28800) });
  }
  if (!signedIn(req)) return send(res, 401, { error: 'Sign in first' });
  if (route === 'GET /api/me') return send(res, 200, { role: currentSession(req).role });
  if (route === 'POST /api/logout') { sessions.delete(token(req)); return send(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) }); }
  if (route === 'GET /api/state') return send(res, 200, { version: db.version, state: db.state });
  if (route === 'GET /api/enquiries') return send(res, 200, db.leads);
  if (route === 'PUT /api/state') {
    if (body.version !== db.version) return send(res, 409, { error: 'Data changed elsewhere' });
    if (!body.state || !['props', 'rooms', 'res', 'inv', 'pay', 'log'].every(k => Array.isArray(body.state[k]))) return send(res, 400, { error: 'Invalid data' });
    db.state = body.state; db.version++; persist();
    return send(res, 200, { version: db.version });
  }
  send(res, 404, { error: 'Not found' });
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };
http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url.startsWith('/api/')) return api(req, res, url).catch(() => { if (!res.headersSent) send(res, 400, { error: 'Bad request' }); });
  if (url === '/erp') { res.writeHead(301, { Location: '/erp/' }); return res.end(); }
  const file = path.join(PUBLIC, url.endsWith('/') ? url + 'index.html' : url);
  if (!file.startsWith(PUBLIC + path.sep) || !TYPES[path.extname(file)]) return send(res, 404, { error: 'Not found' });
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)], 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' });
    res.end(data);
  });
}).listen(PORT, () => console.log(`Website http://localhost:${PORT}  ERP http://localhost:${PORT}/erp/`));
