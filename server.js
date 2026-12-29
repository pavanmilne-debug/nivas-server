const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { ADMIN_EMAIL, ADMIN_PASSWORD, PORT = 3000, NODE_ENV, TRUST_PROXY } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
  throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters).');
}
const USE_POSTGRES = process.env.VERCEL === '1';
const postgres = USE_POSTGRES ? require('./lib/postgres').createPostgresStore(process.env.DATABASE_URL) : null;
const PUBLIC = path.join(__dirname, 'public');
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DATA, 'db.json');
let db;
if (!USE_POSTGRES) {
  fs.mkdirSync(DATA, { recursive: true });
  // A damaged file stops the server here, so it is never silently replaced.
  db = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { version: 0, state: null, leads: [] };
  db.accounts = db.accounts || [];
  db.passwordResets = db.passwordResets || [];
}
function persist() {
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(db));
  if (fs.existsSync(FILE)) fs.copyFileSync(FILE, FILE + '.bak');
  fs.renameSync(FILE + '.tmp', FILE);
}
const sessions = new Map(), hits = new Map();
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const ROLES = ['Owner', 'Property manager', 'Front desk', 'Accountant', 'Security', 'Housekeeping', 'Kitchen', 'Resident'];
const passwordRecord = password => {
  const salt = crypto.randomBytes(16).toString('hex');
  return { passwordSalt: salt, passwordHash: crypto.scryptSync(String(password), salt, 64).toString('hex') };
};
const verifyPassword = (password, account) => {
  const salt = account ? account.password_salt || account.passwordSalt : '00'.repeat(16);
  const expected = account ? account.password_hash || account.passwordHash : '00'.repeat(64);
  const actual = crypto.scryptSync(String(password || ''), salt, 64);
  return crypto.timingSafeEqual(actual, Buffer.from(expected, 'hex'));
};
const publicAccount = account => ({
  id: account.id,
  email: account.email,
  name: account.full_name || account.fullName || account.name,
  role: account.role,
  propertyId: account.property_id || account.propertyId || null,
  residentId: account.resident_id || account.residentId || null,
  active: account.active !== false
});

async function findAccount(email) {
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    const rows = await postgres.sql`SELECT * FROM nivas_users WHERE LOWER(email) = ${email.toLowerCase()}`;
    return rows[0];
  }
  return db.accounts.find(account => account.email.toLowerCase() === email.toLowerCase());
}
async function ensureOwner() {
  const existing = await findAccount(ADMIN_EMAIL);
  if (existing) {
    if (existing.role !== 'Owner') throw new Error('ADMIN_EMAIL must belong to an Owner account.');
    return;
  }
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    const password = passwordRecord(ADMIN_PASSWORD);
    await postgres.sql`INSERT INTO nivas_users
      (email, full_name, role, password_hash, password_salt)
      VALUES (${ADMIN_EMAIL.toLowerCase()}, 'Owner', 'Owner', ${password.passwordHash}, ${password.passwordSalt})
      ON CONFLICT DO NOTHING`;
  } else if (!db.accounts.some(account => account.role === 'Owner')) {
    db.accounts.push({
      id: crypto.randomUUID(), email: ADMIN_EMAIL.toLowerCase(), fullName: 'Owner', role: 'Owner',
      propertyId: null, residentId: null, active: true, ...passwordRecord(ADMIN_PASSWORD)
    });
    persist();
  }
}
async function listAccounts() {
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    return (await postgres.sql`SELECT id, email, full_name, role, property_id, resident_id, active
      FROM nivas_users ORDER BY created_at, id`).map(publicAccount);
  }
  return db.accounts.map(publicAccount);
}
async function createAccount(account) {
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    const rows = await postgres.sql`INSERT INTO nivas_users
      (email, full_name, role, property_id, resident_id, password_hash, password_salt)
      VALUES (${account.email}, ${account.name}, ${account.role}, ${account.propertyId},
        ${account.residentId}, ${account.passwordHash}, ${account.passwordSalt})
      ON CONFLICT DO NOTHING RETURNING id, email, full_name, role, property_id, resident_id, active`;
    return rows[0] ? publicAccount(rows[0]) : null;
  }
  if (db.accounts.some(item => item.email.toLowerCase() === account.email)) return null;
  const created = { id: crypto.randomUUID(), ...account, fullName: account.name, active: true };
  delete created.name;
  db.accounts.push(created);
  persist();
  return publicAccount(created);
}
async function setAccountActive(id, active) {
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    const rows = await postgres.sql`UPDATE nivas_users SET active = ${active}
      WHERE id = ${id} AND role <> 'Owner'
      RETURNING id`;
    return rows.length > 0;
  }
  const account = db.accounts.find(item => item.id === id);
  if (!account || account.role === 'Owner') return false;
  account.active = active;
  persist();
  return true;
}
async function setAccountPassword(id, password) {
  const credentials = passwordRecord(password);
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    const rows = await postgres.sql`
      WITH changed AS (
        UPDATE nivas_users SET password_hash = ${credentials.passwordHash},
          password_salt = ${credentials.passwordSalt}
        WHERE id = ${id} AND active
        RETURNING id
      ), deleted_resets AS (
        DELETE FROM nivas_password_resets WHERE account_id IN (SELECT id FROM changed)
        RETURNING account_id
      ), deleted_sessions AS (
        DELETE FROM nivas_sessions WHERE account_id IN (SELECT id FROM changed)
        RETURNING account_id
      )
      SELECT id FROM changed`;
    return rows.length > 0;
  }
  const target = db.accounts.find(item => item.id === id && item.active);
  if (!target) return false;
  Object.assign(target, credentials);
  db.passwordResets = db.passwordResets.filter(item => item.accountId !== id);
  await deleteAccountSessions(id);
  persist();
  return true;
}
async function saveResetToken(tokenHash, accountId, expires) {
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    await postgres.sql`DELETE FROM nivas_password_resets WHERE account_id = ${accountId}`;
    await postgres.sql`INSERT INTO nivas_password_resets (token_hash, account_id, expires_at)
      VALUES (${tokenHash}, ${accountId}, TO_TIMESTAMP(${expires / 1000}))`;
  } else {
    db.passwordResets = db.passwordResets.filter(item => item.accountId !== accountId);
    db.passwordResets.push({ tokenHash, accountId, expires });
    persist();
  }
}
async function finishPasswordReset(tokenHash, password) {
  const credentials = passwordRecord(password);
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    const rows = await postgres.sql`WITH valid AS (
        DELETE FROM nivas_password_resets
        WHERE token_hash = ${tokenHash} AND expires_at > NOW()
        RETURNING account_id
      )
      UPDATE nivas_users u SET password_hash = ${credentials.passwordHash},
        password_salt = ${credentials.passwordSalt}
      FROM valid WHERE u.id = valid.account_id AND u.active
      RETURNING u.id`;
    if (!rows.length) return null;
    await deleteAccountSessions(rows[0].id);
    return rows[0].id;
  }
  const reset = db.passwordResets.find(item => item.tokenHash === tokenHash && item.expires > Date.now());
  if (!reset) return null;
  const account = db.accounts.find(item => item.id === reset.accountId && item.active);
  db.passwordResets = db.passwordResets.filter(item => item !== reset);
  if (!account) { persist(); return null; }
  Object.assign(account, credentials);
  persist();
  await deleteAccountSessions(account.id);
  return account.id;
}

async function limited(key, max, ms) {
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    const hashedKey = digest(key);
    const rows = await postgres.sql`
      INSERT INTO nivas_rate_limits (rate_key, window_started, attempts)
      VALUES (${hashedKey}, NOW(), 1)
      ON CONFLICT (rate_key) DO UPDATE SET
        attempts = CASE
          WHEN nivas_rate_limits.window_started <= NOW() - (${ms}::double precision * INTERVAL '1 millisecond') THEN 1
          ELSE nivas_rate_limits.attempts + 1
        END,
        window_started = CASE
          WHEN nivas_rate_limits.window_started <= NOW() - (${ms}::double precision * INTERVAL '1 millisecond') THEN NOW()
          ELSE nivas_rate_limits.window_started
        END
      RETURNING attempts`;
    return Number(rows[0].attempts) > max;
  }
  const now = Date.now(), list = (hits.get(key) || []).filter(time => now - time < ms);
  list.push(now);
  hits.set(key, list);
  return list.length > max;
}

async function createSession(id, expires, accountId) {
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    await postgres.sql`INSERT INTO nivas_sessions (token_hash, expires_at, account_id)
      VALUES (${digest(id)}, TO_TIMESTAMP(${expires / 1000}), ${accountId})`;
  } else sessions.set(id, { expires, accountId });
}
async function getSession(id) {
  if (!id) return null;
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    const rows = await postgres.sql`SELECT u.id, u.email, u.full_name, u.role,
        u.property_id, u.resident_id, u.active
      FROM nivas_sessions s JOIN nivas_users u ON u.id = s.account_id
      WHERE s.token_hash = ${digest(id)} AND s.expires_at > NOW() AND u.active`;
    return rows[0] ? publicAccount(rows[0]) : null;
  }
  const session = sessions.get(id);
  if (!session || session.expires <= Date.now()) return null;
  const account = db.accounts.find(item => item.id === session.accountId && item.active);
  return account ? publicAccount(account) : null;
}
async function deleteSession(id) {
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    await postgres.sql`DELETE FROM nivas_sessions WHERE token_hash = ${digest(id)}`;
  } else sessions.delete(id);
}
async function deleteAccountSessions(accountId) {
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    await postgres.sql`DELETE FROM nivas_sessions WHERE account_id = ${accountId}`;
  } else {
    for (const [tokenValue, session] of sessions) if (session.accountId === accountId) sessions.delete(tokenValue);
  }
}
async function getState() {
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    const rows = await postgres.sql`SELECT version, state FROM nivas_app_state WHERE id = 1`;
    return rows[0];
  }
  return { version: db.version, state: db.state };
}
const STATE_ARRAYS = ['props', 'rooms', 'res', 'inv', 'pay', 'exp', 'book', 'tick', 'meter', 'task',
  'vis', 'meals', 'staff', 'stock', 'inc', 'leave', 'parcel', 'rate', 'vendor', 'lead', 'log', 'done', 'note'];
const ROLE_READ = {
  'Property manager': STATE_ARRAYS.concat(['plates', 'block', 'exits', 'roll']),
  'Front desk': ['props', 'rooms', 'res', 'book', 'vis', 'note', 'lead', 'log'],
  Accountant: ['props', 'rooms', 'res', 'inv', 'pay', 'exp', 'exits', 'done', 'log'],
  Security: ['props', 'rooms', 'res', 'vis', 'inc', 'roll', 'log'],
  Housekeeping: ['props', 'rooms', 'tick', 'task', 'block', 'log'],
  Kitchen: ['meals', 'plates', 'rate', 'log'],
  Resident: ['props', 'rooms', 'res', 'inv', 'tick', 'note', 'leave', 'rate', 'log']
};
const ROLE_WRITE = {
  'Property manager': ['rooms', 'res', 'inv', 'book', 'tick', 'task', 'block', 'exits', 'done', 'log',
    'staff', 'stock', 'note', 'inc', 'leave', 'roll', 'parcel', 'rate', 'lead', 'vendor'],
  'Front desk': ['res', 'inv', 'book', 'vis', 'lead', 'note', 'log'],
  Accountant: ['inv', 'pay', 'exp', 'log'],
  Security: ['vis', 'inc', 'roll', 'log'],
  Housekeeping: ['tick', 'task', 'block', 'log'],
  Kitchen: ['meals', 'plates', 'rate', 'log'],
  Resident: ['tick', 'leave', 'rate', 'log']
};
function stateForAccount(state, account) {
  if (!state || account.role === 'Owner') return state;
  const readable = new Set(ROLE_READ[account.role] || []);
  const propertyId = account.propertyId == null ? null : Number(account.propertyId);
  const residentId = account.residentId == null ? null : Number(account.residentId);
  const rooms = (state.rooms || []).filter(room => propertyId !== null && Number(room.p) === propertyId);
  const roomIds = new Set(rooms.map(room => Number(room.id)));
  const residents = (state.res || []).filter(resident => residentId !== null
    ? Number(resident.id) === residentId
    : roomIds.has(Number(resident.r)));
  const residentIds = new Set(residents.map(resident => Number(resident.id)));
  const invoices = (state.inv || []).filter(invoice => residentIds.has(Number(invoice.res)));
  const invoiceIds = new Set(invoices.map(invoice => Number(invoice.id)));
  const inRoom = id => roomIds.has(Number(id));
  const inResident = id => residentIds.has(Number(id));
  const scoped = {
    props: (state.props || []).filter(item => propertyId !== null && Number(item.id) === propertyId),
    rooms,
    res: residents,
    inv: invoices,
    pay: (state.pay || []).filter(item => invoiceIds.has(Number(item.inv))),
    exp: (state.exp || []).filter(item => propertyId !== null && Number(item.p) === propertyId),
    book: (state.book || []).filter(item => inRoom(item.r)),
    tick: (state.tick || []).filter(item => inRoom(item.r)),
    meter: (state.meter || []).filter(item => inRoom(item.r)),
    task: (state.task || []).filter(item => propertyId !== null && Number(item.p) === propertyId),
    vis: (state.vis || []).filter(item => inResident(item.res)),
    staff: (state.staff || []).filter(item => propertyId !== null && Number(item.p) === propertyId),
    stock: (state.stock || []).filter(item => propertyId !== null && Number(item.p) === propertyId),
    inc: (state.inc || []).filter(item => propertyId !== null && Number(item.p) === propertyId),
    leave: (state.leave || []).filter(item => inResident(item.res)),
    parcel: (state.parcel || []).filter(item => inResident(item.res)),
    lead: account.role === 'Front desk' || account.role === 'Property manager'
      ? (state.lead || []).filter(item => inAccountScope('lead', item, state, account)) : [],
    vendor: state.vendor || [],
    done: (state.done || []).filter(item => inAccountScope('done', item, state, account)),
    log: [],
    note: state.note || [],
    meals: state.meals || [],
    plates: state.plates || {},
    rate: state.rate || [],
    block: Object.fromEntries(Object.entries(state.block || {}).filter(([key]) => inRoom(key.split('-')[0]))),
    exits: Object.fromEntries(Object.entries(state.exits || {}).filter(([id]) => inResident(id))),
    roll: Object.fromEntries(Object.entries(state.roll || {}).map(([date, values]) =>
      [date, Object.fromEntries(Object.entries(values).filter(([id]) => inResident(id))) ]))
  };
  const result = {};
  for (const key of Object.keys(state)) {
    if (!readable.has(key)) {
      result[key] = STATE_ARRAYS.includes(key) ? [] : ['block', 'exits', 'roll', 'plates'].includes(key) ? {} : undefined;
      continue;
    }
    result[key] = Object.prototype.hasOwnProperty.call(scoped, key) ? scoped[key] : state[key];
  }
  for (const key of STATE_ARRAYS) if (!(key in result)) result[key] = [];
  for (const key of ['block', 'exits', 'roll', 'plates']) if (!(key in result)) result[key] = {};
  if (!readable.has('res')) result.res = [];
  if (!readable.has('props')) result.props = [];
  if (!readable.has('rooms')) result.rooms = [];
  if (!['Owner', 'Property manager', 'Front desk', 'Resident'].includes(account.role)) {
    result.res = (result.res || []).map(resident => ({ ...resident, ph: '' }));
  }
  return result;
}
function inAccountScope(key, item, state, account) {
  if (account.role === 'Owner') return true;
  if (account.role === 'Resident') {
    if (key === 'res') return Number(item.id) === Number(account.residentId);
    if (key === 'inv') return Number(item.res) === Number(account.residentId);
    if (key === 'tick') return (state.res || []).some(resident =>
      Number(resident.id) === Number(account.residentId) && Number(resident.r) === Number(item.r));
    if (key === 'leave') return Number(item.res) === Number(account.residentId);
    return false;
  }
  const propertyId = Number(account.propertyId);
  if (!Number.isInteger(propertyId)) return false;
  if (key === 'lead') {
    const property = (state.props || []).find(item => Number(item.id) === propertyId);
    const branch = String(item.branch || item.room || '').toLowerCase();
    return !!property && [property.n, property.addr].filter(Boolean)
      .some(value => branch.includes(String(value).toLowerCase()));
  }
  if (key === 'done') return (state.res || []).some(resident =>
    Number(resident.id) === Number(item.res) &&
    (state.rooms || []).some(room => Number(room.id) === Number(resident.r) && Number(room.p) === propertyId));
  if (key === 'props') return Number(item.id) === propertyId;
  if (key === 'rooms' || key === 'exp' || key === 'task' || key === 'staff' ||
      key === 'stock' || key === 'inc') return Number(item.p) === propertyId;
  if (key === 'res' || key === 'book' || key === 'tick' || key === 'meter') {
    const roomId = key === 'res' ? item.r : item.r;
    return (state.rooms || []).some(room => Number(room.id) === Number(roomId) && Number(room.p) === propertyId);
  }
  if (key === 'inv') return (state.res || []).some(resident =>
    Number(resident.id) === Number(item.res) &&
    (state.rooms || []).some(room => Number(room.id) === Number(resident.r) && Number(room.p) === propertyId));
  if (key === 'pay') return (state.inv || []).some(invoice => Number(invoice.id) === Number(item.inv) &&
    inAccountScope('inv', invoice, state, account));
  if (key === 'vis' || key === 'parcel' || key === 'leave') return (state.res || []).some(resident =>
    Number(resident.id) === Number(item.res) &&
    (state.rooms || []).some(room => Number(room.id) === Number(resident.r) && Number(room.p) === propertyId));
  return false;
}
function mergeAccountState(current, incoming, account) {
  if (account.role === 'Owner') return incoming;
  const merged = { ...(current || {}) };
  const scopeState = { ...(current || {}), ...incoming };
  const writable = new Set(ROLE_WRITE[account.role] || []);
  for (const key of writable) {
    if (!(key in incoming)) continue;
    if (Array.isArray(incoming[key])) {
      const existing = Array.isArray(merged[key]) ? merged[key] : [];
      if (key === 'leave' && account.role === 'Resident') {
        const existingIds = new Set(existing.map(item => String(item.id)));
        const additions = [];
        for (const item of incoming[key]) {
          const id = item && item.id != null ? String(item.id) : '';
          if (!id || existingIds.has(id) || item.st !== 'Pending' ||
              !inAccountScope(key, item, scopeState, account)) continue;
          existingIds.add(id);
          additions.push(item);
        }
        merged[key] = [...existing, ...additions];
      } else if (key === 'inc' && account.role === 'Security') {
        const existingIds = new Set(existing.map(item => String(item.id)));
        const additions = [];
        for (const item of incoming[key]) {
          const id = item && item.id != null ? String(item.id) : '';
          if (!id || existingIds.has(id) || item.st !== 'Open' ||
              !inAccountScope(key, item, scopeState, account)) continue;
          existingIds.add(id);
          additions.push(item);
        }
        merged[key] = [...existing, ...additions];
      } else if (key === 'log' || key === 'rate') {
        const unique = new Map([...existing, ...incoming[key]].map(item => [JSON.stringify(item), item]));
        merged[key] = [...unique.values()].slice(-1000);
      } else if (['note', 'vendor', 'meals'].includes(key)) {
        merged[key] = incoming[key];
      } else if (!(ROLE_READ[account.role] || []).includes(key)) {
        const additions = incoming[key].filter(item => inAccountScope(key, item, scopeState, account));
        const unique = new Map([...existing, ...additions].map(item =>
          [item && item.id != null ? String(item.id) : JSON.stringify(item), item]));
        merged[key] = [...unique.values()];
      } else {
        merged[key] = existing.filter(item => !inAccountScope(key, item, scopeState, account))
          .concat(incoming[key].filter(item => inAccountScope(key, item, scopeState, account)));
      }
    } else if (key === 'block' || key === 'exits') {
      const existing = { ...(merged[key] || {}) };
      const incomingValues = incoming[key] || {};
      const scopeKey = key === 'block' ? 'rooms' : 'res';
      const inScope = rawId => key === 'block'
        ? inAccountScope(scopeKey, { id: Number(String(rawId).split('-')[0]), p: account.propertyId }, scopeState, account)
        : inAccountScope(scopeKey, { id: Number(rawId), r: (scopeState.res || []).find(item => Number(item.id) === Number(rawId))?.r }, scopeState, account);
      for (const rawId of Object.keys(existing)) if (inScope(rawId)) delete existing[rawId];
      for (const [rawId, value] of Object.entries(incomingValues)) if (inScope(rawId)) existing[rawId] = value;
      merged[key] = existing;
    } else if (key === 'roll' && account.role !== 'Resident') {
      const existing = Object.fromEntries(Object.entries(merged.roll || {}).map(([date, values]) => [date, { ...values }]));
      for (const [date, values] of Object.entries(incoming.roll || {})) {
        existing[date] = existing[date] || {};
        for (const id of Object.keys(existing[date])) {
          if (inAccountScope('res', { id: Number(id), r: (scopeState.res || []).find(item => Number(item.id) === Number(id))?.r }, scopeState, account)) {
            delete existing[date][id];
          }
        }
        for (const [id, value] of Object.entries(values)) {
          if (inAccountScope('res', { id: Number(id), r: (scopeState.res || []).find(item => Number(item.id) === Number(id))?.r }, scopeState, account)) {
            existing[date][id] = value;
          }
        }
      }
      merged.roll = existing;
    } else if (['plates'].includes(key)) {
      merged[key] = incoming[key];
    }
  }
  return merged;
}
async function countLeads() {
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    const rows = await postgres.sql`SELECT COUNT(*) AS count FROM nivas_enquiries`;
    return Number(rows[0].count);
  }
  return db.leads.length;
}
async function getLeads(account) {
  if (account.role !== 'Owner') {
    const current = await getState();
    const property = (current.state && current.state.props || [])
      .find(item => Number(item.id) === Number(account.propertyId));
    if (!property) return [];
    if (USE_POSTGRES) {
      await postgres.ensureReady();
      return postgres.sql`SELECT ref, name, phone, branch, TO_CHAR(date, 'YYYY-MM-DD') AS date
        FROM nivas_enquiries
        WHERE (${!!property.n} AND LOWER(branch) LIKE ${'%' + String(property.n || '').toLowerCase() + '%'})
          OR (${!!property.addr} AND LOWER(branch) LIKE ${'%' + String(property.addr || '').toLowerCase() + '%'})
        ORDER BY id`;
    }
    return db.leads.filter(item => inAccountScope('lead', item, current.state, account));
  }
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    return postgres.sql`SELECT ref, name, phone, branch, TO_CHAR(date, 'YYYY-MM-DD') AS date
      FROM nivas_enquiries ORDER BY id`;
  }
  return db.leads;
}
async function addLead(lead) {
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    await postgres.sql`INSERT INTO nivas_enquiries (ref, name, phone, branch, date)
      VALUES (${lead.ref}::uuid, ${lead.name}, ${lead.phone}, ${lead.branch}, ${lead.date})`;
  } else {
    db.leads.push(lead);
    persist();
  }
}
async function updateState(version, state, account) {
  const current = await getState();
  if (Number(current.version) !== version) return null;
  const mergedState = mergeAccountState(current.state || {}, state, account);
  if (USE_POSTGRES) {
    await postgres.ensureReady();
    const rows = await postgres.sql`UPDATE nivas_app_state
      SET state = ${JSON.stringify(mergedState)}::jsonb, version = version + 1
      WHERE id = 1 AND version = ${version}
      RETURNING version`;
    return rows[0] && Number(rows[0].version);
  }
  if (version !== db.version) return null;
  db.state = mergedState;
  db.version++;
  persist();
  return db.version;
}

const send = (res, code, body, headers = {}) => {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
};
class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
async function readBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
      try { return JSON.parse(req.body.toString()); }
      catch { throw new RequestError(400, 'Invalid JSON'); }
    }
    return req.body;
  }
  return new Promise((resolve, reject) => {
    let size = 0, settled = false;
    const parts = [];
    req.on('data', chunk => {
      if (settled) return;
      size += chunk.length;
      if (size > 5e6) {
        settled = true;
        reject(new RequestError(413, 'Request body too large'));
        req.resume();
      } else parts.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      try { resolve(JSON.parse(Buffer.concat(parts).toString())); }
      catch { reject(new RequestError(400, 'Invalid JSON')); }
    });
    req.on('error', error => { if (!settled) reject(error); });
  });
}
const token = req => (/(?:^|; )sid=([a-f0-9]+)/.exec(req.headers.cookie || '') || [])[1];
const cookie = (value, age) => `sid=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${NODE_ENV === 'production' || USE_POSTGRES ? '; Secure' : ''}`;
const validDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00.000Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};
const htmlEscape = value => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
async function sendPasswordResetEmail(account, tokenValue) {
  const apiKey = process.env.RESEND_API_KEY, from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) throw new RequestError(503, 'Password recovery email is not configured. Contact the owner.');
  const baseUrl = (process.env.APP_URL || (USE_POSTGRES ? 'https://nivas-server59.vercel.app' : `http://localhost:${PORT}`)).replace(/\/+$/, '');
  const resetUrl = `${baseUrl}/erp/?reset=${encodeURIComponent(tokenValue)}`;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [account.email],
      subject: 'Reset your NivasDesk password',
      html: `<p>Hello ${htmlEscape(account.full_name || account.fullName)},</p>
        <p>Use the link below to reset your NivasDesk password. It expires in 15 minutes.</p>
        <p><a href="${htmlEscape(resetUrl)}">Reset password</a></p>
        <p>If you did not request this, you can ignore this email.</p>`
    })
  });
  if (!response.ok) {
    console.error('Password reset email provider rejected the request:', response.status);
    throw new RequestError(502, 'Password reset email could not be sent. Check the mail provider configuration.');
  }
}
function validateAccountInput(body, state) {
  if (!body || typeof body.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) ||
      typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 80 ||
      !ROLES.includes(body.role) || typeof body.password !== 'string' || body.password.length < 12) {
    throw new RequestError(400, 'Enter a name, valid email, role, and password of at least 12 characters.');
  }
  let propertyId = body.propertyId == null || body.propertyId === '' ? null : Number(body.propertyId);
  let residentId = body.residentId == null || body.residentId === '' ? null : Number(body.residentId);
  if (body.role === 'Resident') {
    const resident = (state && state.res || []).find(item => Number(item.id) === residentId && item.st !== 'Left');
    if (!resident) throw new RequestError(400, 'Choose an active resident for this account.');
    const room = (state.rooms || []).find(item => Number(item.id) === Number(resident.r));
    if (!room) throw new RequestError(400, 'The resident must be assigned to a room first.');
    propertyId = Number(room.p);
  } else if (body.role !== 'Owner') {
    if (!Number.isInteger(propertyId) || !(state && state.props || []).some(item => Number(item.id) === propertyId)) {
      throw new RequestError(400, 'Choose a property for this account.');
    }
    residentId = null;
  } else {
    propertyId = null;
    residentId = null;
  }
  return {
    email: body.email.trim().toLowerCase(),
    name: body.name.trim(),
    role: body.role,
    propertyId,
    residentId,
    ...passwordRecord(body.password)
  };
}

async function api(req, res, url) {
  const route = req.method + ' ' + url;
  const forwarded = req.headers['x-forwarded-for'];
  const ip = (TRUST_PROXY && forwarded && forwarded.split(',').pop().trim()) || req.socket.remoteAddress || 'unknown';
  if (req.method !== 'GET' && !String(req.headers['content-type']).startsWith('application/json')) {
    return send(res, 415, { error: 'JSON only' });
  }
  const body = req.method === 'GET' ? null : await readBody(req);
  await ensureOwner();

  if (route === 'POST /api/enquiries') {
    if (await limited('e' + ip, 5, 36e5) || await countLeads() >= 2000) {
      return send(res, 429, { error: 'Please try again later' });
    }
    const { name, phone, branch, date } = body || {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 60 || !/^\d{10}$/.test(phone) ||
        typeof branch !== 'string' || branch.length > 40 || !validDate(date)) {
      return send(res, 400, { error: 'Check the details' });
    }
    await addLead({ ref: crypto.randomUUID(), name: name.trim(), phone, branch, date });
    return send(res, 201, { ok: true });
  }
  if (route === 'POST /api/login') {
    if (await limited('l' + ip, 10, 9e5)) return send(res, 429, { error: 'Too many attempts. Wait 15 minutes.' });
    const account = body && typeof body.email === 'string' ? await findAccount(body.email.trim()) : null;
    if (!verifyPassword(body && body.password, account) || !account || !account.active) {
      return send(res, 401, { error: 'Wrong email or password' });
    }
    const id = crypto.randomBytes(32).toString('hex');
    await createSession(id, Date.now() + 288e5, account.id);
    return send(res, 200, { ok: true, account: publicAccount(account) }, { 'Set-Cookie': cookie(id, 28800) });
  }
  if (route === 'POST /api/forgot-password') {
    if (await limited('f' + ip, 5, 36e5)) return send(res, 429, { error: 'Too many requests. Try again later.' });
    if (!body || typeof body.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
      return send(res, 400, { error: 'Enter a valid email address.' });
    }
    if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
      throw new RequestError(503, 'Password recovery email is not configured. Contact the owner.');
    }
    const account = await findAccount(body.email.trim());
    if (account && account.active) {
      const resetToken = crypto.randomBytes(32).toString('hex');
      await saveResetToken(digest(resetToken), account.id, Date.now() + 15 * 60 * 1000);
      await sendPasswordResetEmail(account, resetToken);
    }
    return send(res, 200, { ok: true, message: 'If the account exists, a password reset link will arrive shortly.' });
  }
  if (route === 'POST /api/reset-password') {
    if (await limited('r' + ip, 10, 9e5)) return send(res, 429, { error: 'Too many reset attempts. Try again later.' });
    if (!body || typeof body.token !== 'string' || !/^[a-f0-9]{64}$/.test(body.token) ||
        typeof body.password !== 'string' || body.password.length < 12) {
      return send(res, 400, { error: 'Use a valid reset link and a password of at least 12 characters.' });
    }
    const accountId = await finishPasswordReset(digest(body.token), body.password);
    if (!accountId) return send(res, 400, { error: 'This reset link is invalid or expired. Request a new one.' });
    return send(res, 200, { ok: true });
  }
  const sessionId = token(req);
  const account = await getSession(sessionId);
  if (!account) return send(res, 401, { error: 'Sign in first' });
  if (route === 'POST /api/logout') {
    await deleteSession(sessionId);
    return send(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
  }
  if (route === 'GET /api/state') {
    const current = await getState();
    return send(res, 200, {
      version: Number(current.version),
      state: stateForAccount(current.state, account),
      account: publicAccount(account)
    });
  }
  if (route === 'GET /api/accounts') {
    if (account.role !== 'Owner') return send(res, 403, { error: 'Only an owner can manage accounts.' });
    return send(res, 200, await listAccounts());
  }
  if (route === 'POST /api/accounts') {
    if (account.role !== 'Owner') return send(res, 403, { error: 'Only an owner can manage accounts.' });
    const current = await getState();
    const input = validateAccountInput(body, current.state);
    const created = await createAccount(input);
    if (!created) return send(res, 409, { error: 'An account with that email already exists.' });
    return send(res, 201, created);
  }
  if (route === 'POST /api/accounts/status') {
    if (account.role !== 'Owner') return send(res, 403, { error: 'Only an owner can manage accounts.' });
    if (!body || (typeof body.id !== 'string' && !Number.isInteger(body.id)) || typeof body.active !== 'boolean') {
      return send(res, 400, { error: 'Choose an account and active status.' });
    }
    if (String(body.id) === String(account.id) && !body.active) {
      return send(res, 400, { error: 'You cannot disable your own account.' });
    }
    const accountId = USE_POSTGRES ? Number(body.id) : body.id;
    if (USE_POSTGRES && (!Number.isSafeInteger(accountId) || accountId < 1)) {
      return send(res, 400, { error: 'Choose a valid account.' });
    }
    if (!USE_POSTGRES && (typeof accountId !== 'string' || !/^[a-f0-9-]{36}$/i.test(accountId))) {
      return send(res, 400, { error: 'Choose a valid account.' });
    }
    if (!await setAccountActive(accountId, body.active)) return send(res, 404, { error: 'Account not found or cannot be changed.' });
    return send(res, 200, { ok: true });
  }
  if (route === 'POST /api/accounts/password') {
    if (account.role !== 'Owner') return send(res, 403, { error: 'Only an owner can manage account passwords.' });
    if (!body || (typeof body.id !== 'string' && !Number.isInteger(body.id)) ||
        typeof body.password !== 'string' || body.password.length < 12 || body.password.length > 128) {
      return send(res, 400, { error: 'Choose an account and a password of 12 to 128 characters.' });
    }
    const accountId = USE_POSTGRES ? Number(body.id) : body.id;
    if (USE_POSTGRES && (!Number.isSafeInteger(accountId) || accountId < 1)) {
      return send(res, 400, { error: 'Choose a valid account.' });
    }
    if (!USE_POSTGRES && (typeof accountId !== 'string' || !/^[a-f0-9-]{36}$/i.test(accountId))) {
      return send(res, 400, { error: 'Choose a valid account.' });
    }
    if (!await setAccountPassword(accountId, body.password)) {
      return send(res, 404, { error: 'Active account not found.' });
    }
    return send(res, 200, { ok: true }, String(accountId) === String(account.id) ? { 'Set-Cookie': cookie('', 0) } : {});
  }
  if (route === 'GET /api/enquiries') {
    if (!['Owner', 'Property manager', 'Front desk'].includes(account.role)) {
      return send(res, 403, { error: 'Your role cannot access enquiries.' });
    }
    return send(res, 200, await getLeads(account));
  }
  if (route === 'PUT /api/state') {
    if (!body || !Number.isInteger(body.version) || !body.state ||
        !['props', 'rooms', 'res', 'inv', 'pay', 'log'].every(key => Array.isArray(body.state[key]))) {
      return send(res, 400, { error: 'Invalid data' });
    }
    if (account.role !== 'Owner' && !(ROLE_WRITE[account.role] || []).length) {
      return send(res, 403, { error: 'Your role cannot change application data.' });
    }
    const version = await updateState(body.version, body.state, account);
    if (version === null || version === undefined) return send(res, 409, { error: 'Data changed elsewhere' });
    return send(res, 200, { version });
  }
  return send(res, 404, { error: 'Not found' });
}

async function handleApi(req, res) {
  const requestUrl = new URL(req.url, 'http://localhost');
  const routedPath = (req.query && req.query.route) || requestUrl.searchParams.get('route');
  const url = routedPath && requestUrl.pathname === '/api' ? '/api/' + routedPath : requestUrl.pathname;
  try {
    await api(req, res, url);
  } catch (error) {
    if (error instanceof RequestError) return send(res, error.status, { error: error.message });
    console.error('API request failed:', error);
    if (!res.headersSent) send(res, 500, { error: 'Internal server error' });
  }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };
function handleRequest(req, res) {
  const url = req.url.split('?')[0];
  if (url === '/api' || url.startsWith('/api/')) return handleApi(req, res);
  if (url === '/erp') { res.writeHead(301, { Location: '/erp/' }); return res.end(); }
  const file = path.join(PUBLIC, url.endsWith('/') ? url + 'index.html' : url);
  if (!file.startsWith(PUBLIC + path.sep) || !TYPES[path.extname(file)]) return send(res, 404, { error: 'Not found' });
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)], 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' });
    res.end(data);
  });
}

module.exports = handleRequest;
if (require.main === module) {
  http.createServer(handleRequest).listen(PORT, () => console.log(`Website http://localhost:${PORT}  ERP http://localhost:${PORT}/erp/`));
}
