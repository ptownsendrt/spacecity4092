/* Makes a safe copy of the saves while the server runs, and keeps the newest 14.
   node backup.js <database> <folder> */
'use strict';
const { DatabaseSync, backup } = require('node:sqlite'), fs = require('node:fs'), path = require('node:path');
const KEEP = 14, [from, to] = process.argv.slice(2), base = path.basename(from || '', '.db');      // the copies are named after the database
(async () => {
  if (!from || !to || !fs.existsSync(from)) throw new Error('Usage: node backup.js <database> <folder>');
  process.umask(0o077); fs.mkdirSync(to, { recursive: true });
  const name = `${base}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.db`, out = path.join(to, name), part = out + '.part';
  const db = new DatabaseSync(from, { timeout: 5000 }); await backup(db, part); db.close();
  const copy = new DatabaseSync(part), ok = copy.prepare('PRAGMA integrity_check').get().integrity_check; copy.exec('PRAGMA journal_mode = DELETE'); copy.close();
  if (ok !== 'ok') throw new Error('The copy is damaged: ' + ok);
  fs.renameSync(part, out);
  const old = fs.readdirSync(to).filter(f => f.startsWith(base + '-') && /^[\d-]+\.db$/.test(f.slice(base.length + 1))).sort().slice(0, -KEEP); for (const f of old) fs.unlinkSync(path.join(to, f));
  console.log(`Saved ${out}`);
})().catch(e => { console.error(e.message); process.exit(1); });
