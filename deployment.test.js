const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createApplication, createLocalServer } = require('./server.js');

const env = { NODE_ENV: 'production', DEMO_MODE: 'true', ADMIN_EMAIL: 'test@example.invalid', ADMIN_PASSWORD: 'synthetic-test-only-532' };
function req(endpoint, method='GET', body, cookie) {
  return new Request('https://example.invalid/api/' + endpoint, {
    method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
}
const empty = { props:[], rooms:[], res:[], inv:[], pay:[], log:[] };
test('cloud API reports missing admin variables without exiting', async () => {
  const app = createApplication({ cloud: true, env: {} });
  assert.equal((await app.api(req('me'),'me')).status, 503);
});
test('cloud API requires an explicit demo-mode opt-in', async () => {
  const app = createApplication({cloud:true, env:{...env, DEMO_MODE:'false'}});
  assert.equal((await app.api(req('me'),'me')).status, 503);
});
test('cloud uses no disk, rejects default staff, handles login/state/conflict/enquiries/logout', async () => {
  const app = createApplication({cloud:true, env:{...env, DATA_DIR:'/path/which/does/not/exist'}}); 
  assert.equal((await app.api(req('state'),'state')).status,401);
  assert.equal((await app.api(req('login','POST',{email:'manager@localhost',password:'manager-password'}),'login')).status,401);
  const signed = await app.api(req('login','POST',{email:env.ADMIN_EMAIL,password:env.ADMIN_PASSWORD}),'login');
  assert.equal(signed.status,200);
  assert.match(signed.headers.get('set-cookie'), /Secure/);
  const cookie = signed.headers.get('set-cookie').split(';')[0];
  assert.deepEqual(await (await app.api(req('me','GET',undefined,cookie),'me')).json(),{role:'Owner'});
  assert.deepEqual(await (await app.api(req('state','GET',undefined,cookie),'state')).json(),{version:0,state:null});
  assert.equal((await app.api(req('state','PUT',{version:0,state:empty},cookie),'state')).status,200);
  assert.equal((await app.api(req('state','PUT',{version:0,state:empty},cookie),'state')).status,409);
  assert.equal((await app.api(req('enquiries','POST',{name:'Synthetic test',phone:'0000000000',branch:'Test branch',date:'2026-12-29'}),'enquiries')).status,201);
  assert.equal((await (await app.api(req('enquiries','GET',undefined,cookie),'enquiries')).json()).length,1);
  assert.equal((await app.api(req('logout','POST',undefined,cookie),'logout')).status,200);
  assert.equal((await app.api(req('state','GET',undefined,cookie),'state')).status,401);
});
test('local JSON state persists and is not overwritten by cloud demo', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'nivas-test-'));
  try {
    const localEnv = { ...env, NODE_ENV:'development', DATA_DIR:dir };
    const app = createApplication({env:localEnv});
    const login = await app.api(req('login','POST',{email:env.ADMIN_EMAIL,password:env.ADMIN_PASSWORD}),'login');
    const cookie = login.headers.get('set-cookie').split(';')[0];
    assert.equal((await app.api(req('state','PUT',{version:0,state:empty},cookie),'state')).status,200);
    const file = path.join(dir,'db.json');
    assert.equal(JSON.parse(fs.readFileSync(file)).version,1);
    createApplication({ cloud:true, env:{...localEnv,DEMO_MODE:'true'} });
    assert.equal(JSON.parse(fs.readFileSync(file)).version,1);
    const app2 = createApplication({env:localEnv});
    const login2 = await app2.api(req('login','POST',{email:env.ADMIN_EMAIL,password:env.ADMIN_PASSWORD}),'login');
    assert.equal((await (await app2.api(req('state','GET',undefined,login2.headers.get('set-cookie').split(';')[0]),'state')).json()).version,1);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
test('Vercel fetch entry handles rewritten and original API URLs', async () => {
  Object.assign(process.env, env);
  const { default: handler } = await import('./api/index.mjs');
  const direct = await handler.fetch(req('login','POST',{email:env.ADMIN_EMAIL,password:env.ADMIN_PASSWORD}));
  assert.equal(direct.status,200);
  const cookie = direct.headers.get('set-cookie').split(';')[0];
  const rewritten = await handler.fetch(new Request('https://example.invalid/api/index?route=me',{headers:{Cookie:cookie}}));
  assert.equal(rewritten.status,200);
});
test('local HTTP listener bridges requests and sends an API response', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'nivas-http-'));
  const server = createLocalServer({...env,NODE_ENV:'development',DATA_DIR:dir});
  try {
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    const url = 'http://127.0.0.1:' + server.address().port;
    const response = await fetch(url+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:env.ADMIN_EMAIL,password:env.ADMIN_PASSWORD})});
    assert.equal(response.status,200);
    assert.equal((await fetch(url+'/erp',{redirect:'manual'})).status,301);
  } finally { await new Promise(resolve => server.close(resolve)); fs.rmSync(dir,{recursive:true,force:true}); }
});
