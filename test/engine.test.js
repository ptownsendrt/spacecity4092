/* The engine in js/engine/ is shared with other games, so it must not know which game it is running. */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const Space = require('../js/sim.js'), sim = require('../js/engine/sim.js'), Castle = sim(require('./castle-rules.js')), { City, N, NN, HAB } = Castle;
const DIR = path.join(__dirname, '../js/engine');

function town() {
  const c = new City(3); c.terr.fill(0); const put = (t, ...a) => { const p = c.plan(t, ...a); assert.ok(p.ok, t + ': ' + p.why); c.build(p); };
  put('gate', 20, 20); for (const y of [22, 29]) put('road', 20, y, 44, y); put('road', 20, 22, 20, 29); put('hab', 22, 23, 30, 28); put('com', 32, 23, 36, 28); put('ind', 38, 23, 44, 28);
  return { c, put };
}
test('a game with other rules, and no power or heating, grows a town', () => {
  const { c, put } = town(); put('tower', 25, 21); put('well', 26, 21); put('wall', 50, 50); put('abbey', 27, 20); for (let i = 0; i < 4 * 60; i++) c.step();
  assert.ok(c.pop > 300, 'pop ' + c.pop); assert.ok(c.jobsC > 0 && c.jobsI > 0); assert.equal(c.dark, 0); assert.equal(c.cold, 0); assert.ok(c.lvl.some((l, i) => l > 3 && c.zone[i] === HAB), 'buildings merge without heating');
  const L = c.budget(); assert.equal(L.other, 1); assert.equal(L.security, 20); assert.equal(L.rescue, 4); assert.ok(Object.values(L).every(Number.isFinite)); assert.match(c.date(), /1029$/); assert.equal(c.rank > 0, true); assert.equal(c.reward('statue'), 'ready');
});
test('its cities are saved and opened, and carry on the same', () => {
  const { c } = town(); for (let i = 0; i < 60; i++) c.step(); const d = City.load(c.save()); assert.equal(d.name, 'Ashford'); for (let i = 0; i < 60; i++) { c.step(); d.step(); } assert.deepEqual(d.save(), c.save());
  assert.throws(() => City.load({ ...c.save(), v: 2 })); assert.throws(() => Space.City.load(c.save()));
});
test('two games can run side by side', () => { assert.equal(Space.N, 136); assert.equal(N, 80); assert.equal(NN, 6400); assert.equal(new Space.City(1).world, 'titan'); assert.equal(new City(1).world, 'vale'); });
test('nothing a player reads comes from the engine with a space word in it', () => {
  const { c } = town(), said = new Set(); c.funds = -1; for (let i = 0; i < 400; i++) { c.step(); for (const a of c.advice()) said.add(a.text); for (const l of c.log) said.add(l.text); } assert.ok(said.size > 5);
  for (const t of said) if (!/^<\w+>$/.test(t)) assert.doesNotMatch(t, /monorail|space|ship|power|heat|settler/i);      // <word> is one of the made-up game's own
  for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.js'))) assert.doesNotMatch(fs.readFileSync(path.join(DIR, f), 'utf8'), /monorail|spaceport|spacecity|titan\b|europa|\bmoon|methane|\borbit|4092|habitat|hull breach/i, f);
});
test('where every building needs a road, one without it is closed, and a plant without it gives no power', () => {
  const rules = require('../js/rules.js'), Joined = sim({ ...rules, JOINED: true }), run = S => {
    const c = new S.City(3), put = (t, ...a) => { const p = c.plan(t, ...a); assert.ok(p.ok, t + ': ' + p.why); c.build(p); return c.structs.find(s => s && s.type === t); }; c.terr.fill(0); c.funds = 1e6;
    put('frontier', 20, 20); put('hab', 40, 27, 42, 28); const plant = put('methane', 40, 24), post = put('fountain', 44, 24), garden = put('garden', 47, 24), plot = 27 * S.N + 41, far = [c.powered[plot], plant.on, c.mwMade, post.on, garden.on], told = c.advice().find(a => a.id === 'apart');
    put('road', 23, 22, 48, 22); return { far, told, near: [c.powered[plot], plant.on, c.mwMade, post.on, garden.on], c }; };
  const a = run(Space), b = run(Joined);
  assert.deepEqual(a.far, [1, true, 70, true, true]); assert.equal(a.told, undefined); assert.deepEqual(b.far, [0, false, 0, false, false]); assert.match(b.told.text, /methane plant is closed.*monorail/); assert.deepEqual(b.near, [1, true, 70, true, true]);
  assert.deepEqual(a.c.save(), b.c.save());
});
