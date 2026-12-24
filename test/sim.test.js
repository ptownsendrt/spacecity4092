const test = require('node:test'), assert = require('node:assert');
const S = require('../js/sim.js'), { City, at, NN } = S, { play } = require('./bot.js');
const flat = (seed = 1) => { const c = new City(seed); c.terr.fill(0); c.refresh(); return c; };
const put = (c, t, ...a) => { const p = c.plan(t, ...a); assert.ok(p.ok, t + ': ' + p.why); c.build(p); };
const run = (c, months) => { for (let i = 0; i < months * 4; i++) c.step(); };
const starter = () => { const c = flat();
  put(c, 'frontier', 20, 20); put(c, 'road', 23, 21, 45, 21); put(c, 'methane', 42, 24);
  put(c, 'hab', 24, 22, 30, 24); put(c, 'com', 31, 22, 34, 24); put(c, 'ind', 35, 22, 41, 24); return c; };

test('a spaceport has to come first', () => {
  const c = flat(); for (const t of ['road', 'hab', 'methane', 'wire', 'clear']) assert.equal(c.plan(t, 5, 5).ok, false);
  c.step(); assert.equal(c.tick, 0); put(c, 'frontier', 5, 5); assert.ok(c.plan('road', 9, 9).ok); });
test('the only spaceport cannot be cleared', () => { const c = flat(); put(c, 'frontier', 5, 5); assert.equal(c.plan('clear', 5, 5, 6, 6).ok, false); });
test('planning changes nothing and building charges the quoted price', () => {
  const c = flat(); put(c, 'frontier', 5, 5); const a = JSON.stringify(c.save()), p = c.plan('road', 10, 10, 20, 15);
  assert.equal(JSON.stringify(c.save()), a); const f = c.funds; c.build(p); assert.equal(f - c.funds, p.cost); assert.equal(p.cost, 160); });
test('a connected, powered city grows', () => { const c = starter(); run(c, 24); assert.ok(c.pop > 200, 'pop ' + c.pop); assert.ok(c.jobsC > 0 && c.jobsI > 0); });
test('no road or no power means no growth', () => {
  let c = flat(); put(c, 'frontier', 5, 5); put(c, 'road', 8, 6, 20, 6); put(c, 'hab', 9, 7, 15, 9); run(c, 12); assert.equal(c.pop, 0);
  c = flat(); put(c, 'frontier', 5, 5); put(c, 'methane', 30, 30); put(c, 'hab', 33, 30, 38, 34); run(c, 12); assert.equal(c.pop, 0); });
test('a city declines when its power goes', () => { const c = starter(); run(c, 24); const was = c.pop; put(c, 'clear', 42, 24); run(c, 24); assert.ok(c.pop < was / 3, was + ' -> ' + c.pop); });
test('punishing taxes drive people out', () => { const c = starter(); run(c, 24); const was = c.pop; c.tax = [0, 20, 20, 20]; run(c, 36); assert.ok(c.pop < was * .6, was + ' -> ' + c.pop); });
test('a save continues exactly like the original', () => {
  const c = starter(); run(c, 30); const d = City.load(JSON.parse(JSON.stringify(c.save()))); run(c, 24); run(d, 24);
  assert.deepEqual(d.save(), c.save()); });
test('merged buildings stay whole', () => { const { c } = play(5, 'passenger', 8); let m = 0;
  for (let i = 0; i < NN; i++) { if (c.lvl[i] >= 4) assert.ok(c.anc[i]); if (c.anc[i] === i + 1) { m++; for (const j of c.block(i)) { assert.equal(c.anc[j], i + 1); assert.equal(c.lvl[j], c.lvl[i]); assert.equal(c.zone[j], c.zone[i]); } } } assert.ok(m > 5); });
test('every kind of spaceport can support a city on several maps', () => {
  for (const seed of [2, 9, 31]) for (const p of ['frontier', 'cargo', 'passenger']) { const { c } = play(seed, p, 6); assert.ok(c.pop > 1200 && c.funds > 0, `${seed} ${p} pop ${c.pop} funds ${c.funds}`); } });
test('powered rooftop greenhouses lower pollution a little', () => {
  const c = starter(); run(c, 24); let n = 0; for (let i = 0; i < NN; i++) n += c.garden(i) && c.powered[i]; assert.ok(n > 5);
  c.surroundings(); const sum = () => c.dirt.reduce((a, b) => a + b, 0), clean = sum(); c.garden = () => false; c.surroundings(); const dirty = sum();
  assert.ok(clean < dirty && clean > dirty * .7, clean + ' of ' + dirty); });
test('heat pipes let buildings become towers, and cold ones stay small', () => {
  const towers = c => c.lvl.reduce((n, l) => n + (l > 3), 0), a = play(5, 'passenger', 8, { cold: 1 }).c, b = play(5, 'passenger', 8).c;
  assert.equal(towers(a), 0); assert.ok(a.pop > 800, 'cold pop ' + a.pop); assert.ok(towers(b) > 20, 'towers ' + towers(b)); assert.ok(b.pop > a.pop); });
test('an orbital solar receiver runs a city cleanly, and sits between methane and fusion', () => {
  const c = starter(), { methane: m, orbital: o, fusion: f } = S.STRUCTS; run(c, 12); const smog = c.dirt[at(43, 25)]; put(c, 'clear', 42, 24); put(c, 'orbital', 42, 24); assert.equal(c.mwMade, 200);
  run(c, 12); assert.ok(c.pop > 200 && c.dark === 0, 'pop ' + c.pop); assert.ok(c.dirt[at(43, 25)] < smog / 2, c.dirt[at(43, 25)] + ' from ' + smog); assert.deepEqual(City.load(c.save()).save(), c.save());
  for (const k of [s => s.cost, s => s.mw, s => -s.cost / s.mw, s => -s.upkeep / s.mw]) assert.ok(k(m) < k(o) && k(o) < k(f)); });
test('heat needs a powered plant and joined pipes, and runs short', () => {
  const c = starter(); put(c, 'heat', 42, 19); assert.equal(c.heated.some(Boolean), false); put(c, 'pipe', 42, 21, 24, 21); assert.equal(c.heatMade, 0);
  put(c, 'wire', 44, 20, 44, 23); assert.equal(c.heatMade, 600); assert.ok(c.heated[at(24, 22)] && c.heated[at(35, 24)]);
  put(c, 'unpipe', 33, 21); assert.ok(!c.heated[at(24, 22)] && c.heated[at(35, 24)]); assert.ok(c.road[at(33, 21)]);
  c.lvl.forEach((_, i) => { if (c.zone[i]) c.lvl[i] = 5; }); c.structs.find(s => s && s.type === 'heat'); S.STRUCTS.heat.heat = 20; c.powered.fill(1); c.shareHeat(); S.STRUCTS.heat.heat = 600; assert.ok(c.heatUsed > c.heatMade); });
test('one heat pipe warms four tiles on each side, and the monorail still reaches three', () => {
  const c = starter(); put(c, 'heat', 42, 19); put(c, 'wire', 44, 20, 44, 23); put(c, 'pipe', 41, 20, 24, 20); put(c, 'hab', 26, 14, 28, 19); put(c, 'hab', 26, 25, 28, 25);
  assert.ok(c.heated[at(27, 16)] && c.heated[at(27, 24)]); assert.ok(!c.heated[at(27, 15)] && !c.heated[at(27, 25)]);
  assert.ok(c.access[at(27, 18)] >= 0 && c.access[at(27, 24)] >= 0); assert.ok(c.access[at(27, 17)] < 0 && c.access[at(27, 25)] < 0); });
test('saves from before heating still load, towers and all', () => {
  const o = play(5, 'passenger', 6).c.save(); delete o.pipe; const c = City.load(o), was = c.pop; run(c, 6); assert.ok(c.pop > was * .8, was + ' -> ' + c.pop); });
test('a city saved on the first, smaller map opens in the middle of the new one', () => {
  const o = JSON.parse(require('node:fs').readFileSync(__dirname + '/old-city.json')), c = City.load(o), E = S.edge(64); assert.equal(o.v, 1); assert.equal(c.pop, 13564); assert.equal(c.save().v, 4);
  for (const [k, s] of o.structs.entries()) if (s) { const n = S.STRUCTS[s.type].size; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) assert.equal(c.st[at(s.x + E + x, s.y + E + y)], k + 1); }
  for (let i = 0; i < NN; i++) if (c.anc[i]) assert.ok(c.block(c.anc[i] - 1).includes(i)); run(c, 24); assert.ok(c.pop > 13000, 'pop ' + c.pop);
  const d = City.load(JSON.parse(JSON.stringify(c.save()))); assert.equal(d.pop, c.pop); });
test('entertainment stays shut until 500 residents, and then stays open', () => {
  const c = starter(); c.funds = 1e5; assert.equal(c.plan('arcade', 24, 25).ok, false); assert.match(c.plan('arcade', 24, 25).why, /500/); assert.ok(c.plan('garden', 24, 25).ok);
  c.lvl.forEach((_, i) => { if (c.zone[i] === S.HAB) c.lvl[i] = 5; }); c.count(); c.month(); assert.ok(c.pop > 500); assert.ok(c.plan('arcade', 24, 25).ok); assert.ok(c.log.some(e => /Entertainment/.test(e.text)));
  c.lvl.fill(0); c.count(); assert.ok(c.plan('arcade', 24, 25).ok); });
test('venues need power and a monorail, please residents and sell tickets', () => {
  const c = starter(); run(c, 24); c.rank = 1; c.funds = 1e5; const base = c.approval; put(c, 'arcade', 24, 20); assert.equal(c.visitors, 0); put(c, 'wire', 24, 21); assert.ok(c.visitors > 0); assert.ok(c.budget().tickets > 0 && c.budget().venues === 12); assert.ok(c.approval > base);
  const one = c.funFor; put(c, 'arcade', 25, 20); const twin = c.funFor - one; put(c, 'gym', 26, 20); assert.ok(twin < one && c.funFor - one - twin > one);
  put(c, 'zoo', 60, 60); const zoo = c.structs.find(s => s && s.type === 'zoo'); assert.equal(zoo.on, false); assert.equal(zoo.crowd, 0); assert.ok(c.advice().some(a => a.id === 'shut')); });
test('parks lift land value, and bigger ones reach further', () => {
  const gain = (t, d) => { const c = flat(); put(c, 'frontier', 5, 5); c.funds = 1e5; const n = S.STRUCTS[t].size, i = at(40 + n + d, 41), was = c.value[i]; put(c, t, 40, 40); return c.value[i] - was; };
  assert.ok(gain('garden', 0) > 5); assert.ok(gain('grand', 5) > 5, 'grand ' + gain('grand', 5)); assert.ok(gain('grand', 5) > gain('garden', 5) + 4); });
test('each world has its own plants, and refuses the others', () => {
  for (const [w, yes, no] of [['titan', ['turbine', 'methane'], ['solar', 'fission']], ['moon', ['solar', 'fission'], ['turbine', 'methane']], ['europa', ['solar', 'fission'], ['turbine', 'methane']]]) {
    const c = new City(3, 'x', w); c.terr.fill(0); c.refresh(); put(c, 'frontier', 5, 5); let x = 20; for (const t of yes) { const was = c.mwMade; put(c, t, x += 5, 20); assert.equal(c.mwMade - was, c.mwOf(t)); } for (const t of no) assert.match(c.plan(t, 50, 50).why, /Not available/); for (const t of ['orbital', 'fusion', 'heat']) assert.ok(c.has(t)); }
  const mw = w => new City(3, 'x', w).mwOf('solar'); assert.ok(mw('moon') > mw('europa') && mw('europa') > 0); assert.throws(() => new City(1, 'x', 'mars')); assert.throws(() => new City(1, 'x', 'constructor')); });
test('cities saved on the 96 wide map open in the middle of the new one, on every world', () => {
  const all = JSON.parse(require('node:fs').readFileSync(__dirname + '/old-96.json')), E = S.edge(96), pops = { titan: 9654, moon: 8984, europa: 8446 };
  for (const [world, o] of Object.entries(all)) { const c = City.load(o); assert.equal(o.v, world === 'titan' ? 2 : 3); assert.equal(c.world, world); assert.equal(c.pop, pops[world]); assert.equal(c.dark, 0);
    const full = text => text.split(',').flatMap(p => { const [v, n] = p.split('x'); return Array(n ? +n : 1).fill(+v); });
    for (const k of ['terr', 'zone', 'lvl', 'road', 'wire', 'pipe', 'st']) { const a = full(o[k]), b = c[k]; assert.equal(a.length, 96 * 96); a.forEach((v, i) => assert.equal(b[at(i % 96 + E, (i / 96 | 0) + E)], v, k)); if (k !== 'terr') assert.equal(b.reduce((n, v) => n + v, 0), a.reduce((n, v) => n + v, 0), k); }
    for (const [k, s] of o.structs.entries()) if (s) assert.equal(c.st[at(s.x + E, s.y + E)], k + 1);
    for (let i = 0; i < NN; i++) if (c.anc[i]) assert.ok(c.block(c.anc[i] - 1).includes(i));
    for (const across of world === 'europa' ? [0, 1] : [0]) for (let y = 0; y < S.N; y++) { let wet = 0; for (let x = 0; x < S.N; x++) wet += c.terr[across ? at(y, x) : at(x, y)] === S.LAKE; assert.ok(wet, `${world}: the channel reaches the edge`); }
    const d = City.load(JSON.parse(JSON.stringify(c.save()))); assert.deepEqual(d.save(), c.save()); run(c, 24); assert.ok(c.pop > pops[world] * .95, `${world} ${pops[world]} -> ${c.pop}`); } });
test('the Moon and Europa have room to build and can support a city from every spaceport', () => {
  for (const world of ['moon', 'europa']) for (const [seed, port] of [[2, 'frontier'], [9, 'cargo'], [31, 'passenger']]) { const t = new City(seed, 'x', world).terr, n = [0, 0, 0]; t.forEach(k => n[k]++); assert.ok(n[0] > NN * .7 && n[1] > NN * .1 && n[2] > NN * .02, world + ' ' + n);
    const { c } = play(seed, port, 6, { world }); assert.ok(c.pop > 1200 && c.funds > 0, `${world} ${seed} ${port} pop ${c.pop} funds ${c.funds}`); } });
test('a save remembers its world, and saves from before worlds open on Titan', () => {
  for (const w of ['moon', 'europa']) { const c = play(9, 'frontier', 3, { world: w }).c, d = City.load(JSON.parse(JSON.stringify(c.save()))); assert.equal(d.world, w); assert.equal(c.save().v, 4); run(c, 12); run(d, 12); assert.deepEqual(d.save(), c.save()); assert.throws(() => City.load({ ...c.save(), world: 'mars' })); }
  const t = JSON.parse(require('node:fs').readFileSync(__dirname + '/old-96.json')).titan; assert.equal('world' in t, false); assert.equal(City.load(t).world, 'titan'); assert.throws(() => City.load({ ...t, v: 5 })); });
test('schools and hospitals need power and a monorail, serve the whole city, and are paid from the budget', () => {
  const c = starter(); run(c, 24); c.funds = 1e5; assert.equal(c.taught, 0); put(c, 'school', 24, 19); assert.equal(c.taught, 0); assert.ok(c.advice().some(a => a.id === 'shut')); put(c, 'wire', 24, 21); assert.equal(c.taught, 1); put(c, 'clinic', 26, 20); assert.equal(c.cared, Math.min(1, 400 / c.pop));
  assert.equal(c.budget().school, 30); assert.equal(c.budget().hospital, 12); c.fund.school = 50; c.fund.hospital = 0; c.serve(); assert.equal(c.budget().school, 15); assert.equal(c.cared, 0); assert.equal(c.fill.teach, Math.min(1, c.pop / 500));
  put(c, 'university', 60, 60); assert.equal(c.structs.find(s => s && s.type === 'university').room, 0); });
test('education turns industry high-tech and clean over some years, and fades without schools', () => {
  const c = starter(); run(c, 24); c.funds = 1e6; const dirt = () => { c.surroundings(); let n = 0; for (let i = 0; i < NN; i++) if (c.zone[i] === S.IND) n += c.dirt[i]; return n; }, foul = dirt(), tax = c.budget().ind; assert.equal(c.techShare(), 0);
  put(c, 'school', 24, 19); put(c, 'wire', 24, 21); put(c, 'clinic', 26, 20); run(c, 1); assert.ok(c.learning > 0 && c.learning < .1); c.learning = 1; assert.ok(c.techShare() > .6 && c.techShare() < 1, 'share ' + c.techShare()); assert.ok(dirt() < foul * .7, dirt() + ' from ' + foul); assert.ok(c.budget().ind > tax);
  for (let i = 0; i < NN; i++) if (c.tech(i)) assert.equal(c.garden(i), false); c.learning = 0; run(c, 48); assert.ok(c.learning > .6 && c.health > .6, c.learning + ' ' + c.health); const was = c.learning; put(c, 'clear', 24, 19); run(c, 12); assert.ok(c.learning < was * .7);
  const d = City.load(JSON.parse(JSON.stringify(c.save()))); assert.equal(d.learning, c.learning); run(c, 12); run(d, 12); assert.deepEqual(d.save(), c.save()); });
test('a big tower of high-tech industry is one building', () => { const { c } = play(5, 'cargo', 8); c.learning = .5; let n = 0; for (let i = 0; i < NN; i++) if (c.anc[i] === i + 1 && c.zone[i] === S.IND) { n++; for (const j of c.block(i)) assert.equal(c.tech(j), c.tech(i)); } assert.ok(n > 3, 'works ' + n); });
test('each school and hospital has three designs that play the same, and a building keeps its design in the save', () => {
  const civic = Object.keys(S.STRUCTS).filter(t => S.STRUCTS[t].teach || S.STRUCTS[t].heal); assert.equal(civic.length, 6); for (const t of civic) assert.equal(new Set(S.STRUCTS[t].looks).size, 3, t);
  const make = look => { const c = starter(); c.funds = 1e5; const p = c.plan('school', 24, 19); p.look = look; c.build(p); put(c, 'wire', 24, 21); return c; }, a = make(0), b = make(2), last = c => c.structs.find(s => s && s.type === 'school');
  assert.equal('look' in last(a), false); assert.equal(last(b).look, 2); assert.equal('look' in a.save().structs.find(s => s && s.type === 'school'), false);
  const d = City.load(JSON.parse(JSON.stringify(b.save()))); assert.equal(last(d).look, 2); for (const c of [a, b]) run(c, 24); assert.equal(a.pop, b.pop); assert.equal(a.funds, b.funds); assert.equal(a.learning, b.learning); });
test('saves from before schools and hospitals open with full funding and nothing taken away', () => {
  const o = JSON.parse(require('node:fs').readFileSync(__dirname + '/old-96.json')).titan, c = City.load(o); assert.equal('learning' in o, false); assert.equal(c.learning, 0); assert.equal(c.health, 0); assert.deepEqual(c.fund, { ...o.fund, school: 100, hospital: 100 });
  const s = c.save(); delete s.learning; delete s.health; delete s.fund.school; delete s.fund.hospital; const d = City.load(s); run(c, 6); run(d, 6); assert.equal(d.pop, c.pop); assert.ok(c.log.some(e => /schools and hospitals/.test(e.text))); });

/* a starter city that has been told it is of a given size */
const ranked = (rank, world) => { const c = starter(); if (world) c.world = world; run(c, 12); c.rank = rank; c.funds = 1e5; return c; };
test('each rank from town up earns one reward, free, one of each, on every world', () => {
  assert.deepEqual(S.REWARDS.map(t => S.STRUCTS[t].rank), [2, 3, 4, 5]);
  for (const world of ['titan', 'moon', 'europa']) { const c = ranked(1, world); c.funds = -50; let y = 40;
    for (const t of S.REWARDS) { const n = S.STRUCTS[t].rank; assert.equal(c.reward(t), 'later'); assert.match(c.plan(t, 60, y).why, /Earned at [\d,]+ residents/); c.rank = n; c.terr[at(60, y)] = S.CRAG;
      const p = c.plan(t, 60, y); assert.ok(p.ok, p.why); assert.equal(p.cost, 0); assert.ok(c.build(p)); assert.equal(c.funds, -50); assert.equal(c.reward(t), 'built'); assert.match(c.plan(t, 70, y).why, /already/); y += 6; }
    put(Object.assign(c, { funds: 100 }), 'clear', 60, 40); assert.equal(c.reward('mansion'), 'ready'); const L = c.budget(); assert.ok(Object.values(L).every(Number.isFinite)); } });
test('a city saved before there were rewards is told once about all it has earned', () => {
  const o = JSON.parse(require('node:fs').readFileSync(__dirname + '/old-96.json')).titan, c = City.load(o), said = c => c.log.filter(e => /has earned/.test(e.text)); assert.equal(c.rank, 3); assert.equal(c.reward('statue'), 'ready'); assert.equal(c.reward('elevator'), 'later');
  run(c, 1); assert.equal(said(c).length, 1); assert.match(said(c)[0].text, /the governor's mansion and the settler statue/); assert.deepEqual(c.earned, ['mansion', 'statue']); c.log = []; run(c, 3); const d = City.load(c.save()); run(d, 3); assert.equal(said(d).length, 0); });
test('the mansion and the statue lift approval and land value', () => {
  const c = ranked(3); c.tax = [0, 12, 7, 7]; c.findDemand(); const was = c.approval, v = c.value[at(27, 27)]; put(c, 'statue', 26, 25); assert.equal(c.approval >= was + 4, true, was + ' -> ' + c.approval); assert.ok(c.value[at(27, 27)] > v + 5);
  for (let i = 0; i < 20; i++) c.refresh(); const b = c.approval; put(c, 'mansion', 60, 60); assert.equal(c.approval, b); put(c, 'clear', 60, 60); put(c, 'mansion', 24, 25); assert.ok(c.approval >= b + 3); });
test('the space elevator lands settlers and cannot be the port that is cleared last', () => {
  const c = ranked(4), was = c.portSettlers; put(c, 'elevator', 24, 25); assert.equal(c.portSettlers - was, 400); put(c, 'clear', 20, 20); assert.equal(c.plan('clear', 24, 25).ok, false); });
test('an arcology fills with people who need no outside jobs, and empties without power', () => {
  const c = ranked(5), work = c.workers; put(c, 'arcology', 24, 17); const s = c.structs.find(e => e && e.type === 'arcology'); assert.equal(s.on, false); assert.ok(c.advice().some(a => a.id === 'arcology')); c.waiting = 1e5; c.settleIn(); assert.equal(s.people || 0, 0);
  put(c, 'wire', 24, 21); put(c, 'fusion', 50, 40); put(c, 'wire', 42, 27, 50, 40); assert.ok(s.on && s.road >= 0); const admin = c.budget().admin, tax = c.budget().hab; for (let i = 0; i < 60; i++) { c.waiting = 1e5; c.settleIn(); } c.count(); assert.equal(s.people, 8000); assert.equal(c.arco, 8000); assert.ok(c.pop > 8000); assert.equal(c.workers, work); assert.ok(c.budget().hab > tax && c.budget().admin <= admin + 1);
  c.refresh(); const d = City.load(JSON.parse(JSON.stringify(c.save()))); assert.equal(d.pop, c.pop); run(c, 6); run(d, 6); assert.deepEqual(d.save(), c.save());
  c.tax[1] = 13; const full = s.people; c.settleIn(); assert.ok(s.people < full); c.tax[1] = 7; put(c, 'clear', 24, 21); const lit = s.people; run(c, 12); assert.ok(s.people < lit / 3, s.people + ' of ' + lit); const left = s.people, pop = c.pop; c.wipe(at(24, 17)); c.count(); assert.equal(c.pop, pop - left); });

test('a locked building keeps its size while the rest of the city grows, and grows again once unlocked', () => {
  const { c } = play(5, 'passenger', 4), low = [], open = []; for (let i = 0; i < NN; i++) if (c.lvl[i] && !c.anc[i]) (i % 2 ? low : open).push([i, c.lvl[i]]);
  for (const [i] of low) assert.equal(c.toggleLock(i), true); assert.ok(low.length > 20); c.funds = 1e6; run(c, 60);
  for (const [i, l] of low) { assert.ok(c.lvl[i] <= l, l + ' -> ' + c.lvl[i]); assert.equal(c.anc[i], 0); } assert.ok(open.some(([i, l]) => c.lvl[i] > l));
  const d = City.load(JSON.parse(JSON.stringify(c.save()))); assert.deepEqual(d.lock, c.lock); for (const [i] of low) if (d.lock[i]) assert.equal(d.toggleLock(i), false); assert.ok(!d.lock.some(Boolean)); run(d, 60); assert.ok(low.some(([i, l]) => d.lvl[i] > l)); });
test('a lock holds a whole tower, survives a decline, and goes when the plot is cleared', () => {
  const { c } = play(5, 'passenger', 8), i = c.lvl.findIndex((l, i) => l === 4 && c.anc[i] === i + 1), B = c.block(i); c.toggleLock(B[3]); assert.ok(B.every(j => c.lock[j] === 4));
  c.raise = () => assert.fail('grew'); c.grow.call(Object.assign(Object.create(c), { rand: () => 0, zone: c.zone.map((z, j) => B.includes(j) ? z : 0), value: c.value.map(() => 100), demand: [0, 1, 1, 1], raise: c.raise })); delete c.raise;
  c.shrink(i); assert.ok(B.every(j => c.lvl[j] === 3 && !c.anc[j] && c.lock[j] === 4)); c.waiting = 1e4; c.heated.fill(1); c.raise(i); assert.ok(B.every(j => c.lvl[j] === 4 && c.lock[j] === 4 && c.anc[j] === i + 1));
  c.wipe(i); assert.equal(c.lock[i], 0); assert.equal(c.lock[B[1]], 4); assert.equal(c.lockable(i), false); });
test('the nearest building is measured edge to edge, and one that works comes before a closer one that does not', () => {
  const c = starter(), i = at(30, 24), park = S => S.group === 'park', guard = (S, t) => t === 'rescue'; assert.equal(c.nearest(i, park), null);
  put(c, 'garden', 30, 25); assert.deepEqual(c.nearest(i, park), { type: 'garden', away: 1, works: true });
  put(c, 'rescue', 30, 30); c.structs.at(-1).on = false; assert.deepEqual(c.nearest(i, guard), { type: 'rescue', away: 6, works: false }); assert.equal(c.nearest(at(31, 31), guard), null);
  put(c, 'rescue', 24, 40); c.structs.at(-1).on = true; c.structs.at(-2).on = false; assert.equal(c.nearest(i, guard).works, true); assert.equal(c.nearest(at(24, 38), guard).away, 2); });
test('parks and entertainment say how much land value they add', () => {
  const c = starter(), i = at(30, 24); assert.equal(c.parkLift[i], 0); const was = c.value[i]; put(c, 'garden', 30, 25); assert.ok(c.parkLift[i] > 1 && c.value[i] > was); assert.equal(c.funLift[i], 0); });
test('a city saved before there were locks opens with none, and plays on the same', () => {
  const c = play(5, 'passenger', 4).c, o = c.save(); delete o.lock; const d = City.load(o); assert.ok(!d.lock.some(Boolean)); run(c, 12); run(d, 12); assert.deepEqual(d.save(), c.save()); });
test('a double-decker is built over monorail in place, for twice the price of the line under it', () => {
  const c = starter(); c.terr[at(30, 21)] = S.LAKE; c.refresh(); assert.equal(c.plan('double', 50, 50, 55, 50).ok, false);
  const p = c.plan('double', 23, 21, 32, 21), f = c.funds, keep = c.budget().road; assert.equal(p.tiles.length, 10); assert.equal(p.cost, 9 * 2 * S.PRICE.road + 2 * S.PRICE.bridge); c.build(p); assert.equal(f - c.funds, p.cost);
  assert.ok(c.budget().road > keep); assert.equal(c.terr[at(30, 21)], S.LAKE); assert.match(c.plan('double', 23, 21, 32, 21).why, /Already/);
  assert.equal(c.plan('double', 23, 21, 45, 21).tiles.length, 13); assert.equal(c.plan('road', 23, 21, 45, 21).tiles.length, 0); });
test('a double-decker carries twice the riders and changes no routes, on every world', () => {
  for (const world of ['titan', 'moon', 'europa']) { const { c } = play(5, 'passenger', 6, { world }); let i = 0; c.jam.forEach((v, k) => { if (v < 100 && v > (c.jam[i] < 100 ? c.jam[i] : 0)) i = k; });
    const was = c.jam[i], riders = c.riders[i], mean = c.jamMean; assert.ok(was > 20, world + ' ' + was); put(c, 'double', i % S.N, i / S.N | 0); assert.equal(c.riders[i], riders); assert.ok(Math.abs(c.jam[i] - was / 2) < .01); assert.ok(c.jamMean < mean);
    assert.equal(c.road[i], 2); const d = City.load(JSON.parse(JSON.stringify(c.save()))); assert.equal(d.road[i], 2); run(c, 6); run(d, 6); assert.deepEqual(d.save(), c.save()); } });
test('clearing takes both levels away, and neglect takes the upper one first', () => {
  const c = starter(), i = at(30, 21); put(c, 'double', 24, 21, 45, 21); put(c, 'clear', 30, 21); assert.equal(c.road[i], 0);
  c.fund.road = 0; let one = 0; for (let m = 0; m < 200 && !one; m++) { const was = [...c.road]; c.month(); c.road.forEach((r, k) => { assert.ok(was[k] - r <= 1); if (was[k] === 2 && r === 1) one++; }); } assert.ok(one > 0); });

/* a new city with mountains, a port and a powered line, and the best site for a mountain building near a spot */
const alps = (seed = 5, world = 'titan', where) => new City(seed, 'x', world).addMountains(where);
const site = (c, t) => { let best = null, d = 1e9; for (let y = 0; y < S.N; y++) for (let x = 0; x < S.N; x++) { const k = Math.hypot(x - S.N / 2, y - S.N / 2); if (k < d && c.plan(t, x, y).ok) { d = k; best = [x, y]; } } return best; };
const CLIFFS = Object.keys(S.STRUCTS).filter(t => S.STRUCTS[t].cliff);
test('mountains cover under 15% of the dry land, on one side or down the middle, on every world', () => {
  for (const world of ['titan', 'moon', 'europa']) for (const where of ['left', 'right', 'middle']) for (const seed of [1, 7919, 123456789]) {
    const c = alps(seed, world, where); let m = 0, land = 0, sx = 0, sy = 0; c.terr.forEach((k, i) => { if (k !== S.LAKE) land++; if (k === S.RIDGE) { m++; sx += i % S.N; sy += i / S.N | 0; } });
    assert.ok(m / land > .1 && m / land < .15, `${world} ${where} ${m / land}`); sx /= m; sy /= m;
    if (where === 'left') assert.ok(sx < S.N * .15); else if (where === 'right') assert.ok(sy < S.N * .15); else assert.ok(Math.min(Math.abs(sx - S.N / 2), Math.abs(sy - S.N / 2)) < S.N * .15);
    assert.ok(Math.max(...c.high) <= S.MOUNTAINS.tall); }
  assert.equal(new City(5).high, null); });
test('only mountain buildings stand on a mountain, and they stand nowhere else', () => {
  const c = alps(); c.funds = 1e6; let p; for (let i = 0; i < NN && !p; i++) if (c.plan('frontier', i % S.N, i / S.N | 0).ok) p = i; put(c, 'frontier', p % S.N, p / S.N | 0);
  const r = c.terr.indexOf(S.RIDGE), x = r % S.N, y = r / S.N | 0; for (const t of ['arcade', 'road', 'wire', 'hab', 'cargo']) assert.equal(c.plan(t, x, y).ok, false, t); assert.ok(c.plan('pipe', x, y).ok);
  const flatTile = c.terr.indexOf(S.PLAIN); for (const t of CLIFFS) { assert.equal(c.plan(t, flatTile % S.N, flatTile / S.N | 0).ok, false); const a = site(c, t); assert.ok(a, t); put(c, t, ...a); }
  assert.equal(c.structs.length, 1 + CLIFFS.length); const d = City.load(JSON.parse(JSON.stringify(c.save()))); assert.deepEqual(d.save(), c.save()); assert.deepEqual(d.high, c.high);
  const s = c.structs[1], i = at(s.x, s.y); assert.ok(c.build(c.plan('clear', s.x, s.y))); assert.equal(c.st[i], 0); assert.equal(c.terr[i], S.RIDGE); });
test('mountain buildings reach power and monorail through the rock, and do their jobs', () => {
  const c = flat(); c.funds = 1e6; for (let y = 10; y < 40; y++) for (let x = 30; x < 60; x++) c.terr[at(x, y)] = S.RIDGE; c.relief();
  put(c, 'frontier', 40, 43); put(c, 'road', 40, 42, 55, 42); put(c, 'methane', 44, 45); put(c, 'wire', 44, 44, 55, 44);
  const stand = (t, y) => { const n = S.STRUCTS[t].size; for (let v = y; v > y - 4; v--) for (let x = 40; x < 55; x++) if (c.plan(t, x, v).ok) { put(c, t, x, v); return c.structs.find(s => s && s.type === t); } assert.fail('no site for ' + t); };
  const homes = stand('terraces', 37), work = stand('spire', 37), stay = stand('cliffhotel', 37); for (const s of [homes, work, stay]) assert.ok(s.on && s.road >= 0, s.type);
  c.refresh(); assert.equal(c.jobsC, 420); c.waiting = 500; run(c, 12); assert.ok(homes.people > 200); assert.ok(c.budget().cliff > 0 && c.budget().com > 0); c.refresh(); assert.ok(stay.crowd > 0);
  c.build(c.plan('clear', 40, 42, 55, 42)); assert.equal(homes.road, -1); assert.equal(c.jobsC, 0); });
test('a city can grow beside the mountains on every world', () => {
  const make = City.prototype.makeTerrain; try { City.prototype.makeTerrain = function (r) { make.call(this, r); this.structs = []; this.addMountains('middle'); };
    for (const world of ['titan', 'moon', 'europa']) { const c = play(11, 'passenger', 4, { world }).c; assert.ok(c.pop > 3000, world + ' ' + c.pop); } } finally { City.prototype.makeTerrain = make; } });
