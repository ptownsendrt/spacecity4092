/* The controls, panels and clock of the city engine. The words come from Words, the numbers from Sim, and the pictures from Art. */
{
const { City, STRUCTS, WORLDS, PRICE, LOAN, RANKS, REWARDS, HOLDS, HAB, N, at, inside } = Sim;
const $ = id => document.getElementById(id), num = n => Math.round(n).toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const W = Words, KEY = Sim.GAME.id + '.city', ZN = W.zones;      // zone names, by zone number
const view = new View($('map'));
let city, tool = 'look', speed = 1, held = null, lastNews = null, open = null, started = false;

/* ---- tools ---- */
const TOOLS = W.tools.map(([id, name, cost]) => STRUCTS[id] ? [id, STRUCTS[id].name, STRUCTS[id].cost] : [id, name, cost]), DRAWN = ['road', 'double', 'wire', 'pipe', 'deck'];
/* these buttons open a list of places to choose from */
const MENUS = W.menus;
const rankOf = t => RANKS[STRUCTS[t].rank];
const menuOf = id => STRUCTS[id] && (STRUCTS[id].rank ? 'rewards' : { park: 'parks', fun: 'fun', learn: 'civic', care: 'civic', cliff: 'cliff' }[STRUCTS[id].group]);
const DRAGS = { road: 1, double: 1, wire: 1, pipe: 1, deck: 1, hab: 1, com: 1, ind: 1, clear: 1 };
function icon(cv, id, W = 128, H = 80, look = 0) {
  cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.lineCap = g.lineJoin = 'round';
  const put = (s, k, x = W / 2, y = H - 4) => g.drawImage(s.c, x - s.w * k / 2, y - s.t * k, s.w * k, s.t * k);
  if (Art.icon?.(id, g, put, W, H)) return;      // the game's own picture for a tool or a list
  if (STRUCTS[id]) { const s = Art.struct(id, look); put(s, Math.min((W - 8) / s.w, (H - 6) / (s.t - 8), W === 240 ? 2.1 : 1.3)); }
  else if (id === 'hab' || id === 'com' || id === 'ind') { const z = { hab: 1, com: 2, ind: 3 }[id]; put(Art.zone(z), 1.5, W / 2, H - 2); const s = Art.building(z, z === 2 ? 3 : 2, 0); put(s, 1.05); }
  else if (id === 'clear') { g.strokeStyle = '#2c1522'; g.lineWidth = 17; const x = () => { g.beginPath(); g.moveTo(42, 18); g.lineTo(86, 62); g.moveTo(86, 18); g.lineTo(42, 62); g.stroke(); }; x(); g.strokeStyle = '#ff8a78'; g.lineWidth = 9; x(); }
  else { g.strokeStyle = '#fff0d8'; g.lineWidth = 7; g.beginPath(); g.arc(58, 34, 20, 0, 7); g.moveTo(74, 50); g.lineTo(92, 68); g.stroke(); }
}
$('tools').innerHTML = TOOLS.map(([id, name, cost]) => `<button id="t-${id}" data-tool="${id}"><canvas></canvas>${name}<small>${cost > 0 ? num(cost) : cost || 'Free'}</small></button>`).join('');
TOOLS.forEach(([id]) => icon($('t-' + id).firstChild, id));
$('tools').onclick = e => { const b = e.target.closest('button'); if (b) MENUS[b.dataset.tool] ? open === b.dataset.tool ? shut() : card(b.dataset.tool) : choose(b.dataset.tool); };
/* the tools, the tile under their pictures and the colours of the panels follow the world */
function dress(world) { const root = document.documentElement; root.dataset.world = world; document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--panel').trim()); TOOLS.forEach(([id]) => { if (STRUCTS[id]) $('t-' + id).hidden = !city.has(id); else if (DRAWN.includes(id)) icon($('t-' + id).firstChild, id); }); }
let before = null; const show = l => { $('layer').value = l; $('layer').onchange({ target: $('layer') }); };
/* in the underground view the clear tool digs up pipes and leaves the city alone */
const job = () => tool === 'clear' && view.layer === 'heat' ? 'unpipe' : tool;
let style = 0;      // which design of a school or hospital is being placed
function choose(id, look = 0) {
  tool = id; style = look; TOOLS.forEach(([t]) => { const on = t === id || t === menuOf(id); $('t-' + t).classList.toggle('on', on); $('t-' + t).setAttribute('aria-pressed', on); });
  $('map').classList.toggle('hand', id === 'look'); view.grid = id !== 'look'; view.focus = View.kin(id); view.busy = id === 'double'; view.over = ['hab', 'com', 'ind', 'clear'].includes(id); view.under = ['road', 'double', 'wire', 'pipe'].includes(id); view.drag = null;      // decks turn see-through while something is laid under them
  view.ghost = null; $('tip').hidden = true;
  if (id === 'pipe' && view.layer !== 'heat') { before = view.layer; show('heat'); } else if (id !== 'pipe' && id !== 'clear' && before !== null) { show(before); before = null; }      // laying pipes opens the underground view
  if (id !== 'look') { view.pick = -1; if (open === 'look' || open === 'award' || MENUS[open]) shut(); }
}
const SPEEDS = [['Pause', 0], ['Slow', 740], ['Normal', 340], ['Fast', 90]];
$('speed').innerHTML = SPEEDS.map(([n], i) => `<button data-s="${i}">${n}</button>`).join('');
$('speed').onclick = e => { const b = e.target.closest('button'); if (b) setSpeed(+b.dataset.s); };
let resume = 2;
function setSpeed(s) { speed = s; if (s) resume = s; [...$('speed').children].forEach((b, i) => { b.classList.toggle('on', i === s); b.setAttribute('aria-pressed', i === s); }); }

/* ---- pointer: one finger or left button uses the tool, two fingers or right button moves the view ---- */
const map = $('map'), fingers = new Map(); let pan = null, pinch = null, press;
const pos = e => { const r = map.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const spot = (x, y) => { let [a, b] = view.land(x, y); const S = STRUCTS[tool]; if (S) { a -= S.size - 1 >> 1; b -= S.size - 1 >> 1; } return [a, b]; };
function hover(p, from) {
  if (tool === 'look' || !started) { view.ghost = null; $('tip').hidden = true; return; }
  let [x, y] = spot(...p); if (from) { x = Math.min(N - 1, Math.max(0, x)); y = Math.min(N - 1, Math.max(0, y)); }
  if (!inside(x, y)) { view.ghost = null; $('tip').hidden = true; return; }
  const G = from ? city.plan(job(), from[0], from[1], x, y) : city.plan(job(), x, y); G.x ??= x; G.y ??= y; G.look = style; view.ghost = G;
  const t = $('tip'); t.hidden = false; t.textContent = (menuOf(tool) ? STRUCTS[tool].name + ': ' : '') + (G.ok ? `${num(G.cost)} ${W.money}` : menuOf(tool) ? G.why.toLowerCase() : G.why); t.className = G.ok ? '' : 'neg';
  t.style.left = Math.min(view.w - t.offsetWidth - 8, p[0] + 18) + 'px'; t.style.top = Math.max(6, p[1] - 38) + 'px';
}
/* Pressing a building and holding still does on a touch screen what the right button does with a mouse: it puts the tool away and opens the
   building's card. Pipes are left out, since they are laid under buildings. */
const HOLD = 550, letGo = () => clearTimeout(press);
function long(p) {
  if (!started || !city.hasPort() || tool === 'pipe') return; const [x, y] = view.hit(...p); if (!inside(x, y)) return; const i = at(x, y); if (!city.st[i] && !city.lvl[i]) return;
  held = null; pan = { p, x: view.cam.x, y: view.cam.y, moved: true }; if (tool !== 'look') choose('look'); inspect(p);
}
map.onpointerdown = e => {
  letGo();
  map.focus({ preventScroll: true }); const p = pos(e); p.down = p; fingers.set(e.pointerId, p); try { map.setPointerCapture(e.pointerId); } catch {}
  if (fingers.size === 2) { held = pan = null; view.ghost = null; $('tip').hidden = true; const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; return; }
  if (e.pointerType === 'touch') press = setTimeout(long, HOLD, p);
  if (e.button || tool === 'look' || !started) { pan = { p, x: view.cam.x, y: view.cam.y, moved: false, right: e.button > 0 }; return; }
  view.drag = null; const [x, y] = spot(...p); if (!inside(x, y)) { pan = { p, x: view.cam.x, y: view.cam.y, moved: true }; return; }
  held = [x, y]; if (view.over && Art.DECK) view.drag = city.deck[at(x, y)] && view.toTile(p[0], p[1] + Art.DECK * view.cam.z).join() === held.join() ? 'up' : 'down'; hover(p, held);
};
map.onpointermove = e => {
  const p = pos(e), from = fingers.get(e.pointerId); if (from) { if (Math.hypot(p[0] - from.down[0], p[1] - from.down[1]) > 8) letGo(); fingers.set(e.pointerId, Object.assign(p, { down: from.down })); }
  if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; view.zoom(d / (pinch.d || 1), ...m); view.cam.x -= (m[0] - pinch.m[0]) / view.cam.z; view.cam.y -= (m[1] - pinch.m[1]) / view.cam.z; view.clampCam(); pinch = { d, m }; return; }
  if (pan) { const a = p[0] - pan.p[0], b = p[1] - pan.p[1]; if (Math.hypot(a, b) > 5) pan.moved = true; if (pan.moved) { view.cam.x = pan.x - a / view.cam.z; view.cam.y = pan.y - b / view.cam.z; view.clampCam(); map.classList.add('drag'); } return; }
  hover(p, held && DRAGS[tool] ? held : null);
};
map.onpointerup = e => {
  letGo();
  const p = pos(e); fingers.delete(e.pointerId); map.classList.remove('drag');
  if (pinch) { if (!fingers.size) pinch = null; return; }
  if (pan) { const q = pan; pan = null; if (!q.moved) { if (q.right && tool !== 'look') choose('look'); else if (started) inspect(p); } return; }
  if (!held) return;
  hover(p, DRAGS[tool] ? held : null); held = view.drag = null; const G = view.ghost; if (!G) return;
  if (G.ok) { const first = !city.hasPort(); city.build(G); if (first) landed(G); else if (STRUCTS[tool] && STRUCTS[tool].size > 1) choose('look'); keep(); paint(); }
  else flash(G.why);
  view.ghost = null; $('tip').hidden = true; if (e.pointerType === 'mouse') hover(p);
};
map.onpointercancel = e => { letGo(); fingers.delete(e.pointerId); held = pan = null; if (!fingers.size) pinch = null; };
map.onpointerleave = () => { if (!held) { view.ghost = null; $('tip').hidden = true; } };
map.oncontextmenu = e => e.preventDefault();
map.addEventListener('wheel', e => { e.preventDefault(); view.zoom(Math.exp(-Math.sign(e.deltaY) * Math.min(60, Math.abs(e.deltaY)) * .004), ...pos(e)); }, { passive: false });
$('zin').onclick = () => view.zoom(1.35); $('zout').onclick = () => view.zoom(1 / 1.35);
$('side').onclick = () => $('side').setAttribute('aria-expanded', $('panel').classList.toggle('open'));
const mini = $('mini'), jump = e => { if (e.type === 'pointermove' && !e.buttons) return; const r = mini.getBoundingClientRect(), a = (e.clientX - r.left) / r.width * 2 - 1, b = (e.clientY - r.top) / r.height; view.centre(N * (b + a / 2), N * (b - a / 2)); };
mini.onpointerdown = mini.onpointermove = jump;
const keys = new Set(), MOVE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] };
addEventListener('keydown', e => {
  if (e.target.matches('input,select') || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (MOVE[k]) { keys.add(k); e.preventDefault(); } else if (k === '+' || k === '=') view.zoom(1.2); else if (k === '-') view.zoom(1 / 1.2);
  else if (k === ' ' && !e.target.matches('button')) { e.preventDefault(); setSpeed(speed ? 0 : resume); } else if (k >= '1' && k <= '3') setSpeed(+k);
  else if (k === 'Escape' && started && city.hasPort() && open !== 'clash') { choose('look'); shut(); }
});
addEventListener('keyup', e => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)); addEventListener('blur', () => keys.clear());

/* ---- side panel ---- */
$('layer').innerHTML = '<option value="">City</option>' + Object.entries(View.LAYERS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');
const ENDS = W.layerEnds;
$('layer').onchange = e => { if (e.isTrusted) before = null; view.layer = e.target.value; const L = View.LAYERS[view.layer]; $('ramp').hidden = !L; if (L) { const [a, b] = ENDS[view.layer] || ['Low', 'High']; $('lo').textContent = a; $('hi').textContent = b; $('ramp').children[1].style.background = `linear-gradient(90deg,${L[2]})`; } };
const LK = Sim.GAME.id + '.light'; try { $('light').value = view.light = localStorage.getItem(LK) || 'cycle'; } catch {}
$('light').onchange = e => { view.light = e.target.value; try { localStorage.setItem(LK, view.light); } catch {} };
function paint() {
  const c = city; $('city').textContent = c.name; $('date').textContent = c.date(); $('funds').textContent = num(c.funds); $('funds').className = c.funds < 0 ? 'neg' : '';
  $('pop').textContent = num(c.pop); $('appr').textContent = c.pop ? c.approval + '%' : 'None yet'; if (Sim.POWER) $('mw').textContent = `${Math.ceil(c.mwWanted)} of ${c.mwMade} MW`; if (Sim.POWER) $('mw').className = c.mwWanted > c.mwMade ? 'neg' : '';
  if (Sim.HEAT) { $('heat').textContent = c.heatMade ? `${num(c.heatUsed)} of ${num(c.heatMade)}` : 'None'; $('heat').className = c.heatUsed > c.heatMade && c.heatMade ? 'neg' : ''; }
  $('demand').innerHTML = [1, 2, 3].map(z => { const v = c.demand[z] * 50; return `<div>${ZN[z]}<span role="img" aria-label="${Math.round(v * 2)} percent"><i style="background:${Art.ZONE[z]};left:${v < 0 ? 50 + v : 50}%;width:${Math.abs(v)}%"></i></span></div>`; }).join('');
  $('flow').innerHTML = `${num(c.last.arrivals)} moved in<br>${num(c.last.departures)} moved out<br>${num(c.waiting)} waiting for homes`;
  const port = c.hasPort(); TOOLS.forEach(([t]) => $('t-' + t).disabled = !started || !port && !(STRUCTS[t] && STRUCTS[t].group === 'port'));
  for (const t of ['fun', 'rewards']) if (MENUS[t]) $('t-' + t).hidden = !started || !c.funOpen();
  if (MENUS.cliff) $('t-cliff').hidden = !c.high;      // cities from before there were mountains have none
  if (MENUS.rewards) { const due = REWARDS.filter(t => c.reward(t) === 'ready').length; $('t-rewards').lastChild.textContent = due ? `${due} ready` : 'More'; $('t-rewards').classList.toggle('due', due > 0); }
  const n = c.log[c.log.length - 1]; if (n && n !== lastNews) news(n);
  award(); if (open === 'look') look(); if (open === 'budget') sums(); if (open === 'report') report(); saved();
}
/* the autosave note in the corner, and a short flash over the map each time the city is saved */
let seen = 0, blinked = 0, blinkT;
function saved() {
  const b = $('saved'); b.hidden = !started || !city.hasPort(); if (b.hidden) return;
  const [what, where, bad] = Cloud.brief(); if (b.firstChild.textContent !== what) b.firstChild.textContent = what; if (b.lastChild.textContent !== where) b.lastChild.textContent = where; b.className = bad ? 'bad' : '';
  const t = Cloud.cur ? Cloud.saved : Cloud.local; if (!t || t === seen) return; seen = t;
  if (document.hidden || !Cloud.cur && t - blinked < 6e4) return;      // the browser's own copy is renewed every few seconds, so that one shows once a minute
  blinked = t; const f = $('blink'); f.hidden = false; f.style.animation = 'none'; f.offsetWidth; f.style.animation = ''; clearTimeout(blinkT); blinkT = setTimeout(() => { f.hidden = true; }, 2200);
}
$('saved').onclick = () => card('saves');
function news(n) { lastNews = n; $('news').textContent = n.text; $('news').className = n.tone || ''; $('news').onclick = () => { if (n.i !== undefined) { view.centre(n.i % N + .5, (n.i / N | 0) + .5); view.pick = n.i; if (tool === 'look') card('look'); } }; }
let flashT; function flash(text, tone = 'bad') { clearTimeout(flashT); $('news').textContent = text; $('news').className = tone; flashT = setTimeout(() => { if (lastNews) news(lastNews); else $('news').textContent = ''; }, 2600); }

/* ---- cards ---- */
function shut() { open = null; $('card').hidden = true; view.pick = -1; }
function put(kind, cls, html, fixed) { open = kind; const c = $('card'); c.hidden = false; c.className = cls; c.innerHTML = (fixed ? '' : '<button class="x" id="x" aria-label="Close">&times;</button>') + html; if (!fixed) $('x').onclick = shut; c.scrollTop = 0; }
function card(k) { ({ budget, report: () => { put('report', 'mid', '<h2 id="cardh">City report</h2><div id="rep"></div>'); report(); }, help, start, saves, ...Object.fromEntries(Object.keys(MENUS).map(id => [id, () => menu(id)])), look: () => { put('look', 'plot', '<div class="who"><canvas id="face" aria-hidden="true"></canvas><div><h2 id="cardh"></h2><p id="state"></p><button id="lock"></button>' + (W.card.also ? ' <button id="also"></button>' : '') + '</div></div><div id="lk"></div>'); $('lock').onclick = () => lock(view.pick); if ($('also')) $('also').onclick = () => { const said = W.card.press(city, view.pick); if (said) flash(said, 'good'); keep(); paint(); }; look(); } })[k](); }
$('acts').onclick = e => { const k = e.target.dataset.open; if (k && started) { $('panel').classList.remove('open'); $('side').setAttribute('aria-expanded', false); if (k === 'start') confirmNew(); else card(k); } };

/* a list of parks, venues or rewards, with a picture, size and price for each */
function menu(id) {
  const M = MENUS[id]; put(id, 'mid big', `<h2 id="cardh">${M.name}</h2><p>${M.text}</p>` + M.sets.map(([name, list]) => `${name && `<h3>${name}</h3>`}${id === 'civic' ? facts(list[0]) : ''}<div class="picks${{ rewards: ' four', civic: ' three', cliff: ' three' }[id] || ''}">${list.map(t => { const S = STRUCTS[t]; if (S.rank) return prize(t); if (S.looks) return S.looks.map((name, i) => `<button data-pick="${t}" data-look="${i}"><canvas></canvas><b>${name}</b><span class="${S.cost > city.funds ? 'neg' : 'cost'}">${num(S.cost)} ${W.money}</span></button>`).join(''); return `<button data-pick="${t}"><canvas></canvas><b>${S.name}</b><span>${S.cliff ? `${W.inside(S)}. Upkeep ${num(S.upkeep)}` : S.fun ? `${S.size} by ${S.size}, fun for ${num(S.fun)}` : `Upkeep ${num(S.upkeep)} a month`}</span><span class="${S.cost > city.funds ? 'neg' : 'cost'}">${num(S.cost)} ${W.money}</span></button>`; }).join('')}</div>`).join(''));
  picks();
}
const facts = t => { const S = STRUCTS[t]; return `<p>${S.teach ? 'Teaches' : 'Cares for'} ${num(S.teach || S.heal)} residents. ${S.size} by ${S.size}, upkeep ${num(S.upkeep)} a month.</p>`; };
function picks() {
  $('card').querySelectorAll('[data-pick]').forEach(b => { const look = +b.dataset.look || 0; icon(b.firstChild, b.dataset.pick, 240, 150, look); b.onclick = () => choose(b.dataset.pick, look); });
}
function prize(t) {
  const S = STRUCTS[t], is = city.reward(t), [n, rank] = rankOf(t);
  return `<button data-pick="${t}" class="${is}"${is === 'ready' ? '' : ' disabled'}><canvas></canvas><b>${S.name}</b><span>${W.perks[t]}</span><span>${S.size} by ${S.size}${Sim.POWER && S.uses ? `, uses ${S.uses} ${W.powerUnit}` : ''}</span><span class="cost">${is === 'later' ? `At ${num(n)} people, as a ${rank.toLowerCase()}` : is === 'built' ? 'Built' : 'Free, ready to place'}</span></button>`;
}
/* the card that appears when the city earns something. It waits while the player is busy with a tool or another card */
function award() {
  const list = city.earned; if (!list || !started || held || tool !== 'look' || open && open !== 'look') return; city.earned = null; const rank = RANKS[city.rank][1].toLowerCase();
  put('award', 'mid', `<h2 id="cardh">${esc(city.name)} has earned ${list.length > 1 ? 'new rewards' : 'a reward'}</h2><p>It is a ${rank} of ${num(city.pop)} people. ${list.length > 1 ? 'Choose one to place it now, or find them later' : 'Place it now, or find it later'} under Rewards in the building list.</p><div class="picks${list.length > 1 ? ' few' : ' one'}">${list.map(prize).join('')}</div>`); picks();
}
/* the button on a building's card keeps it at its size or lets it grow again */
function lock(i) {
  const c = city; if (!c.lockable(i)) return;
  flash(c.toggleLock(i) ? 'Locked. This building will not grow until you unlock it.' : 'Unlocked. This building can grow again.', 'good'); keep(); paint();
}
/* the picture on the card, painted again only when the building changes */
function portrait(cv, i) {
  const c = city, s = c.st[i] && c.structs[c.st[i] - 1], z = c.zone[i], l = c.lvl[i], a = c.anc[i] ? c.anc[i] - 1 : i, id = s ? s.type + (s.look || 0) : z ? [z, l, l && Sim.pick(a), c.tech(i)].join() : '';
  cv.hidden = !id; if (!id || cv.dataset.of === id) return; cv.dataset.of = id;
  const S = 256, p = s ? Art.struct(s.type, s.look) : l ? Art.building(z, l, Sim.pick(a), false, c.tech(i)) : Art.zone(z), k = Math.min((S - 8) / p.w, (S - 8) / p.t, 3.4);
  cv.width = cv.height = S; cv.getContext('2d').drawImage(p.at(k), (S - p.w * k) / 2, (S - p.t * k) / 2, p.w * k, p.t * k);
}
/* how far the building on tile i is from everything its people might want */
const PLACES_NEAR = [['rescue', S => S.covers === 'rescue', 'rescue'], ['security', S => S.covers === 'security', 'guard'], ['school', S => S.teach], ['hospital', S => S.heal], ['park', S => S.group === 'park'], ['fun', S => S.fun]].filter(([id]) => W.near[id]);
function nearby(i) {
  const c = city, own = c.st[i] && STRUCTS[c.structs[c.st[i] - 1].type], all = c.st[i] ? [...c.st.keys()].filter(j => c.st[j] === c.st[i]) : c.anc[i] ? c.block(c.anc[i] - 1) : [i];
  return PLACES_NEAR.map(([id, fits, cover]) => {
    const label = W.near[id];
    const n = c.nearest(i, fits); const same = own && fits(own, c.structs[c.st[i] - 1].type); if (!n) return [label, same ? 'No other in the city' : 'None in the city']; const d = Math.round(n.away), far = d < 2 ? 'next door' : d + ' tiles';
    return [label, cover ? `${far[0].toUpperCase() + far.slice(1)}, ${!n.works ? 'no power' : same ? 'the nearest other' : all.some(j => c[cover][j] > 0) ? 'in reach' : 'out of reach'}` : `${STRUCTS[n.type].name}, ${far}${n.works ? '' : ', closed'}`];
  });
}
function inspect(p) { const [x, y] = view.hit(...p); if (!inside(x, y)) return shut(); view.pick = at(x, y); card('look'); }
function look() {
  const c = city, p = view.pick; if (p < 0) return; const i = c.anc[p] ? c.anc[p] - 1 : p, z = c.zone[i], l = c.lvl[i], s = c.st[i] && c.structs[c.st[i] - 1], rows = []; let name, why = '';
  const gain = v => v >= .5 ? '+' + Math.round(v) : 'None', grade = (v, w) => w[v < 15 ? 0 : v < 35 ? 1 : v < 60 ? 2 : 3];
  if (s) {
    const S = STRUCTS[s.type], far = W.card.far(Sim.reachOf(s.type)); name = S.name; rows.push(['Upkeep', S.upkeep ? num(S.upkeep) + ' a month' : 'None']);
    if (S.looks) rows.push(['Design', S.looks[s.look || 0]]);
    if (S.homes) { rows.push(['People', `${num(s.people || 0)} of ${num(S.homes)}`]); if (s.on && s.road < 0) why = far; else if (c.tax[HAB] > Sim.ARCOLOGY_TAX) why = W.card.leaving(Sim.ARCOLOGY_TAX); else if ((s.people || 0) < S.homes) why = c.waiting < 12 ? W.card.waiting : W.card.filling(S); else why = W.card.full(S); }
    if (S.jobs) { rows.push([W.card.jobsC, c.open(s) ? num(S.jobs) : 'None']); if (s.on && s.road < 0) why = far; }
    if (S.pride) rows.push(['City approval', s.on ? `+${S.pride}%` : c.apart(s) ? 'None' : W.card.noPower]);
    if (S.heat) rows.push([W.card.heats, `about ${S.heat / 4} plots`]); if (S.mw) rows.push(['Supplies', `${c.mwOf(s.type)} ${W.powerUnit}`]); rows.push(...W.card.extra(s.type, c)); if (S.settlers) rows.push([W.card.lands, `up to ${Math.round(S.settlers)} settlers a month`]);
    if (S.group === 'park' || S.pride || S.group === 'cliff' && S.green) rows.push(['Raises land value', S.size > 1 ? 'Up to 8 tiles away' : 'Up to 4 tiles away']);
    if (S.fun) { rows.push(['Visitors', num(s.crowd)], ['Tickets', num(s.crowd * Sim.TICKET) + ' a month']); if (s.on && s.road < 0) why = far; else if (s.on && s.crowd < S.fun * .5) why = 'Half empty. There are not enough residents for this many places, or there are others of the same kind.'; }
    if (S.teach || S.heal) { const f = c.fill[S.teach ? 'teach' : 'heal']; rows.push([S.teach ? 'School places' : 'Can care for', num(s.room)], [S.teach ? 'Residents taught' : 'Residents cared for', num(s.room * f)]); if (s.on && s.road < 0) why = far; else if (s.on && f >= 1 && c.pop) why = `Full. The city could use another ${S.teach ? 'school' : 'hospital'}.`; }
    if (c.apart(s)) why = far; else if (!s.on) why = W.card.off[S.homes ? 'homes' : S.jobs ? 'jobs' : S.fun || S.teach || S.heal ? 'closed' : S.group === 'port' ? 'port' : 'other'];
  } else if (z) {
    const n = HOLDS[z][l] * (c.anc[i] ? 4 : 1); name = W.card.plot(ZN[z], l); if (z === 3 && l > 3) name = W.card.works; if (c.tech(i)) name = W.card.tech;
    if (l) rows.push([z === HAB ? 'Residents' : 'Jobs', num(n)]); if (Sim.POWER) rows.push([W.card.power, c.powered[i] ? 'On' : 'None']); if (Sim.HEAT) rows.push([W.card.heat, (W.card.heated || ['Warm', 'Cold'])[c.heated[i] ? 0 : 1]]); rows.push([W.card.toPort, c.access[i] >= 0 ? `${c.toPort.dist[c.access[i]] + 1} tiles` : W.card.noLine]); if (c.tech(i)) rows.push(['Workforce', 'Well educated'], ['Pays', `${Math.round(Sim.CIVIC.pays * 100 - 100)}% more tax`]); if (c.garden(i)) rows.push([W.card.garden, c.powered[i] ? 'Cleaning the air' : W.card.noPower]);
    if (c.access[i] < 0) why = W.card.needsRoad; else if (!c.powered[i]) why = W.card.needsPower;
    else if (l && c.lock[i] && l >= c.lock[i] && (l < 4 || c.heated[i])) why = 'Locked, so it will not grow. It can still shrink if people leave.';
    else if (l > 2 && !c.heated[i]) why = l === 3 ? W.card.tooCold : W.card.coldTower;
    else if (c.demand[z] < -.1) why = `There is little demand for ${ZN[z].toLowerCase()} right now.`; else if (z === HAB && c.waiting < 12) why = W.card.waiting;
    else if (l < 5) { const v = c.value[i], need = Sim.VALUE_NEEDED[z][l + 1]; why = v >= need ? 'Growing.' : c.dirt[i] > 40 && z !== 3 ? 'Pollution is holding this plot back.' : `A bigger building needs a land value of ${need} here.`; } else why = 'As large as it gets.';
  } else if (c.deck[i]) { name = W.card.deck; why = W.card.deckWhy; } else if (c.road[i]) { const two = c.road[i] > 1; name = (two ? W.card.double : W.card.road) + (c.terr[i] === 1 ? ' bridge' : ''); rows.push(['Crowding', grade(c.jam[i], ['Light', 'Moderate', 'Heavy', 'Jammed'])], ['Riders', num(c.riders[i])], ['Runs freely up to', num(35 * Sim.TRACK * c.road[i] * (.6 + .4 * c.fund.road / 100))]); if (c.jam[i] >= 35) why = two ? W.card.stillCrowded : W.card.crowded; if (c.toPort.dist[i] < 0) why = W.card.notJoined; }
  else { const w = WORLDS[c.world].words; name = c.terr[i] === 1 ? w.lake : c.terr[i] === 2 ? w.crag : c.terr[i] === Sim.RIDGE ? W.card.mountain || 'Mountain' : c.wire[i] ? W.card.wire : w.plain; if (c.terr[i] === Sim.RIDGE) why = W.card.steep; }
  if (c.terr[i] !== 1) rows.push(['Land value', `${grade(c.value[i], ['Very low', 'Low', 'Good', 'High'])}, ${Math.round(c.value[i])} of 100`], ...(z || s ? [['Value from parks', gain(c.parkLift[i])], ['Value from entertainment', gain(c.funLift[i])]] : []), ['Pollution', grade(c.dirt[i], ['Clean', 'Some', 'Dirty', 'Foul'])]); if (c.pop > 0 && z) rows.push(['Crime', grade(c.crime[i], ['Rare', 'Some', 'Common', 'Severe'])]);
  const more = W.card.also && W.card.also(c, i) || {}, own = $('also'); if (more.rows) rows.push(...more.rows); if (more.why) why = more.why; if (own) { own.hidden = !more.button; if (more.button && own.textContent !== more.button) own.textContent = more.button; }
  const b = $('lock'), text = c.lock[i] ? 'Unlock, let it grow' : 'Lock at this size'; b.hidden = !c.lockable(i); if (b.textContent !== text) b.textContent = text;      // the button stays in place while the card is redrawn, so a press is never lost
  const table = rows => `<table>${rows.map(r => `<tr><td>${r[0]}<td>${r[1]}`).join('')}</table>`;
  $('state').textContent = more.state || (c.lock[i] ? 'Locked' : l ? 'Not locked' : s ? 'Never changes size' : ''); portrait($('face'), i);
  $('cardh').textContent = name; $('lk').innerHTML = (why ? `<p>${why}</p>` : '') + table(rows) + (z || s ? `<h3>Nearest</h3>${table(nearby(i))}<p class="soft">${W.card.serveAll}</p>` : '');
}

const LINES = W.budget;      // id, name, and 1 for a tax or 2 for other income
const FUNDS = Object.keys(W.funds);
function budget() {
  const S = (id, label, v, max, unit) => `<div class="set"><label for="${id}">${label}</label><input type="range" id="${id}" min="0" max="${max}" step="${max > 20 ? 5 : 1}" value="${v}"><output id="${id}-o">${v}${unit}</output></div>`;
  put('budget', 'mid', `<h2 id="cardh">Budget</h2><h3>Tax rates</h3>${[1, 2, 3].map(z => S('tax' + z, ZN[z], city.tax[z], 20, '%')).join('')}
   <h3>Funding</h3>${FUNDS.map(k => S('f-' + k, W.funds[k], city.fund[k], 100, '%')).join('')}
   <h3>Each month at today's size</h3><table id="sums"></table><div class="row"><button id="loan">Borrow ${num(LOAN.amount)}</button><span id="loans"></span></div>`);
  [1, 2, 3].forEach(z => $('tax' + z).oninput = e => { city.tax[z] = +e.target.value; $(`tax${z}-o`).textContent = e.target.value + '%'; city.findDemand(); paint(); });
  FUNDS.forEach(k => $('f-' + k).oninput = e => { city.fund[k] = +e.target.value; city.serve(); $(`f-${k}-o`).textContent = e.target.value + '%'; paint(); });
  $('loan').onclick = () => { city.borrow(); keep(); paint(); }; sums();
}
function sums() {
  const L = city.budget(), net = L.income - L.spending;
  $('sums').innerHTML = LINES.filter(l => L[l[0]] || l[2] === 1).map(([k, n, inc]) => `<tr><td>${n}<td>${inc ? '' : L[k] ? '&minus;' : ''}${num(L[k])}`).join('') + `<tr class="sum"><td>${net < 0 ? 'Loss' : 'Surplus'}<td class="${net < 0 ? 'neg' : ''}">${num(Math.abs(net))}`;
  $('loan').disabled = city.loans.length >= LOAN.max; $('loans').textContent = city.loans.length ? `${city.loans.length} of ${LOAN.max} loans open` : `Repay ${LOAN.monthly} a month for ${LOAN.months} months`;
}
/* education or health in words, and which way it is heading */
const level = (v, to) => (v < .15 ? 'Basic' : v < .4 ? 'Fair' : v < .75 ? 'Good' : 'Excellent') + (to > v + .01 ? ', rising' : to < v - .01 ? ', falling' : '');
function report() {
  const c = city, a = c.advice().slice(0, 4), next = RANKS[c.rank + 1], G = c.history, wide = 500, H = 120, top = Math.max(100, ...G.map(h => h[0])) * 1.1;
  const pts = G.map((h, i) => `${(i / Math.max(1, G.length - 1) * wide).toFixed(1)},${(H - h[0] / top * H).toFixed(1)}`).join(' ');
  $('rep').innerHTML = `<p>${esc(c.name)} is ${/^[AO]/.test(RANKS[c.rank][1]) ? 'an' : 'a'} ${RANKS[c.rank][1].toLowerCase()} of ${num(c.pop)} people on ${WORLDS[c.world].on}${next ? `. It becomes a ${next[1].toLowerCase()} at ${num(next[0])}${REWARDS.filter(t => STRUCTS[t].rank === c.rank + 1).map(t => ` and earns the ${STRUCTS[t].name.toLowerCase()}`).join('')}` : ''}.</p>
   ${G.length > 1 ? `<h3>People since ${Sim.GAME.year}</h3><svg id="graph" viewBox="0 0 ${wide} ${H}" preserveAspectRatio="none" role="img" aria-label="Population over time"><polygon points="0,${H} ${pts} ${wide},${H}" fill="#e79a4b"/></svg>` : ''}
   <h3>What the city needs</h3>${a.length ? `<ul>${a.map(x => `<li>${x.text}`).join('')}</ul>` : '<p>No complaints right now.</p>'}
   <table><tr><td>${W.card.jobsC}<td>${num(c.jobsC)}<tr><td>${W.card.jobsI}<td>${num(c.jobsI)}<tr><td>Out of work<td>${Math.round(c.unemployment * 100)}%${c.funOpen() ? `<tr><td>Residents with something to do<td>${Math.round(c.joy * 100)}%` : ''}<tr><td>Residents with a school place<td>${Math.round(c.taught * 100)}%<tr><td>Residents with health care<td>${Math.round(c.cared * 100)}%<tr><td>Education<td>${level(c.learning, c.taught)}<tr><td>Health<td>${level(c.health, c.cared * (1 - c.mean.dirt / 200))}<tr><td>${W.card.tech}<td>${Math.round(c.techShare() * 100)}%<tr><td>${W.card.trade}<td>${c.boom > .45 ? 'Booming' : c.boom < -.45 ? 'In a slump' : 'Steady'}</table>`;
}
function help() {
  put('help', 'mid', `<h2 id="cardh">How to play</h2>${W.help(city)}
  <h3>Saving</h3><p>Your city saves itself as you play. The bottom right corner shows the last autosave and where it is kept. Press it for more.</p>
  <h3>Controls</h3><table><tr><td>Move the view<td>Right-drag, arrow keys, or two fingers<tr><td>Zoom<td>Mouse wheel, + and &minus;, or pinch<tr><td>Pause<td>Space<tr><td>See a building's details, or lock it<td>Esc, then click or right-click it. On a touch screen, press and hold it</table>${phone()}`);
}
/* how to put the game on a phone, shown only on a touch screen, on the game's own server, until it is there */
const phone = () => window.Cloud?.on && document.querySelector('link[rel=manifest]') && matchMedia('(pointer:coarse)').matches && !matchMedia('(display-mode:standalone)').matches && !navigator.standalone
  ? '<h3>Play it as an app</h3><p>On iPhone, open this page in Safari, press Share (it can be behind the ••• button), then Add to Home Screen. On Android, open the browser menu and choose Add to Home screen.</p>' : '';
function confirmNew() {
  if (window.Cloud?.me) {
    const full = Cloud.cities.filter(c => c.id !== Cloud.cur?.id).length + 1 >= Cloud.limits.cities;
    put('new', 'mid', `<h2 id="cardh">Leave ${esc(city.name)}?</h2><p id="ask">${full ? `You can keep ${Cloud.limits.cities} cities. Delete one under Saves to make room for another.` : 'It stays in your account, and you can come back to it from Saves.'}</p><div class="row">${full ? '<button class="on" id="yes">Open Saves</button>' : '<button class="on" id="yes">Start a new city</button>'}<button id="no">Keep playing</button></div>`);
    $('no').onclick = shut; $('yes').onclick = async () => { if (full) return saves(); $('yes').disabled = true; keep(); if (await Cloud.flush()) { await Cloud.refresh().catch(() => {}); start(); } else if ($('ask')) { $('ask').textContent = `${city.name} could not be saved online just now, so it stays open. Try again in a moment.`; $('yes').disabled = false; } };
    return;
  }
  put('new', 'mid', `<h2 id="cardh">Leave ${esc(city.name)}?</h2><p>${W.start.replaced}</p><div class="row"><button class="on" id="yes">Start a new city</button><button id="no">Keep playing</button></div>`); $('yes').onclick = () => start(); $('no').onclick = shut;
}

/* ---- accounts and online saves, only when the game's own server is there ---- */
async function saves(said) {
  const draw = () => { put('saves', 'mid', Cloud.html()); if (!started) $('x').onclick = () => start(); Cloud.wire($('card')); if (said) { $('said').textContent = said; $('said').className = 'good'; } };
  if (started) keep();
  if (Cloud.me) { put('saves', 'mid', '<h2 id="cardh">Saves</h2><p>Loading</p>'); await Cloud.flush(); try { await Cloud.refresh(); } catch {} if (open !== 'saves') return; }
  draw();
}
function clash(c) {
  if (!started) return; keep();
  put('clash', 'mid', `<h2 id="cardh">${esc(city.name)} was also played somewhere else</h2><p>The two copies are different, so choose which one to keep. The other one is replaced.</p>
   <table><tr><td>This one<td>${city.date()}, ${num(city.pop)} people<tr><td>The other one<td>${esc(c.date)}, ${num(c.pop)} people</table><p id="said" role="status"></p><div class="row"><button class="on" id="ours">Keep this one</button><button id="theirs">Use the other one</button></div>`, true);
  $('ours').onclick = async () => { shut(); if (!await Cloud.takeOurs() && open !== 'clash') flash('Not saved online yet. The game will try again.'); };
  $('theirs').onclick = () => Cloud.takeTheirs().catch(e => { $('said').textContent = e.message; $('said').className = 'neg'; });
}
if (window.Cloud?.on) {
  Cloud.attach({ keep, saves, clash, date: () => city.date(), playing: () => started && city.hasPort(), changed: () => { saved(); if (open === 'saves' && $('stat')) $('stat').textContent = Cloud.status(); },
    play: (save, mark) => { play(City.load(save)); if (mark) keep(); } });
  Cloud.watch(() => { started = false; put('moved', 'mid', '<h2 id="cardh">You signed in in another tab</h2><p>Carry on there, or load your cities here instead.</p><div class="row"><button class="on" id="here">Play here</button></div>', true); $('here').onclick = () => location.reload(); });
}

/* ---- starting ---- */
const CHOICES = Object.fromEntries((W.start.options || []).map(([id]) => [id, true]));      // a game's own switches for a new city, all on at first
const PLACES = Object.keys(WORLDS);
/* a new game: first the world, if there is more than one, and then the first port */
function start(keepName, world) {
  if (PLACES.length === 1) world = PLACES[0];
  const saved = stored(); started = false; $('panel').classList.remove('open'); city = new City(Math.random() * 1e9 | 0, typeof keepName === 'string' ? keepName : Sim.GAME.city, world || city?.world).addMountains(); Object.assign(city, CHOICES); view.show(city); dress(city.world); view.cam = { x: 0, y: N * Art.HH, z: .62 }; lastNews = null; $('news').textContent = world ? W.start.pickPort : W.start.pickWorld; $('news').className = '';
  const own = `${saved ? '<button id="cont" class="on"></button>' : ''}${window.Cloud?.on ? `<button id="mine">${Cloud.me ? 'Your cities' : 'Sign in'}</button>` : ''}`, note = window.Cloud?.say ? `<p id="say" role="status">${esc(Cloud.say)}</p>` : '';
  if (!world) {
    put('start', 'mid big', `<h2 id="cardh">${W.start.world}</h2><p>${W.start.worldText}</p>
   <div class="ports worlds">${PLACES.map(w => `<button data-place="${w}"><canvas></canvas><b>${WORLDS[w].name}</b><span>${W.worlds[w]}</span></button>`).join('')}</div>${own ? `<div class="row">${own}</div>` : ''}${note}`, true);
    $('card').querySelectorAll('[data-place]').forEach(b => { const cv = b.firstChild; cv.width = 480; cv.height = 300; cv.getContext('2d').drawImage(Art.LOOKS[b.dataset.place].sky(480, 300), 0, 0); b.onclick = () => start(city.name, b.dataset.place); });
  } else {
    put('start', 'mid big', `<h2 id="cardh">Found a city on ${WORLDS[world].on}</h2><p>${W.start.portText}</p>
   <div class="ports">${Object.keys(W.ports).map(t => `<button data-port="${t}"><canvas></canvas><b>${STRUCTS[t].name}</b><span>${W.ports[t]}</span><span class="cost">${num(STRUCTS[t].cost)} of your ${num(city.funds)} ${W.money}</span></button>`).join('')}</div>
   <div class="row"><label for="name">City name<input type="text" id="name" maxlength="24" autocomplete="off"></label><button id="again">Different map</button>${PLACES.length > 1 ? `<button id="back">${W.start.others}</button>` : ''}${own}</div>${(W.start.options || []).map(([id, name, text]) => `<label class="switch"><input type="checkbox" data-option="${id}"${CHOICES[id] ? ' checked' : ''}> <span><b>${name}</b> ${text}</span></label>`).join('')}${note}`, true);
    $('card').querySelectorAll('[data-option]').forEach(b => { b.onchange = () => { city[b.dataset.option] = CHOICES[b.dataset.option] = b.checked; }; });
    $('name').value = city.name; $('card').querySelectorAll('[data-port]').forEach(b => { icon(b.firstChild, b.dataset.port, 320, 200); b.onclick = () => { city.name = $('name').value.trim() || Sim.GAME.city; started = true; shut(); paint(); choose(b.dataset.port); $('news').textContent = W.start.site(WORLDS[world].words.site); }; });
    $('again').onclick = () => start($('name').value, world); if ($('back')) $('back').onclick = () => start($('name').value);
  }
  if ($('mine')) $('mine').onclick = () => saves(); if (window.Cloud) Cloud.say = '';
  if (saved) { $('cont').textContent = 'Continue ' + saved.name; $('cont').onclick = () => { play(saved); if (window.Cloud?.cur?.clash) clash(Cloud.cur.clash); }; }
  paint();
}
function landed(G) {
  window.Cloud?.fresh(); choose('road'); setSpeed(1); view.centre(G.x + 2, G.y + 2); view.cam.z = Math.max(view.cam.z, 1);
  city.say(W.start.open, 'good'); help();
}
function play(c) { city = c; view.show(c); dress(c.world); started = true; shut(); const s = c.structs.find(e => e && STRUCTS[e.type].group === 'port'); if (s) view.centre(s.x + 2, s.y + 2); view.cam.z = 1; choose('look'); setSpeed(2); lastNews = null; paint(); if (!s) choose(Object.keys(W.ports)[0]); }
function stored() { if (window.Cloud?.me) try { return Cloud.cur?.save ? City.load(Cloud.cur.save) : null; } catch { return null; } try { const t = localStorage.getItem(KEY); return t ? City.load(JSON.parse(t)) : null; } catch { return null; } }
function keep() { if (!started || !city.hasPort() || window.Cloud?.closing) return; if (window.Cloud?.cur) Cloud.keep(city.save()); else Cloud.guest(city.save()); saved(); }
const leave = () => { keep(); window.Cloud?.flush(true); };
addEventListener('pagehide', leave);
/* back after a minute or more away. The city waits while Cloud looks for something newer. Cards the player is busy with are left alone. */
let away = 0, waking = false;
async function wake() {
  if (waking || !started || !city.hasPort() || BUSY.includes(open)) return; waking = true;
  try { const said = await Cloud.wake(); if (said) flash(said, 'good'); } catch {} finally { waking = false; }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { away = Date.now(); leave(); } else if (away && Date.now() - away > 6e4 && window.Cloud?.on) wake(); });
/* an iPhone can leave the page pushed up after its keyboard closes */
addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('input,select')) scrollTo(0, 0); }, 50));

/* ---- clock ---- */
const BUSY = ['help', 'new', 'start', 'saves', 'clash', 'link', 'moved'];
let then = 0, due = 0, shipAt = 0, miniAt = 0;
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(200, t - then); if (dt < 15) return; then = t;
  for (const k of keys) { view.cam.x += MOVE[k][0] * dt * .8 / view.cam.z; view.cam.y += MOVE[k][1] * dt * .8 / view.cam.z; } if (keys.size) view.clampCam();
  const busy = waking || BUSY.includes(open);
  if (started && speed && !busy && city.hasPort()) {
    due += dt; const gap = SPEEDS[speed][1];
    if (due >= gap) { due = Math.min(gap, due - gap); city.step(); if (city.tick % 4 === 0) keep(); paint(); }
    if (t > shipAt) { shipAt = t + 2600; view.launch(t); }
  }
  view.draw(t); if (t > miniAt && $('panel').offsetParent) { miniAt = t + 200; view.minimap(mini); }
}
window.game = { get city() { return city; }, view, play, paint, choose, setSpeed, card };
const hot = window.claude?.hot, begin = async d => { if (window.Cloud) await Cloud.boot(); if (window.Cloud?.on) { Cloud.ready = true; $('acts').insertAdjacentHTML('afterbegin', `<button data-open="saves" class="full">${Cloud.me ? 'Saves' : 'Sign in to save online'}</button>`); } let c = null; try { if (d?.city) c = City.load(d.city); } catch {} setSpeed(2); choose('look'); const again = window.Cloud?.on && Cloud.again() && stored(); if (c || again) play(c || again); else start(); if (window.Cloud?.on && !Cloud.me && !Cloud.link && Cloud.asked()) saves(); if (window.Cloud?.link) { put('link', 'mid', '<h2 id="cardh">Finish signing in</h2><p id="who">Checking your link</p><div class="row"><button class="on" id="yes" disabled>Sign in</button><button id="no">Not now</button></div>', true); Cloud.finish($('card'), () => start()); }
  if (window.Cloud?.lost) flash('Your online cities could not be reached. Reload the page to try again.'); requestAnimationFrame(frame); setTimeout(Art.warm, 1500); };
hot?.snapshot?.(() => started && city.hasPort() ? { city: city.save() } : {});
if (hot?.ready) hot.ready(begin); else begin(hot?.data);
}
