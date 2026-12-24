# Spacecity 4092

Open `index.html` in a browser. There is no build step and nothing to install.

- `js/sim.js`: the city simulation, with prices and balance numbers at the top. No drawing code, so it can also run on a server.
- `js/art.js`: the drawing kit, the ground and the sky.
- `js/buildings.js`: every building, spaceport, road, ship and rock, painted by code, by day and by night.
- `js/places.js`: parks and entertainment.
- `js/rewards.js`: the buildings a city earns at each rank. Their rules are the `rank` entries of `STRUCTS` in `js/sim.js`.
- `js/worlds.js`: how the Moon and Europa look, and the two plants that only stand there. What differs in the rules is `WORLDS` in `js/sim.js`.
- `js/families.js`: more building families, one kind of architecture each, at every size.
- `js/civic.js`: schools, hospitals and the high-tech works.
- `js/mountains.js`: the mountains, and the buildings that stand on their slopes.
- `js/ships.js`: the fleet of 20 ships.
- `js/view.js`: the angled map, weather, light, shadows, ships, map layers and minimap.
- `js/ui.js`: tools, panels, saving and the game clock.
- `test/`: `node --test test/sim.test.js` runs the rules tests; `node test/bot.js` prints 20-year balance runs.

The city saves itself as it is played: in the browser, and for signed-in players on the server too (`js/cloud.js`). Save
points are separate copies. `Cloud.brief()` is the autosave note in the bottom right corner.

A new game starts by choosing Titan, the Moon or Europa. Titan has wind turbines and the methane plant; the Moon and Europa have
solar farms and the fission plant.

Schools and hospitals serve the whole city. `learning` and `health` in the save (0 to 1, missing means 0) follow the share of
residents served, a little each month; the numbers are in `CIVIC` in `js/sim.js`. `City.tech()` says which industry plots are
high-tech. A city without schools or hospitals plays exactly as it did before they existed.

Each size of school and hospital comes in three designs, named in `looks` in `js/sim.js` and painted in `js/civic.js`. They cost
and do the same. A building keeps its design as `look`, 0 to 2; a building with no `look` has the first one.

A click or right click on a building opens its card (`look()` in `js/ui.js`), with its picture, numbers and the distances from
`City.nearest()`. The button on it locks the building at its size (`City.toggleLock()`). Nothing on the map shows a lock. `lock` in the save holds the largest level each plot may
reach, 0 or missing for no lock.

`road` in the save holds the levels of monorail on each tile: 0, 1, or 2 for a double-decker, which has twice the capacity and upkeep. The
upgrade costs `DOUBLE` times a new line. `Art.rail2()` paints it, and trains run on both levels.

`View.focus` is the kind of building being placed, from `View.kin()`. `spotlight()` in `js/view.js` dims the city and lights up the ones it
already has. The Crime layer lights up the security posts the same way, without dimming.

New cities get one mountain range (`City.addMountains()`), at the back left, the back right or down the middle, on `MOUNTAINS.share` of
the dry land. It is terrain kind `RIDGE`. `City.relief()` works out the height of every tile corner from `terr` and the seed, so heights
are not saved: changing it changes how existing cities look. Only the `cliff` buildings of `STRUCTS` stand there, where `City.sits()`
finds the slope good enough, and they reach power and monorail within `TUNNEL` tiles. Cities from before have no mountains.

The map is 136 tiles wide (`N` in `js/sim.js`). It was 64 at first (save version 1), then 96 (versions 2 and 3); saves are now
version 4. `City.enlarge()` puts a city from a smaller map in the middle of the new one. To change the size again, add the old
one there and to `pick()`, raise `SAVE_VERSION`, and keep a save from before, like `test/old-96.json`.

## Working on it and going live

- `main` is the current work. `live` is what the server runs. The server follows `live` and updates itself within about a minute.
- To go live: commit to `main`, then `NODE=/path/to/node24 bash deploy/go-live.sh`. It runs the tests, moves `live`, and waits until the site shows the new version.
- To take a version back: `git revert` it on `main` and go live again. Never take back a change to the save format (`SAVE_VERSION` in `js/sim.js`) that way: older code cannot open newer saves. The same goes for a building type or a kind of terrain: a city that has one cannot open without it.
- The game answers at two addresses: `BASE_URL` and `OTHER_URLS` in `/etc/spacecity.env`. `site()` in `server/server.js` picks the one a visitor used.
- `deploy/` holds the server setup. `deploy/SETUP.md` is the guide. Changes to the `.service` and `.timer` files, or to `deploy/auto-update/`, do not apply themselves: the owner has to run a command on the server.
- The database only moves forward (`TABLES` in `server/store.js`), so a new step must not break the version before it.
- `server/node_modules` is committed on purpose, so the server never installs packages.
- Never commit `/etc/spacecity.env`, keys or databases.
