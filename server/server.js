/* The server of the city engine: hands out the game, signs people in, and keeps their cities. Which game it is comes from js/rules.js.
   Listens on this machine only. The web server in front of it provides https. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const { createHash, timingSafeEqual } = require('node:crypto');
const { Store, LIMITS, LINK_MINUTES, SESSION_DAYS, token } = require('./store.js'), { GAME } = require('../js/rules.js');

const MAX_BODY = 1e6, MAX_CITY = 1.5e6;

function settings(env = process.env) {
  const address = (name, text) => {
    const u = new URL(text);
    if (u.pathname !== '/') throw new Error(name + ' must be an address of its own, such as https://city.example.com, with no folder after it');
    if (u.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(u.hostname)) throw new Error(name + ' must start with https://');
    return u;
  };
  const base = address('BASE_URL', env.BASE_URL || 'http://localhost:' + GAME.port), others = (env.OTHER_URLS || '').split(/[\s,]+/).filter(Boolean).map(x => address('OTHER_URLS', x));
  if (others.some(u => u.protocol !== base.protocol)) throw new Error('OTHER_URLS must start the same way as BASE_URL');
  return {
    origin: base.origin, others: others.map(u => u.origin), secure: base.protocol === 'https:', host: env.HOST || '127.0.0.1', port: +(env.PORT || GAME.port),
    db: env.DB_PATH || path.join(__dirname, GAME.short + '.db'), web: env.WEB_ROOT || path.join(__dirname, '..'), maxUsers: +(env.MAX_USERS || 500), mailsPerDay: +(env.MAILS_PER_DAY || 200),
    google: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET, auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token' } : null,
    smtp: env.SMTP_URL && env.MAIL_FROM ? { url: env.SMTP_URL, from: env.MAIL_FROM, key: env.DKIM_KEY_FILE ? fs.readFileSync(env.DKIM_KEY_FILE, 'utf8') : null } : null,
  };
}

/* the commit this copy came from, written by the updater */
const version = (() => { try { return fs.readFileSync(path.join(__dirname, '..', 'version.txt'), 'utf8').trim(); } catch { return null; } })();

/* ---- the game's own files, read once at start ---- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/manifest+json; charset=utf-8', '.png': 'image/png' };
const APP = 'js/app';      // a game with a manifest.json and icons in this folder can be put on a phone's home screen as an app
function gameFiles(root) {
  const list = (d, ends) => fs.readdirSync(path.join(root, d)).filter(f => ends.test(f)).map(f => d + '/' + f), app = fs.existsSync(path.join(root, APP, 'manifest.json'));
  const out = new Map(), names = ['index.html', 'style.css', ...['js', 'js/engine'].flatMap(d => list(d, /\.js$/)), ...(app ? list(APP, /\.png$|^manifest\.json$/) : [])];
  const head = '<meta charset="utf-8">\n<meta name="city-server" content="1">'      // tells the game that accounts exist here
    + (app ? `\n<link rel="manifest" href="${APP}/manifest.json">\n<link rel="icon" href="${APP}/icon-192.png">\n<link rel="apple-touch-icon" href="${APP}/icon-180.png">\n<meta name="theme-color" content="${JSON.parse(fs.readFileSync(path.join(root, APP, 'manifest.json'), 'utf8')).theme_color}">` : '');
  for (const f of names) {
    let b = fs.readFileSync(path.join(root, f));
    if (f === 'index.html') b = Buffer.from(b.toString().replace('<meta charset="utf-8">', head));
    out.set('/' + f, { type: TYPES[path.extname(f)], plain: b, gz: zlib.gzipSync(b, { level: 9 }), tag: `"${createHash('sha256').update(b).digest('hex').slice(0, 20)}"` });
  }
  out.set('/', out.get('/index.html')); return out;
}

/* a simple allowance per key: at most n in each stretch of time */
class Limit {
  constructor(n, minutes) { this.n = n; this.ms = minutes * 6e4; this.seen = new Map(); }
  ok(key) {
    const t = Date.now(); let s = this.seen.get(key);
    if (!s || s.until < t) { if (this.seen.size > 20000) this.sweep(true); this.seen.set(key, s = { n: 0, until: t + this.ms }); }
    return ++s.n <= this.n;
  }
  sweep(hard) { const t = Date.now(); for (const [k, s] of this.seen) if (s.until < t) this.seen.delete(k); if (hard && this.seen.size > 20000) this.seen.clear(); }
}

class Refuse extends Error { constructor(status, say, more) { super(say); this.status = status; this.more = more; } }

/* With a key, every email is signed for the domain it comes from, which mail services check before trusting it.
   The matching public half is the DNS record game._domainkey. */
function makeMailer({ url, from, key }) {
  const domain = from.match(/@([a-z0-9.-]+)/i)?.[1]; if (!domain) throw new Error('MAIL_FROM needs an email address');
  return require('nodemailer').createTransport({ url, connectionTimeout: 10e3, socketTimeout: 20e3, ...(key ? { dkim: { domainName: domain, keySelector: 'game', privateKey: key } } : {}) });
}

/* deps lets the tests stand in for Google and the mail server */
function create(cfg, deps = {}) {
  const store = new Store(cfg.db, cfg.maxUsers), files = gameFiles(cfg.web), Sim = require(path.join(path.resolve(cfg.web), 'js/sim.js'));
  const ask = deps.fetch || fetch, warn = deps.warn || console.error;
  let mailer = deps.mailer;
  if (cfg.smtp && !mailer) mailer = makeMailer(cfg.smtp);
  const NAME = (cfg.secure ? '__Host-' : '') + 'city', HOP = (cfg.secure ? '__Host-' : '') + 'hop', MAIL = (cfg.secure ? '__Host-' : '') + 'mail';
  const limits = { any: new Limit(240, 1), save: new Limit(40, 1), sign: new Limit(20, 15), mailIp: new Limit(8, 60), mailTo: new Limit(4, 60), code: new Limit(20, 1440), mailDay: new Limit(cfg.mailsPerDay, 1440) };
  const chores = setInterval(() => { store.tidy(); Object.values(limits).forEach(l => l.sweep()); }, 6e5); chores.unref();

  // the address this visitor used: one of ours, as Apache reports it, or else the main one. A visitor cannot make up another.
  const sites = new Map([cfg.origin, ...cfg.others].map(o => [new URL(o).host, o]));
  const site = req => sites.get((req.headers['x-forwarded-host'] || '').split(',').at(-1).trim().toLowerCase()) || cfg.origin;
  const cookie = (name, value, seconds) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${cfg.secure ? '; Secure' : ''}`;
  const readCookie = (req, name) => { for (const c of (req.headers.cookie || '').split(';')) { const k = c.indexOf('='); if (c.slice(0, k).trim() === name) return c.slice(k + 1).trim(); } };
  const signIn = user => cookie(NAME, store.openSession(user), SESSION_DAYS * 86400);

  /* The proxy adds the real visitor's address at the end of X-Forwarded-For; anything before it could be made up.
     One home or phone on IPv6 owns a whole /64, so those count as one visitor. */
  function visitor(req) {
    const near = req.socket.remoteAddress || '', local = /^(::1|127\.|::ffff:127\.)/.test(near);
    const ip = (local && (req.headers['x-forwarded-for'] || '').split(',').pop().trim() || near).replace(/^::ffff:/, '');
    if (!ip.includes(':')) return ip;
    const [a, b] = ip.split('::'), L = a ? a.split(':') : [], R = b ? b.split(':') : [];
    return (b === undefined ? L : [...L, ...Array(Math.max(0, 8 - L.length - R.length)).fill('0'), ...R]).slice(0, 4).join(':');
  }

  async function body(req) {
    if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw new Refuse(415, 'Expected JSON.');
    const parts = []; let n = 0;
    for await (const p of req) { n += p.length; if (n > MAX_BODY) throw new Refuse(413, 'That city is too large to save.'); parts.push(p); }
    try { const o = JSON.parse(Buffer.concat(parts)); if (o && typeof o === 'object' && !Array.isArray(o)) return o; } catch {}
    throw new Refuse(400, 'That request could not be read.');
  }
  /* Opens the city with the game's own rules, so a damaged save is never stored, and the listed size is the true one */
  function check(save) {
    try {
      if (!save || !Array.isArray(save.structs) || save.structs.length > 4096 || save.history?.length > 600 || save.log?.length > 40 || typeof save.name !== 'string') throw 0;
      if (![save.funds, save.tick, save.rng, save.seed].every(Number.isFinite)) throw 0;
      const c = Sim.City.load(save), text = JSON.stringify(save); if (text.length > MAX_CITY || !c.hasPort() || !Number.isFinite(c.pop)) throw 0;
      return [{ name: tidy(save.name, 24) || GAME.city, date: c.date(), pop: Math.round(c.pop) }, zlib.gzipSync(text)];
    } catch { throw new Refuse(422, 'That city could not be read, so it was not saved.'); }
  }
  const tidy = (s, n) => typeof s === 'string' ? s.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, n) : '';
  const open = row => JSON.parse(zlib.gunzipSync(row.data));
  const emailOf = s => { const e = typeof s === 'string' ? s.trim().toLowerCase() : ''; return e.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(e) ? e : null; };
  const many = () => new Refuse(429, 'Too many tries. Wait a little and try again.');

  /* ---- signing in with Google ---- */
  function toGoogle(req, res) {
    if (!cfg.google) throw new Refuse(404, 'Google sign-in is not set up.');
    if (!limits.sign.ok(visitor(req))) throw many();
    const state = token(), nonce = token(), verifier = token(), u = new URL(cfg.google.auth);
    u.search = new URLSearchParams({ client_id: cfg.google.id, redirect_uri: site(req) + '/auth/google/back', response_type: 'code', scope: 'openid email', state, nonce, prompt: 'select_account',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' });
    res.writeHead(302, { Location: u.href, 'Set-Cookie': cookie(HOP, [state, nonce, verifier].join('.'), 600), 'Cache-Control': 'no-store' }).end();
  }
  async function fromGoogle(req, res, url) {
    const [state, nonce, verifier] = (readCookie(req, HOP) || '').split('.'), got = url.searchParams.get('state') || '', code = url.searchParams.get('code');
    const back = (note, set) => res.writeHead(302, { Location: '/' + (note ? '#sign-in=' + note : ''), 'Set-Cookie': [cookie(HOP, '', 0), ...(set ? [set] : [])], 'Cache-Control': 'no-store' }).end();
    if (!cfg.google || !limits.sign.ok(visitor(req))) return back('failed');
    if (!state || !verifier || got.length !== state.length || !timingSafeEqual(Buffer.from(got), Buffer.from(state)) || !code) return back(url.searchParams.has('error') ? 'cancelled' : 'failed');
    try {
      const r = await ask(cfg.google.token, { method: 'POST', signal: AbortSignal.timeout(10e3), body: new URLSearchParams({ code, client_id: cfg.google.id, client_secret: cfg.google.secret, redirect_uri: site(req) + '/auth/google/back', grant_type: 'authorization_code', code_verifier: verifier }) });
      if (!r.ok) throw new Error('Google answered ' + r.status);
      // This token came straight from Google over https, which is what proves it, so its contents are checked but not its signature
      const id = JSON.parse(Buffer.from((await r.json()).id_token.split('.')[1], 'base64url'));
      const email = emailOf(id.email);
      if (!['https://accounts.google.com', 'accounts.google.com'].includes(id.iss) || id.aud !== cfg.google.id || !(id.exp * 1000 > Date.now()) || id.nonce !== nonce || !id.sub) throw new Error('Google sign-in did not match');
      if (!email || id.email_verified !== true) return back('unverified');
      const u = store.user(email, String(id.sub)); return u ? back('', signIn(u.id)) : back('full');
    } catch (e) { warn('Google sign-in failed:', e.message); return back('failed'); }
  }

  /* ---- signing in by email ---- */
  /* The email holds a link and a code. The link opens in the phone's browser, which an app on the home screen shares no sign-in with,
     so there the code is typed instead. It only works in the browser or app that asked for it, which the cookie proves. */
  async function sendLink(req, res) {
    if (!mailer) throw new Refuse(404, 'Email sign-in is not set up.');
    const email = emailOf((await body(req)).email); if (!email) throw new Refuse(400, 'That email address does not look right.');
    if (!limits.mailIp.ok(visitor(req)) || !limits.mailTo.ok(email) || !limits.mailDay.ok('all')) throw many();
    const made = store.makeLink(email), link = `${site(req)}/#link=${made.link}`;      // the token sits after a #, so it never reaches any server log
    try { await mailer.sendMail({ from: cfg.smtp.from, to: { address: email, name: '' }, subject: `${made.code} is your ${GAME.name} sign-in code`, text: `Your ${GAME.name} sign-in code is ${made.code}\n\nType it into the game where you asked for it. Never give it to anyone else.\n\nOr open this link to sign in to the game in your browser:\n\n${link}\n\nOnly one of them can be used, once, within ${LINK_MINUTES} minutes. If you did not ask for this, you can ignore this email.\n` }); }
    catch (e) { warn('Mail failed:', e.message); throw new Refuse(502, 'The email could not be sent. Try again later.'); }
    res.setHeader('Set-Cookie', cookie(MAIL, made.ticket, LINK_MINUTES * 60)); return { sent: true, minutes: LINK_MINUTES };
  }
  async function useCode(req, res) {
    if (!limits.sign.ok(visitor(req))) throw many();
    const code = String((await body(req)).code ?? '').replace(/\D/g, ''), ticket = readCookie(req, MAIL), email = ticket && store.codeFor(ticket);
    if (!email) throw new Refuse(410, 'That code has expired or was already used. Ask for a new one.', { gone: true });
    if (!limits.code.ok(email)) throw new Refuse(429, 'Too many codes were tried for this address today. Use the link in the email instead.');
    if (!store.useCode(ticket, code)) throw store.codeFor(ticket) ? new Refuse(422, 'That code is not right. Check the newest email.') : new Refuse(410, 'That was too many wrong codes. Ask for a new one.', { gone: true });
    const u = store.user(email); if (!u) throw new Refuse(403, 'New accounts are closed for now.');
    res.setHeader('Set-Cookie', [signIn(u.id), cookie(MAIL, '', 0)]); return { email };
  }
  /* Opening a link only shows whose it is. Signing in takes a press, so mail scanners that open links do not use it up. */
  async function useLink(req, res) {
    if (!limits.sign.ok(visitor(req))) throw many();
    const { token: t, go } = await body(req), gone = () => new Refuse(410, 'That link has expired or was already used. Ask for a new one.');
    if (!go) { const email = store.readLink(t); if (!email) throw gone(); return { email }; }
    const email = store.useLink(t); if (!email) throw gone();
    const u = store.user(email); if (!u) throw new Refuse(403, 'New accounts are closed for now.');
    res.setHeader('Set-Cookie', signIn(u.id)); return { email };
  }

  /* ---- what the game can ask for ---- */
  async function api(req, res, url) {
    const p = url.pathname, m = req.method, who = visitor(req);
    if (!limits.any.ok(who)) throw many();
    if (m !== 'GET' && req.headers.origin !== site(req)) throw new Refuse(403, 'That request came from another site.');      // stops other sites acting as the player
    const key = readCookie(req, NAME), me = key && store.session(key);
    if (me?.fresh) res.setHeader('Set-Cookie', cookie(NAME, key, SESSION_DAYS * 86400));
    if (p === '/api/me' && m === 'GET') return { google: !!cfg.google, email: !!mailer, version, limits: LIMITS, me: me ? { id: me.id, email: me.email } : null, cities: me ? store.cities(me.id) : [] };
    if (p === '/api/link' && m === 'POST') return sendLink(req, res);
    if (p === '/api/code' && m === 'POST') return useCode(req, res);
    if (p === '/api/link/use' && m === 'POST') return useLink(req, res);
    if (p === '/api/sign-out' && m === 'POST') { if (key) store.closeSession(key); res.setHeader('Set-Cookie', cookie(NAME, '', 0)); return {}; }
    if (!me) throw new Refuse(401, 'Sign in first.');
    if (p === '/api/me' && m === 'DELETE') { store.forget(me.id); res.setHeader('Set-Cookie', cookie(NAME, '', 0)); return {}; }
    const [, what, id, more] = p.match(/^\/api\/(cities|points)(?:\/(\d{1,15}))?(\/points)?$/) || [], none = () => new Refuse(404, 'That city is no longer here.');
    if (!what) throw new Refuse(404, 'Nothing here.');
    if (m === 'POST' || m === 'PUT') { if (!limits.save.ok(me.id)) throw many(); }
    if (what === 'cities' && !id && m === 'POST') {
      const [meta, data] = check((await body(req)).save), made = store.addCity(me.id, meta, data);
      if (!made) throw new Refuse(409, `You already have ${LIMITS.cities} cities. Delete one to make room.`, { full: true });
      return { id: made, rev: 1 };
    }
    if (what === 'cities' && id && !more) {
      if (m === 'GET') { const c = store.city(me.id, +id); if (!c) throw none(); return { id: c.id, rev: c.rev, save: open(c) }; }
      if (m === 'PUT') {
        const b = await body(req), [meta, data] = check(b.save), rev = Number.isInteger(b.rev) ? store.autosave(me.id, +id, b.rev, meta, data) : null;
        if (rev !== null) return { rev };
        const c = store.city(me.id, +id); if (!c) throw none();
        throw new Refuse(409, 'This city was also played somewhere else.', { rev: c.rev, date: c.date, pop: c.pop, updated: c.updated });
      }
      if (m === 'DELETE') { if (!store.dropCity(me.id, +id)) throw none(); return {}; }
    }
    if (what === 'cities' && id && more && m === 'POST') {
      const b = await body(req), [meta, data] = check(b.save); if (!store.city(me.id, +id)) throw none();
      const made = store.addPoint(me.id, +id, tidy(b.label, 40) || meta.date, meta, data);
      if (!made) throw new Refuse(409, `This city already has ${LIMITS.points} save points. Delete one to make room.`, { full: true });
      return { id: made };
    }
    if (what === 'points' && id && !more) {
      if (m === 'GET') { const s = store.point(me.id, +id); if (!s) throw none(); return { id: s.id, city: s.city, save: open(s) }; }
      if (m === 'DELETE') { if (!store.dropPoint(me.id, +id)) throw none(); return {}; }
    }
    throw new Refuse(405, 'Nothing here.');
  }

  const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; manifest-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('Content-Security-Policy', CSP);
    const json = (status, o) => {
      if (res.headersSent || res.destroyed) return;
      let b = Buffer.from(JSON.stringify(o)); const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding' };
      if (b.length > 2000 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { b = zlib.gzipSync(b); h['Content-Encoding'] = 'gzip'; }
      if (status === 413) h.Connection = 'close'; res.writeHead(status, { ...h, 'Content-Length': b.length }).end(b);
    };
    try {
      let url; try { url = new URL(req.url, 'http://x'); } catch { throw new Refuse(400, 'Bad address.'); }
      if (url.pathname.startsWith('/api/')) return json(200, await api(req, res, url));
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new Refuse(405, 'Nothing here.');
      if (url.pathname === '/auth/google') return toGoogle(req, res);
      if (url.pathname === '/auth/google/back') return await fromGoogle(req, res, url);
      if (url.pathname === '/healthz') { store.q('SELECT 1').get(); return json(200, { ok: true, version }); }
      const f = files.get(url.pathname); if (!f) throw new Refuse(404, 'Nothing here.');
      const h = { 'Content-Type': f.type, 'Cache-Control': 'no-cache', ETag: f.tag, Vary: 'Accept-Encoding' };
      if (req.headers['if-none-match']?.includes(f.tag.slice(1, -1))) return res.writeHead(304, h).end();
      const zip = /\bgzip\b/.test(req.headers['accept-encoding'] || ''), b = zip ? f.gz : f.plain; if (zip) h['Content-Encoding'] = 'gzip';
      res.writeHead(200, { ...h, 'Content-Length': b.length }).end(req.method === 'HEAD' ? undefined : b);
    } catch (e) {
      if (e instanceof Refuse) return json(e.status, { error: e.message, ...e.more });
      if (req.destroyed && !req.complete) return;
      warn(e); json(500, { error: 'Something went wrong on the server.' });
    }
  });
  server.requestTimeout = 30e3; server.headersTimeout = 15e3; server.maxConnections = 500;
  const stop = () => new Promise(done => { clearInterval(chores); server.close(() => { store.close(); done(); }); server.closeIdleConnections(); setTimeout(() => server.closeAllConnections(), 4000).unref(); });
  return { server, store, stop };
}

if (require.main === module) {
  process.umask(0o077);
  const cfg = settings(), app = create(cfg);
  app.server.listen(cfg.port, cfg.host, () => console.log(`${GAME.name} on ${cfg.host}:${cfg.port} for ${[cfg.origin, ...cfg.others].join(' and ')}. Google sign-in ${cfg.google ? 'on' : 'off'}, email sign-in ${cfg.smtp ? 'on' : 'off'}.`));
  app.server.on('error', e => { console.error(e.message); process.exit(1); });
  for (const s of ['SIGTERM', 'SIGINT']) process.once(s, () => app.stop().then(() => process.exit(0)));
}
module.exports = { create, settings, makeMailer };
