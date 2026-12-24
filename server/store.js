/* Everything the server remembers, in one SQLite file. Saves are kept gzipped. */
'use strict';
const { DatabaseSync } = require('node:sqlite');
const { randomBytes, randomInt, createHash } = require('node:crypto');

const LIMITS = { cities: 5, points: 10 };
const SESSION_DAYS = 60, LINK_MINUTES = 15, TRIES = 5;
const token = () => randomBytes(32).toString('base64url');
const hash = t => createHash('sha256').update(String(t)).digest('hex');      // only hashes of tokens are stored
const now = () => Date.now();

const TABLES = [`
  CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, google TEXT UNIQUE, created INTEGER NOT NULL) STRICT;
  CREATE TABLE sessions (hash TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL) STRICT;
  CREATE INDEX sessions_user ON sessions(user);
  CREATE TABLE links (hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires INTEGER NOT NULL) STRICT;
  CREATE TABLE cities (id INTEGER PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL, date TEXT NOT NULL, pop INTEGER NOT NULL, rev INTEGER NOT NULL, updated INTEGER NOT NULL, data BLOB NOT NULL) STRICT;
  CREATE INDEX cities_user ON cities(user);
  CREATE TABLE points (id INTEGER PRIMARY KEY, city INTEGER NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
    label TEXT NOT NULL, date TEXT NOT NULL, pop INTEGER NOT NULL, created INTEGER NOT NULL, data BLOB NOT NULL) STRICT;
  CREATE INDEX points_city ON points(city);
`, `
  CREATE TABLE codes (hash TEXT PRIMARY KEY, code TEXT NOT NULL, link TEXT NOT NULL REFERENCES links(hash) ON DELETE CASCADE, tries INTEGER NOT NULL) STRICT;
  CREATE INDEX codes_link ON codes(link);
`];      // add later changes as new entries; each runs once

class Store {
  constructor(path, maxUsers = 500) {
    this.db = new DatabaseSync(path, { timeout: 5000 }); this.maxUsers = maxUsers; this.cache = new Map();
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA secure_delete = ON;');
    for (let v = this.db.prepare('PRAGMA user_version').get().user_version; v < TABLES.length; v++) this.all(() => { this.db.exec(TABLES[v]); this.db.exec(`PRAGMA user_version = ${v + 1}`); });
  }
  q(sql) { let s = this.cache.get(sql); if (!s) this.cache.set(sql, s = this.db.prepare(sql)); return s; }
  /* all of it happens, or none of it */
  all(work) { this.db.exec('BEGIN IMMEDIATE'); try { const r = work(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; } }
  close() { this.db.close(); }
  tidy() { this.q('DELETE FROM sessions WHERE expires < ?').run(now()); this.q('DELETE FROM links WHERE expires < ?').run(now()); }

  /* ---- people ---- */
  /* Returns the user for a proven email address, making one if there is room. Null means the server is full. */
  user(email, google = null) {
    return this.all(() => {
      let u = google && this.q('SELECT * FROM users WHERE google = ?').get(google);
      if (u) return u;
      u = this.q('SELECT * FROM users WHERE email = ?').get(email);
      if (!u) {
        if (this.q('SELECT count(*) n FROM users').get().n >= this.maxUsers) return null;
        this.q('INSERT INTO users (email, google, created) VALUES (?, ?, ?)').run(email, google, now());
      } else if (google && !u.google) this.q('UPDATE users SET google = ? WHERE id = ?').run(google, u.id);
      return this.q('SELECT * FROM users WHERE email = ?').get(email);
    });
  }
  forget(user) { this.q('DELETE FROM users WHERE id = ?').run(user); }

  openSession(user) { const t = token(); this.q('INSERT INTO sessions VALUES (?, ?, ?)').run(hash(t), user, now() + SESSION_DAYS * 864e5); return t; }
  /* the signed-in user, or undefined. fresh says the session was extended, so the cookie should be too */
  session(t) {
    const s = this.q('SELECT s.hash, s.expires, u.id, u.email FROM sessions s JOIN users u ON u.id = s.user WHERE s.hash = ? AND s.expires > ?').get(hash(t), now());
    if (s && s.expires - now() < (SESSION_DAYS - 7) * 864e5) { this.q('UPDATE sessions SET expires = ? WHERE hash = ?').run(now() + SESSION_DAYS * 864e5, s.hash); s.fresh = true; }
    return s;
  }
  closeSession(t) { this.q('DELETE FROM sessions WHERE hash = ?').run(hash(t)); }

  /* One email gives two ways in, and using either ends both: a link, or a short code together with the ticket kept by the browser that asked.
     The code is stored mixed with the ticket, because six digits alone could be worked back from their hash. */
  makeLink(email) {
    const link = token(), ticket = token(), code = String(randomInt(1e6)).padStart(6, '0');
    this.all(() => { this.q('INSERT INTO links VALUES (?, ?, ?)').run(hash(link), email, now() + LINK_MINUTES * 6e4); this.q('INSERT INTO codes VALUES (?, ?, ?, 0)').run(hash(ticket), hash(ticket + code), hash(link)); });
    return { link, ticket, code };
  }
  /* whose code this ticket is waiting for, or undefined once it is used, too old, or guessed at too often */
  codeFor(ticket) { return this.q('SELECT l.email FROM codes c JOIN links l ON l.hash = c.link WHERE c.hash = ? AND c.tries < ? AND l.expires > ?').get(hash(ticket), TRIES, now())?.email; }
  useCode(ticket, code) {
    if (!this.codeFor(ticket)) return; const c = this.q('UPDATE codes SET tries = tries + 1 WHERE hash = ? RETURNING code, link').get(hash(ticket));
    return c.code === hash(ticket + code) ? this.q('DELETE FROM links WHERE hash = ? RETURNING email').get(c.link)?.email : undefined;
  }
  readLink(t) { return this.q('SELECT email FROM links WHERE hash = ? AND expires > ?').get(hash(t), now())?.email; }
  useLink(t) { return this.q('DELETE FROM links WHERE hash = ? AND expires > ? RETURNING email').get(hash(t), now())?.email; }

  /* ---- cities. Every call names the user, so nobody can reach another person's city ---- */
  cities(user) {
    const out = this.q('SELECT id, name, date, pop, rev, updated FROM cities WHERE user = ? ORDER BY updated DESC').all(user);
    for (const c of out) c.points = this.q('SELECT id, label, date, pop, created FROM points WHERE city = ? ORDER BY created DESC, id DESC').all(c.id);
    return out;
  }
  city(user, id) { return this.q('SELECT * FROM cities WHERE id = ? AND user = ?').get(id, user); }
  addCity(user, m, data) {
    return this.all(() => {
      if (this.q('SELECT count(*) n FROM cities WHERE user = ?').get(user).n >= LIMITS.cities) return null;
      return Number(this.q('INSERT INTO cities (user, name, date, pop, rev, updated, data) VALUES (?, ?, ?, ?, 1, ?, ?)').run(user, m.name, m.date, m.pop, now(), data).lastInsertRowid);
    });
  }
  /* rev is the version the player last saw. If another device has saved since, nothing is written and this returns null. */
  autosave(user, id, rev, m, data) {
    return this.q('UPDATE cities SET name = ?, date = ?, pop = ?, rev = rev + 1, updated = ?, data = ? WHERE id = ? AND user = ? AND rev = ? RETURNING rev').get(m.name, m.date, m.pop, now(), data, id, user, rev)?.rev ?? null;
  }
  dropCity(user, id) { return this.q('DELETE FROM cities WHERE id = ? AND user = ?').run(id, user).changes > 0; }
  addPoint(user, id, label, m, data) {
    return this.all(() => {
      if (!this.city(user, id) || this.q('SELECT count(*) n FROM points WHERE city = ?').get(id).n >= LIMITS.points) return null;
      return Number(this.q('INSERT INTO points (city, label, date, pop, created, data) VALUES (?, ?, ?, ?, ?, ?)').run(id, label, m.date, m.pop, now(), data).lastInsertRowid);
    });
  }
  point(user, id) { return this.q('SELECT p.* FROM points p JOIN cities c ON c.id = p.city WHERE p.id = ? AND c.user = ?').get(id, user); }
  dropPoint(user, id) { return this.q('DELETE FROM points WHERE id = ? AND city IN (SELECT id FROM cities WHERE user = ?)').run(id, user).changes > 0; }
}
module.exports = { Store, LIMITS, LINK_MINUTES, SESSION_DAYS, token, hash };
