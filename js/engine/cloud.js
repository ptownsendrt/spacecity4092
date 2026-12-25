/* Accounts and online saves, for the city engine. When the game is opened without its own server, all of this stays off and
   the city is kept in the browser alone. The browser always holds the latest copy too, so a lost connection loses nothing. */
{
const { id: GAME } = Sim.GAME, GUEST = GAME + '.city', MINE = GAME + '.mine', SIGNED = GAME + '.signed', ASKED = GAME + '.asked', AGAIN = GAME + '.again', GAP = 45e3;
const box = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), num = n => Math.round(n).toLocaleString('en-US');
const NOTES = { failed: 'Google sign-in did not work. Please try again.', cancelled: 'Sign-in was cancelled.', unverified: 'Google has not confirmed that email address yet.', full: 'New accounts are closed for now.' };
let ui, timer, note = '';

async function call(method, path, body, keepalive) {
  let r, o = {};
  try { r = await fetch('/api/' + path, { method, keepalive, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body), signal: keepalive ? undefined : AbortSignal.timeout(20e3) }); o = await r.json(); }
  catch { throw Object.assign(new Error('The server cannot be reached.'), { status: r ? r.status : 0 }); }
  if (!r.ok) throw Object.assign(new Error(o.error || 'The server had a problem.'), o, { status: r.status });
  return o;
}
const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const mark = s => [s.tick, s.rng, s.funds].join();      // enough to recognise one of our own saves

const Cloud = window.Cloud = {
  on: !!document.querySelector('meta[name="city-server"]'), me: null, cities: [], limits: {},
  cur: null,      // the city being played: { id, rev, save, dirty, sent }. id is null until the server has it
  local: null,    // when this browser last took a copy, or false when it refused
  attach(u) { ui = u; },
  /* the address a code was sent to, while that code still works. Kept in the browser, because a phone may close the game while the player reads the email */
  asked() { const a = box.get(ASKED); return a && a.until > Date.now() ? a.email : null; },
  store() { const ok = box.set(MINE, { ...this.cur, user: this.uid, busy: undefined }); this.local = ok && Date.now(); return ok; },
  guest(save) { this.local = box.set(GUEST, save) && Date.now(); },

  /* ---- opening the game ---- */
  async boot() {
    if (!this.on) return;
    const hash = location.hash; if (hash) history.replaceState(null, '', location.pathname);
    for (let k = 0; ; k++) { try { await this.refresh(); break; } catch { if (k === 2) { this.on = false; this.lost = true; return; } await new Promise(r => setTimeout(r, 1500)); } }
    if (/^#sign-in=/.test(hash)) { this.say = NOTES[hash.slice(9)] || NOTES.failed; box.set(ASKED, null); }
    if (/^#link=/.test(hash)) this.link = hash.slice(6);
    const mine = box.get(MINE); if (!this.me && mine?.dirty && mine.save) this.say ||= `Sign in to carry on with ${mine.save.name}.`;
    if (this.me) box.set(ASKED, null);
    if (this.me && !this.link) await this.resume();
  },
  /* An app on a phone sleeps instead of closing. When it wakes, a newer version of the game is loaded, and a city that was played
     further on another device is fetched, as long as nothing here is waiting to be sent. */
  async wake() {
    if (!this.on || this.closing) return; const c = this.cur, was = this.version, at = c?.rev, whole = !c || !c.dirty && !c.busy && !c.clash;
    try { await Promise.race([this.refresh(), new Promise((_, no) => setTimeout(no, 6000))]); } catch { return; }
    if (c && !this.me) { c.dirty = true; note = 'You have been signed out. Sign in again to keep saving online.'; return; }
    if (this.version !== was) { ui.keep(); await this.flush(); this.closing = true; try { sessionStorage.setItem(AGAIN, 1); } catch {} location.reload(); return; }
    const there = c?.id && this.cities.find(x => x.id === c.id);
    if (whole && this.cur === c && !c?.dirty && there && there.rev > at) { ui.play(await this.fetch(c.id)); return `${there.name} was played on another device, so this is the latest copy.`; }
  },
  /* true once, after the game reloaded itself for a newer version */
  again() { try { const a = sessionStorage.getItem(AGAIN); sessionStorage.removeItem(AGAIN); return !!a; } catch { return false; } },
  async refresh() { const o = await call('GET', 'me'); this.version = o.version; Object.assign(this, { me: o.me, cities: o.cities, limits: o.limits, google: o.google, email: o.email }); if (o.me) this.uid = o.me.id; },
  /* finds the city to carry on with: one still waiting to be sent from this browser, or the newest online */
  async resume() {
    const guest = box.get(GUEST), mine = box.get(MINE);
    if (mine && mine.user === this.me.id && mine.dirty && mine.save) { this.cur = mine; await this.flush(); }
    if (guest) {      // a city begun before signing in comes along
      try { const made = await call('POST', 'cities', { save: guest }); box.set(GUEST, null); this.cur = { id: made.id, rev: made.rev, save: guest, dirty: false }; this.store(); await this.refresh(); this.say = `${guest.name} is now saved in your account.`; }
      catch (e) { if (e.status === 422) box.set(GUEST, null); else this.say = `${guest.name || 'Your city'} is still only in this browser. ${e.message}`; }
    }
    if (!this.cur && this.cities[0]) try { await this.fetch(this.cities[0].id); } catch (e) { this.say = e.message; }
  },
  async fetch(id) { const c = await call('GET', 'cities/' + id); this.cur = { id: c.id, rev: c.rev, save: c.save, dirty: false }; this.saved = 0; this.store(); return c.save; },

  /* ---- keeping the city safe ---- */
  fresh() { this.saved = 0; this.local = null; if (this.me) this.cur = { id: null, rev: 0, save: null, dirty: false }; },
  keep(save) {
    this.cur.save = save; this.cur.dirty = true; this.store();
    if (!timer && !this.cur.clash && !this.cur.stuck) timer = setTimeout(() => { timer = null; this.flush(); }, Math.max(0, (this.at || 0) + GAP - Date.now()));
  },
  /* sends the city if it has changed. True means the server has everything. */
  async flush(leaving) {
    const c = this.cur; if (!this.me || !c || !c.save || !c.dirty) return true;
    if (c.busy) { if (leaving) return false; await c.busy; if (!c.dirty) return true; }
    if (c.clash) { if (this.ready) ui.clash(c.clash); return false; }
    let done; c.busy = new Promise(r => done = r); const save = c.save; this.at = Date.now();
    try {
      const small = leaving && JSON.stringify(save).length < 60000; c.sent = mark(save); this.cur === c && this.store();
      const r = c.id ? await call('PUT', 'cities/' + c.id, { rev: c.rev, save }, small) : await call('POST', 'cities', { save }, small);
      if (!c.id) c.id = r.id; c.rev = r.rev; c.stuck = false; if (c.save === save) c.dirty = false; this.saved = Date.now(); note = '';
    } catch (e) {
      note = e.message;
      if (e.status === 404 && c.id) c.id = null;      // it was deleted on another device, so it is sent again as a new city
      else if (e.status === 401) { this.me = null; note = 'You have been signed out. Sign in again to keep saving online.'; }
      else if (e.status === 422 || e.full) c.stuck = true;
      else if (e.status === 409 && e.rev) {
        try { const s = await call('GET', 'cities/' + c.id); if (mark(s.save) === c.sent || mark(s.save) === c.was) c.rev = s.rev; else c.clash = e; } catch {}      // our own save whose answer got lost is no clash
      }
    }
    c.was = c.sent; done(); c.busy = null; if (this.cur === c && this.me) this.store(); if (this.ready) { ui.changed(); if (c.clash && this.cur === c) ui.clash(c.clash); } return !c.dirty;
  },

  /* ---- what the player is told ---- */
  /* the note in the corner of the game: what happened, where the city is, and whether that is bad news */
  brief() {
    const c = this.cur, here = this.local === false;
    if (!c) return here ? ['Not saved', 'This browser refused it', true] : [this.local ? `Autosaved ${clock(this.local)}` : 'Autosave is on', 'In this browser only'];
    if (c.dirty && (note || c.clash)) return ['Not saved online', here ? 'Keep this tab open' : 'Kept in this browser', true];
    return [this.saved ? `Autosaved ${clock(this.saved)}` : 'Autosave is on', 'In your account'];
  },
  /* the same for a city that is kept in this browser alone */
  alone() {
    if (this.local === false) return '<p class="neg">This browser is not letting the game save, so this city will be lost when you close the tab. Private windows and full or blocked storage can cause this.</p>';
    return `<p>Your city saves itself as you play, but only in this browser${this.local ? `. Last autosave: ${clock(this.local)}` : ''}.</p><p>It is still here after you close the tab. It is lost if you clear your browser data, and founding a new city replaces it.</p>`;
  },

  /* ---- the Saves window ---- */
  status() {
    const c = this.cur; if (!c || !c.save) return 'Your city is saved here as soon as you found it.';
    if (note) return note + (c.dirty && this.local !== false ? ' Your latest progress is safe in this browser.' : '');
    return `Your city saves itself to your account about once a minute, and when you leave.${this.saved ? ` Last autosave: ${clock(this.saved)}.` : ''}`;
  },
  signIn() {
    const g = this.google ? '<a class="btn on" href="/auth/google">Sign in with Google</a>' : '';
    const to = this.email && this.asked();
    if (to) return `<p>We sent an email to ${esc(to)}. Type the 6 digits from it here, or open its link to sign in in your browser.</p><form class="row" id="code"><label for="digits">Sign-in code<input type="text" id="digits" inputmode="numeric" autocomplete="one-time-code" maxlength="12" required></label><button class="on">Sign in</button></form><p id="said" role="status"></p><div class="row"><button id="other">Send a new code, or sign in another way</button></div>`;
    const e = this.email ? '<form class="row" id="mail"><label for="addr">Email address<input type="email" id="addr" autocomplete="email" required></label><button>Email me a code</button></form>' : '';
    return `<p>Sign in to keep your cities online, make save points, and play from any device. ${g || e ? '' : 'Sign-in is not set up on this server yet.'}</p><div class="row">${g}</div>${g && e ? '<h3>Or use your email</h3>' : ''}${e}<p id="said" role="status"></p>`;
  },
  html() {
    const mine = this.cur ? '' : this.alone();      // a city from an account that was signed out has its own note
    if (!this.on) return `<h2 id="cardh">Autosave</h2>${mine}`;
    if (!this.me) return `<h2 id="cardh">Sign in</h2>${note ? `<p>${esc(note)}</p>` : ''}${this.signIn()}<h3>Without an account</h3>${mine || '<p>Your city is kept in this browser only.</p>'}`;
    const c = this.cur, here = c && c.id && this.cities.find(x => x.id === c.id), rest = this.cities.filter(x => x !== here), pts = here ? here.points : [];
    const line = (o, name, go, kind) => `<tr><td><b>${esc(name)}</b><br>${o.date}, ${num(o.pop)} people<td><button data-go="${kind}-${o.id}">${go}</button> <button data-del="${kind}-${o.id}" aria-label="Delete ${esc(name)}">Delete</button>`;
    return `<h2 id="cardh">Saves</h2><h3>Autosave</h3><p id="stat">${esc(this.status())}</p>
     ${ui.playing() ? `<h3>Save points${pts.length ? `, ${pts.length} of ${this.limits.points}` : ''}</h3><p>A save point is an extra copy you can go back to. Autosave never changes it.</p><form class="row" id="mark"><label for="label">Name a save point<input type="text" id="label" maxlength="40" autocomplete="off" placeholder="${esc(ui.date())}"></label><button class="on">Save point</button></form>` : ''}
     <p id="said" role="status"></p>
     ${pts.length ? `${ui.playing() ? '' : '<h3>Save points</h3>'}<table>${pts.map(p => line(p, p.label, 'Load', 'points')).join('')}</table>` : ''}
     ${rest.length ? `<h3>${here ? 'Your other cities' : 'Your cities'}</h3><table>${rest.map(x => line(x, x.name, 'Play', 'cities')).join('')}</table>` : ''}
     <h3>Account</h3><p>${esc(this.me.email)}</p><div class="row"><button id="out">Sign out</button><button id="gone">Delete account</button></div>`;
  },
  wire(root) {
    const $ = s => root.querySelector(s), said = (t, bad) => { const p = $('#said'); if (p) { p.textContent = t; p.className = bad ? 'neg' : 'good'; } };
    const act = (b, work) => { b.disabled = true; return Promise.resolve().then(work).catch(e => { if (e.status === 401) this.me = null; said(e.message, true); }).finally(() => { b.disabled = false; }); };
    const sure = (b, ask, work) => { b.onclick = () => { if (b.dataset.sure) act(b, work); else { const was = b.textContent; b.dataset.sure = 1; b.textContent = ask; b.classList.add('warn'); setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.sure; b.textContent = was; b.classList.remove('warn'); } }, 5000); } }; };
    const settle = async () => { if (!await this.flush()) throw new Error('This city is not saved online yet, so it stays open. ' + (note || 'Try again.')); };
    const mail = $('#mail'), form = $('#mark');
    if (mail) mail.onsubmit = e => { e.preventDefault(); act(mail.querySelector('button'), async () => { const email = $('#addr').value.trim(), o = await call('POST', 'link', { email }); box.set(ASKED, { email, until: Date.now() + o.minutes * 6e4 }); await ui.saves(`Check your email. The code works for ${o.minutes} minutes.`); }); };
    const code = $('#code'); if (code) {
      code.onsubmit = e => { e.preventDefault(); act(code.querySelector('button'), async () => { try { await call('POST', 'code', { code: $('#digits').value }); } catch (x) { if (x.gone) box.set(ASKED, null); throw x; } box.set(ASKED, null); box.set(SIGNED, Date.now()); location.reload(); }); };
      $('#other').onclick = () => { box.set(ASKED, null); ui.saves(); };
    }
    if (form) form.onsubmit = e => { e.preventDefault(); act(form.querySelector('button'), async () => { const label = $('#label').value; ui.keep(); await settle(); await call('POST', `cities/${this.cur.id}/points`, { label, save: this.cur.save }); await this.refresh(); ui.saves('Save point made.'); }); };
    root.querySelectorAll('[data-go]').forEach(b => { const [kind, id] = b.dataset.go.split('-');
      if (kind === 'cities') b.onclick = () => act(b, async () => { await settle(); ui.play(await this.fetch(+id)); });
      else sure(b, 'Go back to this?', async () => { const p = await call('GET', 'points/' + id); ui.play(p.save, true); }); });
    root.querySelectorAll('[data-del]').forEach(b => { const [kind, id] = b.dataset.del.split('-'); sure(b, 'Really delete?', async () => { await call('DELETE', `${kind}/${id}`); if (this.cur) this.cur.stuck = false; await this.refresh(); ui.saves('Deleted.'); }); });
    const leave = async () => { this.closing = true; box.set(MINE, null); this.me = this.cur = null; location.reload(); };
    if ($('#out')) $('#out').onclick = e => act(e.target, async () => { ui.keep(); await settle(); await call('POST', 'sign-out', {}); await leave(); });
    if ($('#gone')) sure($('#gone'), 'Delete it and every city?', async () => { await call('DELETE', 'me'); await leave(); });
  },
  /* the page an emailed link opens */
  async finish(root, cancel) {
    const p = root.querySelector('#who'), yes = root.querySelector('#yes');
    root.querySelector('#no').onclick = () => { this.link = null; cancel(); };
    try { p.textContent = `Sign in as ${(await call('POST', 'link/use', { token: this.link })).email}?`; yes.disabled = false; } catch (e) { p.textContent = e.message; }
    yes.onclick = async () => { yes.disabled = true; try { await call('POST', 'link/use', { token: this.link, go: true }); box.set(ASKED, null); box.set(SIGNED, Date.now()); location.reload(); } catch (e) { p.textContent = e.message; } };
  },
  async takeTheirs() { ui.play(await this.fetch(this.cur.id)); },
  async takeOurs() { const c = this.cur; c.rev = c.clash.rev; c.clash = null; c.dirty = true; return this.flush(); },
  /* signing in from another tab: this one must stop, or the two would save over each other */
  watch(stop) { addEventListener('storage', e => { if (this.on && !this.me && e.key === SIGNED && e.newValue) stop(); }); },
};
}
