/* Plays with accounts and saves in a real browser against the real server.  node test/online.js [picture folder]  (Node 24, Playwright) */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert');
const { create, settings } = require('../server/server.js'), { play } = require('./bot.js');
(async () => {
  const dir = fs.mkdtempSync('/tmp/online-'), shots = process.argv[2], mails = [], PORT = 4192, at = `http://localhost:${PORT}`;
  const app = create({ ...settings({ BASE_URL: at, DB_PATH: dir + '/a.db', GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'x', SMTP_URL: 'smtp://x', MAIL_FROM: 'a@b.test' }) }, { mailer: { sendMail: async m => mails.push(m) } }); await new Promise(r => app.server.listen(PORT, '127.0.0.1', r));
  const browser = await chromium.launch(), errors = [], city = play(5, 'passenger', 8).c.save();
  const device = async (w = 1280, h = 800) => { const x = await browser.newContext({ viewport: { width: w, height: h } }); await x.route(/googleapis|gstatic/, r => r.abort()); const p = await x.newPage(); p.on('pageerror', e => errors.push(e.stack)); p.on('console', m => /Content Security/.test(m.text()) && errors.push(m.text())); return p; };
  const shot = (p, n) => shots && p.screenshot({ path: path.join(shots, n + '.png') }), online = () => app.store.db.prepare('SELECT id, name, pop, rev, date FROM cities').all();
  const link = async (p, who) => { await p.fill('#addr', who); await p.click('#mail button'); await p.waitForSelector('#said.good'); return mails.at(-1).text.match(/http\S+/)[0]; };
  const A = await device(); await A.goto(at);
  // a guest plays, then signs in, and the city comes along
  await A.waitForSelector('#mine'); await A.evaluate(s => { game.play(Sim.City.load(s)); game.setSpeed(0); }, city); await A.click('#acts [data-open=saves]'); await shot(A, 'o1-guest'); assert.match(await A.textContent('#saved'), /^Autosaved \d.*In this browser only$/);
  const url = await link(A, 'ann@b.test'); assert.equal(online().length, 0); const A2 = await A.context().newPage(); A2.on('pageerror', e => errors.push(e.stack));
  await A2.goto(url); await A2.waitForSelector('#yes:not([disabled])'); assert.ok(!A2.url().includes('link=')); await shot(A2, 'o2-link'); await A2.click('#yes');
  await A2.waitForSelector('#cont'); assert.equal(online().length, 1); await shot(A2, 'o3-start'); await A.waitForSelector('#here'); console.log('old tab stepped aside; guest city saved'); await A.close();
  await A2.click('#cont'); await A2.evaluate(() => game.setSpeed(0)); await A2.click('#acts [data-open=saves]'); assert.match(await A2.textContent('#stat'), /about once a minute/); await A2.fill('#label', 'Before the <b>big</b> bridge'); await A2.click('#mark button'); await A2.waitForSelector('[data-go^=points]'); assert.match(await A2.textContent('#saved'), /^Autosaved \d.*In your account$/); assert.match(await A2.textContent('#stat'), /Last autosave/); await shot(A2, 'o4-saves');
  // change something, then go back
  const funds = await A2.evaluate(() => game.city.funds); await A2.evaluate(() => { game.city.funds = 5; }); await A2.click('#x'); await A2.click('#acts [data-open=saves]'); await A2.waitForSelector('[data-go^=points]'); assert.equal(await A2.evaluate(() => Cloud.cur.dirty), false);
  await A2.click('[data-go^=points]'); await A2.click('[data-go^=points]'); await A2.waitForFunction(f => game.city.funds === f, funds); console.log('save point brought the city back'); await A2.evaluate(() => { game.setSpeed(0); return Cloud.flush(); });
  // a second device, then both play at once
  const B = await device(390, 780); await B.goto(at); await B.click('#mine'); await shot(B, 'o5-phone'); const go = await link(B, 'ann@b.test'); await B.goto('about:blank'); await B.goto(go); await B.waitForSelector('#yes:not([disabled])'); await B.click('#yes'); await B.click('#cont');
  await B.evaluate(() => { game.setSpeed(0); game.city.funds = 111; document.dispatchEvent(new Event('visibilitychange')); dispatchEvent(new Event('pagehide')); }); await B.waitForFunction(() => !Cloud.cur.dirty); assert.equal(await B.evaluate(() => document.documentElement.scrollWidth), 390);
  await A2.evaluate(() => { game.city.funds = 222; dispatchEvent(new Event('pagehide')); }); await A2.waitForSelector('#ours'); await shot(A2, 'o6-clash'); await A2.click('#ours'); await A2.waitForFunction(() => !Cloud.cur.dirty);
  await B.evaluate(() => { game.city.funds = 333; dispatchEvent(new Event('pagehide')); }); await B.waitForSelector('#theirs'); await B.click('#theirs'); await B.waitForFunction(() => game.city.funds === 222); console.log('two devices: asked, and both choices work');
  // the answer to a save gets lost: no false alarm
  await A2.route('**/api/cities/*', async r => { if (r.request().method() === 'PUT') { await r.fetch(); await r.abort(); } else await r.continue(); }); await A2.evaluate(() => { game.city.funds = 444; dispatchEvent(new Event('pagehide')); }); await A2.waitForFunction(() => Cloud.cur && !Cloud.cur.busy); await A2.unroute('**/api/cities/*');
  await A2.reload(); await A2.click('#cont'); await A2.evaluate(() => game.setSpeed(0)); assert.equal(await A2.evaluate(() => game.city.funds), 444); assert.equal(await A2.locator('#ours').count(), 0); console.log('lost answer handled');
  // the server goes away while playing, and the page is reloaded once it is back
  await A2.route('**/api/**', r => r.abort()); await A2.evaluate(() => { game.city.funds = 555; dispatchEvent(new Event('pagehide')); }); await A2.waitForFunction(() => !Cloud.cur.busy); await A2.click('#acts [data-open=saves]'); await A2.waitForSelector('#stat'); console.log('offline:', await A2.textContent('#stat')); assert.equal(await A2.textContent('#saved'), 'Not saved onlineKept in this browser'); await shot(A2, 'o8-offline'); await A2.unroute('**/api/**');
  await A2.reload(); await A2.click('#cont'); assert.equal(await A2.evaluate(() => game.city.funds), 555); console.log('nothing lost while offline');
  // a new city keeps the old one
  await A2.click('#acts [data-open=start]'); await A2.click('#yes'); await A2.waitForSelector('[data-port]'); await A2.click('[data-port=frontier]'); await A2.evaluate(() => { const c = game.city; for (let i = 0; i < Sim.N * 80; i++) { const p = c.plan('frontier', i % Sim.N, i / Sim.N | 0); if (p.ok) { game.view.centre(i % Sim.N + 1.5, (i / Sim.N | 0) + 1.5); break; } } });
  await A2.waitForTimeout(300); const box = await A2.locator('#map').boundingBox(); await A2.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await A2.mouse.down(); await A2.mouse.up(); await A2.waitForFunction(() => game.city.hasPort()); await A2.click('#x'); await A2.evaluate(() => game.setSpeed(0)); await A2.click('#acts [data-open=saves]'); await A2.waitForSelector('[data-go^=cities]'); assert.equal(online().length, 2); await shot(A2, 'o7-two');
  await A2.click('[data-go^=cities]'); await A2.waitForFunction(() => game.city.funds === 555 || game.city.pop > 1000); await A2.evaluate(() => game.setSpeed(0)); console.log('switched back to the first city');
  // signing out leaves nothing behind
  await A2.click('#acts [data-open=saves]'); await A2.click('#out'); await A2.waitForFunction(() => document.querySelector('#mine')?.textContent === 'Sign in'); assert.equal(await A2.evaluate(() => Object.keys(localStorage).filter(k => /city|mine/.test(k.slice(14))).length), 0); assert.equal(await A2.locator('#cont').count(), 0); console.log('signed out clean');
  console.log('errors', errors); await browser.close(); await app.stop(); process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
