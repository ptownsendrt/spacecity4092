/* The city engine: how a city grows, moves, pays its way and is saved. No drawing and no page code in here, so it runs the same in a
   browser, in tests and on the server. It holds no game of its own: Engine.sim() takes a set of rules, which are all the
   buildings, worlds, prices and words, and returns the working game. README.md in this folder lists what the rules need. */
(function (root) {
'use strict';
function sim(RULES) {
const { GAME, SAVE_VERSION, HOLDS, DRAWS, VALUE_NEEDED, STRUCTS, WORLDS, FUN_FROM, TICKET, CIVIC, FUND, TRACK, HEAT_REACH, DOUBLE, PRICE, LOAN, RANKS, ARCOLOGY_TAX, TUNNEL, MOUNTAINS, DESIGNS, BARE, GREENHOUSE, SAY } = RULES;
const POWER = RULES.POWER !== false, HEAT = RULES.HEAT !== false;      // a game without one of these treats every plot as having it
const JOINED = !!RULES.JOINED;      // in a game with this, every building placed by hand works only with a road to the entrance, not just the ones people visit
const N = RULES.SIZE, NN = N * N;      // at most 181: some grids below hold tile numbers in 16 bits
const OLDER = RULES.OLDER_MAPS || [], edge = M => (N - M) / 2;       // edge is how far a city from a smaller, older map sits from the edge of this one
const FIRST_WORLD = Object.keys(WORLDS)[0], REWARDS = Object.keys(STRUCTS).filter(t => STRUCTS[t].rank);
const PLAIN = 0, LAKE = 1, CRAG = 2, RIDGE = 3;      // RIDGE is mountain: only buildings made for a slope can stand on it
const HAB = 1, COM = 2, IND = 3;
const TICKS_PER_MONTH = 4;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const listed = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const at = (x, y) => y * N + x;
const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
const reachOf = t => STRUCTS[t].cliff ? TUNNEL : 3;      // how far away the road may be
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/* Which design stands on a plot. The view draws design pick(i) % DESIGNS. */
const pick = i => {      // tiles of the smaller maps keep the designs they had
  let from = 0;
  for (const M of OLDER) { const x = i % N - edge(M), y = (i / N | 0) - edge(M); if (x >= 0 && y >= 0 && x < M && y < M) return mix(from + y * M + x); from += M * M; }
  return mix(from + i);
};
const mix = i => { let h = Math.imul(i + 1, 0x9E3779B1); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); return (h ^ h >>> 16) >>> 0; };

/* the height of the rock under a building on a slope, t being 0 at its back corner and 1 at the front one */
function cut(type, t) { const c = STRUCTS[type].cliff; for (let i = 1; i < c.length; i++) if (t <= c[i][0]) { const [a, h] = c[i - 1], [b, k] = c[i]; return h + (k - h) * (t - a) / (b - a); } return 0; }

/* Repeated box blur. Spreads pollution, density and so on across the map. */
function blur(src, r, passes) {
  let a = Float32Array.from(src), b = new Float32Array(NN);
  const w = 2 * r + 1;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < N; y++) {
      let s = 0;
      for (let x = -r; x < N; x++) {
        if (x + r < N) s += a[at(x + r, y)];
        if (x - r - 1 >= 0) s -= a[at(x - r - 1, y)];
        if (x >= 0) b[at(x, y)] = s / w;
      }
    }
    for (let x = 0; x < N; x++) {
      let s = 0;
      for (let y = -r; y < N; y++) {
        if (y + r < N) s += b[at(x, y + r)];
        if (y - r - 1 >= 0) s -= b[at(x, y - r - 1)];
        if (y >= 0) a[at(x, y)] = s / w;
      }
    }
  }
  return a;
}

function pack(arr) {            // run-length text, small enough to send to a server
  let out = [], i = 0;
  while (i < arr.length) {
    let j = i; while (j < arr.length && arr[j] === arr[i]) j++;
    out.push(j - i > 1 ? arr[i] + 'x' + (j - i) : '' + arr[i]); i = j;
  }
  return out.join(',');
}
function unpack(text, arr) {
  let i = 0;
  for (const part of text.split(',')) {
    const [v, n] = part.split('x');
    for (let k = n ? +n : 1; k-- && i < arr.length;) arr[i++] = +v;
  }
  if (i !== arr.length) throw new Error('Damaged save');
  return arr;
}

class City {
  constructor(seed = 1, name = GAME.city, world = FIRST_WORLD) {
    if (!Object.hasOwn(WORLDS, world)) throw new Error('Unknown world');
    this.world = world;
    this.seed = this.rng = seed >>> 0; this.name = name;
    this.funds = 20000; this.tick = 0;
    this.tax = [0, 7, 7, 7];
    this.fund = { ...FUND };
    this.learning = this.health = 0;     // how educated and how healthy the residents are, from 0 to 1
    this.loans = [];
    this.terr = new Uint8Array(NN); this.zone = new Uint8Array(NN); this.lvl = new Uint8Array(NN);
    this.road = new Uint8Array(NN);      // levels of road: 0, 1, or 2 where it has been doubled
    this.wire = new Uint8Array(NN);
    this.pipe = new Uint8Array(NN);      // heat pipes, underground, so they can pass below anything
    this.anc = new Int16Array(NN);       // 1 + index of the top corner of a merged 2x2 building
    this.st = new Int16Array(NN);        // 1 + index into structs
    this.deck = new Uint8Array(NN);      // 1 under a raised deck: plots stand on it, above whatever is on the ground there
    this.lock = new Uint8Array(NN);      // the largest level a locked plot may reach, or 0 when it is not locked
    this.structs = [];
    this.waiting = 0;                    // settlers who have come but have no home yet
    this.history = []; this.log = []; this.told = {}; this.rank = 0;
    this.last = { arrivals: 0, departures: 0, income: 0, spending: 0, lines: {} };
    this.moved = { in: 0, out: 0 };
    this.boom = 0; this.trend = 0;       // the off-world economy, from -1 (slump) to 1 (boom)
    this.makeTerrain(); this.refresh();
  }
  rand() {
    let t = this.rng = (this.rng + 0x6D2B79F5) >>> 0;
    t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }

  has(type) { return !WORLDS[this.world].without.includes(type); }      // can this be built on this world?
  mwOf(type) { return WORLDS[this.world].mw?.[type] ?? STRUCTS[type].mw ?? 0; }

  /* The land of a world is its land entry: craters, or else the share of the map that is low (lake) and above what height it is
     rough (crag), with ridges for long narrow ones. river is 'stream', 'channel', 'cross' for two channels, or nothing.
     rivers: whether to add the ones that cross the map */
  makeTerrain(rivers = true) {
    const land = WORLDS[this.world].land; if (land.craters) return this.makeCraters(rivers);
    const noise = (cell) => {
      const g = Math.ceil(N / cell) + 2, v = Array.from({ length: g * g }, () => this.rand());
      return (x, y) => {
        const gx = x / cell, gy = y / cell, i = gx | 0, j = gy | 0;
        const s = t => t * t * (3 - 2 * t), a = s(gx - i), b = s(gy - j);
        return (v[j * g + i] * (1 - a) + v[j * g + i + 1] * a) * (1 - b) + (v[(j + 1) * g + i] * (1 - a) + v[(j + 1) * g + i + 1] * a) * b;
      };
    };
    const a = noise(17), b = noise(8), c = noise(4), d = noise(11), e = noise(3);
    const h = new Float32Array(NN), k = new Float32Array(NN);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      h[at(x, y)] = a(x, y) * .6 + b(x, y) * .3 + c(x, y) * .1;
      k[at(x, y)] = d(x, y) * .6 + e(x, y) * .4;
    }
    const cut = (arr, q) => Float32Array.from(arr).sort()[Math.floor(q * NN)];
    if (land.ridges) for (let i = 0; i < NN; i++) k[i] = 1 - Math.abs(k[i] - .5);      // long narrow ridges in place of round hills
    const lake = cut(h, land.lake), crag = cut(k, land.crag);
    for (let i = 0; i < NN; i++) this.terr[i] = h[i] < lake ? LAKE : k[i] > crag ? CRAG : PLAIN;
    if (!rivers || !land.river) return;
    if (land.river !== 'stream') { this.channel(); if (land.river === 'cross') this.channel(true); return; }
    this.flow = new Set();      // one river across the map
    let x = 8 + this.rand() * (N - 16), drift = 0;
    for (let y = 0; y < N; y++) {
      drift = clamp(drift + (this.rand() - .5) * .7, -1, 1); x = clamp(x + drift, 2, N - 4);
      for (let w = 0; w < 2; w++) { this.terr[at((x | 0) + w, y)] = LAKE; this.flow.add(at((x | 0) + w, y)); }
    }
  }

  /* a winding channel two tiles wide, from the top of the map to the bottom, or from side to side */
  channel(across) {
    let x = 8 + this.rand() * (N - 16), drift = (this.rand() - .5) * 1.4;
    for (let y = 0; y < N; y++) {
      drift = clamp(drift + (this.rand() - .5) * .5, -1, 1); x = clamp(x + drift, 2, N - 4);
      for (let w = 0; w < 2; w++) { const i = across ? at(y, (x | 0) + w) : at((x | 0) + w, y); this.terr[i] = LAKE; (this.flow ||= new Set()).add(i); }
    }
  }
  /* One range of low mountains for a new city: along the left or the right side at the back of the map, or down the middle, by
     the seed or as asked. Two passes and any river cut through it. Tiles are taken in order of how well they suit, until
     MOUNTAINS.share of the dry land is mountain, or the world's own mountains entry, so the share never varies. Uses its own dice, so the rest of the land is as it was. */
  addMountains(where = ['left', 'right', 'middle'][mix(this.seed + 5) % 3]) {
    let t = mix(this.seed + 77); const die = () => (t = mix(t + 1)) / 4294967296, wave = () => { const a = [1, 2.3, 4.1, 7.7].map(f => [f * 6.283 / N, die() * 6.283, 1 / f ** .7]); return k => a.reduce((n, [f, p, w]) => n + Math.sin(k * f + p) * w, 0) / 2.2; };
    const bend = wave(), wide = wave(), rough = wave(), cross = wave(), turned = where === 'left' || where === 'middle' && die() < .5, mid = where === 'middle', best = [];
    const lean = (die() - .5) * .3, gaps = [N * (.24 + die() * .14), N * (.62 + die() * .14)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = at(x, y); if (this.flow && this.flow.has(i)) continue; const [a, b] = turned ? [y, x] : [x, y];      // a runs along the range, b across it
      const line = mid ? N / 2 + bend(a) * 9 + (a - N / 2) * lean : 3 + bend(a) * 2.5, pass = Math.min(...gaps.map(q => Math.abs(a + cross(b) * 3 - q)));
      const s = 10 + wide(a) * (mid ? 3.4 : 5) + rough(a * 3 + b * 2) * 1.6 - Math.abs(b - line) * (mid ? 1.3 : 1) - Math.max(0, 6.5 - pass) * (mid ? 3.4 : 1.1) - (mid ? Math.max(0, 9 - Math.min(a, N - 1 - a)) : 0);
      best.push([s, i]);
    }
    let land = 0, n = 0; for (let i = 0; i < NN; i++) if (this.terr[i] !== LAKE) land++;
    for (const [, i] of best.sort((p, q) => q[0] - p[0])) { if (n >= land * (WORLDS[this.world].mountains ?? MOUNTAINS.share)) break; if (this.terr[i] === LAKE) land++; this.terr[i] = RIDGE; n++; }
    this.relief(); return this;
  }
  /* How high the ground is at each corner of each tile, in pixels, worked out from the mountain tiles and the seed: 0 on the
     flat, rising with the distance from the foot. Under a building on a slope the rock is cut to fit it. calm is 1 where it is cut. */
  relief() {
    if (!this.terr.includes(RIDGE)) { this.high = this.calm = null; return; }
    const M = N + 1, d = new Float32Array(M * M).fill(99), h = this.high = new Float32Array(M * M), calm = this.calm = new Float32Array(M * M), look = (o, q, w) => { if (d[q] + w < d[o]) d[o] = d[q] + w; };
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) if (!x || !y || x === N || y === N) { let foot = x === N || y === N; for (let b = -1; b < 1; b++) for (let a = -1; a < 1; a++) if (inside(x + a, y + b) && this.terr[at(x + a, y + b)] !== RIDGE) foot = true; if (foot) d[y * M + x] = 0; } else for (const j of [at(x - 1, y - 1), at(x, y - 1), at(x - 1, y), at(x, y)]) if (this.terr[j] !== RIDGE) d[y * M + x] = 0;
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const o = y * M + x; if (x) look(o, o - 1, 1); if (y) look(o, o - M, 1); if (x && y) look(o, o - M - 1, 1.414); if (y && x < N) look(o, o - M + 1, 1.414); }
    for (let y = N; y >= 0; y--) for (let x = N; x >= 0; x--) { const o = y * M + x; if (x < N) look(o, o + 1, 1); if (y < N) look(o, o + M, 1); if (x < N && y < N) look(o, o + M + 1, 1.414); if (y < N && x) look(o, o + M - 1, 1.414); }
    const spot = (x, y) => mix(this.seed * 31 + y * 211 + x) / 4294967296, soft = (x, y, c) => { x /= c; y /= c; const i = x | 0, j = y | 0, s = k => k * k * (3 - 2 * k), a = s(x - i), b = s(y - j); return (spot(i, j) * (1 - a) + spot(i + 1, j) * a) * (1 - b) + (spot(i, j + 1) * (1 - a) + spot(i + 1, j + 1) * a) * b; };
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const o = y * M + x; if (d[o]) h[o] = Math.min(MOUNTAINS.tall, MOUNTAINS.tall * 1.1 * (1 - Math.exp(-d[o] / 3.4)) * (.2 + (1 - Math.abs(soft(x, y, 7.3) * 2 - 1)) ** 1.5 * .72 + soft(x + 40, y + 9, 3.1) * .34)); }
    for (const s of this.structs) if (s && STRUCTS[s.type].cliff) { const n = STRUCTS[s.type].size, foot = h[(s.y + n) * M + s.x + n]; s.foot = foot; for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) { const o = (s.y + b) * M + s.x + a; h[o] = foot + cut(s.type, (a + b) / (2 * n)); calm[o] = 1; } }
  }
  /* craters of every size with a few hills on their rims, and one old lava channel */
  makeCraters(rivers) {
    let low = 0; const rims = [];
    while (low < NN * .13) {
      const r = 1.3 + this.rand() ** 2.2 * 6.2, cx = this.rand() * N, cy = this.rand() * N, a = this.rand() * 6.283, b = this.rand() * 6.283;
      if (r > 3) rims.push([cx, cy, r, a]);
      for (let y = Math.max(0, cy - r - 1 | 0); y < Math.min(N, cy + r + 2); y++) for (let x = Math.max(0, cx - r - 1 | 0); x < Math.min(N, cx + r + 2); x++) {
        const t = Math.atan2(y + .5 - cy, x + .5 - cx), edge = r * (1 + .07 * Math.sin(3 * t + a) + .05 * Math.sin(5 * t + b));
        if (Math.hypot(x + .5 - cx, y + .5 - cy) < edge && this.terr[at(x, y)] !== LAKE) { this.terr[at(x, y)] = LAKE; low++; }
      }
    }
    const hill = (u, v, r) => { for (let y = Math.max(0, v - r | 0); y < Math.min(N, v + r + 1); y++) for (let x = Math.max(0, u - r | 0); x < Math.min(N, u + r + 1); x++) if (Math.hypot(x + .5 - u, y + .5 - v) < r * (.75 + this.rand() * .35) && this.terr[at(x, y)] === PLAIN) this.terr[at(x, y)] = CRAG; };
    for (const [cx, cy, r, a] of rims) for (let k = 0; k < 3; k++) { const t = a + k * .45; hill(cx + Math.cos(t) * (r + 1.6), cy + Math.sin(t) * (r + 1.6), 1.2 + this.rand() * 1.2); }
    for (let k = 0; k < NN / 354; k++) hill(this.rand() * N, this.rand() * N, 1 + this.rand() * 2.2);
    if (rivers && WORLDS[this.world].land.river) this.channel();
  }

  /* ---- building ---- */
  hasPort() { return this.structs.some(s => s && STRUCTS[s.type].group === 'port'); }
  funOpen() { return this.rank > 0 || this.pop >= FUN_FROM; }      // once open, it stays open
  /* 'later' before the city reaches its rank, 'built' while it stands, and otherwise 'ready' */
  reward(type) { return this.rank < STRUCTS[type].rank ? 'later' : this.structs.some(s => s && s.type === type) ? 'built' : 'ready'; }
  empty(i) { return !this.road[i] && !this.st[i] && !this.lvl[i]; }

  /* Works out what a tool would do from one tile to another, and the price. Changes nothing. */
  plan(tool, x0, y0, x1 = x0, y1 = y0) {
    const p = { tool, tiles: [], cost: 0, ok: true, why: '' };
    const no = why => { p.ok = false; p.why = why; return p; };
    const S = STRUCTS[tool];
    if (S && !this.has(tool)) return no(`Not available on ${WORLDS[this.world].on}`);
    if (!this.hasPort() && (!S || S.group !== 'port')) return no(SAY.why.port);
    if (S && S.group === 'fun' && !this.funOpen()) return no(`Opens at ${FUN_FROM} residents`);
    if (S && S.rank && this.reward(tool) !== 'ready') return no(this.reward(tool) === 'built' ? 'The city already has one' : `Earned at ${RANKS[S.rank][0].toLocaleString('en-US')} residents`);
    if (S) {
      p.x = x0; p.y = y0; p.size = S.size; p.cost = S.cost;
      for (let y = y0; y < y0 + S.size; y++) for (let x = x0; x < x0 + S.size; x++) {
        if (!inside(x, y)) { no('Off the edge of the map'); continue; }
        const i = at(x, y); p.tiles.push(i);
        if (S.cliff && this.terr[i] !== RIDGE) no(SAY.why.cliff || 'Only on a mountainside');
        else if (this.terr[i] === LAKE) no(this.deck[i] ? SAY.why.onDeck : WORLDS[this.world].words.block);
        else if (this.terr[i] === RIDGE && !S.cliff) no('Too steep to build on');
        else if (this.deck[i]) no(SAY.why.onDeck);
        else if (!this.empty(i)) no('Something is in the way');
        else if (this.terr[i] === CRAG && !S.rank) p.cost += PRICE.crag;
      }
      if (S.cliff && p.ok && this.sits(tool, x0, y0) > MOUNTAINS.fit) no('Needs a slope that faces the front');
    } else if (tool === 'road' || tool === 'double' || tool === 'wire' || tool === 'pipe') {
      const path = [], dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
      const wide = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
      let x = x0, y = y0; path.push(at(x, y));
      const goX = () => { while (x !== x1) { x += dx; path.push(at(x, y)); } };
      const goY = () => { while (y !== y1) { y += dy; path.push(at(x, y)); } };
      if (wide) { goX(); goY(); } else { goY(); goX(); }
      for (const i of path) {
        if (tool === 'road') {
          if (this.road[i]) continue;
          if (this.terr[i] === RIDGE) { no(SAY.why.roadSteep); continue; }
          if (this.st[i] || this.lvl[i] && !this.deck[i]) { no('Something is in the way'); continue; }
          p.cost += this.terr[i] === LAKE ? PRICE.bridge : PRICE.road + (this.terr[i] === CRAG ? PRICE.crag : 0);
        } else if (tool === 'double') {      // a second level over road that is already there
          if (this.road[i] !== 1) continue;
          p.cost += DOUBLE * (this.terr[i] === LAKE ? PRICE.bridge : PRICE.road);
        } else if (tool === 'pipe') {
          if (this.pipe[i]) continue;
          p.cost += this.terr[i] === LAKE ? PRICE.pipeLake : PRICE.pipe;
        } else {
          if (this.terr[i] === RIDGE) { no(SAY.why.wireSteep); continue; }
          if (this.wire[i] || this.zone[i] || this.st[i]) continue;   // these already carry power
          p.cost += this.terr[i] === LAKE ? PRICE.wireLake : PRICE.wire;
        }
        p.tiles.push(i);
      }
      if (tool === 'double' && !p.tiles.length) no(path.some(i => this.road[i]) ? SAY.why.double : SAY.why.noRoad);
    } else {
      const z = { hab: HAB, com: COM, ind: IND }[tool], up = inside(x0, y0) && this.deck[at(x0, y0)];      // plots are marked out on a deck or on the ground, whichever the drag began on
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
        const i = at(x, y);
        if (z) {
          if (this.deck[i] !== up || this.zone[i] === z || (up ? this.lvl[i] : this.terr[i] === LAKE || this.terr[i] === RIDGE || !this.empty(i))) continue;
          p.cost += PRICE.zone + (this.terr[i] === CRAG && !up ? PRICE.crag : 0); p.tiles.push(i);
        } else if (tool === 'deck') {
          if (this.deck[i] || this.zone[i] || this.st[i] || this.terr[i] === RIDGE) continue;
          p.cost += this.terr[i] === LAKE ? PRICE.deckLake : PRICE.deck; p.tiles.push(i);
        } else if (tool === 'unpipe') {
          if (this.pipe[i]) { p.cost += PRICE.clear; p.tiles.push(i); }
        } else if (tool === 'clear') {
          if (this.road[i] || this.wire[i] || this.st[i] || this.zone[i] || this.deck[i] || this.terr[i] === CRAG) { p.cost += PRICE.clear; p.tiles.push(i); }
        }
      }
      if (!p.tiles.length) no(z ? 'Nothing to zone here' : tool === 'deck' ? SAY.why.deck : tool === 'unpipe' ? SAY.why.noPipe : 'Nothing to clear here');
    }
    if (p.ok && tool === 'clear' && this.lastPortIn(p.tiles)) no(SAY.why.lastPort);
    if (p.ok && p.cost > Math.max(0, this.funds)) no(SAY.why.money);
    return p;
  }
  lastPortIn(tiles) {
    const hit = new Set(tiles.map(i => this.st[i]).filter(Boolean));
    return !this.structs.some((s, k) => s && STRUCTS[s.type].group === 'port' && !hit.has(k + 1)) && hit.size > 0;
  }

  /* How well a building on a slope would sit with its back corner here: the ground must rise behind it about as its rock is cut,
     and nothing in front may stand higher than its own floor. 0 is a perfect fit, and past MOUNTAINS.fit it cannot be built. */
  sits(type, x, y) {
    const S = STRUCTS[type], n = S.size, h = (a, b) => this.high[clamp(y + b, 0, N) * (N + 1) + clamp(x + a, 0, N)], foot = h(n, n), at = t => foot + cut(type, t); let off = Math.abs(h(0, 0) - at(0)) * .6;
    for (let k = 0; k <= n; k++) for (const [a, b] of [[n, k], [k, n]]) { const t = (n + k) / (2 * n); off = Math.max(off, Math.abs(h(a, b) - at(t)) * .8); }
    for (let k = 0; k <= n + 1; k++) for (const [a, b] of [[n + 1, k], [k, n + 1]]) off = Math.max(off, (h(a, b) - at(Math.min(1, (n + k) / (2 * n)))) * 1.6);
    return off;
  }
  build(p) {
    if (!p.ok) return false;
    this.funds -= p.cost;
    if (STRUCTS[p.tool]) {
      let k = this.structs.indexOf(null); if (k < 0) k = this.structs.length;
      this.structs[k] = { type: p.tool, x: p.x, y: p.y, ...(p.look && { look: p.look }) };
      for (const i of p.tiles) { this.st[i] = k + 1; this.zone[i] = this.lock[i] = 0; this.wire[i] = 0; if (this.terr[i] !== RIDGE) this.terr[i] = PLAIN; }
      if (STRUCTS[p.tool].cliff) this.relief();
    } else for (const i of p.tiles) {
      if (p.tool === 'clear') { this.wipe(i); continue; }
      if (p.tool === 'pipe' || p.tool === 'unpipe') { this.pipe[i] = p.tool === 'pipe' ? 1 : 0; continue; }
      if (p.tool === 'double') { this.road[i] = 2; continue; }
      if (p.tool === 'deck') { this.deck[i] = 1; continue; }
      const up = this.deck[i]; if (this.terr[i] === CRAG && (!up || p.tool === 'road')) this.terr[i] = PLAIN;
      if (p.tool === 'road') { this.road[i] = 1; if (!up) this.zone[i] = this.lock[i] = 0; }
      else if (p.tool === 'wire') this.wire[i] = 1;
      else { this.zone[i] = { hab: HAB, com: COM, ind: IND }[p.tool]; this.lock[i] = 0; if (!up) this.wire[i] = 0; }
    }
    this.refresh();
    return true;
  }
  /* clears what is on top: a plot on a deck, then the deck, then what is on the ground */
  wipe(i) {
    if (this.st[i]) {
      const k = this.st[i]; this.moved.out += this.structs[k - 1].people || 0; const steep = STRUCTS[this.structs[k - 1].type].cliff; this.structs[k - 1] = null;
      for (let j = 0; j < NN; j++) if (this.st[j] === k) this.st[j] = 0;
      if (steep) this.relief();
    }
    if (this.anc[i]) this.split(i);
    if (this.zone[i] === HAB) this.moved.out += HOLDS[HAB][this.lvl[i]];
    if (this.deck[i]) { if (this.zone[i]) this.zone[i] = this.lvl[i] = this.lock[i] = 0; else this.deck[i] = 0; return; }
    this.zone[i] = this.lvl[i] = this.road[i] = this.wire[i] = this.lock[i] = 0;
    if (this.terr[i] === CRAG) this.terr[i] = PLAIN;
  }
  /* A locked building never grows past the size it had when it was locked, and is never merged into a tower. It can still
     lose residents and shrink, or be lost to a breach, and then grows back to its locked size and no further. */
  lockable(i) { return this.lvl[i] > 0 || this.lock[i] > 0; }
  toggleLock(i) {      // returns whether the building is locked now
    const to = this.lock[i] ? 0 : this.lvl[i]; for (const j of this.anc[i] ? this.block(this.anc[i] - 1) : [i]) this.lock[j] = to;
    return to > 0;
  }
  /* The nearest building that fits, for the building on tile i: its type, how many tiles away it is, 1 being next door, and
     whether it is working. One that works is chosen over a closer one that does not. null when the city has none. */
  nearest(i, fits) {
    const box = j => { const s = this.st[j] && this.structs[this.st[j] - 1], a = this.anc[j] ? this.anc[j] - 1 : j; return s ? [s.x, s.y, STRUCTS[s.type].size] : [a % N, a / N | 0, this.anc[j] ? 2 : 1]; };
    const [x, y, n] = box(i), self = this.st[i] - 1, gap = (a, n, b, m) => Math.max(0, b - a - n + 1, a - b - m + 1); let best = null;
    this.structs.forEach((s, k) => {
      if (!s || k === self || !fits(STRUCTS[s.type], s.type)) return;
      const m = STRUCTS[s.type].size, away = Math.hypot(gap(x, n, s.x, m), gap(y, n, s.y, m)), works = !!s.on && !(s.road < 0);
      if (!best || (works !== best.works ? works : away < best.away)) best = { type: s.type, away, works };
    });
    return best;
  }
  block(anchor) { return [anchor, anchor + 1, anchor + N, anchor + N + 1]; }
  split(i) {
    for (const j of this.block(this.anc[i] - 1)) {
      if (this.zone[j] === HAB) this.moved.out += HOLDS[HAB][this.lvl[j]] - HOLDS[HAB][3];
      this.lvl[j] = 3; this.anc[j] = 0;
    }
  }

  /* ---- maps worked out from what has been built ---- */
  refresh() { this.count(); this.findRoads(); this.sharePower(); this.shareHeat(); this.crowds(); this.count(); this.serve(); this.traffic(); this.surroundings(); this.findDemand(); }

  count() {
    let pop = 0, com = 0, ind = 0, built = 0, arco = 0;
    for (const s of this.structs) if (s) { if (s.people) arco += s.people; if (this.open(s)) com += STRUCTS[s.type].jobs || 0; }
    for (let i = 0; i < NN; i++) if (this.lvl[i]) {
      const n = HOLDS[this.zone[i]][this.lvl[i]]; built++;
      if (this.zone[i] === HAB) pop += n; else if (this.zone[i] === COM) com += n; else ind += n;
    }
    this.arco = arco; this.pop = pop + arco;      // arcology residents work inside it, so they need no jobs in the city
    this.jobsC = com; this.jobsI = ind; this.built = built;
    this.workers = pop * .6;
    this.unemployment = this.workers ? clamp(1 - (com + ind) / this.workers, 0, 1) : 0;
  }

  open(s) { return !!s.on && s.road >= 0; }
  apart(s) { return JOINED && STRUCTS[s.type].group !== 'port' && this.reach(s) < 0; }      // closed for want of a road, where every building needs one

  /* Shortest road routes outward from a set of road tiles. next[i] is the step back toward the start. */
  routes(starts) {
    const next = new Int16Array(NN).fill(-1), dist = new Int16Array(NN).fill(-1), q = [];
    for (const i of starts) if (dist[i] < 0) { dist[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % N, y = i / N | 0;
      for (const [a, b] of SIDES) {
        if (!inside(x + a, y + b)) continue;
        const j = at(x + a, y + b);
        if (this.road[j] && dist[j] < 0) { dist[j] = dist[i] + 1; next[j] = i; q.push(j); }
      }
    }
    return { next, dist };
  }
  findRoads() {
    const starts = [];
    for (let i = 0; i < NN; i++) if (this.road[i]) {
      const x = i % N, y = i / N | 0;
      for (const [a, b] of SIDES) if (inside(x + a, y + b)) {
        const s = this.st[at(x + a, y + b)];
        if (s && STRUCTS[this.structs[s - 1].type].group === 'port') { starts.push(i); break; }
      }
    }
    this.toPort = this.routes(starts);
    // the nearest port-connected road within three tiles of each plot
    this.access = new Int16Array(NN).fill(-1);
    const near = new Uint8Array(NN).fill(9);
    for (let i = 0; i < NN; i++) if (this.road[i] && this.toPort.dist[i] >= 0) {
      const x = i % N, y = i / N | 0;
      for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (inside(x + a, y + b)) {
        const j = at(x + a, y + b), d = Math.abs(a) + Math.abs(b);
        if (Math.max(Math.abs(a), Math.abs(b)) <= 3 && d < near[j]) { near[j] = d; this.access[j] = i; }
      }
    }
  }

  uses(i) {
    if (this.lvl[i]) return DRAWS[this.zone[i]][this.lvl[i]];
    if (this.st[i]) { const S = STRUCTS[this.structs[this.st[i] - 1].type]; return (S.uses || 0) / (S.size * S.size); }
    return 0;
  }
  /* Each connected grid shares its own plants. When a grid runs short, the plots furthest from the plants go dark. */
  sharePower() {
    if (!POWER) { this.powered = new Uint8Array(NN).fill(1); this.mwMade = this.mwWanted = this.dark = 0; for (const s of this.structs) if (s) s.on = !this.apart(s); return; }
    const on = this.powered = new Uint8Array(NN), seen = new Uint8Array(NN);
    const carries = i => this.wire[i] || this.zone[i] || this.st[i];
    this.mwMade = 0; this.mwWanted = 0; this.dark = 0;
    for (let i = 0; i < NN; i++) this.mwWanted += this.uses(i);
    const plants = new Map(), under = new Map();      // under: the mountain buildings that shafts in the rock join to each tile near them
    this.structs.forEach((s, k) => { if (s && STRUCTS[s.type].cliff) this.around(s, i => { if (this.st[i] !== k + 1) under.has(i) ? under.get(i).push(at(s.x, s.y)) : under.set(i, [at(s.x, s.y)]); }); });
    this.structs.forEach((s, k) => { const mw = s && !this.apart(s) && this.mwOf(s.type); if (mw) { plants.set(k + 1, mw); this.mwMade += mw; } });
    for (const s of this.structs) {
      if (!s || !STRUCTS[s.type].mw || seen[at(s.x, s.y)]) continue;
      const grid = [], found = new Set(); let first = at(s.x, s.y);
      seen[first] = 1; grid.push(first);
      for (let h = 0; h < grid.length; h++) {
        const i = grid[h], x = i % N, y = i / N | 0;
        if (plants.has(this.st[i])) found.add(this.st[i]);
        for (const [a, b] of SIDES) if (inside(x + a, y + b)) {
          const j = at(x + a, y + b);
          if (!seen[j] && carries(j)) { seen[j] = 1; grid.push(j); }
        }
        if (under.has(i)) for (const j of under.get(i)) if (!seen[j]) { seen[j] = 1; grid.push(j); }
      }
      let mw = 0; for (const k of found) mw += plants.get(k);
      for (const i of grid) { const u = this.uses(i); if (found.size && u <= mw) { mw -= u; on[i] = 1; } }
    }
    // a building runs only if all of it has power
    for (let i = 0; i < NN; i++) if (this.anc[i] === i + 1) { const b = this.block(i); if (b.some(j => !on[j])) b.forEach(j => on[j] = 0); }
    this.structs.forEach((s) => {
      if (!s) return; const S = STRUCTS[s.type]; let ok = true;
      for (let y = 0; y < S.size; y++) for (let x = 0; x < S.size; x++) ok = ok && on[at(s.x + x, s.y + y)];
      s.on = (S.mw || !S.uses ? true : ok) && !this.apart(s);
    });
    for (let i = 0; i < NN; i++) if (this.lvl[i] && !on[i]) this.dark++;
  }

  /* Heat plants warm the pipes joined to them, and a warm pipe heats every plot within HEAT_REACH tiles, one more
     than the road reaches. When heat runs short, the plots furthest along the pipes stay cold. Cold buildings work but never become towers. */
  shareHeat() {
    if (!HEAT) { this.heated = new Uint8Array(NN).fill(1); this.warm = new Int16Array(NN).fill(-1); this.heatMade = this.heatUsed = this.cold = 0; return; }
    const on = this.heated = new Uint8Array(NN), dist = this.warm = new Int16Array(NN).fill(-1), q = [];
    this.heatMade = this.heatUsed = this.cold = 0;
    this.structs.forEach(s => { if (!s || !STRUCTS[s.type].heat || !s.on) return; this.heatMade += STRUCTS[s.type].heat; for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const i = at(s.x + a, s.y + b); dist[i] = 0; q.push(i); } });
    const want = i => this.anc[i] ? this.lvl[i] * 4 : Math.max(1, this.lvl[i]), served = new Uint8Array(NN); let left = this.heatMade;
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % N, y = i / N | 0;
      if (this.pipe[i]) for (let b = -HEAT_REACH; b <= HEAT_REACH; b++) for (let a = -HEAT_REACH; a <= HEAT_REACH; a++) if (inside(x + a, y + b)) {
        let j = at(x + a, y + b); if (!this.zone[j]) continue; if (this.anc[j]) j = this.anc[j] - 1; if (served[j]) continue; served[j] = 1;
        const n = this.lvl[j] ? want(j) : 0; this.heatUsed += n; if (n > left) continue; left -= n; if (this.anc[j]) for (const k of this.block(j)) on[k] = 1; else on[j] = 1;
      }
      for (const [a, b] of SIDES) if (inside(x + a, y + b)) { const j = at(x + a, y + b); if (dist[j] < 0 && this.pipe[j]) { dist[j] = dist[i] + 1; q.push(j); } }
    }
    for (let i = 0; i < NN; i++) if (this.lvl[i] > 3 && !on[i]) this.cold++;
  }

  /* every tile within TUNNEL tiles of a building, and how far it is */
  around(s, f) { const n = STRUCTS[s.type].size, T = TUNNEL; for (let y = Math.max(0, s.y - T); y < Math.min(N, s.y + n + T); y++) for (let x = Math.max(0, s.x - T); x < Math.min(N, s.x + n + T); x++) f(at(x, y), Math.max(s.x - x, x - s.x - n + 1, 0) + Math.max(s.y - y, y - s.y - n + 1, 0)); }

  /* Big buildings with homes inside take in waiting settlers while they have power and a road. Without those, or under a heavy tax, people leave. */
  settleIn() {
    for (const s of this.structs) if (s && STRUCTS[s.type].homes) {
      const have = s.people || 0, shut = !s.on || !(s.road >= 0);
      if (shut || this.tax[HAB] > ARCOLOGY_TAX) { const n = Math.min(have, Math.ceil(have * (shut ? .04 : .01))); s.people = have - n; this.moved.out += n; continue; }
      const n = Math.min(STRUCTS[s.type].homes - have, 160, Math.floor(this.waiting * .3)); s.people = have + n; this.waiting -= n; this.moved.in += n;
    }
  }

  /* Venues need power and a road within three tiles. More of the same kind draws smaller crowds, so variety pays. */
  crowds() {
    const seen = {}; this.funFor = 0; this.visitors = 0;
    for (const s of this.structs) if (s && (STRUCTS[s.type].fun || STRUCTS[s.type].homes || STRUCTS[s.type].jobs)) {
      const S = STRUCTS[s.type]; s.road = this.reach(s); s.crowd = 0;
      if (!S.fun || !s.on || s.road < 0) continue;
      const n = seen[s.type] = (seen[s.type] || 0) + 1; s.crowd = S.fun / (1 + (n - 1) * .35); this.funFor += s.crowd;
    }
    const fill = this.funFor ? Math.min(1, this.pop / this.funFor) : 0;
    for (const s of this.structs) if (s && s.crowd) { s.crowd *= fill; this.visitors += s.crowd; }
    this.joy = this.pop ? Math.min(1, this.funFor / this.pop) : 0;      // the share of residents with something to do
  }

  /* Schools and hospitals need power and a road within three tiles, like venues, and serve the whole city. */
  serve() {
    const room = { teach: 0, heal: 0 };
    for (const s of this.structs) if (s) {
      const S = STRUCTS[s.type], job = S.teach ? 'teach' : S.heal ? 'heal' : ''; if (!job) continue;
      s.road = this.reach(s); s.room = s.on && s.road >= 0 ? S[job] * this.fund[job === 'teach' ? 'school' : 'hospital'] / 100 : 0; room[job] += s.room;
    }
    const share = n => this.pop ? Math.min(1, n / this.pop) : 0;
    this.taught = share(room.teach); this.cared = share(room.heal);      // the share of residents with a school place, and with a doctor
    this.fill = { teach: room.teach ? Math.min(1, this.pop / room.teach) : 0, heal: room.heal ? Math.min(1, this.pop / room.heal) : 0 };
  }
  reach(s) {      // the road tile a building can use, or -1
    if (STRUCTS[s.type].cliff) { let best = -1, near = 1e9; this.around(s, (i, d) => { if (d < near && this.road[i] && this.toPort.dist[i] >= 0) { near = d; best = i; } }); return best; }
    const n = STRUCTS[s.type].size; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = this.access[at(s.x + x, s.y + y)]; if (r >= 0) return r; }
    return -1;
  }
  /* once a month, education and health move toward what the schools and hospitals can support; dirty air makes people ill */
  improve() {
    const toward = (v, to, k) => Math.abs(to - v) < .002 ? to : v + (to - v) * k;
    this.learning = toward(this.learning, this.taught, CIVIC.learn);
    this.health = toward(this.health, this.cared * (1 - this.mean.dirt / 200), CIVIC.heal);
  }
  /* is the industry on this tile high-tech? More of it is as residents learn */
  tech(i) { return this.zone[i] === IND && this.lvl[i] > 0 && (pick(this.anc[i] ? this.anc[i] - 1 : i) >>> 9) % 1000 < this.learning * CIVIC.high * 1000; }
  techShare() { let n = 0, t = 0; for (let i = 0; i < NN; i++) if (this.zone[i] === IND && this.lvl[i]) { n++; if (this.tech(i)) t++; } return n ? t / n : 0; }

  traffic() {
    const load = this.riders = new Float32Array(NN), starts = [];
    for (let i = 0; i < NN; i++) if (this.lvl[i] && this.zone[i] !== HAB && this.access[i] >= 0) starts.push(this.access[i]);
    for (const s of this.structs) if (s && STRUCTS[s.type].jobs && this.open(s)) starts.push(s.road);
    const work = this.routes(starts);
    this.commute = new Float32Array(NN);
    const walk = (i, r, n) => { let g = 0; while (i >= 0 && g++ < NN) { load[i] += n; i = r.next[i]; } };
    for (let i = 0; i < NN; i++) if (this.lvl[i]) {
      const a = this.access[i]; if (a < 0) continue;
      const n = HOLDS[this.zone[i]][this.lvl[i]];
      if (this.zone[i] === HAB) {
        this.commute[i] = work.dist[a] < 0 ? 40 : work.dist[a];
        if (work.dist[a] >= 0) walk(a, work, n * .6);
        walk(a, this.toPort, n * .08);
      } else walk(a, this.toPort, n * (this.zone[i] === IND ? .2 : .1));
    }
    for (const s of this.structs) if (s && s.crowd) walk(s.road, this.toPort, s.crowd * .04); else if (s && STRUCTS[s.type].jobs && this.open(s)) walk(s.road, this.toPort, STRUCTS[s.type].jobs * .1); else if (s && s.people && s.road >= 0) walk(s.road, this.toPort, s.people * .03);
    const wear = .6 + .4 * this.fund.road / 100;
    this.jam = new Float32Array(NN); let sum = 0, cnt = 0;
    for (let i = 0; i < NN; i++) if (this.road[i]) { this.jam[i] = clamp(load[i] / (TRACK * this.road[i] * wear), 0, 100); if (load[i]) { sum += this.jam[i]; cnt++; } }
    this.jamMean = cnt ? sum / cnt : 0;
  }

  cover(kind) {      // 'security' or 'rescue'
    const out = new Float32Array(NN), f = this.fund[kind] / 100;
    for (const s of this.structs) if (s && STRUCTS[s.type].covers === kind && s.on) { const S = STRUCTS[s.type];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const d = Math.hypot(x - s.x - .5, y - s.y - .5);
        if (d < S.reach) out[at(x, y)] = Math.min(1, out[at(x, y)] + f * Math.min(1, 1.6 * (1 - d / S.reach)));
      } }
    return out;
  }
  /* does the building on this tile have a rooftop greenhouse? */
  garden(i) { const z = this.zone[i], l = this.lvl[i]; return l > 0 && !this.tech(i) && !BARE[z][l].includes(pick(this.anc[i] ? this.anc[i] - 1 : i) % DESIGNS[z][l]); }
  surroundings() {
    const dirt = new Float32Array(NN), lake = new Float32Array(NN), green = new Float32Array(NN), wide = new Float32Array(NN), cheer = new Float32Array(NN), crowd = new Float32Array(NN), trade = new Float32Array(NN);
    for (let i = 0; i < NN; i++) {
      if (this.terr[i] === LAKE) lake[i] = 1;
      if (this.zone[i] === IND) dirt[i] = [0, 9, 14, 20, 27, 34][this.lvl[i]] * (this.tech(i) ? CIVIC.clean : 1);
      if (this.jam[i]) dirt[i] += this.jam[i] * .12;
      if (this.st[i]) { const s = this.structs[this.st[i] - 1]; dirt[i] += STRUCTS[s.type].dirt || 0; const S = STRUCTS[s.type]; if (S.green && s.on) { green[i] = S.green; if (S.size > 1) wide[i] = S.green; if (S.group === 'park' && S.size > 1) dirt[i] -= GREENHOUSE; } if (s.crowd) cheer[i] = 1; }
      if (this.lvl[i] && this.powered[i] && this.garden(i)) dirt[i] -= GREENHOUSE;
      if (this.zone[i] === HAB) crowd[i] = HOLDS[HAB][this.lvl[i]];
      if (this.zone[i] === COM) trade[i] = this.lvl[i];
    }
    this.guard = this.cover('security'); this.rescue = this.cover('rescue');
    const D = blur(dirt, 2, 2), L = blur(lake, 2, 1), G = blur(green, 2, 2), W = blur(wide, 4, 2), F = blur(cheer, 3, 2), C = blur(crowd, 3, 2), T = blur(trade, 4, 2), J = blur(this.jam, 1, 1);
    const old = this.value;
    this.dirt = new Float32Array(NN); this.crime = new Float32Array(NN); this.value = new Float32Array(NN);
    this.parkLift = new Float32Array(NN); this.funLift = new Float32Array(NN);      // how much of the land value comes from parks, and from entertainment
    for (let i = 0; i < NN; i++) {
      this.dirt[i] = clamp(D[i] * 2.6, 0, 100);
      const v0 = old ? old[i] : 35;
      this.crime[i] = clamp(C[i] * .9 + (C[i] > 2 ? (45 - v0) * .3 + this.unemployment * 35 - this.learning * CIVIC.calm : 0) - this.guard[i] * 55, 0, 100);
      const park = this.parkLift[i] = Math.min(28, G[i] * 330 + W[i] * 300), fun = this.funLift[i] = Math.min(9, F[i] * 110);
      this.value[i] = Math.round(4 * clamp(27 + Math.min(16, L[i] * 40) + park + fun + Math.min(24, T[i] * 22) + Math.min(14, C[i] * .5)
        + this.guard[i] * 5 - this.dirt[i] * .5 - this.crime[i] * .3 - J[i] * .15, 0, 100)) / 4;      // in quarters, so a save stays small
    }
    let v = 0, d = 0, c = 0, n = 0;
    for (let i = 0; i < NN; i++) if (this.lvl[i] && this.zone[i] === HAB) { v += this.value[i]; d += this.dirt[i]; c += this.crime[i]; n++; }
    this.mean = n ? { value: v / n, dirt: d / n, crime: c / n } : { value: 0, dirt: 0, crime: 0 };
  }

  findDemand() {
    let settlers = 0, freight = 0, tour = 0;
    for (const s of this.structs) if (s && STRUCTS[s.type].group === 'port') {
      const f = s.on ? 1 : .25, S = STRUCTS[s.type];
      settlers += S.settlers * f; freight += S.freight * f; tour += (S.tour || 0) * f;
    }
    this.portSettlers = settlers;
    const tax = z => this.tax[z] > 7 ? -(this.tax[z] - 7) * .09 : (7 - this.tax[z]) * .04;
    const P = this.pop, own = P - this.arco, jobs = this.jobsC + this.jobsI;
    const pull = (want, have, z) => settlers ? clamp(clamp((want - have) / Math.max(120, want * .15), -1, 1) + tax(z) + this.boom * .28, -1, 1) : 0;
    const exports = clamp(freight / (this.jobsI + 100), 0, 1);
    this.demand = [0, pull(jobs / .6 * (1.06 + .05 * this.joy) + 120, own, HAB), pull(P * .24 + tour + this.visitors * .02, this.jobsC, COM), pull(own * .33 * (1 + .25 * exports) + 60, this.jobsI, IND)];
    let bad = this.mean.dirt * .35 + this.mean.crime * .4 + Math.max(0, this.jamMean - 25) * .3 + this.unemployment * 60 + Math.max(0, this.tax[HAB] - 7) * 5;
    if (this.built) bad += 60 * this.dark / this.built + 14 * this.cold / this.built;      // towers without heat are unpleasant to live in
    this.approval = clamp(Math.round(92 - bad + Math.min(8, this.mean.value * .1) + 7 * this.joy + 5 * this.health + this.structs.reduce((n, s) => n + (s && s.on && STRUCTS[s.type].pride || 0), 0)), 0, 100);
  }

  /* ---- time ---- */
  step() {
    if (!this.hasPort()) return;
    this.tick++;
    this.grow(); this.settleIn();
    if (this.tick % TICKS_PER_MONTH === 0) this.month();
    else { this.count(); this.sharePower(); this.shareHeat(); this.crowds(); this.serve(); this.findDemand(); }
  }

  grow() {
    for (let i = 0; i < NN; i++) {
      const z = this.zone[i];
      if (!z || this.rand() > .13) continue;
      if (this.anc[i] && this.anc[i] !== i + 1) continue;     // the corner tile speaks for a 2x2 building
      const L = this.lvl[i];
      if (this.access[i] < 0 || !this.powered[i]) { if (L && this.rand() < .35) this.shrink(i); continue; }
      const v = this.value[i], d = this.demand[z];
      let s = d * .6 - this.crime[i] / 260;
      if (z === HAB) s += (v - 32) / 110 - this.dirt[i] / 110 - Math.max(0, this.commute[i] - 14) / 60;
      else if (z === COM) s += (v - 34) / 110 - this.dirt[i] / 220;
      else s += .06;
      if (s > .06 + this.rand() * .35 && L < 5 && v >= VALUE_NEEDED[z][L + 1] && (L < 3 || this.heated[i]) && (!this.lock[i] || L < this.lock[i])) this.raise(i);
      else if (L && (s < -.2 - this.rand() * .35 || v < VALUE_NEEDED[z][L] - 12)) this.shrink(i);
    }
  }
  raise(i) {
    const z = this.zone[i], L = this.lvl[i], H = HOLDS[z];
    const settle = n => { if (z !== HAB) return true; if (this.waiting < n) return false; this.waiting -= n; this.moved.in += n; return true; };
    if (L < 3) { if (settle(H[L + 1] - H[L])) this.lvl[i]++; return; }
    if (L === 4) { if (settle(4 * (H[5] - H[4]))) for (const j of this.block(i)) this.lvl[j] = 5; return; }
    const x = i % N, y = i / N | 0;
    for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      const X = x + a, Y = y + b; if (!inside(X, Y) || !inside(X + 1, Y + 1)) continue;
      const B = this.block(at(X, Y));
      if (B.some(j => this.zone[j] !== z || this.deck[j] !== this.deck[i] || this.anc[j] || this.lvl[j] < 2 || !this.heated[j] || (this.lock[j] && this.lock[j] < 4))) continue;
      if (settle(B.reduce((n, j) => n + H[4] - H[this.lvl[j]], 0))) { const lock = Math.max(...B.map(j => this.lock[j])); for (const j of B) { this.lvl[j] = 4; this.anc[j] = at(X, Y) + 1; this.lock[j] = lock; } }      // a locked tower that fell apart may stand again
      return;
    }
  }
  shrink(i) {
    const z = this.zone[i], H = HOLDS[z], L = this.lvl[i];
    if (this.anc[i] && L === 4) { this.split(i); return; }
    const all = this.anc[i] ? this.block(this.anc[i] - 1) : [i];
    for (const j of all) this.lvl[j]--;
    if (z === HAB) this.moved.out += all.length * (H[L] - H[L - 1]);
  }

  budget() {        // one month at today's size
    const inc = [0, 0, 0, 0];
    for (let i = 0; i < NN; i++) if (this.lvl[i]) {
      const z = this.zone[i];
      inc[z] += HOLDS[z][this.lvl[i]] * (.5 + this.value[i] / 100) * this.tax[z] / 100 * 4.4 * (z === IND && this.tech(i) ? CIVIC.pays : 1);
    }
    for (const s of this.structs) if (s && s.people) inc[HAB] += s.people * (.5 + this.value[at(s.x, s.y)] / 100) * this.tax[HAB] / 100 * 4.4;
    for (const s of this.structs) if (s && STRUCTS[s.type].jobs && this.open(s)) inc[COM] += STRUCTS[s.type].jobs * (.5 + this.value[at(s.x, s.y)] / 100) * this.tax[COM] / 100 * 4.4;
    const L = { hab: inc[HAB], com: inc[COM], ind: inc[IND], road: 0, port: 0, power: 0, heat: 0, security: 0, rescue: 0, school: 0, hospital: 0, dome: 0, cliff: 0, venues: 0, tickets: Math.round(this.visitors * TICKET), admin: 0, loan: 0 };
    let r = 0; for (let i = 0; i < NN; i++) if (this.road[i]) r += (this.terr[i] === LAKE ? 1.6 : .4) * this.road[i];
    L.road = r * this.fund.road / 100; if (PRICE.deck) { L.deck = 0; for (let i = 0; i < NN; i++) L.deck += this.deck[i] * PRICE.deckKeep; }
    for (const s of this.structs) if (s) {
      const S = STRUCTS[s.type];
      if (S.group === 'port') L.port += S.upkeep; else if (S.group === 'power') L.power += S.upkeep; else if (S.group === 'heat') L.heat += S.upkeep;
      else if (S.group === 'park') L.dome += S.upkeep; else if (S.fun) L.venues += S.upkeep; else if (S.teach) L.school += S.upkeep * this.fund.school / 100; else if (S.heal) L.hospital += S.upkeep * this.fund.hospital / 100; else if (S.group === 'cliff') L.cliff += S.upkeep; else if (S.covers) L[S.covers] += S.upkeep * this.fund[S.covers] / 100; else if (S.upkeep) L.other = (L.other || 0) + S.upkeep;
    }
    const own = this.pop - this.arco; L.admin = own * .07 * (1 + own / 20000);      // water and air for everyone but an arcology, which makes its own
    L.loan = this.loans.length * LOAN.monthly;
    for (const k in L) L[k] = Math.round(L[k]);
    L.income = L.hab + L.com + L.ind + L.tickets;
    L.spending = L.road + L.port + L.power + L.heat + L.security + L.rescue + L.school + L.hospital + L.dome + L.cliff + L.venues + (L.other || 0) + (L.deck || 0) + L.admin + L.loan;
    return L;
  }
  borrow() {
    if (this.loans.length >= LOAN.max) return false;
    this.loans.push(LOAN.months); this.funds += LOAN.amount; return true;
  }

  month() {
    this.improve(); this.refresh();
    const L = this.budget();
    this.funds += L.income - L.spending;
    this.loans = this.loans.map(n => n - 1).filter(n => n > 0);
    // new settlers land, some give up waiting, and some children are born here
    const pull = clamp(.45 + this.demand[HAB] * .55, 0, 1) * (.3 + this.approval / 143);
    const landed = this.portSettlers * pull + this.pop * (.002 + CIVIC.births * this.health);
    this.waiting = Math.min(this.waiting * .9 + landed, this.portSettlers * 5 + this.pop * .02);
    this.last = { arrivals: Math.round(this.moved.in), departures: Math.round(this.moved.out), income: L.income, spending: L.spending, lines: L };
    this.moved = { in: 0, out: 0 };
    if (this.fund.road < 75) for (let i = 0; i < NN; i++) if (this.road[i] && this.rand() < (75 - this.fund.road) / 75 * .004) { this.road[i]--; this.tell('worn', SAY.news.worn, 6, i); }
    this.breach();
    const was = this.boom, young = this.pop < 800;
    this.trend = clamp(this.trend * .93 + (this.rand() - .5) * .1, -.09, .09);
    this.boom = young ? 0 : clamp(this.boom * .985 + this.trend, -1, 1);
    if (was > -.45 && this.boom <= -.45) this.tell('slump', SAY.news.slump, 18);
    if (was < .45 && this.boom >= .45) this.tell('boom', SAY.news.boom, 18);
    this.history.push([this.pop, Math.round(this.funds), this.approval]); if (this.history.length > 600) this.history.shift();
    this.findRoads(); this.count(); this.sharePower(); this.shareHeat(); this.crowds(); this.serve();
    const open = this.rank > 0;
    let r = 0; RANKS.forEach(([n], k) => { if (this.pop >= n) r = k; });
    if (r > this.rank) { this.rank = r; this.say(`${this.name} is now a ${RANKS[r][1].toLowerCase()} of ${this.pop.toLocaleString('en-US')} people.`, 'good'); }
    if (!open && this.rank > 0) this.say(SAY.news.fun, 'good');
    if (this.pop >= CIVIC.from && !this.structs.some(s => s && (STRUCTS[s.type].teach || STRUCTS[s.type].heal))) this.tell('civic', SAY.news.civic, 1e9);
    // what the city has earned and not been told about, which for an older city can be several at once
    const earned = REWARDS.filter(t => this.reward(t) === 'ready' && this.told['reward-' + t] === undefined);
    if (earned.length) { for (const t of earned) this.told['reward-' + t] = this.tick / TICKS_PER_MONTH; this.earned = earned; this.say(`${this.name}, ${/^[AO]/.test(RANKS[this.rank][1]) ? 'an' : 'a'} ${RANKS[this.rank][1].toLowerCase()} of ${this.pop.toLocaleString('en-US')} people, has earned ${listed(earned.map(t => 'the ' + STRUCTS[t].name.toLowerCase()))}. Place ${earned.length > 1 ? 'them' : 'it'} free, under Rewards.`, 'good'); return; }
    const c = this.advice()[0]; if (c) this.tell(c.id, c.text, 10, c.i);
  }
  breach() {
    if (this.pop < 600 || this.rand() > this.built * .00012) return;
    const homes = []; for (let i = 0; i < NN; i++) if (this.lvl[i]) homes.push(i);
    const i = homes[this.rand() * homes.length | 0];
    if (this.rand() < this.rescue[i] * .92) { this.tell('saved', SAY.news.saved, 14, i); return; }
    if (this.anc[i]) this.split(i);
    if (this.zone[i] === HAB) this.moved.out += HOLDS[HAB][this.lvl[i]];
    this.lvl[i] = 0;
    this.say(SAY.news.lost, 'bad', i);
  }

  /* What is holding the city back, worst first. Drives the news line and the city report. */
  advice() {
    const out = [], add = (id, w, text, i) => out.push({ id, w, text, i });
    const first = f => { for (let i = 0; i < NN; i++) if (f(i)) return i; };
    let zoned = 0, noRoad = 0, noPower = 0;
    for (let i = 0; i < NN; i++) if (this.zone[i]) { zoned++; if (this.access[i] < 0) noRoad++; else if (!this.powered[i]) noPower++; }
    const plants = this.mwMade > 0;
    if (!this.hasPort()) return [{ id: 'port', w: 100, text: SAY.advice.port }];
    if (!zoned) add('zone', 90, SAY.advice.zone);
    if (POWER && !plants) add('plant', 89, SAY.advice.plant);
    const apart = JOINED && this.structs.find(s => s && this.apart(s));
    if (apart) add('apart', 88, SAY.advice.shut(STRUCTS[apart.type].name.toLowerCase(), true, reachOf(apart.type)), at(apart.x, apart.y));
    if (noRoad > zoned * .15) add('road', 80, SAY.advice.road, first(i => this.zone[i] && this.access[i] < 0));
    if (this.mwWanted > this.mwMade && plants) add('mw', 78, SAY.advice.mw);
    else if (plants && noPower > zoned * .1) add('wire', 76, SAY.advice.wire, first(i => this.zone[i] && this.access[i] >= 0 && !this.powered[i]));
    let tall = 0; for (let i = 0; i < NN; i++) if (this.lvl[i] === 3 && !this.heated[i] && this.lock[i] !== 3) tall++;
    if (!HEAT) { /* nothing to say about heat in a game without it */ }
    else if (!this.heatMade && this.structs.some(s => s && STRUCTS[s.type].heat)) add('heatoff', 66, SAY.advice.heatoff);
    else if (!this.heatMade && this.pop > 400 && tall + this.cold > 3) add('heat', 47, SAY.advice.heat);
    else if (this.heatUsed > this.heatMade && this.heatMade) add('heatlow', 54, SAY.advice.heatlow);
    else if (this.heatMade && tall + this.cold > this.built * .15) add('heatpipe', 45, SAY.advice.heatpipe, first(i => this.lvl[i] >= 3 && !this.heated[i] && this.lock[i] !== 3));
    if (this.funds < 0) add('debt', 85, SAY.advice.debt);
    else if (this.last.spending > this.last.income && this.pop > 200) add('loss', this.funds > 5000 ? 42 : 60, SAY.advice.loss);
    if (this.pop > 100) {
      const [, h, c, d] = this.demand;
      if (this.tax[HAB] > 10) add('tax', 50 + this.tax[HAB], SAY.advice.tax);
      if (this.unemployment > .12) add('jobs', 55, c > d ? SAY.advice.jobsC : SAY.advice.jobsI);
      if (h > .3 && this.waiting < 12 && this.demand[HAB] > .2) add('ships', 48, SAY.advice.ships);
      const bare = z => { let n = 0; for (let i = 0; i < NN; i++) if (this.zone[i] === z && !this.lvl[i]) n++; return n; };
      if (h > .4 && this.waiting >= 12 && bare(HAB) < 6) add('wantH', 46, SAY.advice.wantH);
      if (c > .4 && bare(COM) < 4) add('wantC', 44, SAY.advice.wantC);
      if (d > .4 && bare(IND) < 4) add('wantI', 43, SAY.advice.wantI);
      if (this.mean.dirt > 28) add('dirt', 30 + this.mean.dirt * .5, SAY.advice.dirt);
      if (this.mean.crime > 30) add('crime', 30 + this.mean.crime * .5, SAY.advice.crime);
      if (this.jamMean > 45) { let top = 0, most = 0; for (let i = 0; i < NN; i++) if (this.road[i] && this.riders[i] / this.road[i] > most) { most = this.riders[i] / this.road[i]; top = i; } add('jam', 20 + this.jamMean * .5, SAY.advice.jam, top); }
      if (this.mean.value < 30 && this.pop > 800) add('value', 35, SAY.advice.value(WORLDS[this.world].words.near));
      const shut = this.structs.find(s => s && (STRUCTS[s.type].fun || STRUCTS[s.type].teach || STRUCTS[s.type].heal) && (!s.on || s.road < 0) && !this.apart(s));
      if (shut) add('shut', 41, SAY.advice.shut(STRUCTS[shut.type].name.toLowerCase(), shut.on, reachOf(shut.type)), at(shut.x, shut.y));
      const lone = this.structs.find(s => s && (STRUCTS[s.type].homes || STRUCTS[s.type].jobs) && (!s.on || s.road < 0) && !this.apart(s));
      if (lone) add('arcology', 57, SAY.advice.empty(STRUCTS[lone.type].name.toLowerCase(), lone.on, reachOf(lone.type)), at(lone.x, lone.y));
      if (this.pop > 1200 && this.joy < .35) add('fun', 34, SAY.advice.fun);
      if (this.pop > CIVIC.from && this.taught < .5) add('school', 33, SAY.advice.school(Math.round(this.taught * 100)));
      if (this.pop > CIVIC.from && this.cared < .5) add('hospital', 32, SAY.advice.hospital(Math.round(this.cared * 100)));
    }
    return out.sort((a, b) => b.w - a.w);
  }
  say(text, tone = '', i) { this.log.push({ t: this.tick, text, tone, i }); if (this.log.length > 40) this.log.shift(); }
  tell(id, text, months, i) {
    const m = this.tick / TICKS_PER_MONTH; if (this.told[id] !== undefined && m - this.told[id] < months) return;
    this.told[id] = m; this.say(text, '', i);
  }
  date() { const m = Math.floor(this.tick / TICKS_PER_MONTH); return `${MONTHS[m % 12]} ${GAME.year + Math.floor(m / 12)}`; }

  /* ---- saving ---- */
  save() {
    const o = { v: SAVE_VERSION, world: this.world };
    for (const k of ['seed', 'rng', 'name', 'funds', 'tick', 'tax', 'fund', 'loans', 'learning', 'health', 'waiting', 'history', 'log', 'told', 'rank', 'last', 'moved', 'boom', 'trend']) o[k] = this[k];
    o.structs = this.structs.map(s => s && { type: s.type, x: s.x, y: s.y, ...(s.people && { people: s.people }), ...(s.look && { look: s.look }) });
    for (const k of ['terr', 'zone', 'lvl', 'road', 'wire', 'anc', 'st']) o[k] = pack(this[k]);
    o.pipe = pack(this.pipe); o.value = pack(this.value); o.lock = pack(this.lock); if (PRICE.deck) o.deck = pack(this.deck);   // crime depends on last month's land value
    return JSON.parse(JSON.stringify(o));
  }
  static load(o) {
    if (o && o.v < SAVE_VERSION && RULES.openOld) o = RULES.openOld(o, Sim);      // each game knows its own older saves
    if (!o || o.v !== SAVE_VERSION) throw new Error('Unknown save');
    const c = new City(o.seed, o.name, o.world);
    for (const k of ['terr', 'zone', 'lvl', 'road', 'wire', 'anc', 'st']) unpack(o[k], c[k]);
    for (const k of ['rng', 'funds', 'tick', 'tax', 'fund', 'loans', 'waiting', 'history', 'log', 'told', 'rank', 'last', 'moved', 'boom', 'trend', 'structs']) c[k] = JSON.parse(JSON.stringify(o[k]));
    c.fund = { ...FUND, ...c.fund }; c.learning = o.learning || 0; c.health = o.health || 0;      // an old save may have neither
    unpack(o.value, c.value); if (o.pipe) unpack(o.pipe, c.pipe);      // or no pipes
    if (o.lock) unpack(o.lock, c.lock);      // or no locks
    if (o.deck) unpack(o.deck, c.deck);      // or no decks
    c.relief(); c.refresh(); return c;
  }
}

const Sim = { GAME, RULES, POWER, HEAT, JOINED, City, N, NN, STRUCTS, WORLDS, PRICE, DOUBLE, TRACK, HEAT_REACH, LOAN, RANKS, REWARDS, ARCOLOGY_TAX, HOLDS, VALUE_NEEDED, HAB, COM, IND, PLAIN, LAKE, CRAG, RIDGE, MOUNTAINS, TUNNEL, reachOf, cut, at, inside, SIDES, pick, mix, edge, FUN_FROM, TICKET, CIVIC, DESIGNS, TICKS_PER_MONTH, clamp, pack, unpack };
return Sim;
}
(root.Engine ||= {}).sim = sim;
if (typeof module !== 'undefined') module.exports = sim;
})(typeof window !== 'undefined' ? window : globalThis);
