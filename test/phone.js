/* Plays it as an app on a phone, with a finger, against the real server.  node test/phone.js [picture folder]  (Node 24, Playwright) */
const { chromium, devices } = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert');
const { create, settings } = require('../server/server.js'), { play } = require('./bot.js');
(async () => {
  const dir = fs.mkdtempSync('/tmp/phone-'), shots = process.argv[2], mails = [], errors = [], PORT = 4193, at = `http://localhost:${PORT}`; if (shots) fs.mkdirSync(shots, { recursive: true });
  const app = create({ ...settings({ BASE_URL: at, DB_PATH: dir + '/a.db', GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'x', SMTP_URL: 'smtp://x', MAIL_FROM: 'a@b.test' }) }, { mailer: { sendMail: async m => mails.push(m) } }); await new Promise(r => app.server.listen(PORT, '127.0.0.1', r));
  const browser = await chromium.launch(), city = play(5, 'passenger', 8).c.save(), { defaultBrowserType, ...iPhone } = devices['iPhone 15 Pro'];
  const x = await browser.newContext({ ...iPhone, viewport: { width: 393, height: 852 } }); await x.route(/googleapis|gstatic/, r => r.abort());
  const p = await x.newPage(), cdp = await x.newCDPSession(p); p.on('pageerror', e => errors.push(e.stack)); p.on('console', m => /Content Security|manifest/i.test(m.text()) && errors.push(m.text()));
  const inApp = async (top, right, bottom, left) => { await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'display-mode', value: 'standalone' }] }); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left } }); };
  const shot = n => shots && p.screenshot({ path: path.join(shots, n + '.png') }), touch = (type, ...q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q.map(([x, y], id) => ({ x, y, id })) });
  await inApp(0, 0, 34, 0); await p.goto(at); await p.waitForSelector('#mine');
  const m = await cdp.send('Page.getAppManifest'); assert.deepEqual(m.errors, []); assert.match(m.url, /manifest\.json$/); console.log('the browser accepts the manifest');
  const fits = async n => { const o = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]); assert.deepEqual(o, [0, 0], n); }; await fits('start'); await shot('p1-start');

  // a finger on the map
  await p.evaluate(s => { game.play(Sim.City.load(s)); game.setSpeed(0); }, city); await p.waitForTimeout(300); await shot('p2-city');
  const spot = await p.evaluate(() => { const c = game.city, r = document.getElementById('map').getBoundingClientRect(); for (let y = 200; y < r.height - 120; y += 7) for (let x = 60; x < r.width - 60; x += 7) { const [a, b] = game.view.hit(x, y); if (c.lvl[Sim.at(a, b)] > 1) return [x + r.left, y + r.top]; } });
  const card = () => p.locator('#card.plot').isVisible(), tool = () => p.evaluate(() => document.querySelector('#tools .on').dataset.tool), funds = () => p.evaluate(() => game.city.funds), money = await funds();
  for (const t of ['look', 'clear', 'road', 'hab']) { await p.evaluate(t => game.choose(t), t); await touch('touchStart', spot); await p.waitForTimeout(750); assert.ok(await card(), t); assert.equal(await tool(), 'look'); if (t === 'clear') await shot('p3-hold'); await touch('touchEnd'); await p.waitForTimeout(60); assert.ok(await card(), t); assert.equal(await funds(), money); await p.click('#x'); }
  await p.evaluate(() => game.choose('hab')); await touch('touchStart', spot); await touch('touchMove', [spot[0] + 30, spot[1]]); await p.waitForTimeout(750); assert.ok(!await card()); await touch('touchCancel');      // a drag is still a drag
  await p.evaluate(() => game.choose('look')); const z = await p.evaluate(() => game.view.cam.z); await touch('touchStart', spot, [spot[0] + 60, spot[1]]); await touch('touchMove', spot, [spot[0] + 90, spot[1]]); await p.waitForTimeout(750); assert.ok(!await card()); await touch('touchEnd'); assert.ok(await p.evaluate(() => game.view.cam.z) > z);
  await p.touchscreen.tap(...spot); assert.ok(await card()); await p.click('#x'); console.log('press and hold opens the card and never builds; drag, pinch and tap still work');

  // sign in with the code, with the app closed by the phone in between
  await p.evaluate(() => game.card('saves')); await p.fill('#addr', 'ann@b.test'); await p.click('#mail button'); await p.waitForSelector('#code'); await p.waitForSelector('#said.good'); await shot('p4-code');
  await p.reload(); await p.waitForSelector('#code'); const code = mails.at(-1).text.match(/code is (\d{6})/)[1]; await p.fill('#digits', code === '111111' ? '222222' : '111111'); await p.click('#code button'); await p.waitForSelector('#said.neg'); assert.match(await p.textContent('#said'), /not right/);
  await p.fill('#digits', code); await p.click('#code button'); await p.waitForSelector('#mine:text("Your cities")'); const row = () => app.store.db.prepare('SELECT id, rev FROM cities').all(); assert.equal(row().length, 1); console.log('signed in with the code; the city came along');
  await p.click('#cont'); await p.evaluate(() => { game.setSpeed(0); return Cloud.flush(); });

  // the app sleeps while the city is played on another device, then while a new version goes live
  const sleep = async between => { await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => window.asleep, configurable: true }); window.asleep = true; window.realNow = Date.now; document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForFunction(() => !Cloud.cur.dirty); await between(); await p.evaluate(() => { const now = window.realNow(); Date.now = () => now + 9e4; window.asleep = false; document.dispatchEvent(new Event('visibilitychange')); Date.now = window.realNow; }); };
  await sleep(async () => p.evaluate(async () => { const c = Cloud.cur, r = await fetch('/api/cities/' + c.id, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rev: c.rev, save: { ...c.save, funds: 4321 } }) }); if (!r.ok) throw r.status; }));
  await p.waitForFunction(() => game.city.funds === 4321); assert.equal(await p.locator('#ours').count(), 0); await p.evaluate(() => { game.setSpeed(0); return Cloud.flush(); }); console.log('woke up to the latest copy');
  await sleep(async () => { await p.evaluate(() => { Cloud.version = 'older'; window.before = true; }); }); await p.waitForFunction(() => !window.before && window.game?.city?.hasPort() && document.getElementById('card').hidden); assert.equal(await p.evaluate(() => game.city.name), city.name); assert.doesNotMatch(await p.textContent('#saved'), /Not saved/); console.log('woke up to a new version, and carried on with the city');

  // on its side
  await p.setViewportSize({ width: 852, height: 393 }); await inApp(0, 59, 21, 59); await p.waitForTimeout(500); await fits('side'); await shot('p5-side'); await p.evaluate(() => game.card('help')); await p.waitForTimeout(100); await shot('p6-side-help');
  console.log('errors', errors); await browser.close(); await app.stop(); process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
