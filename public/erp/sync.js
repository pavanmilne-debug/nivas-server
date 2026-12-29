// Connects the ERP to the server: real sign-in, saved data, website enquiries.
let version = 0, last = '', ready = false, busy = false, account = null, loginNotice = '';
let demoMode = false, originalState = null;
const DEMO_DATA_VERSION = 2;
const DEMO_ARRAY_KEYS = ['props', 'rooms', 'res', 'inv', 'pay', 'exp', 'book', 'tick', 'meter', 'task',
  'vis', 'meals', 'done', 'leave', 'rate', 'parcel', 'note', 'stock', 'inc', 'staff', 'vendor', 'lead', 'log'];
window.__nivasDemoMode = false;
window.__nivasDemoStorageKey = null;
const call = (url, method = 'GET', body) => fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
const errorText = async (response, fallback) => {
  try { return (await response.json()).error || fallback; }
  catch { return fallback; }
};
const DEMO_ROLE_GROUPS = [
  { title: 'Leadership', icon: '👑', roles: [
    { role: 'Owner', label: 'Owner', description: 'All demo properties and operations', icon: '🏛️' }
  ] },
  { title: 'Property team', icon: '🏨', roles: [
    { role: 'Property manager', label: 'Management', description: 'Daily operations and property oversight', icon: '🧭' },
    { role: 'Front desk', label: 'Front desk', description: 'Enquiries, bookings and check-ins', icon: '🛎️' },
    { role: 'Accountant', label: 'Accountant', description: 'Rent, expenses and reports', icon: '💳' }
  ] },
  { title: 'Resident experience', icon: '🏡', roles: [
    { role: 'Resident', label: 'Resident', description: 'Personal portal, invoices and requests', icon: '🪴' }
  ] },
  { title: 'Facilities and safety', icon: '🧰', roles: [
    { role: 'Security', label: 'Security', description: 'Visitor logs, safety reports and shift checks', icon: '🛡️' },
    { role: 'Housekeeping', label: 'Housekeeping', description: 'Cleaning schedules and room readiness', icon: '✨' },
    { role: 'Kitchen', label: 'Kitchen', description: 'Meals and daily operations', icon: '🍲' }
  ] }
];
function upgradeDemoState(saved) {
  if (saved.fresh) return { ...saved, demoDataVersion: DEMO_DATA_VERSION };
  const sample = seed();
  for (const key of Object.keys(sample)) {
    const defaults = sample[key], previous = saved[key];
    if (Array.isArray(defaults)) {
      if (key === 'meals') {
        sample[key] = Array.isArray(previous) ? previous : defaults;
        continue;
      }
      let existing = Array.isArray(previous) ? previous : [];
      if (key === 'staff') {
        const defaultNames = new Set(['Staff A', 'Staff B', 'Staff C']);
        existing = existing.map(item => defaultNames.has(item.n)
          ? defaults.find(seedItem => seedItem.id === item.id) || item : item);
      }
      const seen = new Set(existing.map(item => item && item.id != null
        ? `id:${item.id}` : `value:${JSON.stringify(item)}`));
      sample[key] = existing.concat(defaults.filter(item => {
        const identity = item && item.id != null ? `id:${item.id}` : `value:${JSON.stringify(item)}`;
        if (seen.has(identity)) return false;
        seen.add(identity);
        return true;
      }));
    } else if (key === 'roll') {
      sample.roll = { ...defaults };
      for (const [date, values] of Object.entries(previous || {})) {
        sample.roll[date] = { ...(sample.roll[date] || {}), ...values };
      }
    } else if (defaults && typeof defaults === 'object') {
      sample[key] = { ...defaults, ...(previous || {}) };
    } else if (Object.prototype.hasOwnProperty.call(saved, key)) {
      sample[key] = previous;
    }
  }
  for (const [key, value] of Object.entries(saved)) {
    if (!(key in sample) && key !== 'demoDataVersion') sample[key] = value;
  }
  sample.demoDataVersion = DEMO_DATA_VERSION;
  return sample;
}
function startDemo(roleName) {
  const selection = DEMO_ROLE_GROUPS.flatMap(group => group.roles).find(item => item.role === roleName);
  if (!selection) return;
  if (!demoMode) originalState = S;
  const storageKey = `cozy-demo-${roleName.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  window.__nivasDemoMode = true;
  window.__nivasDemoStorageKey = storageKey;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && DEMO_ARRAY_KEYS.some(key => !Array.isArray(saved[key]))) {
      throw new Error('Demo data is incomplete.');
    }
    S = !saved ? seed() : saved.demoDataVersion === DEMO_DATA_VERSION ? saved : upgradeDemoState(saved);
  } catch (error) {
    console.warn('Invalid local demo data; starting with the sample dataset.', error);
    S = seed();
  }
  S.demoDataVersion = DEMO_DATA_VERSION;
  demoMode = true;
  account = {
    id: `demo-${roleName.toLowerCase().replace(/[^a-z]+/g, '-')}`,
    email: `${roleName.toLowerCase().replace(/[^a-z]+/g, '.')}@demo.invalid`,
    name: `Demo ${selection.label}`,
    role: roleName,
    propertyId: roleName === 'Owner' ? null : 2,
    residentId: roleName === 'Resident' ? 5 : null,
    active: true
  };
  role = roleName;
  prop = Number(account.propertyId || 0);
  if (roleName === 'Resident') {
    me = Number(account.residentId);
    const resident = S.res.find(item => item.id === me);
    const roomId = resident && resident.r;
    const invoiceIds = new Set(S.inv.filter(item => item.res === me).map(item => item.id));
    S.props = S.props.filter(item => item.id === 2);
    S.rooms = S.rooms.filter(item => item.id === roomId);
    S.res = resident ? [resident] : [];
    S.inv = S.inv.filter(item => item.res === me);
    S.pay = S.pay.filter(item => invoiceIds.has(item.inv));
    S.tick = S.tick.filter(item => item.r === roomId);
    S.vis = S.vis.filter(item => item.res === me);
  }
  page = (R[roleName] || [])[0] || 'Overview';
  version = 0;
  ready = true;
  busy = false;
  last = JSON.stringify(S);
  render();
}
function syncError(message) {
  let status = document.querySelector('#sync-error');
  if (!status) {
    status = document.createElement('p');
    status.id = 'sync-error';
    status.className = 'bad card';
    document.querySelector('#app').prepend(status);
  }
  status.textContent = message;
}
function renderLogin() {
  const groups = DEMO_ROLE_GROUPS.map(group => `<section class="demo-group"><h2><span class="demo-group-mark" aria-hidden="true">${group.icon}</span>${group.title}</h2><div class="demo-role-list">${group.roles.map(item =>
    `<button type="button" class="demo-role" data-demo-role="${item.role}"><span class="demo-role-icon" aria-hidden="true">${item.icon}</span><span class="demo-role-copy"><b>${item.label}</b><small>${item.description}</small></span><span class="demo-role-action">Sign in <span aria-hidden="true">↗</span></span></button>`
  ).join('')}</div></section>`).join('');
  document.querySelector('#app').innerHTML = `<div class="login-page"><header class="login-heading"><span class="login-brand-mark" aria-hidden="true">✦</span><div class="login-heading-copy"><p class="eyebrow">NIVASDESK · PROPERTY STUDIO</p><h1>NivasDesk</h1><p class="muted">A calmer, more considered way to run your properties.</p></div></header><div class="login-layout"><section class="demo-directory"><h2>Explore by role</h2><p class="muted">Choose a role to enter the demo. All sample data is synthetic; demo changes stay in this browser.</p><div class="demo-groups">${groups}</div></section><aside class="login-side"><form class="login card" id="login-form"><h2>🔐 Team sign in</h2><p class="muted">For your own account</p>${loginNotice ? `<p class="success">${loginNotice}</p>` : ''}<input name="email" type="email" autocomplete="username" placeholder="✉ Email address" required><input name="password" type="password" autocomplete="current-password" placeholder="🔒 Password" required><p class="bad"></p><button class="p">Sign in <span aria-hidden="true">↗</span></button><button type="button" class="link" id="forgot-toggle">Forgot password?</button></form><div class="card demo-note"><b>✦ How the demo works</b><p class="muted">Each role sees its own sample workflow. Changes stay in this browser and never affect live properties.</p></div></aside></div></div>`;
  document.querySelectorAll('[data-demo-role]').forEach(button => {
    button.onclick = () => startDemo(button.dataset.demoRole);
  });
  const form = document.querySelector('#login-form');
  const toggle = document.querySelector('#forgot-toggle');
  toggle.onclick = () => {
    let panel = document.querySelector('#forgot-panel');
    if (panel) { panel.remove(); toggle.hidden = false; return; }
    toggle.hidden = true;
    toggle.insertAdjacentHTML('afterend', '<div id="forgot-panel"><p class="muted">We’ll email a secure password-reset link.</p><input type="email" id="forgot-email" placeholder="Account email" required><p class="bad"></p><button type="button" class="p" id="forgot-submit">Send reset link</button></div>');
    document.querySelector('#forgot-email').value = form.querySelector('[name="email"]').value;
    document.querySelector('#forgot-submit').onclick = async () => {
      const panelNow = document.querySelector('#forgot-panel');
      const email = document.querySelector('#forgot-email').value;
      try {
        const r = await call('/api/forgot-password', 'POST', { email });
        if (!r.ok) panelNow.querySelector('.bad').textContent = await errorText(r, 'Could not request a reset link.');
        else panelNow.querySelector('.bad').textContent = (await r.json()).message;
      } catch {
        panelNow.querySelector('.bad').textContent = 'Cannot reach the server. Try again.';
      }
    };
  };
  form.onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await call('/api/login', 'POST', Object.fromEntries(new FormData(form)));
      if (r.ok) { account = (await r.json()).account; loginNotice = ''; await load(); }
      else form.querySelector('.bad').textContent = await errorText(r, 'Sign-in failed.');
    } catch {
      form.querySelector('.bad').textContent = 'Cannot reach the server. Check the connection and try again.';
    }
  };
}
const appRender = render;
render = () => {
  if (role) return appRender();
  const resetToken = new URLSearchParams(location.search).get('reset');
  if (resetToken) {
    const safeToken = /^[a-f0-9]{64}$/.test(resetToken) ? resetToken : '';
    document.querySelector('#app').innerHTML = `<form class="login card" id="reset-form"><h1>NivasDesk</h1><p class="muted">Choose a new password for your account.</p><input name="token" type="hidden" value="${safeToken}"><input name="password" type="password" minlength="12" autocomplete="new-password" placeholder="New password (12+ characters)" required><input name="confirm" type="password" minlength="12" autocomplete="new-password" placeholder="Confirm new password" required><p class="bad"></p><button class="p">Reset password</button></form>`;
    const form = document.querySelector('#reset-form');
    form.onsubmit = async e => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      if (values.password !== values.confirm) return form.querySelector('.bad').textContent = 'Passwords do not match.';
      try {
        const r = await call('/api/reset-password', 'POST', values);
        if (!r.ok) return form.querySelector('.bad').textContent = await errorText(r, 'Could not reset password.');
        history.replaceState({}, '', location.pathname);
        loginNotice = 'Password updated. Sign in with your new password.';
        render();
      } catch {
        form.querySelector('.bad').textContent = 'Cannot reach the server. Try again.';
      }
    };
    return;
  }
  renderLogin();
};
async function load() {
  try {
    const r = await call('/api/state');
    if (!r.ok) {
      account = null; role = 0; ready = false;
      render();
      if (r.status !== 401) document.querySelector('.login .bad').textContent = await errorText(r, 'Server error. Try again later.');
      return;
    }
    const d = await r.json();
    version = d.version;
    S = d.state || S; last = d.state ? JSON.stringify(S) : '';
    account = d.account;
    role = account.role;
    prop = Number(account.propertyId || 0);
    if (role === 'Resident') me = Number(account.residentId);
    page = (R[role] || [])[0] || 'Overview'; ready = true; render(); sync();
  } catch {
    account = null; role = 0; ready = false;
    render();
    document.querySelector('.login .bad').textContent = 'Cannot reach the server. Check the connection and try again.';
  }
}
async function sync() {
  if (!ready || busy) return;
  if (demoMode) {
    const now = JSON.stringify(S);
    if (now !== last) { save(); last = now; }
    return;
  }
  busy = true;
  try {
    let added = false;
    if (['Owner', 'Property manager', 'Front desk'].includes(role)) {
      const r = await call('/api/enquiries');
      if (r.status === 401) { ready = false; role = 0; account = null; return render(); }
      if (!r.ok) throw new Error(await errorText(r, 'Could not load enquiries.'));
      S.lead = S.lead || [];
      for (const x of await r.json()) if (!S.lead.some(l => l.ref === x.ref)) {
        S.lead.push({ id: nid(S.lead), ref: x.ref, n: x.name, ph: x.phone, room: x.branch, date: x.date, st: 'New' }); added = true;
      }
    }
    const now = JSON.stringify(S);
    if (now !== last) {
      const put = await call('/api/state', 'PUT', { version, state: S });
      if (put.ok) { version = (await put.json()).version; last = now; }
      else if (put.status === 409) { alertBox('Data was changed on another screen. Reloading the latest copy; please redo your last change.'); await load(); }
      else throw new Error(await errorText(put, 'Could not save to the server.'));
    }
    if (added && !document.querySelector('#d').open) render();
    document.querySelector('#sync-error')?.remove();
  } catch (error) {
    console.error('NivasDesk sync failed:', error);
    syncError('Sync failed. Your latest changes may not be saved. Check your connection and try again.');
  } finally { busy = false; }
}
A.logout = async () => {
  if (demoMode) {
    demoMode = false;
    window.__nivasDemoMode = false;
    window.__nivasDemoStorageKey = null;
    account = null; ready = false; role = 0; prop = 0; page = 'Overview';
    busy = false;
    if (originalState) S = originalState;
    originalState = null;
    render();
    return;
  }
  try {
    const response = await call('/api/logout', 'POST', {});
    if (!response.ok && response.status !== 401) throw new Error(await errorText(response, 'Could not sign out.'));
    account = null; ready = false; role = 0; prop = 0;
    localStorage.removeItem('cozy');
    render();
  } catch (error) {
    console.error('NivasDesk sign-out failed:', error);
    syncError('Could not sign out. Check your connection and try again.');
  }
};
A.refreshAccounts = async () => {
  const target = document.querySelector('#account-list');
  if (!target) return;
  if (demoMode) {
    target.innerHTML = '<p class="muted">Demo role accounts are simulated. No live accounts are listed here.</p>';
    return;
  }
  try {
    const response = await call('/api/accounts');
    if (!response.ok) throw new Error(await errorText(response, 'Could not load accounts.'));
    const accounts = await response.json();
    if (!target.isConnected) return;
    target.innerHTML = `<table><tr><th>Name</th><th>Email</th><th>Role</th><th>Access</th><th>Action</th></tr>${accounts.map(item =>
      `<tr><td>${esc(item.name)}</td><td>${esc(item.email)}</td><td>${item.role === 'Property manager' ? 'Management' : esc(item.role)}</td><td><span class="tag ${item.active ? '' : 'w'}">${item.active ? 'Active' : 'Disabled'}</span></td><td>${btn('Set password', `A.changeAccountPassword('${item.id}')`)} ${item.role === 'Owner' ? 'Owner' : btn(item.active ? 'Disable' : 'Enable', `A.toggleAccount('${item.id}',${!item.active})`)}</td></tr>`
    ).join('') || '<tr><td colspan="5">No accounts yet.</td></tr>'}</table>`;
  } catch (error) {
    console.error('NivasDesk account list failed:', error);
    if (target.isConnected) target.textContent = 'Could not load accounts. Check your connection and try again.';
  }
};
A.createAccount = () => {
  if (demoMode) return alertBox('Account management is disabled in the public demo.');
  const properties = (S.props || []).map(item => `<option value="${item.id}">${esc(item.n)}</option>`).join('');
  const residents = (S.res || []).filter(item => item.st !== 'Left')
    .map(item => `<option value="${item.id}">${esc(item.n)}</option>`).join('');
  const dialog = document.querySelector('#d');
  dialog.innerHTML = `<form id="account-form"><h3>Create account</h3><label>Full name<input name="name" maxlength="80" required></label><label>Email<input name="email" type="email" autocomplete="off" required></label><label>Role<select name="role"><option value="Property manager">Management</option><option>Front desk</option><option>Accountant</option><option>Security</option><option>Housekeeping</option><option>Kitchen</option><option>Resident</option><option>Owner</option></select></label><label>Property<select name="propertyId"><option value="">Select a property</option>${properties}</select></label><label>Resident<select name="residentId"><option value="">Select a resident</option>${residents}</select></label><label>Initial password<input name="password" type="password" minlength="12" autocomplete="new-password" required></label><p class="muted">Use at least 12 characters. Residents must be linked to their resident record.</p><p class="bad"></p><button class="p">Create account</button> <button type="button" onclick="d.close()">Cancel</button></form>`;
  const form = document.querySelector('#account-form');
  const updateRequirements = () => {
    form.elements.propertyId.required = !['Owner', 'Resident'].includes(form.elements.role.value);
    form.elements.residentId.required = form.elements.role.value === 'Resident';
  };
  form.elements.role.onchange = updateRequirements;
  updateRequirements();
  form.onsubmit = async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    if (values.propertyId) values.propertyId = Number(values.propertyId);
    if (values.residentId) values.residentId = Number(values.residentId);
    try {
      const response = await call('/api/accounts', 'POST', values);
      if (!response.ok) {
        form.querySelector('.bad').textContent = await errorText(response, 'Could not create account.');
        return;
      }
      dialog.close();
      await A.refreshAccounts();
    } catch {
      form.querySelector('.bad').textContent = 'Cannot reach the server. Try again.';
    }
  };
  dialog.showModal();
};
A.toggleAccount = async (id, active) => {
  if (demoMode) return alertBox('Account management is disabled in the public demo.');
  try {
    const response = await call('/api/accounts/status', 'POST', { id, active });
    if (!response.ok) throw new Error(await errorText(response, 'Could not update account.'));
    await A.refreshAccounts();
  } catch (error) {
    console.error('NivasDesk account update failed:', error);
    alertBox(error.message || 'Could not update account.');
  }
};
A.changeAccountPassword = id => {
  if (demoMode) return alertBox('Password changes are disabled in the public demo.');
  const target = document.querySelector('#d');
  const item = account;
  target.innerHTML = `<form id="account-password-form"><h3>Set account password</h3><label>New password<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><label>Confirm password<input name="confirm" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><p class="muted">Use 12–128 characters. Existing sessions for this account will be signed out.</p><p class="bad"></p><button class="p">Update password</button> <button type="button" onclick="d.close()">Cancel</button></form>`;
  const form = document.querySelector('#account-password-form');
  form.onsubmit = async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    if (values.password !== values.confirm) {
      form.querySelector('.bad').textContent = 'Passwords do not match.';
      return;
    }
    try {
      const response = await call('/api/accounts/password', 'POST', { id, password: values.password });
      if (!response.ok) {
        form.querySelector('.bad').textContent = await errorText(response, 'Could not update account password.');
        return;
      }
      target.close();
      if (String(id) === String(item.id)) {
        account = null; ready = false; role = 0;
        loginNotice = 'Password updated. Sign in with your new password.';
        render();
      } else {
        alertBox('Password updated. Existing sessions for this account have been signed out.');
      }
    } catch {
      form.querySelector('.bad').textContent = 'Cannot reach the server. Try again.';
    }
  };
  target.showModal();
};
const beforeAccountPage = render;
render = () => {
  beforeAccountPage();
  if (role === 'Owner' && page === 'User accounts') setTimeout(A.refreshAccounts, 0);
};
A.restore = () => form('Restore backup', [['t', 'Paste backup text']], v => {
  try {
    const d = JSON.parse(v.t);
    if (!['props', 'rooms', 'res', 'inv', 'pay', 'log'].every(k => Array.isArray(d[k]))) throw 0;
    S = d;
  } catch (e) { return 'Could not restore this backup.'; }
});
setInterval(sync, 3000);
role = 0;
if (new URLSearchParams(location.search).has('reset')) render();
else load();
