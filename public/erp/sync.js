// Connects the ERP to the server: real sign-in, saved data, website enquiries.
let version = 0, last = '', ready = false, busy = false;
const call = (url, method = 'GET', body) => fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
const appRender = render;
render = () => {
  if (role) return appRender();
  if (ready) { ready = false; call('/api/logout', 'POST', {}); localStorage.removeItem('cozy'); }
  document.querySelector('#app').innerHTML = `<form class="login card">
    <h1>NivasDesk</h1>
    <input name="email" type="email" placeholder="Email" required>
    <input name="password" type="password" placeholder="Password" required>
    <p class="bad"></p>
    <button class="p">Sign in</button>
    <details style="margin-top:12px;text-align:left">
      <summary>Available demo logins</summary>
      <small>
        Owner: admin@localhost / localhost-password<br>
        Property manager: manager@localhost / manager-password<br>
        Front desk: frontdesk@localhost / frontdesk-password<br>
        Accountant: accountant@localhost / accountant-password<br>
        Security: security@localhost / security-password<br>
        Housekeeping: housekeeping@localhost / housekeeping-password<br>
        Kitchen: kitchen@localhost / kitchen-password<br>
        Resident: tenant@localhost / tenant-password
      </small>
    </details>
  </form>`;
  const form = document.querySelector('.login');
  form.onsubmit = async e => {
    e.preventDefault();
    const r = await call('/api/login', 'POST', Object.fromEntries(new FormData(form)));
    if (r.ok) load((await r.json()).role); else form.querySelector('.bad').textContent = (await r.json()).error;
  };
};
async function load(loginRole) {
  const r = await call('/api/state');
  if (!r.ok) { role = 0; return render(); }
  const d = await r.json();
  version = d.version;
  S = d.state || S; last = d.state ? JSON.stringify(S) : '';
  if (!loginRole) {
    const me = await call('/api/me');
    if (!me.ok) { role = 0; return render(); }
    loginRole = (await me.json()).role;
  }
  const roleAliases = {
    'Tenant': 'Resident',
    'tenant': 'Resident',
    'Property Manager': 'Property manager',
    'Front Desk': 'Front desk'
  };
  role = roleAliases[loginRole] || loginRole;
  page = R[role]?.[0] || 'Overview';
  ready = true; render(); sync();
}
async function sync() {
  if (!ready || busy) return;
  busy = true;
  try {
    const r = await call('/api/enquiries');
    if (r.status === 401) { ready = false; role = 0; return render(); }
    S.lead = S.lead || [];
    let added = false;
    for (const x of await r.json()) if (!S.lead.some(l => l.ref === x.ref)) {
      S.lead.push({ id: nid(S.lead), ref: x.ref, n: x.name, ph: x.phone, room: x.branch, date: x.date, st: 'New' }); added = true;
    }
    const now = JSON.stringify(S);
    if (now !== last) {
      const put = await call('/api/state', 'PUT', { version, state: S });
      if (put.ok) { version = (await put.json()).version; last = now; }
      else if (put.status === 409) { alertBox('Data was changed on another screen. Reloading the latest copy; please redo your last change.'); await load(); }
      else alertBox('Could not save to the server.');
    }
    if (added && !document.querySelector('#d').open) render();
  } finally { busy = false; }
}
A.restore = () => form('Restore backup', [['t', 'Paste backup text']], v => {
  try {
    const d = JSON.parse(v.t);
    if (!['props', 'rooms', 'res', 'inv', 'pay', 'log'].every(k => Array.isArray(d[k]))) throw 0;
    S = d;
  } catch (e) { return 'Could not restore this backup.'; }
});
setInterval(sync, 3000);
role = 0; load();
