/* Spacecity 4092: the city simulation. No drawing and no page code in here,
   so it runs the same in a browser, in tests, and later on a server. */
(function (root) {
'use strict';
const N = 136, NN = N * N;      // at most 181: some grids below hold tile numbers in 16 bits
const FIRST = 64, SECOND = 96, edge = M => (N - M) / 2;       // maps were 64 wide at first, then 96; those cities now sit in the middle of a bigger one, this far from its edge
const PLAIN = 0, LAKE = 1, CRAG = 2, RIDGE = 3;      // RIDGE is mountain: only buildings made for a slope can stand on it
const HAB = 1, COM = 2, IND = 3;
const TICKS_PER_MONTH = 4, SAVE_VERSION = 4;      // 1 is a 64 wide map, 2 a 96 wide one on Titan, 3 a 96 wide one on another world, 4 this size on any world. An older copy of the game refuses a newer save

/* People living in, or jobs provided by, one tile at each building level.
   Levels 4 and 5 are 2x2 buildings; the figure is still per tile. */
const HOLDS = [null, [0, 6, 14, 28, 60, 110], [0, 4, 10, 20, 45, 90], [0, 5, 10, 18, 30, 45]];
const DRAWS = [null, [0, .1, .2, .35, .7, 1.2], [0, .1, .25, .45, .9, 1.6], [0, .3, .5, .8, 1.3, 1.9]];
const VALUE_NEEDED = [null, [0, 0, 18, 28, 42, 58], [0, 0, 22, 34, 46, 62], [0, 0, 0, 8, 14, 24]];

/* size is tiles per side; upkeep is credits a month; mw is power supplied, uses is power drawn */
const STRUCTS = {
  frontier:  { name: 'Frontier pad', group: 'port', size: 3, cost: 3000, upkeep: 25, settlers: 45, freight: 60, dirt: 6, uses: 0 },
  cargo:     { name: 'Cargo port', group: 'port', size: 4, cost: 6000, upkeep: 70, settlers: 60, freight: 900, dirt: 26, uses: 2 },
  passenger: { name: 'Passenger terminal', group: 'port', size: 4, cost: 9000, upkeep: 150, settlers: 160, freight: 80, dirt: 4, uses: 3 },
  turbine:   { name: 'Wind turbine', group: 'power', size: 1, cost: 500, upkeep: 4, mw: 5, dirt: 0 },
  solar:     { name: 'Solar farm', group: 'power', size: 2, cost: 1200, upkeep: 8, mw: 16, dirt: 0 },      // each world sets its own mw, see WORLDS
  methane:   { name: 'Methane plant', group: 'power', size: 3, cost: 3000, upkeep: 60, mw: 70, dirt: 44 },
  fission:   { name: 'Fission plant', group: 'power', size: 3, cost: 3000, upkeep: 60, mw: 70, dirt: 44 },
  orbital:   { name: 'Orbital solar', group: 'power', size: 3, cost: 8000, upkeep: 140, mw: 200, dirt: 0 },
  fusion:    { name: 'Fusion reactor', group: 'power', size: 4, cost: 15000, upkeep: 260, mw: 420, dirt: 0 },
  heat:      { name: 'Heat plant', group: 'heat', size: 2, cost: 1500, upkeep: 45, uses: 4, heat: 600, dirt: 5 },
  security:  { name: 'Security post', group: 'civic', size: 2, cost: 600, upkeep: 45, uses: .6, reach: 13 },
  rescue:    { name: 'Rescue station', group: 'civic', size: 2, cost: 600, upkeep: 45, uses: .6, reach: 13 },
  /* schools and hospitals: teach and heal are how many residents each one serves, from anywhere in the city. looks are the
     designs to choose from, which differ only in how they are drawn; a building keeps its number in look, and none means the first */
  school:    { name: 'Primary school', group: 'learn', size: 2, cost: 800, upkeep: 30, uses: .6, teach: 1000, looks: ['Clock tower', 'Round house', 'Building blocks'] },
  academy:   { name: 'Academy', group: 'learn', size: 3, cost: 2600, upkeep: 75, uses: 1.2, teach: 3000, looks: ['Observatory', 'Glass hall', 'Cloister'] },
  university:{ name: 'University', group: 'learn', size: 4, cost: 8000, upkeep: 190, uses: 2.5, teach: 9000, looks: ['Domed library', 'Science campus', 'Old college'] },
  clinic:    { name: 'Clinic', group: 'care', size: 1, cost: 350, upkeep: 12, uses: .3, heal: 400, looks: ['Corner surgery', 'Dome clinic', 'Round tower'] },
  hospital:  { name: 'Hospital', group: 'care', size: 3, cost: 3000, upkeep: 80, uses: 1.5, heal: 3200, looks: ['Two wards', 'Three towers', 'Garden terraces'] },
  medcenter: { name: 'Medical center', group: 'care', size: 4, cost: 8500, upkeep: 200, uses: 3, heal: 9500, looks: ['Curved tower', 'Star tower', 'Twin towers'] },
  /* parks: green is how much each tile lifts the land around it */
  dome:       { name: 'Garden dome', group: 'park', size: 1, cost: 120, upkeep: 2, uses: .1, green: 1 },
  garden:     { name: 'Pocket garden', group: 'park', size: 1, cost: 70, upkeep: 1, green: .7 },
  playground: { name: 'Playground', group: 'park', size: 1, cost: 90, upkeep: 1, green: .75 },
  fountain:   { name: 'Fountain square', group: 'park', size: 1, cost: 110, upkeep: 2, green: .85 },
  pond:       { name: 'Pond park', group: 'park', size: 2, cost: 380, upkeep: 5, green: 1 },
  sculpture:  { name: 'Sculpture garden', group: 'park', size: 2, cost: 420, upkeep: 5, green: 1 },
  courts:     { name: 'Sports courts', group: 'park', size: 2, cost: 400, upkeep: 6, green: .9 },
  grand:      { name: 'Grand park', group: 'park', size: 3, cost: 900, upkeep: 12, green: 1.1 },
  botanic:    { name: 'Botanical garden', group: 'park', size: 3, cost: 1300, upkeep: 18, green: 1.3 },
  lakepark:   { name: 'Lake park', group: 'park', size: 3, cost: 1000, upkeep: 12, green: 1.15 },
  /* entertainment: fun is how many residents one venue keeps happy */
  arcade:     { name: 'Arcade', group: 'fun', size: 1, cost: 400, upkeep: 12, uses: .4, fun: 250 },
  gym:        { name: 'Gym', group: 'fun', size: 1, cost: 450, upkeep: 13, uses: .3, fun: 280 },
  club:       { name: 'Music club', group: 'fun', size: 1, cost: 450, upkeep: 13, uses: .3, fun: 270 },
  concert:    { name: 'Concert hall', group: 'fun', size: 2, cost: 1600, upkeep: 44, uses: 1, fun: 950 },
  festival:   { name: 'Festival stage', group: 'fun', size: 3, cost: 4000, upkeep: 100, uses: 2, fun: 2200 },
  cinema:     { name: 'Movie theater', group: 'fun', size: 2, cost: 1200, upkeep: 36, uses: .8, fun: 800 },
  minigolf:   { name: 'Mini-golf park', group: 'fun', size: 2, cost: 750, upkeep: 18, uses: .3, fun: 450, green: .5 },
  zoo:        { name: 'Zoo', group: 'fun', size: 4, cost: 6000, upkeep: 150, uses: 1.5, fun: 3200, green: .6 },
  artmuseum:  { name: 'Art museum', group: 'fun', size: 2, cost: 1500, upkeep: 32, uses: .6, fun: 650, green: .4 },
  fossils:    { name: 'Fossil museum', group: 'fun', size: 2, cost: 1600, upkeep: 34, uses: .6, fun: 700, green: .4 },
  spacemuseum:{ name: 'Space museum', group: 'fun', size: 3, cost: 3400, upkeep: 78, uses: 1.2, fun: 1600, green: .4 },
  football:   { name: 'Football stadium', group: 'fun', size: 4, cost: 8500, upkeep: 200, uses: 3, fun: 4400 },
  baseball:   { name: 'Baseball park', group: 'fun', size: 4, cost: 7200, upkeep: 170, uses: 2.5, fun: 3700 },
  soccer:     { name: 'Soccer stadium', group: 'fun', size: 4, cost: 7600, upkeep: 180, uses: 2.5, fun: 3900 },
  basketball: { name: 'Basketball arena', group: 'fun', size: 3, cost: 5000, upkeep: 120, uses: 2, fun: 2700 },
  kickball:   { name: 'Kickball field', group: 'fun', size: 3, cost: 2600, upkeep: 60, uses: .8, fun: 1300, green: .3 },
  /* rewards: one of each, free, once the city reaches that rank in RANKS. pride is what it adds to approval, and homes how many people live inside */
  mansion:    { name: "Governor's mansion", group: 'reward', rank: 2, size: 2, cost: 0, upkeep: 0, uses: 1, green: 1.3, pride: 3 },
  statue:     { name: 'Settler statue', group: 'reward', rank: 3, size: 2, cost: 0, upkeep: 0, green: 1.9, pride: 4 },
  elevator:   { name: 'Space elevator', group: 'port', rank: 4, size: 3, cost: 0, upkeep: 0, settlers: 400, freight: 1500, dirt: 0, uses: 8 },
  /* mountains: these stand only on a RIDGE. cliff is the shape the rock is cut to under one, as [how far from the back corner to
     the front one, height in pixels above the front corner]; see City.relief(). jobs are places in commerce */
  terraces:   { name: 'Cliff terraces', group: 'cliff', size: 2, cost: 2200, upkeep: 20, uses: 1.2, homes: 320, cliff: [[0, 86], [.5, 40], [.72, 5], [1, 0]] },
  cliffhotel: { name: 'Cliffside hotel', group: 'cliff', size: 3, cost: 6500, upkeep: 110, uses: 2.2, fun: 2600, cliff: [[0, 84], [.8, 14], [1, 0]] },
  pods:       { name: 'Hanging habitats', group: 'cliff', size: 2, cost: 1400, upkeep: 12, uses: .8, homes: 180, cliff: [[0, 78], [.7, 18], [1, 0]] },
  summit:     { name: 'Summit observatory', group: 'cliff', size: 2, cost: 2400, upkeep: 32, uses: 1, fun: 500, green: 1.6, cliff: [[0, 10], [.6, 10], [1, 0]] },
  gateway:    { name: 'Mountain gateway', group: 'cliff', size: 3, cost: 9000, upkeep: 90, uses: 4, homes: 1400, cliff: [[0, 96], [.42, 84], [.6, 4], [1, 0]] },
  spire:      { name: 'Canyon spire', group: 'cliff', size: 2, cost: 4200, upkeep: 50, uses: 2, jobs: 420, cliff: [[0, 46], [.6, 22], [1, 0]] },
  arcology:   { name: 'Giant arcology', group: 'reward', rank: 5, size: 4, cost: 0, upkeep: 0, uses: 24, homes: 8000 },
};
/* The worlds a city can stand on. The rules are the same everywhere except for what is listed here: which plants cannot
   be built, how much a solar farm gives, and what the ground is called. The tile kinds stay PLAIN, LAKE and CRAG on every
   world: LAKE is land too low or too weak to build on, which people like to live beside. */
const WORLDS = {
  titan:  { name: 'Titan', on: 'Titan', without: ['solar', 'fission'], words: { plain: 'Open ice', lake: 'Methane lake', crag: 'Ice crag', block: 'Cannot build on methane', near: 'lakeside land', site: 'Level ice near a lake' } },
  moon:   { name: 'The Moon', on: 'the Moon', without: ['turbine', 'methane'], solar: 16, words: { plain: 'Open ground', lake: 'Deep crater', crag: 'Rocky hill', block: 'Too deep to build in', near: 'land beside a crater', site: 'Level ground near a crater' } },
  europa: { name: 'Europa', on: 'Europa', without: ['turbine', 'methane'], solar: 10, words: { plain: 'Open ice', lake: 'Thin ice', crag: 'Ice ridge', block: 'The ice is too thin to build on', near: 'land beside thin ice', site: 'Level ice near the blue thin ice' } },
};
const FUN_FROM = 500, TICKET = .066;      // residents needed before entertainment opens, and what each happy one spends a month
/* Education and health run from 0 to 1 and follow the share of residents served, a little each month. A city with neither
   simply misses the benefits, so nothing gets worse for a city that has not built them. */
const CIVIC = { learn: .04, heal: .06, high: .85, clean: .25, pays: 1.4, calm: 12, births: .002, from: 800 };      // monthly steps; the share of industry a fully educated city turns high-tech, what is left of its pollution and what it pays; crime taken away; extra births; residents before the city asks
const FUND = { road: 100, security: 100, rescue: 100, school: 100, hospital: 100 };
const TRACK = 9;         // riders on one level of a well-kept monorail for each point of crowding, 0 to 100
const HEAT_REACH = 4;      // how many tiles a heat pipe warms on each side, corners included
const DOUBLE = 2;       // a double-decker costs this many times as much as the monorail under it, on top of what that cost
const PRICE = { road: 10, bridge: 60, wire: 5, wireLake: 25, pipe: 4, pipeLake: 20, zone: 10, crag: 25, clear: 3 };
const LOAN = { amount: 10000, monthly: 500, months: 24, max: 3 };
const RANKS = [[0, 'Outpost'], [500, 'Settlement'], [2000, 'Town'], [8000, 'City'], [25000, 'Capital'], [60000, 'Metropolis']];
const REWARDS = Object.keys(STRUCTS).filter(t => STRUCTS[t].rank);
const ARCOLOGY_TAX = 12;      // people move out of an arcology when the habitat tax is above this
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const listed = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const at = (x, y) => y * N + x;
const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
const TUNNEL = 10;      // a building on a mountain is joined through the rock to power and monorail this many tiles away
const MOUNTAINS = { share: .125, tall: 150, fit: 40 };      // the part of the dry land that is mountain, and the height in pixels the highest peaks come near
const reachOf = t => STRUCTS[t].cliff ? TUNNEL : 3;      // how far away the monorail may be
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/* Which design stands on a plot. The view draws design pick(i) % DESIGNS; most designs carry a rooftop greenhouse.
   BARE lists the ones that do not, by zone and level. test/look.js checks both tables against the pictures. */
const pick = i => {      // tiles of the smaller maps keep the designs they had
  let from = 0;
  for (const M of [FIRST, SECOND]) { const x = i % N - edge(M), y = (i / N | 0) - edge(M); if (x >= 0 && y >= 0 && x < M && y < M) return mix(from + y * M + x); from += M * M; }
  return mix(from + i);
};
const mix = i => { let h = Math.imul(i + 1, 0x9E3779B1); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); return (h ^ h >>> 16) >>> 0; };
const DESIGNS = [0, [0, 18, 18, 18, 15, 15], [0, 18, 18, 18, 16, 16], [0, 18, 18, 18, 16, 16]];
const BARE = [0,
  [0, [0, 1, 2, 4, 7, 8, 13, 15, 17], [7, 8, 13, 15, 17], [4, 7, 8, 13, 15, 17], [9], [2, 9]],
  [0, [2, 4, 8, 12, 15], [8, 12, 15], [2, 8, 12, 15, 16], [1, 2, 6, 8, 13], [2, 3, 6, 8, 13]],
  [0, [6, 7, 8, 9, 10, 13, 14, 15], [2, 6, 7, 8, 9, 10, 13, 14], [6, 7, 8, 9, 10, 13, 14, 15], [4, 10], [4, 10]]];
const GREENHOUSE = .8;                    // pollution each tile of rooftop greenhouse takes out of the air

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
  constructor(seed = 1, name = 'New Meridian', world = 'titan') {
    if (!Object.hasOwn(WORLDS, world)) throw new Error('Unknown world');
    this.world = world;
    this.seed = this.rng = seed >>> 0; this.name = name;
    this.funds = 20000; this.tick = 0;
    this.tax = [0, 7, 7, 7];
    this.fund = { ...FUND };
    this.learning = this.health = 0;     // how educated and how healthy the residents are, from 0 to 1
    this.loans = [];
    this.terr = new Uint8Array(NN); this.zone = new Uint8Array(NN); this.lvl = new Uint8Array(NN);
    this.road = new Uint8Array(NN);      // levels of monorail: 0, 1, or 2 for a double-decker
    this.wire = new Uint8Array(NN);
    this.pipe = new Uint8Array(NN);      // heat pipes, underground, so they can pass below anything
    this.anc = new Int16Array(NN);       // 1 + index of the top corner of a merged 2x2 building
    this.st = new Int16Array(NN);        // 1 + index into structs
    this.lock = new Uint8Array(NN);      // the largest level a locked plot may reach, or 0 when it is not locked
    this.structs = [];
    this.waiting = 0;                    // settlers landed or in orbit with no home yet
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
  mwOf(type) { return type === 'solar' ? WORLDS[this.world].solar || 0 : STRUCTS[type].mw || 0; }

  /* rivers: whether to add the long channels that cross the map */
  makeTerrain(rivers = true) {
    if (this.world === 'moon') return this.makeMoon(rivers);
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
    const icy = this.world === 'europa';
    if (icy) for (let i = 0; i < NN; i++) k[i] = 1 - Math.abs(k[i] - .5);      // long narrow ridges in place of round hills
    const lake = cut(h, icy ? .11 : .17), crag = cut(k, icy ? .94 : .93);
    for (let i = 0; i < NN; i++) this.terr[i] = h[i] < lake ? LAKE : k[i] > crag ? CRAG : PLAIN;
    if (!rivers) return;
    if (icy) { this.channel(); this.channel(true); return; }      // two cracks cross the ice
    this.flow = new Set();      // one methane river across the map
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
     MOUNTAINS.share of the dry land is mountain, so the share never varies. Uses its own dice, so the rest of the land is as it was. */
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
    for (const [, i] of best.sort((p, q) => q[0] - p[0])) { if (n >= land * MOUNTAINS.share) break; if (this.terr[i] === LAKE) land++; this.terr[i] = RIDGE; n++; }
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
  makeMoon(rivers) {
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
    if (rivers) this.channel();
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
    if (!this.hasPort() && (!S || S.group !== 'port')) return no('Build a spaceport first');
    if (S && S.group === 'fun' && !this.funOpen()) return no(`Opens at ${FUN_FROM} residents`);
    if (S && S.rank && this.reward(tool) !== 'ready') return no(this.reward(tool) === 'built' ? 'The city already has one' : `Earned at ${RANKS[S.rank][0].toLocaleString('en-US')} residents`);
    if (S) {
      p.x = x0; p.y = y0; p.size = S.size; p.cost = S.cost;
      for (let y = y0; y < y0 + S.size; y++) for (let x = x0; x < x0 + S.size; x++) {
        if (!inside(x, y)) { no('Off the edge of the map'); continue; }
        const i = at(x, y); p.tiles.push(i);
        if (S.cliff && this.terr[i] !== RIDGE) no('Only on a mountainside');
        else if (this.terr[i] === LAKE) no(WORLDS[this.world].words.block);
        else if (this.terr[i] === RIDGE && !S.cliff) no('Too steep to build on');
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
          if (this.terr[i] === RIDGE) { no('Too steep for the monorail'); continue; }
          if (this.st[i] || this.lvl[i]) { no('Something is in the way'); continue; }
          p.cost += this.terr[i] === LAKE ? PRICE.bridge : PRICE.road + (this.terr[i] === CRAG ? PRICE.crag : 0);
        } else if (tool === 'double') {      // a second level over monorail that is already there
          if (this.road[i] !== 1) continue;
          p.cost += DOUBLE * (this.terr[i] === LAKE ? PRICE.bridge : PRICE.road);
        } else if (tool === 'pipe') {
          if (this.pipe[i]) continue;
          p.cost += this.terr[i] === LAKE ? PRICE.pipeLake : PRICE.pipe;
        } else {
          if (this.terr[i] === RIDGE) { no('Too steep for power lines'); continue; }
          if (this.wire[i] || this.zone[i] || this.st[i]) continue;   // these already carry power
          p.cost += this.terr[i] === LAKE ? PRICE.wireLake : PRICE.wire;
        }
        p.tiles.push(i);
      }
      if (tool === 'double' && !p.tiles.length) no(path.some(i => this.road[i]) ? 'Already double-decker' : 'Drag along a monorail to upgrade it');
    } else {
      const z = { hab: HAB, com: COM, ind: IND }[tool];
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
        const i = at(x, y);
        if (z) {
          if (this.terr[i] === LAKE || this.terr[i] === RIDGE || !this.empty(i) || this.zone[i] === z) continue;
          p.cost += PRICE.zone + (this.terr[i] === CRAG ? PRICE.crag : 0); p.tiles.push(i);
        } else if (tool === 'unpipe') {
          if (this.pipe[i]) { p.cost += PRICE.clear; p.tiles.push(i); }
        } else if (tool === 'clear') {
          if (this.road[i] || this.wire[i] || this.st[i] || this.zone[i] || this.terr[i] === CRAG) { p.cost += PRICE.clear; p.tiles.push(i); }
        }
      }
      if (!p.tiles.length) no(z ? 'Nothing to zone here' : tool === 'unpipe' ? 'No pipes here' : 'Nothing to clear here');
    }
    if (p.ok && tool === 'clear' && this.lastPortIn(p.tiles)) no('This is your only spaceport');
    if (p.ok && p.cost > Math.max(0, this.funds)) no('Not enough credits');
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
      if (this.terr[i] === CRAG) this.terr[i] = PLAIN;
      if (p.tool === 'road') { this.road[i] = 1; this.zone[i] = this.lock[i] = 0; }
      else if (p.tool === 'wire') this.wire[i] = 1;
      else { this.zone[i] = { hab: HAB, com: COM, ind: IND }[p.tool]; this.wire[i] = this.lock[i] = 0; }
    }
    this.refresh();
    return true;
  }
  wipe(i) {
    if (this.st[i]) {
      const k = this.st[i]; this.moved.out += this.structs[k - 1].people || 0; const steep = STRUCTS[this.structs[k - 1].type].cliff; this.structs[k - 1] = null;
      for (let j = 0; j < NN; j++) if (this.st[j] === k) this.st[j] = 0;
      if (steep) this.relief();
    }
    if (this.anc[i]) this.split(i);
    if (this.zone[i] === HAB) this.moved.out += HOLDS[HAB][this.lvl[i]];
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
    const on = this.powered = new Uint8Array(NN), seen = new Uint8Array(NN);
    const carries = i => this.wire[i] || this.zone[i] || this.st[i];
    this.mwMade = 0; this.mwWanted = 0; this.dark = 0;
    for (let i = 0; i < NN; i++) this.mwWanted += this.uses(i);
    const plants = new Map(), under = new Map();      // under: the mountain buildings that shafts in the rock join to each tile near them
    this.structs.forEach((s, k) => { if (s && STRUCTS[s.type].cliff) this.around(s, i => { if (this.st[i] !== k + 1) under.has(i) ? under.get(i).push(at(s.x, s.y)) : under.set(i, [at(s.x, s.y)]); }); });
    this.structs.forEach((s, k) => { const mw = s && this.mwOf(s.type); if (mw) { plants.set(k + 1, mw); this.mwMade += mw; } });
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
      for (const i of grid) { const u = this.uses(i); if (u <= mw) { mw -= u; on[i] = 1; } }
    }
    // a building runs only if all of it has power
    for (let i = 0; i < NN; i++) if (this.anc[i] === i + 1) { const b = this.block(i); if (b.some(j => !on[j])) b.forEach(j => on[j] = 0); }
    this.structs.forEach((s) => {
      if (!s) return; const S = STRUCTS[s.type]; let ok = true;
      for (let y = 0; y < S.size; y++) for (let x = 0; x < S.size; x++) ok = ok && on[at(s.x + x, s.y + y)];
      s.on = S.mw || !S.uses ? true : ok;
    });
    for (let i = 0; i < NN; i++) if (this.lvl[i] && !on[i]) this.dark++;
  }

  /* Heat plants warm the pipes joined to them, and a warm pipe heats every plot within HEAT_REACH tiles, one more
     than the monorail reaches. When heat runs short, the plots furthest along the pipes stay cold. Cold buildings work but never become towers. */
  shareHeat() {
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

  /* An arcology and the homes on the mountains take in waiting settlers while they have power and a monorail. Without those, or under a heavy tax, people leave. */
  settleIn() {
    for (const s of this.structs) if (s && STRUCTS[s.type].homes) {
      const have = s.people || 0, shut = !s.on || !(s.road >= 0);
      if (shut || this.tax[HAB] > ARCOLOGY_TAX) { const n = Math.min(have, Math.ceil(have * (shut ? .04 : .01))); s.people = have - n; this.moved.out += n; continue; }
      const n = Math.min(STRUCTS[s.type].homes - have, 160, Math.floor(this.waiting * .3)); s.people = have + n; this.waiting -= n; this.moved.in += n;
    }
  }

  /* Venues need power and a monorail within three tiles. More of the same kind draws smaller crowds, so variety pays. */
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

  /* Schools and hospitals need power and a monorail within three tiles, like venues, and serve the whole city. */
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
  reach(s) {      // the monorail a building can use, or -1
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

  cover(type) {
    const out = new Float32Array(NN), S = STRUCTS[type], f = this.fund[type] / 100;
    for (const s of this.structs) if (s && s.type === type && s.on)
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const d = Math.hypot(x - s.x - .5, y - s.y - .5);
        if (d < S.reach) out[at(x, y)] = Math.min(1, out[at(x, y)] + f * Math.min(1, 1.6 * (1 - d / S.reach)));
      }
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
      settlers += S.settlers * f; freight += S.freight * f; if (s.type === 'passenger') tour += 120 * f;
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
      if (B.some(j => this.zone[j] !== z || this.anc[j] || this.lvl[j] < 2 || !this.heated[j] || (this.lock[j] && this.lock[j] < 4))) continue;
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
    L.road = r * this.fund.road / 100;
    for (const s of this.structs) if (s) {
      const S = STRUCTS[s.type];
      if (S.group === 'port') L.port += S.upkeep; else if (S.group === 'power') L.power += S.upkeep; else if (S.group === 'heat') L.heat += S.upkeep;
      else if (S.group === 'park') L.dome += S.upkeep; else if (S.fun) L.venues += S.upkeep; else if (S.teach) L.school += S.upkeep * this.fund.school / 100; else if (S.heal) L.hospital += S.upkeep * this.fund.hospital / 100; else if (S.group === 'cliff') L.cliff += S.upkeep; else if (S.group !== 'reward') L[s.type] += S.upkeep * this.fund[s.type] / 100;
    }
    const own = this.pop - this.arco; L.admin = own * .07 * (1 + own / 20000);      // water and air for everyone but an arcology, which makes its own
    L.loan = this.loans.length * LOAN.monthly;
    for (const k in L) L[k] = Math.round(L[k]);
    L.income = L.hab + L.com + L.ind + L.tickets;
    L.spending = L.road + L.port + L.power + L.heat + L.security + L.rescue + L.school + L.hospital + L.dome + L.cliff + L.venues + L.admin + L.loan;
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
    if (this.fund.road < 75) for (let i = 0; i < NN; i++) if (this.road[i] && this.rand() < (75 - this.fund.road) / 75 * .004) { this.road[i]--; this.tell('worn', 'Neglected monorail track is breaking apart. Raise monorail funding.', 6, i); }
    this.breach();
    const was = this.boom, young = this.pop < 800;
    this.trend = clamp(this.trend * .93 + (this.rand() - .5) * .1, -.09, .09);
    this.boom = young ? 0 : clamp(this.boom * .985 + this.trend, -1, 1);
    if (was > -.45 && this.boom <= -.45) this.tell('slump', 'A slump on other worlds: fewer ships are coming, and some residents may leave.', 18);
    if (was < .45 && this.boom >= .45) this.tell('boom', 'Trade between worlds is booming. Good times to expand.', 18);
    this.history.push([this.pop, Math.round(this.funds), this.approval]); if (this.history.length > 600) this.history.shift();
    this.findRoads(); this.count(); this.sharePower(); this.shareHeat(); this.crowds(); this.serve();
    const open = this.rank > 0;
    let r = 0; RANKS.forEach(([n], k) => { if (this.pop >= n) r = k; });
    if (r > this.rank) { this.rank = r; this.say(`${this.name} is now a ${RANKS[r][1].toLowerCase()} of ${this.pop.toLocaleString('en-US')} people.`, 'good'); }
    if (!open && this.rank > 0) this.say('Residents want something to do. Arcades, stadiums, a zoo and more are now under Entertainment.', 'good');
    if (this.pop >= CIVIC.from && !this.structs.some(s => s && (STRUCTS[s.type].teach || STRUCTS[s.type].heal))) this.tell('civic', 'Families are asking for schools and hospitals. They bring cleaner, high-tech industry and healthier residents.', 1e9);
    // what the city has earned and not been told about, which for an older city can be several at once
    const earned = REWARDS.filter(t => this.reward(t) === 'ready' && this.told['reward-' + t] === undefined);
    if (earned.length) { for (const t of earned) this.told['reward-' + t] = this.tick / TICKS_PER_MONTH; this.earned = earned; this.say(`${this.name}, ${/^[AO]/.test(RANKS[this.rank][1]) ? 'an' : 'a'} ${RANKS[this.rank][1].toLowerCase()} of ${this.pop.toLocaleString('en-US')} people, has earned ${listed(earned.map(t => 'the ' + STRUCTS[t].name.toLowerCase()))}. Place ${earned.length > 1 ? 'them' : 'it'} free, under Rewards.`, 'good'); return; }
    const c = this.advice()[0]; if (c) this.tell(c.id, c.text, 10, c.i);
  }
  breach() {
    if (this.pop < 600 || this.rand() > this.built * .00012) return;
    const homes = []; for (let i = 0; i < NN; i++) if (this.lvl[i]) homes.push(i);
    const i = homes[this.rand() * homes.length | 0];
    if (this.rand() < this.rescue[i] * .92) { this.tell('saved', 'A rescue crew sealed a hull breach in time.', 14, i); return; }
    if (this.anc[i]) this.split(i);
    if (this.zone[i] === HAB) this.moved.out += HOLDS[HAB][this.lvl[i]];
    this.lvl[i] = 0;
    this.say('Hull breach! A building was lost. Rescue stations prevent this.', 'bad', i);
  }

  /* What is holding the city back, worst first. Drives the news line and the city report. */
  advice() {
    const out = [], add = (id, w, text, i) => out.push({ id, w, text, i });
    const first = f => { for (let i = 0; i < NN; i++) if (f(i)) return i; };
    let zoned = 0, noRoad = 0, noPower = 0;
    for (let i = 0; i < NN; i++) if (this.zone[i]) { zoned++; if (this.access[i] < 0) noRoad++; else if (!this.powered[i]) noPower++; }
    const plants = this.mwMade > 0;
    if (!this.hasPort()) return [{ id: 'port', w: 100, text: 'Choose a site for your first spaceport.' }];
    if (!zoned) add('zone', 90, 'Zone habitat, commerce and industry near the spaceport, and join them to it by monorail.');
    if (!plants) add('plant', 89, 'The city needs a power plant. Join it to your zones with power lines.');
    if (noRoad > zoned * .15) add('road', 80, 'Some zones have no monorail to the spaceport. Settlers cannot reach them.', first(i => this.zone[i] && this.access[i] < 0));
    if (this.mwWanted > this.mwMade && plants) add('mw', 78, 'Power is running short and districts are going dark. Build another plant.');
    else if (plants && noPower > zoned * .1) add('wire', 76, 'Some zones are cut off from the power grid. Run power lines to them.', first(i => this.zone[i] && this.access[i] >= 0 && !this.powered[i]));
    let tall = 0; for (let i = 0; i < NN; i++) if (this.lvl[i] === 3 && !this.heated[i] && this.lock[i] !== 3) tall++;
    if (!this.heatMade && this.structs.some(s => s && s.type === 'heat')) add('heatoff', 66, 'The heat plant has no power, so the pipes are cold.');
    else if (!this.heatMade && this.pop > 400 && tall + this.cold > 3) add('heat', 47, `It is too cold here for towers. Build a heat plant and run a pipe from it. One pipe warms every plot within ${HEAT_REACH} tiles.`);
    else if (this.heatUsed > this.heatMade && this.heatMade) add('heatlow', 54, 'Heat is running short, so some buildings are cold. Build another heat plant on the same pipes.');
    else if (this.heatMade && tall + this.cold > this.built * .15) add('heatpipe', 45, `Some buildings are too cold to become towers. Run a heat pipe within ${HEAT_REACH} tiles of them.`, first(i => this.lvl[i] >= 3 && !this.heated[i] && this.lock[i] !== 3));
    if (this.funds < 0) add('debt', 85, 'The city is in debt. Raise taxes, cut funding, or take a loan.');
    else if (this.last.spending > this.last.income && this.pop > 200) add('loss', this.funds > 5000 ? 42 : 60, 'The city spends more than it earns each month.');
    if (this.pop > 100) {
      const [, h, c, d] = this.demand;
      if (this.tax[HAB] > 10) add('tax', 50 + this.tax[HAB], 'Settlers say the habitat tax is too high.');
      if (this.unemployment > .12) add('jobs', 55, c > d ? 'People need work. Zone more commerce.' : 'People need work. Zone more industry.');
      if (h > .3 && this.waiting < 12 && this.demand[HAB] > .2) add('ships', 48, 'More people want to come than the spaceport can land. A bigger or second port would help.');
      const bare = z => { let n = 0; for (let i = 0; i < NN; i++) if (this.zone[i] === z && !this.lvl[i]) n++; return n; };
      if (h > .4 && this.waiting >= 12 && bare(HAB) < 6) add('wantH', 46, 'Settlers are waiting for homes. Zone more habitat.');
      if (c > .4 && bare(COM) < 4) add('wantC', 44, 'Residents want more shops and offices. Zone more commerce.');
      if (d > .4 && bare(IND) < 4) add('wantI', 43, 'Industry wants room to grow. Zone more industry.');
      if (this.mean.dirt > 28) add('dirt', 30 + this.mean.dirt * .5, 'Homes are choking on pollution. Keep industry away from habitat.');
      if (this.mean.crime > 30) add('crime', 30 + this.mean.crime * .5, 'Crime is rising. Build a security post.');
      if (this.jamMean > 45) { let top = 0, most = 0; for (let i = 0; i < NN; i++) if (this.road[i] && this.riders[i] / this.road[i] > most) { most = this.riders[i] / this.road[i]; top = i; } add('jam', 20 + this.jamMean * .5, 'The monorail is packed. Upgrade the busiest stretches to double-decker, or bring jobs closer to homes.', top); }
      if (this.mean.value < 30 && this.pop > 800) add('value', 35, 'Land value is low, so buildings stay small. Parks and ' + WORLDS[this.world].words.near + ' raise it.');
      const shut = this.structs.find(s => s && (STRUCTS[s.type].fun || STRUCTS[s.type].teach || STRUCTS[s.type].heal) && (!s.on || s.road < 0));
      if (shut) add('shut', 41, `The ${STRUCTS[shut.type].name.toLowerCase()} is closed. It needs ${shut.on ? 'a monorail to the spaceport within ' + reachOf(shut.type) + ' tiles' : 'power'}.`, at(shut.x, shut.y));
      const lone = this.structs.find(s => s && (STRUCTS[s.type].homes || STRUCTS[s.type].jobs) && (!s.on || s.road < 0));
      if (lone) add('arcology', 57, `The ${STRUCTS[lone.type].name.toLowerCase()} is empty. It needs ${lone.on ? 'a monorail to the spaceport within ' + reachOf(lone.type) + ' tiles' : 'power'}.`, at(lone.x, lone.y));
      if (this.pop > 1200 && this.joy < .35) add('fun', 34, 'Residents are bored. Build them more places to go under Entertainment.');
      if (this.pop > CIVIC.from && this.taught < .5) add('school', 33, `Only ${Math.round(this.taught * 100)}% of residents have a school place. Schools bring cleaner, high-tech industry and less crime.`);
      if (this.pop > CIVIC.from && this.cared < .5) add('hospital', 32, `Only ${Math.round(this.cared * 100)}% of residents have health care. In a healthy city people are happier and more children are born.`);
    }
    return out.sort((a, b) => b.w - a.w);
  }
  say(text, tone = '', i) { this.log.push({ t: this.tick, text, tone, i }); if (this.log.length > 40) this.log.shift(); }
  tell(id, text, months, i) {
    const m = this.tick / TICKS_PER_MONTH; if (this.told[id] !== undefined && m - this.told[id] < months) return;
    this.told[id] = m; this.say(text, '', i);
  }
  date() { const m = Math.floor(this.tick / TICKS_PER_MONTH); return `${MONTHS[m % 12]} ${4092 + Math.floor(m / 12)}`; }

  /* ---- saving ---- */
  save() {
    const o = { v: SAVE_VERSION, world: this.world };
    for (const k of ['seed', 'rng', 'name', 'funds', 'tick', 'tax', 'fund', 'loans', 'learning', 'health', 'waiting', 'history', 'log', 'told', 'rank', 'last', 'moved', 'boom', 'trend']) o[k] = this[k];
    o.structs = this.structs.map(s => s && { type: s.type, x: s.x, y: s.y, ...(s.people && { people: s.people }), ...(s.look && { look: s.look }) });
    for (const k of ['terr', 'zone', 'lvl', 'road', 'wire', 'anc', 'st']) o[k] = pack(this[k]);
    o.pipe = pack(this.pipe); o.value = pack(this.value); o.lock = pack(this.lock);   // crime depends on last month's land value
    return JSON.parse(JSON.stringify(o));
  }
  /* A city saved on a smaller map goes in the middle of a new one. Its lakes run on into the new land, and so do its rivers. */
  static enlarge(o) {
    const M = o.v === 1 ? FIRST : SECOND, E = edge(M), world = o.v === 3 ? o.world : 'titan', shift = i => at(i % M + E, (i / M | 0) + E), n = { ...o, v: SAVE_VERSION, world };      // every city from before there were other worlds is on Titan
    const c = new City(o.seed, o.name, world); c.rng = c.seed; c.terr.fill(PLAIN); c.makeTerrain(false);
    const old = k => unpack(o[k], new Float64Array(M * M)), terr = old('terr'), near = (x, y) => terr[clamp(y - E, 0, M - 1) * M + clamp(x - E, 0, M - 1)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = at(x, y), d = Math.max(E - x, x - E - M + 1, E - y, y - E - M + 1);
      if (d <= 0) c.terr[i] = near(x, y);
      else { const e = near(x, y) === LAKE, here = c.terr[i] === LAKE; if (e && d < 3 + (c.seed + x * 7 + y * 5) % 3) c.terr[i] = LAKE; else if (here && !e && d < 3) c.terr[i] = PLAIN; }
    }
    // the narrowest inlet on an edge is taken for the river. Those on Titan and the Moon run from top to bottom; Europa has one from side to side as well
    for (const across of world === 'europa' ? [false, true] : [false]) for (const [row, step] of [[0, -1], [M - 1, 1]]) {
      const wet = x => terr[across ? x * M + row : row * M + x] === LAKE;
      let from = -1, best = 1e9; for (let x = 0; x < M; x++) if (wet(x)) { let w = 0; while (x + w < M && wet(x + w)) w++; if (w > 1 && w < best) { best = w; from = x + (w >> 1) - 1; } x += w; }
      if (from < 0) continue; let x = from + E, drift = 0;
      for (let y = row + E + step; y >= 0 && y < N; y += step) { drift = clamp(drift + (c.rand() - .5) * .7, -1, 1); x = clamp(x + drift, 2, N - 4); for (let w = 0; w < 2; w++) c.terr[across ? at(y, (x | 0) + w) : at((x | 0) + w, y)] = LAKE; }
    }
    n.terr = pack(c.terr);
    for (const k of ['zone', 'lvl', 'road', 'wire', 'anc', 'st', 'pipe', 'value', 'lock']) { if (!o[k]) continue; const a = old(k), b = new Float64Array(NN).fill(k === 'value' ? 27 : 0); for (let i = 0; i < M * M; i++) b[shift(i)] = k === 'anc' && a[i] ? shift(a[i] - 1) + 1 : a[i]; n[k] = pack(b); }
    n.structs = o.structs.map(s => s && { ...s, x: s.x + E, y: s.y + E });
    n.log = o.log.map(e => e.i === undefined || e.i === null ? e : { ...e, i: shift(e.i) });
    return n;
  }
  static load(o) {
    if (o && [1, 2, 3].includes(o.v)) o = City.enlarge(o);
    if (!o || o.v !== SAVE_VERSION) throw new Error('Unknown save');
    const c = new City(o.seed, o.name, o.world);
    for (const k of ['terr', 'zone', 'lvl', 'road', 'wire', 'anc', 'st']) unpack(o[k], c[k]);
    for (const k of ['rng', 'funds', 'tick', 'tax', 'fund', 'loans', 'waiting', 'history', 'log', 'told', 'rank', 'last', 'moved', 'boom', 'trend', 'structs']) c[k] = JSON.parse(JSON.stringify(o[k]));
    c.fund = { ...FUND, ...c.fund }; c.learning = o.learning || 0; c.health = o.health || 0;      // saves from before schools and hospitals have neither
    unpack(o.value, c.value); if (o.pipe) unpack(o.pipe, c.pipe);      // saves from before heating have no pipes
    if (o.lock) unpack(o.lock, c.lock);      // and those from before locking have no locks
    c.relief(); c.refresh(); return c;
  }
}

root.Sim = { City, N, NN, STRUCTS, WORLDS, PRICE, DOUBLE, TRACK, HEAT_REACH, LOAN, RANKS, REWARDS, ARCOLOGY_TAX, HOLDS, VALUE_NEEDED, HAB, COM, IND, PLAIN, LAKE, CRAG, RIDGE, MOUNTAINS, TUNNEL, reachOf, cut, at, inside, SIDES, pick, mix, edge, FUN_FROM, TICKET, CIVIC, DESIGNS, TICKS_PER_MONTH };
if (typeof module !== 'undefined') module.exports = root.Sim;
})(typeof window !== 'undefined' ? window : globalThis);
