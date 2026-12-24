/* A small made-up medieval game, to prove that the engine holds nothing of its own about space. It has no power, no heating, no second
   level of road and no mountain buildings. engine.test.js plays it. The real CastleCity 1024 has its own rules, in its own repository. */
const { HOLDS, DRAWS, VALUE_NEEDED, CIVIC, DESIGNS, BARE } = require('../js/rules.js');      // plain balance numbers, to have something to start from
const word = id => `<${id}>`, words = ids => Object.fromEntries(ids.split(' ').map(id => [id, word(id)]));
module.exports = {
  GAME: { id: 'castletest', short: 'castletest', name: 'Castle test', city: 'Ashford', year: 1024, port: 1024 }, SIZE: 80, SAVE_VERSION: 1, POWER: false, HEAT: false,
  HOLDS, DRAWS, VALUE_NEEDED, CIVIC, DESIGNS, BARE, GREENHOUSE: 0, FUN_FROM: 300, TICKET: .05, TRACK: 9, HEAT_REACH: 0, DOUBLE: 0, ARCOLOGY_TAX: 12, TUNNEL: 0, MOUNTAINS: { share: 0, tall: 150, fit: 40 },
  FUND: { road: 100, security: 100, rescue: 100, school: 100, hospital: 100 }, PRICE: { road: 5, bridge: 40, zone: 8, crag: 20, clear: 2 }, LOAN: { amount: 5000, monthly: 250, months: 24, max: 2 },
  RANKS: [[0, 'Hamlet'], [300, 'Village'], [1500, 'Market town']],
  STRUCTS: {
    gate: { name: 'Town gate', group: 'port', size: 2, cost: 2000, upkeep: 20, settlers: 80, freight: 200, tour: 40 },
    tower: { name: 'Watchtower', group: 'civic', size: 1, cost: 300, upkeep: 20, reach: 10, covers: 'security' }, well: { name: 'Well', group: 'civic', size: 1, cost: 100, upkeep: 4, reach: 8, covers: 'rescue' },
    abbey: { name: 'Abbey school', group: 'learn', size: 2, cost: 900, upkeep: 30, teach: 900 }, green: { name: 'Village green', group: 'park', size: 1, cost: 60, upkeep: 1, green: 1 },
    fair: { name: 'Fairground', group: 'fun', size: 2, cost: 700, upkeep: 20, fun: 600 }, wall: { name: 'Wall', group: 'wall', size: 1, cost: 30, upkeep: 1 }, statue: { name: 'Statue', group: 'reward', rank: 1, size: 1, cost: 0, upkeep: 0, green: 1, pride: 3 },
  },
  WORLDS: { vale: { name: 'The Vale', on: 'the Vale', without: [], land: { lake: .1, crag: .92, river: 'stream' }, words: { plain: 'Meadow', lake: 'Water', crag: 'Woods', block: 'Cannot build on water', near: 'riverside land', site: 'Level ground by the river' } } },
  SAY: {
    why: words('port lastPort money roadSteep wireSteep double noRoad noPipe'), news: words('worn slump boom fun civic saved lost'),
    advice: { ...words('port zone plant road mw wire heatoff heat heatlow heatpipe debt loss tax jobsC jobsI ships wantH wantC wantI dirt crime jam fun'), value: near => near, shut: name => name, empty: name => name, school: n => `${n}% taught`, hospital: n => `${n}% cared for` },
  },
};
