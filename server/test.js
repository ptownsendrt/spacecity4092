/* Runs the real server against a pretend Google and a pretend mail server.  node --test test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { execFileSync } = require('node:child_process');
const { create, settings } = require('./server.js'), { Store } = require('./store.js'), { play } = require('../test/bot.js');
const SAVE = play(5, 'passenger', 3).c.save(), tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'space-'));

async function setup(t, over = {}) {
  const dir = tmp(), mails = [], google = { claims: {}, asked: null };
  const cfg = { ...settings({ BASE_URL: 'https://city.test', DB_PATH: path.join(dir, 'a.db'), GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec', SMTP_URL: 'smtp://x', MAIL_FROM: 'game@city.test' }), ...over };
  const app = create(cfg, { warn() {}, mailer: { sendMail: async m => { mails.push(m); } }, fetch: async (u, o) => { google.asked = o.body; return { ok: true, json: async () => ({ id_token: 'x.' + Buffer.from(JSON.stringify(google.claims)).toString('base64url') + '.x' }) }; } });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r)); t.after(() => app.stop());
  const at = `http://127.0.0.1:${app.server.address().port}`;
  const client = (ip = '10.0.0.1') => {
    const jar = {};
    const go = async (method, p, body, headers = {}) => {
      const r = await fetch(at + p, { method, redirect: 'manual', headers: { origin: 'https://city.test', 'x-forwarded-for': '1.1.1.1, ' + ip, cookie: Object.entries(jar).map(e => e.join('=')).join('; '), ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body && (typeof body === 'string' ? body : JSON.stringify(body)) });
      for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (v) jar[k] = v; else delete jar[k]; }
      const text = await r.text(); let o = {}; try { o = JSON.parse(text); } catch {} return { status: r.status, o, text, h: r.headers };
    };
    const mail = async email => { assert.equal((await go('POST', '/api/link', { email })).status, 200); const token = mails.at(-1).text.match(/#link=(\S+)/)[1]; assert.equal((await go('POST', '/api/link/use', { token, go: true })).status, 200); return token; };
    return { go, jar, mail };
  };
  return { app, client, mails, google, dir, cfg };
}

test('hands out the game and nothing else', async t => {
  const { client } = await setup(t), c = client(), page = await c.go('GET', '/');
  assert.match(page.text, /city-server/); assert.match(page.h.get('content-security-policy'), /script-src 'self'/);
  for (const p of ['/js/sim.js', '/js/engine/sim.js', ...page.text.match(/js\/[\w/-]+\.js\b/g).map(f => '/' + f)]) assert.equal((await c.go('GET', p)).status, 200, p);
  for (const p of ['/server/server.js', '/js/../server/store.js', '/js/%2e%2e/server/a.db', '/test/bot.js', '/.env', '/api/none']) assert.notEqual((await c.go('GET', p)).status, 200, p);
  assert.equal((await c.go('GET', '/style.css', null, { 'if-none-match': (await c.go('GET', '/style.css')).h.get('etag') })).status, 304);
  assert.equal((await c.go('GET', '/healthz')).o.ok, true);
  // what a phone needs to put it on the home screen
  assert.match(page.h.get('content-security-policy'), /manifest-src 'self'/); const m = await c.go('GET', '/' + page.text.match(/rel="manifest" href="([^"]+)"/)[1]); assert.match(m.h.get('content-type'), /^application\/manifest\+json/); assert.equal(m.o.display, 'standalone');
  for (const p of [...m.o.icons.map(i => '/js/app/' + i.src), '/' + page.text.match(/rel="apple-touch-icon" href="([^"]+)"/)[1]]) { const r = await c.go('GET', p); assert.equal(r.status, 200, p); assert.equal(r.h.get('content-type'), 'image/png'); }
});
test('email links: work once, only after a press, and expire', async t => {
  const { client, mails, app } = await setup(t), c = client();
  assert.equal((await c.go('POST', '/api/link', { email: 'a@b.test, c@d.test' })).status, 400); assert.equal((await c.go('POST', '/api/link', { email: 'a@b.test\r\nBcc: x@y.test' })).status, 400);
  await c.go('POST', '/api/link', { email: ' Ann@B.test ' }); assert.deepEqual(mails[0].to, { address: 'ann@b.test', name: '' });
  const token = mails[0].text.match(/https:\/\/city\.test\/#link=(\S+)/)[1];
  assert.equal((await c.go('POST', '/api/link/use', { token })).o.email, 'ann@b.test'); assert.equal((await c.go('GET', '/api/me')).o.me, null);
  assert.equal((await c.go('POST', '/api/link/use', { token, go: true })).status, 200); assert.equal((await c.go('GET', '/api/me')).o.me.email, 'ann@b.test');
  assert.equal((await client().go('POST', '/api/link/use', { token, go: true })).status, 410);
  await c.go('POST', '/api/link', { email: 'ann@b.test' }); app.store.db.exec('UPDATE links SET expires = 1'); assert.equal((await c.go('POST', '/api/link/use', { token: mails[1].text.match(/link=(\S+)/)[1], go: true })).status, 410);
  const raw = JSON.stringify(app.store.db.prepare('SELECT * FROM sessions').all()); assert.ok(!raw.includes(c.jar['__Host-city']), 'session token stored in the clear');
  await c.go('POST', '/api/sign-out', {}); assert.equal((await c.go('GET', '/api/me')).o.me, null);
});
test('email codes: only where they were asked for, few tries, and one use with the link', async t => {
  const { client, mails, app } = await setup(t), a = client(), b = client('10.0.0.2'), ask = async (c, email = 'ann@b.test') => { assert.equal((await c.go('POST', '/api/link', { email })).status, 200); const m = mails.at(-1), code = m.text.match(/code is (\d{6})\n/)[1]; assert.ok(m.subject.startsWith(code)); return { code, token: m.text.match(/#link=(\S+)/)[1] }; };
  const wrong = code => code === '111111' ? '222222' : '111111', use = (c, code) => c.go('POST', '/api/code', { code });
  let { code, token } = await ask(a); assert.equal((await use(b, code)).status, 410);      // another browser cannot use it
  assert.equal((await use(a, wrong(code))).status, 422); assert.ok(!JSON.stringify(app.store.db.prepare('SELECT * FROM codes').all()).includes(code));
  assert.equal((await use(a, code.slice(0, 3) + ' ' + code.slice(3))).status, 200); assert.equal((await a.go('GET', '/api/me')).o.me.email, 'ann@b.test');
  assert.equal((await use(a, code)).status, 410); assert.equal((await b.go('POST', '/api/link/use', { token, go: true })).status, 410);
  ({ code, token } = await ask(b)); for (let k = 0; k < 4; k++) assert.equal((await use(b, wrong(code))).status, 422); assert.equal((await use(b, wrong(code))).o.gone, true); assert.equal((await use(b, code)).status, 410); assert.equal((await b.go('GET', '/api/me')).o.me, null);
  const c = client('10.0.0.3'); ({ code, token } = await ask(c)); assert.equal((await b.go('POST', '/api/link/use', { token, go: true })).status, 200); assert.equal((await use(c, code)).status, 410);
  ({ code } = await ask(c)); app.store.db.exec('UPDATE links SET expires = 1'); assert.equal((await use(c, code)).status, 410); app.store.tidy(); assert.equal(app.store.db.prepare('SELECT count(*) n FROM codes').get().n, 0);
  const d = client('10.0.0.4'); let last; for (let k = 0; k < 4; k++) { ({ code } = await ask(d, 'dan@b.test')); for (let i = 0; i < 5; i++) last = await use(d, wrong(code)); } assert.equal(last.status, 410);
  const e = client('10.0.0.5'); app.store.db.exec('DELETE FROM links'); assert.equal((await use(e, '123456')).status, 410);
});
test('Google: checks every part, and joins the same email to one account', async t => {
  const { client, google } = await setup(t), exp = Date.now() / 1000 + 600;
  const run = async (c, claims, twist = s => s) => { const r = await c.go('GET', '/auth/google'), u = new URL(r.h.get('location')); assert.equal(u.searchParams.get('redirect_uri'), 'https://city.test/auth/google/back');
    google.claims = { iss: 'https://accounts.google.com', aud: 'cid', exp, nonce: u.searchParams.get('nonce'), sub: '77', email: 'ann@b.test', email_verified: true, ...claims };
    return (await c.go('GET', `/auth/google/back?code=k&state=${twist(u.searchParams.get('state'))}`)).h.get('location'); };
  for (const [bad, note] of [[{ aud: 'other' }, 'failed'], [{ iss: 'https://evil.test' }, 'failed'], [{ exp: 5 }, 'failed'], [{ nonce: 'x' }, 'failed'], [{ email_verified: false }, 'unverified']]) { const c = client(); assert.equal(await run(c, bad), '/#sign-in=' + note); assert.equal((await c.go('GET', '/api/me')).o.me, null); }
  assert.equal(await run(client('10.0.0.2'), {}, s => 'A'.repeat(s.length)), '/#sign-in=failed');
  const a = client('10.0.0.3'), b = client('10.0.0.4'); await a.mail('ann@b.test'); assert.equal(await run(b, {}), '/'); assert.ok(google.asked.get('code_verifier'));
  assert.equal((await a.go('GET', '/api/me')).o.me.id, (await b.go('GET', '/api/me')).o.me.id);
});
test('autosave, save points and two devices', async t => {
  const { client } = await setup(t), a = client(), b = client('10.0.0.9'); await a.mail('ann@b.test'); await b.mail('ann@b.test');
  const { o: { id, rev } } = await a.go('POST', '/api/cities', { save: SAVE }); assert.equal(rev, 1);
  assert.deepEqual((await b.go('GET', '/api/cities/' + id)).o.save, SAVE);
  const later = { ...SAVE, funds: 7 }; assert.equal((await a.go('PUT', '/api/cities/' + id, { rev: 1, save: later })).o.rev, 2);
  const clash = await b.go('PUT', '/api/cities/' + id, { rev: 1, save: SAVE }); assert.equal(clash.status, 409); assert.equal(clash.o.rev, 2); assert.equal((await a.go('GET', '/api/cities/' + id)).o.save.funds, 7);
  const p = await a.go('POST', `/api/cities/${id}/points`, { label: '  Before\nthe bridge ', save: SAVE }); assert.equal(p.status, 200); assert.equal((await a.go('GET', '/api/points/' + p.o.id)).o.save.funds, SAVE.funds);
  const list = (await a.go('GET', '/api/me')).o.cities; assert.equal(list[0].points[0].label, 'Before the bridge'); assert.ok(list[0].pop > 0);
  for (let k = 0; k < 9; k++) await a.go('POST', `/api/cities/${id}/points`, { label: 'x', save: SAVE }); assert.equal((await a.go('POST', `/api/cities/${id}/points`, { label: 'x', save: SAVE })).o.full, true);
  assert.equal((await a.go('DELETE', '/api/points/' + p.o.id)).status, 200);
  for (let k = 0; k < 4; k++) assert.equal((await a.go('POST', '/api/cities', { save: SAVE })).status, 200); assert.equal((await a.go('POST', '/api/cities', { save: SAVE })).o.full, true);
});
test('nobody can reach another person’s cities, or act from another site', async t => {
  const { client, app } = await setup(t), a = client(), b = client('10.0.0.9'), none = client('10.0.0.8'); await a.mail('ann@b.test'); await b.mail('bob@b.test');
  const id = (await a.go('POST', '/api/cities', { save: SAVE })).o.id, pt = (await a.go('POST', `/api/cities/${id}/points`, { save: SAVE })).o.id;
  for (const [m, p, body] of [['GET', '/api/cities/' + id], ['PUT', '/api/cities/' + id, { rev: 1, save: SAVE }], ['DELETE', '/api/cities/' + id], ['POST', `/api/cities/${id}/points`, { save: SAVE }], ['GET', '/api/points/' + pt], ['DELETE', '/api/points/' + pt]]) { assert.equal((await b.go(m, p, body)).status, 404, m + p); assert.equal((await none.go(m, p, body)).status, 401); }
  for (const origin of ['https://evil.test', '']) assert.equal((await a.go('DELETE', '/api/cities/' + id, null, { origin })).status, 403);
  assert.equal((await a.go('POST', '/api/cities', JSON.stringify({ save: SAVE }), { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await a.go('DELETE', '/api/me')).status, 200); assert.equal(app.store.db.prepare('SELECT (SELECT count(*) FROM cities) + (SELECT count(*) FROM points) + (SELECT count(*) FROM sessions WHERE user = 1) n').get().n, 0);
});
test('refuses damaged, huge and too many requests', async t => {
  const { client } = await setup(t, { maxUsers: 1 }), a = client(); await a.mail('ann@b.test');
  for (const save of [null, {}, { ...SAVE, zone: '1' }, { ...SAVE, funds: 'x' }, { ...SAVE, structs: [{ type: 'nope', x: 1, y: 1 }] }, { ...SAVE, structs: Array(5000).fill(null) }, { ...SAVE, v: 9 }]) assert.equal((await a.go('POST', '/api/cities', { save })).status, 422);
  assert.equal((await a.go('POST', '/api/cities', '{bad')).status, 400);
  assert.equal((await a.go('POST', '/api/cities', { save: SAVE, x: 'y'.repeat(1100e3) }).catch(() => ({ status: 413 }))).status, 413);
  const b = client('10.1.1.1'); let last; for (let k = 0; k < 9; k++) last = await b.go('POST', '/api/link', { email: `n${k}@b.test` }); assert.equal(last.status, 429);
  const x = client('10.1.1.2'); let s = 0; for (let k = 0; k < 245; k++) s = (await x.go('GET', '/api/me')).status; assert.equal(s, 429);
});
test('the server can be full, and backups open', async t => {
  const { client, mails, dir, cfg } = await setup(t, { maxUsers: 1 }), a = client(); await a.mail('ann@b.test'); await a.go('POST', '/api/cities', { save: SAVE });
  const b = client('10.2.2.2'); await b.go('POST', '/api/link', { email: 'bob@b.test' }); assert.equal((await b.go('POST', '/api/link/use', { token: mails.at(-1).text.match(/link=(\S+)/)[1], go: true })).status, 403);
  execFileSync(process.execPath, [path.join(__dirname, 'backup.js'), cfg.db, path.join(dir, 'copies')]); const f = fs.readdirSync(path.join(dir, 'copies')); assert.equal(f.length, 1);
  const s = new Store(path.join(dir, 'copies', f[0])); assert.equal(s.cities(1).length, 1); s.close();
});
test('a second address shares the accounts and signs in on its own', async t => {
  const { client, mails, google } = await setup(t, { others: ['https://two.test'] }), a = client(), b = client('10.0.0.2'), two = { origin: 'https://two.test', 'x-forwarded-host': 'evil.test, two.test' };
  await a.mail('ann@b.test');
  assert.equal((await b.go('POST', '/api/link', { email: 'ann@b.test' }, two)).status, 200); const token = mails.at(-1).text.match(/https:\/\/two\.test\/#link=(\S+)/)[1];
  assert.equal((await b.go('POST', '/api/link/use', { token, go: true }, two)).status, 200);
  assert.deepEqual((await b.go('GET', '/api/me', null, two)).o.me.email, (await a.go('GET', '/api/me')).o.me.email);
  const back = async h => new URL((await client().go('GET', '/auth/google', null, h)).h.get('location')).searchParams.get('redirect_uri');
  assert.equal(await back(two), 'https://two.test/auth/google/back'); assert.equal(await back({ 'x-forwarded-host': 'evil.test' }), 'https://city.test/auth/google/back');
  const c = client('10.0.0.3'), u = new URL((await c.go('GET', '/auth/google', null, two)).h.get('location'));
  google.claims = { iss: 'https://accounts.google.com', aud: 'cid', exp: Date.now() / 1000 + 600, nonce: u.searchParams.get('nonce'), sub: '9', email: 'ann@b.test', email_verified: true };
  await c.go('GET', '/auth/google/back?code=x&state=' + u.searchParams.get('state'), null, two); assert.equal(new URLSearchParams(google.asked).get('redirect_uri'), 'https://two.test/auth/google/back');
  assert.equal((await c.go('GET', '/api/me', null, two)).o.me.email, 'ann@b.test');
  for (const h of [{ origin: 'https://two.test' }, { ...two, origin: 'https://city.test' }, { origin: 'https://evil.test', 'x-forwarded-host': 'evil.test' }]) assert.equal((await b.go('POST', '/api/link', { email: 'x@b.test' }, h)).status, 403);
});

test('settings are checked', () => { assert.deepEqual(settings({ BASE_URL: 'https://city.test', OTHER_URLS: 'https://two.test, https://three.test/' }).others, ['https://two.test', 'https://three.test']); assert.throws(() => settings({ BASE_URL: 'https://city.test', OTHER_URLS: 'http://two.test' })); assert.throws(() => settings({ BASE_URL: 'http://city.test' })); assert.throws(() => settings({ BASE_URL: 'https://city.test/game' })); assert.equal(settings({ BASE_URL: 'https://city.test' }).google, null); });
