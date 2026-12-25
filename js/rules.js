/* Spacecity 4096: the rules of this game as plain numbers and words. The engine in js/engine/ does the working out and knows nothing
   about space. js/engine/README.md lists what a set of rules has to contain. Only data and words here, no drawing and no page code. */
(function (root) {
'use strict';
const GAME = { id: 'spacecity4092', short: 'spacecity', name: 'Spacecity 4096', city: 'New Meridian', year: 4096, bumps: 4092, port: 4092 };      // id is part of every browser's saved city, so it must never change, and still has the game's first name, 4092. bumps shapes the mountains, so changing it changes how existing cities look. short names the database, port is where the server listens unless told otherwise
const SIZE = 136, OLDER_MAPS = [64, 96];      // tiles along each side of the map, and the sizes it had before, whose cities now sit in the middle of a bigger one
const SAVE_VERSION = 4;      // 1 is a 64 wide map, 2 a 96 wide one on Titan, 3 a 96 wide one on another world, 4 this size on any world. An older copy of the game refuses a newer save

/* People living in, or jobs provided by, one tile at each building level.
   Levels 4 and 5 are 2x2 buildings; the figure is still per tile. */
const HOLDS = [null, [0, 6, 14, 28, 60, 110], [0, 4, 10, 20, 45, 90], [0, 5, 10, 18, 30, 45]];
const DRAWS = [null, [0, .1, .2, .35, .7, 1.2], [0, .1, .25, .45, .9, 1.6], [0, .3, .5, .8, 1.3, 1.9]];
const VALUE_NEEDED = [null, [0, 0, 18, 28, 42, 58], [0, 0, 22, 34, 46, 62], [0, 0, 0, 8, 14, 24]];

/* size is tiles per side; upkeep is credits a month; mw is power supplied, uses is power drawn; tour is how many visitors a port
   brings to shops; covers says which kind of safety a post with a reach gives, 'security' or 'rescue' */
const STRUCTS = {
  frontier:  { name: 'Frontier pad', group: 'port', size: 3, cost: 3000, upkeep: 25, settlers: 45, freight: 60, dirt: 6, uses: 0 },
  cargo:     { name: 'Cargo port', group: 'port', size: 4, cost: 6000, upkeep: 70, settlers: 60, freight: 900, dirt: 26, uses: 2 },
  passenger: { name: 'Passenger terminal', group: 'port', size: 4, cost: 9000, upkeep: 150, settlers: 160, freight: 80, tour: 120, dirt: 4, uses: 3 },
  turbine:   { name: 'Wind turbine', group: 'power', size: 1, cost: 500, upkeep: 4, mw: 5, dirt: 0 },
  solar:     { name: 'Solar farm', group: 'power', size: 2, cost: 1200, upkeep: 8, mw: 16, dirt: 0 },      // each world sets its own mw, see WORLDS
  methane:   { name: 'Methane plant', group: 'power', size: 3, cost: 3000, upkeep: 60, mw: 70, dirt: 44 },
  fission:   { name: 'Fission plant', group: 'power', size: 3, cost: 3000, upkeep: 60, mw: 70, dirt: 44 },
  orbital:   { name: 'Orbital solar', group: 'power', size: 3, cost: 8000, upkeep: 140, mw: 200, dirt: 0 },
  fusion:    { name: 'Fusion reactor', group: 'power', size: 4, cost: 15000, upkeep: 260, mw: 420, dirt: 0 },
  heat:      { name: 'Heat plant', group: 'heat', size: 2, cost: 1500, upkeep: 45, uses: 4, heat: 600, dirt: 5 },
  security:  { name: 'Security post', group: 'civic', size: 2, cost: 600, upkeep: 45, uses: .6, reach: 13, covers: 'security' },
  rescue:    { name: 'Rescue station', group: 'civic', size: 2, cost: 600, upkeep: 45, uses: .6, reach: 13, covers: 'rescue' },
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
   be built, how much a plant gives if it differs (mw), the shape of the land, and what the ground is called. The tile kinds stay PLAIN, LAKE and CRAG on every
   world: LAKE is land too low or too weak to build on, which people like to live beside. */
const WORLDS = {
  titan:  { name: 'Titan', on: 'Titan', without: ['solar', 'fission'], land: { lake: .17, crag: .93, river: 'stream' }, words: { plain: 'Open ice', lake: 'Methane lake', crag: 'Ice crag', block: 'Cannot build on methane', near: 'lakeside land', site: 'Level ice near a lake' } },
  moon:   { name: 'The Moon', on: 'the Moon', without: ['turbine', 'methane'], mw: { solar: 16 }, land: { craters: true, river: 'channel' }, words: { plain: 'Open ground', lake: 'Deep crater', crag: 'Rocky hill', block: 'Too deep to build in', near: 'land beside a crater', site: 'Level ground near a crater' } },
  europa: { name: 'Europa', on: 'Europa', without: ['turbine', 'methane'], mw: { solar: 10 }, land: { lake: .11, crag: .94, ridges: true, river: 'cross' }, words: { plain: 'Open ice', lake: 'Thin ice', crag: 'Ice ridge', block: 'The ice is too thin to build on', near: 'land beside thin ice', site: 'Level ice near the blue thin ice' } },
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
const ARCOLOGY_TAX = 12;      // people move out of an arcology when the habitat tax is above this
const TUNNEL = 10;      // a building on a mountain is joined through the rock to power and monorail this many tiles away
const MOUNTAINS = { share: .125, tall: 150, fit: 40 };      // the part of the dry land that is mountain, and the height in pixels the highest peaks come near

/* Which design stands on a plot is design pick(i) % DESIGNS; most designs carry a rooftop greenhouse. BARE lists the ones that do
   not, by zone and level. test/look.js checks both tables against the pictures. */
const DESIGNS = [0, [0, 18, 18, 18, 15, 15], [0, 18, 18, 18, 16, 16], [0, 18, 18, 18, 16, 16]];
const BARE = [0,
  [0, [0, 1, 2, 4, 7, 8, 13, 15, 17], [7, 8, 13, 15, 17], [4, 7, 8, 13, 15, 17], [9], [2, 9]],
  [0, [2, 4, 8, 12, 15], [8, 12, 15], [2, 8, 12, 15, 16], [1, 2, 6, 8, 13], [2, 3, 6, 8, 13]],
  [0, [6, 7, 8, 9, 10, 13, 14, 15], [2, 6, 7, 8, 9, 10, 13, 14], [6, 7, 8, 9, 10, 13, 14, 15], [4, 10], [4, 10]]];
const GREENHOUSE = .8;                    // pollution each tile of rooftop greenhouse takes out of the air

/* Everything the rules say to the player, apart from names that are in the tables above. The ids are the engine's. */
const SAY = {
  why: {      // why something cannot be built
    port: 'Build a spaceport first', lastPort: 'This is your only spaceport', money: 'Not enough credits', roadSteep: 'Too steep for the monorail', wireSteep: 'Too steep for power lines',
    double: 'Already double-decker', noRoad: 'Drag along a monorail to upgrade it', noPipe: 'No pipes here',
  },
  news: {
    worn: 'Neglected monorail track is breaking apart. Raise monorail funding.',
    slump: 'A slump on other worlds: fewer ships are coming, and some residents may leave.',
    boom: 'Trade between worlds is booming. Good times to expand.',
    fun: 'Residents want something to do. Arcades, stadiums, a zoo and more are now under Entertainment.',
    civic: 'Families are asking for schools and hospitals. They bring cleaner, high-tech industry and healthier residents.',
    saved: 'A rescue crew sealed a hull breach in time.',
    lost: 'Hull breach! A building was lost. Rescue stations prevent this.',
  },
  advice: {
    port: 'Choose a site for your first spaceport.',
    zone: 'Zone habitat, commerce and industry near the spaceport, and join them to it by monorail.',
    plant: 'The city needs a power plant. Join it to your zones with power lines.',
    road: 'Some zones have no monorail to the spaceport. Settlers cannot reach them.',
    mw: 'Power is running short and districts are going dark. Build another plant.',
    wire: 'Some zones are cut off from the power grid. Run power lines to them.',
    heatoff: 'The heat plant has no power, so the pipes are cold.',
    heat: `It is too cold here for towers. Build a heat plant and run a pipe from it. One pipe warms every plot within ${HEAT_REACH} tiles.`,
    heatlow: 'Heat is running short, so some buildings are cold. Build another heat plant on the same pipes.',
    heatpipe: `Some buildings are too cold to become towers. Run a heat pipe within ${HEAT_REACH} tiles of them.`,
    debt: 'The city is in debt. Raise taxes, cut funding, or take a loan.',
    loss: 'The city spends more than it earns each month.',
    tax: 'Settlers say the habitat tax is too high.',
    jobsC: 'People need work. Zone more commerce.', jobsI: 'People need work. Zone more industry.',
    ships: 'More people want to come than the spaceport can land. A bigger or second port would help.',
    wantH: 'Settlers are waiting for homes. Zone more habitat.', wantC: 'Residents want more shops and offices. Zone more commerce.', wantI: 'Industry wants room to grow. Zone more industry.',
    dirt: 'Homes are choking on pollution. Keep industry away from habitat.',
    crime: 'Crime is rising. Build a security post.',
    jam: 'The monorail is packed. Upgrade the busiest stretches to double-decker, or bring jobs closer to homes.',
    value: near => `Land value is low, so buildings stay small. Parks and ${near} raise it.`,
    shut: (name, on, reach) => `The ${name} is closed. It needs ${on ? `a monorail to the spaceport within ${reach} tiles` : 'power'}.`,
    empty: (name, on, reach) => `The ${name} is empty. It needs ${on ? `a monorail to the spaceport within ${reach} tiles` : 'power'}.`,
    fun: 'Residents are bored. Build them more places to go under Entertainment.',
    school: share => `Only ${share}% of residents have a school place. Schools bring cleaner, high-tech industry and less crime.`,
    hospital: share => `Only ${share}% of residents have health care. In a healthy city people are happier and more children are born.`,
  },
};

root.Rules = { GAME, SIZE, OLDER_MAPS, SAVE_VERSION, HOLDS, DRAWS, VALUE_NEEDED, STRUCTS, WORLDS, FUN_FROM, TICKET, CIVIC, FUND, TRACK, HEAT_REACH, DOUBLE, PRICE, LOAN, RANKS, ARCOLOGY_TAX, TUNNEL, MOUNTAINS, DESIGNS, BARE, GREENHOUSE, SAY };
if (typeof module !== 'undefined') module.exports = root.Rules;
})(typeof window !== 'undefined' ? window : globalThis);
