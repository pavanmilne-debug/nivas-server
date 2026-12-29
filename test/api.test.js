const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nivas-api-test-'));
process.env.ADMIN_EMAIL = 'test@localhost';
process.env.ADMIN_PASSWORD = 'TestPassword-Only-123';
process.env.DATA_DIR = dataDir;
delete process.env.VERCEL;
delete process.env.RESEND_API_KEY;
delete process.env.RESEND_FROM_EMAIL;
const handleRequest = require('../api');

test('API authentication, role accounts, property isolation, persistence, and concurrency', async t => {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    req.query = { route: url.searchParams.get('route') };
    handleRequest(req, res);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  const base = `http://127.0.0.1:${server.address().port}/api?route=`;
  const homepage = await fetch(base.replace('/api?route=', '/'));
  assert.equal(homepage.status, 200);
  assert.match(homepage.headers.get('content-type'), /text\/html/);
  assert.match(await homepage.text(), /Nivas Living/);

  const request = (route, method = 'GET', body, cookie) => fetch(base + route, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(cookie ? { cookie } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });

  assert.equal((await request('state')).status, 401);
  const login = await request('login', 'POST', { email: 'test@localhost', password: 'TestPassword-Only-123' });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const initial = await (await request('state', 'GET', undefined, cookie)).json();
  assert.deepEqual(initial, {
    version: 0,
    state: null,
    account: { id: initial.account.id, email: 'test@localhost', name: 'Owner', role: 'Owner', propertyId: null, residentId: null, active: true }
  });

  const state = {
    props: [{ id: 1, n: 'North' }, { id: 2, n: 'South' }],
    rooms: [{ id: 1, p: 1, no: '101', beds: 2, rent: 5000 }, { id: 2, p: 2, no: '201', beds: 2, rent: 6000 }],
    res: [
      { id: 1, n: 'North resident', ph: '1111111111', r: 1, b: 1, st: 'Active' },
      { id: 2, n: 'South resident', ph: '2222222222', r: 2, b: 1, st: 'Active' }
    ],
    inv: [], pay: [], log: []
  };
  const saved = await request('state', 'PUT', { version: 0, state }, cookie);
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { version: 1 });
  assert.equal((await request('state', 'PUT', { version: 0, state }, cookie)).status, 409);

  const created = await request('accounts', 'POST', {
    name: 'North Manager', email: 'manager@example.com', role: 'Property manager',
    propertyId: 1, password: 'ManagerPassword-123'
  }, cookie);
  assert.equal(created.status, 201);
  const managerAccount = await created.json();
  assert.equal(managerAccount.role, 'Property manager');
  assert.equal((await request('accounts/password', 'POST', {
    id: managerAccount.id, password: 'easy1234'
  }, cookie)).status, 400);
  assert.equal((await request('accounts')).status, 401);
  assert.equal((await request('accounts', 'GET', undefined, cookie)).status, 200);

  const initialManagerLogin = await request('login', 'POST', {
    email: 'MANAGER@example.com', password: 'ManagerPassword-123', role: 'Owner'
  });
  assert.equal(initialManagerLogin.status, 200);
  const staleManagerCookie = initialManagerLogin.headers.get('set-cookie').split(';')[0];
  const changedManagerPassword = await request('accounts/password', 'POST', {
    id: managerAccount.id, password: 'Manager-Madhapur-26!'
  }, cookie);
  assert.equal(changedManagerPassword.status, 200);
  assert.equal((await request('state', 'GET', undefined, staleManagerCookie)).status, 401);
  assert.equal((await request('login', 'POST', {
    email: 'manager@example.com', password: 'ManagerPassword-123'
  })).status, 401);
  const managerLogin = await request('login', 'POST', {
    email: 'manager@example.com', password: 'Manager-Madhapur-26!'
  });
  assert.equal(managerLogin.status, 200);
  const managerCookie = managerLogin.headers.get('set-cookie').split(';')[0];
  const managerPage = await (await request('state', 'GET', undefined, managerCookie)).json();
  assert.equal(managerPage.account.role, 'Property manager');
  assert.deepEqual(managerPage.state.props.map(item => item.id), [1]);
  assert.deepEqual(managerPage.state.res.map(item => item.id), [1]);
  assert.equal((await request('accounts', 'GET', undefined, managerCookie)).status, 403);
  assert.equal((await request('accounts/password', 'POST', {
    id: managerAccount.id, password: 'Another-Manager-26!'
  }, managerCookie)).status, 403);

  const securityAccount = await request('accounts', 'POST', {
    name: 'North Security', email: 'security@example.com', role: 'Security',
    propertyId: 1, password: 'SecurityPassword-123'
  }, cookie);
  assert.equal(securityAccount.status, 201);
  const securityLogin = await request('login', 'POST', {
    email: 'security@example.com', password: 'SecurityPassword-123'
  });
  assert.equal(securityLogin.status, 200);
  const securityCookie = securityLogin.headers.get('set-cookie').split(';')[0];
  const securityPage = await (await request('state', 'GET', undefined, securityCookie)).json();
  assert.deepEqual(securityPage.state.inc, []);
  const incident = { id: 9002, t: 'Gate light out', p: 1, sev: 'Low', d: '2026-12-30', st: 'Open' };
  assert.equal((await request('state', 'PUT', {
    version: securityPage.version, state: { ...securityPage.state, inc: [incident] }
  }, securityCookie)).status, 200);
  const securityIncident = await (await request('state', 'GET', undefined, securityCookie)).json();
  securityIncident.state.inc[0].st = 'Resolved';
  assert.equal((await request('state', 'PUT', {
    version: securityIncident.version, state: securityIncident.state
  }, securityCookie)).status, 200);
  assert.equal((await (await request('state', 'GET', undefined, securityCookie)).json()).state.inc[0].st, 'Open');
  const managerIncident = await (await request('state', 'GET', undefined, managerCookie)).json();
  assert.equal(managerIncident.state.inc[0].st, 'Open');
  managerIncident.state.inc[0].st = 'Resolved';
  assert.equal((await request('state', 'PUT', {
    version: managerIncident.version, state: managerIncident.state
  }, managerCookie)).status, 200);
  assert.equal((await (await request('state', 'GET', undefined, securityCookie)).json()).state.inc[0].st, 'Resolved');

  const residentAccount = await request('accounts', 'POST', {
    name: 'North Resident', email: 'resident@example.com', role: 'Resident',
    residentId: 1, password: 'ResidentPassword-123'
  }, cookie);
  assert.equal(residentAccount.status, 201);
  const residentLogin = await request('login', 'POST', {
    email: 'resident@example.com', password: 'ResidentPassword-123'
  });
  assert.equal(residentLogin.status, 200);
  const residentCookie = residentLogin.headers.get('set-cookie').split(';')[0];
  const residentPage = await (await request('state', 'GET', undefined, residentCookie)).json();
  assert.deepEqual(residentPage.state.res.map(item => item.id), [1]);
  assert.equal(residentPage.state.res[0].ph, '1111111111');
  assert.equal((await request('enquiries', 'GET', undefined, residentCookie)).status, 403);
  const residentRequest = { id: 9001, res: 1, from: '2026-12-31', to: '2027-01-01', why: 'Family visit', st: 'Pending' };
  const residentLeaveSave = await request('state', 'PUT', {
    version: residentPage.version, state: { ...residentPage.state, leave: [residentRequest] }
  }, residentCookie);
  assert.equal(residentLeaveSave.status, 200);
  const managerWithLeave = await (await request('state', 'GET', undefined, managerCookie)).json();
  assert.equal(managerWithLeave.state.leave[0].st, 'Pending');
  managerWithLeave.state.leave[0].st = 'Approved';
  assert.equal((await request('state', 'PUT', {
    version: managerWithLeave.version, state: managerWithLeave.state
  }, managerCookie)).status, 200);
  const residentWithApproval = await (await request('state', 'GET', undefined, residentCookie)).json();
  assert.equal(residentWithApproval.state.leave[0].st, 'Approved');
  residentWithApproval.state.leave[0].st = 'Rejected';
  assert.equal((await request('state', 'PUT', {
    version: residentWithApproval.version, state: residentWithApproval.state
  }, residentCookie)).status, 200);
  const protectedLeave = await (await request('state', 'GET', undefined, residentCookie)).json();
  assert.equal(protectedLeave.state.leave[0].st, 'Approved');

  const accountantAccount = await request('accounts', 'POST', {
    name: 'North Accountant', email: 'accountant@example.com', role: 'Accountant',
    propertyId: 1, password: 'AccountantPassword-123'
  }, cookie);
  assert.equal(accountantAccount.status, 201);
  const accountantLogin = await request('login', 'POST', {
    email: 'accountant@example.com', password: 'AccountantPassword-123'
  });
  assert.equal(accountantLogin.status, 200);
  const accountantCookie = accountantLogin.headers.get('set-cookie').split(';')[0];
  const accountantPage = await (await request('state', 'GET', undefined, accountantCookie)).json();
  assert.equal(accountantPage.state.res[0].ph, '');

  const latestManagerPage = await (await request('state', 'GET', undefined, managerCookie)).json();
  const attemptedState = latestManagerPage.state;
  attemptedState.rooms.push({ id: 99, p: 2, no: '999', beds: 1, rent: 1 });
  attemptedState.res.push({ id: 99, n: 'Injected resident', r: 99, b: 1, st: 'Active' });
  const scopedSave = await request('state', 'PUT', {
    version: latestManagerPage.version, state: attemptedState
  }, managerCookie);
  assert.equal(scopedSave.status, 200);
  const ownerState = await (await request('state', 'GET', undefined, cookie)).json();
  assert.deepEqual(ownerState.state.props.map(item => item.id).sort(), [1, 2]);
  assert.deepEqual(ownerState.state.rooms.map(item => item.id).sort(), [1, 2]);
  assert.deepEqual(ownerState.state.res.map(item => item.id).sort(), [1, 2]);
  assert.equal(ownerState.state.res.find(item => item.id === 1).ph, '1111111111');

  const invalidDate = await request('enquiries', 'POST', {
    name: 'Test', phone: '1234567890', branch: 'Main', date: '2026-99-99'
  });
  assert.equal(invalidDate.status, 400);
  const lead = await request('enquiries', 'POST', {
    name: 'Test', phone: '1234567890', branch: 'Main', date: '2026-12-29'
  });
  assert.equal(lead.status, 201);
  const enquiries = await request('enquiries', 'GET', undefined, cookie);
  assert.equal(enquiries.status, 200);
  assert.equal((await enquiries.json()).length, 1);

  const resetUnavailable = await request('forgot-password', 'POST', { email: 'test@example.com' });
  assert.equal(resetUnavailable.status, 503);
  process.env.RESEND_API_KEY = 'test-api-key';
  process.env.RESEND_FROM_EMAIL = 'onboarding@resend.dev';
  const nativeFetch = global.fetch;
  let resetEmail;
  global.fetch = async (input, options) => {
    if (String(input) === 'https://api.resend.com/emails') {
      resetEmail = JSON.parse(options.body);
      return new Response('{"id":"test-email"}', { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return nativeFetch(input, options);
  };
  try {
    const forgot = await request('forgot-password', 'POST', { email: 'manager@example.com' });
    assert.equal(forgot.status, 200);
    assert.match((await forgot.json()).message, /If the account exists/);
    assert.equal(resetEmail.from, 'onboarding@resend.dev');
    const resetToken = /reset=([a-f0-9]{64})/.exec(resetEmail.html)[1];
    const reset = await request('reset-password', 'POST', {
      token: resetToken, password: 'ManagerPassword-456'
    });
    assert.equal(reset.status, 200);
    assert.equal((await request('reset-password', 'POST', {
      token: resetToken, password: 'ManagerPassword-789'
    })).status, 400);
    assert.equal((await request('state', 'GET', undefined, managerCookie)).status, 401);
    const renewedLogin = await request('login', 'POST', {
      email: 'manager@example.com', password: 'ManagerPassword-456'
    });
    assert.equal(renewedLogin.status, 200);
    assert.equal((await renewedLogin.json()).account.role, 'Property manager');
  } finally {
    global.fetch = nativeFetch;
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
  }

  const ownerPasswordChange = await request('accounts/password', 'POST', {
    id: initial.account.id, password: 'Owner-Nivas-2026!'
  }, cookie);
  assert.equal(ownerPasswordChange.status, 200);
  assert.equal((await request('state', 'GET', undefined, cookie)).status, 401);
  assert.equal((await request('login', 'POST', {
    email: 'test@localhost', password: 'TestPassword-Only-123'
  })).status, 401);
  const renewedOwner = await request('login', 'POST', {
    email: 'test@localhost', password: 'Owner-Nivas-2026!'
  });
  assert.equal(renewedOwner.status, 200);
  const renewedOwnerCookie = renewedOwner.headers.get('set-cookie').split(';')[0];
  assert.equal((await request('state', 'GET', undefined, renewedOwnerCookie)).status, 200);
  assert.equal((await request('logout', 'POST', {}, renewedOwnerCookie)).status, 200);
  assert.equal((await request('logout', 'POST', {}, residentCookie)).status, 200);
  assert.equal((await request('state', 'GET', undefined, residentCookie)).status, 401);
  assert.equal((await request('logout', 'POST', {}, accountantCookie)).status, 200);
  assert.equal((await request('state', 'GET', undefined, accountantCookie)).status, 401);
  assert.equal((await request('logout', 'POST', {}, managerCookie)).status, 401);
  assert.equal((await request('state', 'GET', undefined, managerCookie)).status, 401);
});
