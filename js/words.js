/* Spacecity 4092: every word of the panels, and which tools, lists and map layers there are. The engine in js/engine/ui.js lays them out.
   Names, prices and what the rules say are in rules.js. */
(function () {
'use strict';
const { STRUCTS, WORLDS, PRICE, RANKS, REWARDS, DOUBLE, TUNNEL, HEAT_REACH } = Sim, num = n => Math.round(n).toLocaleString('en-US');
const inside = S => S.cliff ? 'in the mountain' : 'inside';
window.Words = {
  zones: ['', 'Habitat', 'Commerce', 'Industry'], powerUnit: 'MW', money: 'credits',
  /* the building list: id, name and price. Buildings from rules.js bring their own name and price */
  tools: [['look', 'Inspect'], ['clear', 'Clear', PRICE.clear], ['road', 'Monorail', PRICE.road], ['double', 'Double-decker', PRICE.road * DOUBLE], ['wire', 'Power line', PRICE.wire], ['pipe', 'Heat pipe', PRICE.pipe], ['hab', 'Habitat', PRICE.zone], ['com', 'Commerce', PRICE.zone], ['ind', 'Industry', PRICE.zone],
    ...['turbine', 'solar', 'methane', 'fission', 'orbital', 'fusion', 'heat', 'security', 'rescue'].map(t => [t]), ['civic', 'Schools, hospitals', 'More'], ['cliff', 'Mountain buildings', 'More'], ['parks', 'Parks', 'More'], ['fun', 'Entertainment', 'More'], ['rewards', 'Rewards', 'More'], ...['frontier', 'cargo', 'passenger'].map(t => [t])],
  /* the buttons that open a list of places to choose from */
  menus: {
    civic: { name: 'Schools and hospitals', text: 'Schools turn industry clean and high-tech, which also pays more tax, and they lower crime. Hospitals make people happier, and more children are born. Both take effect over a few years and serve the whole city. Each building needs power and a monorail within 3 tiles. The designs of one size cost and do the same.', sets: ['school', 'academy', 'university', 'clinic', 'hospital', 'medcenter'].map(t => [STRUCTS[t].name, [t]]) },
    cliff: { name: 'Mountain buildings', text: `These stand only on a mountainside that faces the front. Shafts through the rock join them to the city, so each one needs a monorail and a powered plot or power line within ${TUNNEL} tiles, and no line of its own.`, sets: [['Homes', ['pods', 'terraces', 'gateway']], ['Places to go and to work', ['summit', 'cliffhotel', 'spire']]] },
    parks: { name: 'Parks', text: 'Parks raise the land value around them, which brings taller buildings. Bigger parks reach further.', sets: [['1 by 1', ['garden', 'playground', 'fountain', 'dome']], ['2 by 2', ['pond', 'sculpture', 'courts']], ['3 by 3', ['grand', 'lakepark', 'botanic']]] },
    fun: { name: 'Entertainment', text: 'Happy residents spend money here, and a city with plenty to do draws more settlers. Each place needs power and a monorail within 3 tiles. A mix of different places works best.', sets: [['Music', ['club', 'concert', 'festival']], ['Games and shows', ['arcade', 'gym', 'cinema', 'minigolf', 'zoo']], ['Stadiums', ['football', 'baseball', 'soccer', 'basketball', 'kickball']], ['Museums', ['artmuseum', 'fossils', 'spacemuseum']]] },
    rewards: { name: 'Rewards', text: 'Your city earns these as it grows. They cost nothing to build or keep, and you can have one of each.', sets: [['', REWARDS]] },
  },
  /* what each reward does, for its card */
  perks: { mansion: 'Lifts approval, and the land value around it', statue: 'Lifts approval and land value, and needs no power', elevator: `Lands ${STRUCTS.elevator.settlers} settlers a month and ships goods`, arcology: `Homes for ${num(STRUCTS.arcology.homes)} people, who also work inside` },
  /* what a mountain building is for, in its list */
  inside: S => S.homes ? `Homes for ${num(S.homes)}` : S.jobs ? `Jobs for ${num(S.jobs)}` : S.green ? `Fun for ${num(S.fun)}, lifts land value` : `Fun for ${num(S.fun)}`,
  /* the map layers, in order, and the words at each end of the colour scale where they are not Low and High */
  layers: { value: 'Land value', dirt: 'Pollution', crime: 'Crime', traffic: 'Traffic', power: 'Power', heat: 'Underground heat', tech: 'High-tech industry', access: 'Monorail access' },
  layerEnds: { power: ['On', 'Dark'], access: ['Joined', 'Cut off'], heat: ['Cold', 'Warm'], tech: ['Ordinary', 'High-tech'] },
  near: { rescue: 'Rescue', security: 'Security', school: 'School', hospital: 'Hospital', park: 'Park', fun: 'Entertainment' },
  budget: [['hab', 'Habitat tax', 1], ['com', 'Commerce tax', 1], ['ind', 'Industry tax', 1], ['tickets', 'Entertainment tickets', 2], ['admin', 'Air and water'], ['road', 'Monorail'], ['port', 'Spaceports'], ['power', 'Power plants'], ['heat', 'Heat plants'], ['security', 'Security'], ['rescue', 'Rescue'], ['school', 'Schools'], ['hospital', 'Hospitals'], ['dome', 'Parks'], ['cliff', 'Mountain buildings'], ['venues', 'Entertainment'], ['loan', 'Loan payments']],
  funds: { road: 'Monorail', security: 'Security', rescue: 'Rescue', school: 'Schools', hospital: 'Hospitals' },
  /* the card of whatever was clicked */
  card: {
    far: reach => `Closed. It needs a monorail, joined to the spaceport, within ${reach} tiles.`,
    leaving: tax => `People are moving out. They want a habitat tax of ${tax}% or less.`, waiting: 'Waiting for the next ship of settlers.',
    filling: S => `Settlers are moving in. They live and work ${inside(S)}, and it makes its own air and water.`, full: S => `Full. Its people live and work ${inside(S)}, and it makes its own air and water.`,
    off: { homes: 'No power, so nobody can live here.', jobs: 'No power, so nobody can work here.', closed: 'Closed. It needs power.', port: 'No power, so it is working at a quarter of its capacity.', other: 'No power, so it does nothing.' },
    noPower: 'Needs power', power: 'Power', heat: 'Heat', heats: 'Heats', lands: 'Can land', jobsC: 'Jobs in commerce', jobsI: 'Jobs in industry', trade: 'Off-world economy',
    /* more lines for one type of building */
    extra: (type, city) => type === 'orbital' ? [['Source', city.world === 'titan' ? 'Solar panels in orbit, above the haze' : 'Solar panels in orbit, always in sunlight']] : type === 'solar' ? [['Source', 'Sunlight']] : [],
    plot: (zone, level) => level ? zone + (level > 3 ? ' tower' : ' building') : `Empty ${zone.toLowerCase()} plot`, serveAll: 'Schools and hospitals serve the whole city from any distance.',
    works: 'Industry works', tech: 'High-tech industry', garden: 'Rooftop greenhouse', toPort: 'Spaceport by monorail', noLine: 'No line within 3 tiles',
    needsRoad: 'Needs a monorail line, joined to the spaceport, within 3 tiles.', needsPower: 'Needs power. Join it to a plant with power lines.',
    tooCold: `Too cold to become a tower. It needs a heat pipe within ${HEAT_REACH} tiles, joined to a heat plant.`, coldTower: `This tower is cold, which people dislike. It needs a heat pipe within ${HEAT_REACH} tiles, joined to a heat plant.`,
    road: 'Monorail', double: 'Double-decker monorail', wire: 'Power line', crowded: 'Crowded. Upgrade it to double-decker for twice the room.', stillCrowded: 'Still crowded with two levels. Bring jobs closer to homes, or add a shorter route.', notJoined: 'Not joined to a spaceport.',
    steep: 'Too steep for zones, monorail and power lines. Mountain buildings can stand here, and heat pipes can pass below.',
  },
  /* the start of a new game. ports are the first ones to choose from, in order */
  worlds: { titan: 'A cold moon of Saturn, with methane lakes and thick orange air. Wind turbines work here.', moon: 'Grey plains and deep craters under a black sky, with Earth overhead. Strong sunlight for solar farms.', europa: 'Bright ice crossed by rust-red cracks, with Jupiter filling the sky. Solar farms work, but the sun is weaker.' },
  ports: { frontier: 'A small flow of settlers, and the most money left to build with.', cargo: 'Exports lift industry. It is noisy and dirty, so keep homes away.', passenger: 'Brings settlers fastest, but leaves you little to build with.' },
  start: {
    world: 'Choose a world', worldText: 'None of them has air to breathe, so everyone travels by covered monorail, and tall buildings need heat.', others: 'Other worlds', pickWorld: 'Choose the world for your city.',
    portText: 'People can only come and go by ship, so choose your first spaceport.', pickPort: 'Choose the spaceport that will bring your first settlers.', site: land => `Choose a site. ${land} is good, with room to grow around it.`,
    open: 'The spaceport is open. Lay a monorail line from its edge, then zone land beside it.', replaced: 'Only one city is saved in this version. It is replaced once you place a new spaceport.',
  },
  /* the top of How to play. Saving and controls come after it */
  help: city => `<p>Settlers arrive by ship and stay only if the city works. There are no timers to wait on and nothing to buy.</p>
  <ul><li>Lay a monorail line from the edge of your spaceport.<li>Zone habitat, commerce and industry within 3 tiles of that line. Drag to cover an area.<li>When a line gets crowded, choose Double-decker and drag along it. A second level goes on top and carries twice the riders. While you do this, every line is colored by how crowded it is, from green to red.<li>Build a power plant and join it to your zones. Zones pass power to their neighbors, but the monorail does not, so run power lines across it.<li>Let the city grow, and watch the demand bars to see what to zone next.<li>To grow towers, build a heat plant and run heat pipes underground. A pipe warms every plot within ${HEAT_REACH} tiles on each side, so you do not need one under every plot, and pipes can pass under anything. Buildings without heat still work, but stay small.<li>While you place a school, hospital, security post, rescue station, park or entertainment, the city dims and the ones you already have light up, in yellow if they work and in red if they have no power. The Crime map shows your security posts and how far each one reaches.<li>Click a building, or press and hold it on a phone, to see who lives or works there, its land value, and how far it is from rescue, schools, parks and more. To keep it at its size, press Lock on that card.<li>Keep industry away from homes. Parks, ${WORLDS[city.world].words.near} and security raise land value, which brings taller buildings.<li>Schools and hospitals serve the whole city. Educated residents turn industry clean and high-tech, which happens over a few years.<li>At 500 residents, Entertainment opens in the building list, with music, games, stadiums, museums and a zoo. Each place needs power and a monorail within 3 tiles.<li>As the city grows it earns rewards, one at each rank: ${REWARDS.map(t => `the ${STRUCTS[t].name.toLowerCase()} at ${num(RANKS[STRUCTS[t].rank][0])} people`).join(', ')}. They are free, and you will find them under Rewards.${city.high ? `<li>The mountains are too steep for zones and monorail, which go round them or through a pass. Under Mountain buildings you will find homes, a hotel, offices and an observatory made for the slopes. Each needs a monorail and power within ${TUNNEL} tiles.` : ''}<li>Many buildings grow a rooftop greenhouse. While powered, each one lowers pollution nearby a little.</ul>`,
};
})();
