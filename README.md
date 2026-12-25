# Spacecity 4096

The game was first called Spacecity 4092. The repository, the save names, the port and the package keep that number on purpose: browsers and the server find things by it.

Open `index.html` in a browser. There is no build step and nothing to install.

The code is in two parts. **`js/engine/` and `server/` are the engine**, shared with other games such as CastleCity 1024. Nothing in them may
mention space, monorails, worlds or prices; `test/engine.test.js` checks that. **Everything else in `js/` is Spacecity itself.**
`js/engine/README.md` explains the engine and what a game has to give it.

The engine:

- `js/engine/sim.js`: how a city grows, moves, pays and is saved. No drawing code, so it also runs on the server.
- `js/engine/draw.js`, `sets.js` and `rock.js`: the drawing kit, the sets of buildings, and mountains.
- `js/engine/view.js`: the angled map, light, shadows, map layers and minimap.
- `js/engine/ui.js` and `cloud.js`: tools, panels and the game clock; accounts and online saves.

Spacecity:

- `js/rules.js`: every building, world, price and balance number, and what the rules say to the player.
- `js/words.js`: the words of the panels, and which tools, lists and layers there are.
- `js/old-saves.js`: opens cities from older versions. `js/sim.js` puts the engine and the rules together.
- `js/titan.js` and `js/worlds.js`: how Titan, the Moon and Europa look, and the two plants that only stand on the last two. What differs in the rules is `WORLDS` in `js/rules.js`.
- `js/colors.js`: colour schemes. `js/icons.js`: pictures for the tools.
- `js/buildings.js`: every building, spaceport and rock, painted by code, by day and by night.
- `js/families.js` and `js/landmarks.js`: more building families, one kind of architecture each, at every size.
- `js/places.js`: parks and entertainment. `js/civic.js`: schools, hospitals and the high-tech works.
- `js/rewards.js`: the buildings a city earns at each rank. Their rules are the `rank` entries of `STRUCTS` in `js/rules.js`.
- `js/mountains.js`: the rock of each world, and the buildings that stand on the slopes.
- `js/rail.js`: the monorail and its trains. `js/ships.js`: the fleet of 20 ships.
- `js/effects.js`: what moves on the map, and the weather.
- `test/`: `node --test test/sim.test.js test/engine.test.js` runs the rules tests; `node test/bot.js` prints 20-year balance runs. `node test/online.js` and
  `node test/phone.js` play in a real browser, with accounts and as an app on a phone (Playwright).

The city saves itself as it is played: in the browser, and for signed-in players on the server too (`js/engine/cloud.js`). Save
points are separate copies. `Cloud.brief()` is the autosave note in the bottom right corner.

On a phone the game can be put on the home screen as an app. `js/app/` holds its `manifest.json` and icons, which `tools/icon.js` paints from the
game's own buildings; they are under `js/` because the server's updater only copies that folder. The server adds the links to them to the page.
There is no offline copy (service worker) on purpose, so every start loads the newest version. An app sleeps instead of closing, so `Cloud.wake()`
looks for a newer version and a newer copy of the city after a minute or more away. On iPhone the app shares no sign-in with Safari, so the sign-in
email also has a six-digit code (`codes` in `server/store.js`) that works only in the browser or app that asked for it.

A new game starts by choosing Titan, the Moon or Europa. Titan has wind turbines and the methane plant; the Moon and Europa have
solar farms and the fission plant.

Schools and hospitals serve the whole city. `learning` and `health` in the save (0 to 1, missing means 0) follow the share of
residents served, a little each month; the numbers are in `CIVIC` in `js/rules.js`. `City.tech()` says which industry plots are
high-tech. A city without schools or hospitals plays exactly as it did before they existed.

Each size of school and hospital comes in three designs, named in `looks` in `js/rules.js` and painted in `js/civic.js`. They cost
and do the same. A building keeps its design as `look`, 0 to 2; a building with no `look` has the first one.

A click, a right click, or a finger held still on a building opens its card (`look()` in `js/engine/ui.js`), with its picture, numbers and the distances from
`City.nearest()`. The button on it locks the building at its size (`City.toggleLock()`). Nothing on the map shows a lock. `lock` in the save holds the largest level each plot may
reach, 0 or missing for no lock.

`road` in the save holds the levels of monorail on each tile: 0, 1, or 2 for a double-decker, which has twice the capacity and upkeep. The
upgrade costs `DOUBLE` times a new line. `Art.rail2()` paints it, and trains run on both levels.

`View.focus` is the kind of building being placed, from `View.kin()`. `spotlight()` in `js/engine/view.js` dims the city and lights up the ones it
already has. The Crime layer lights up the security posts the same way, without dimming.

New cities get one mountain range (`City.addMountains()`), at the back left, the back right or down the middle, on `MOUNTAINS.share` of
the dry land. It is terrain kind `RIDGE`. `City.relief()` works out the height of every tile corner from `terr` and the seed, so heights
are not saved: changing it changes how existing cities look. Only the `cliff` buildings of `STRUCTS` stand there, where `City.sits()`
finds the slope good enough, and they reach power and monorail within `TUNNEL` tiles. Cities from before have no mountains.

The map is 136 tiles wide (`SIZE` in `js/rules.js`). It was 64 at first (save version 1), then 96 (versions 2 and 3); saves are now
version 4. `js/old-saves.js` puts a city from a smaller map in the middle of the new one. To change the size again, add the old
one there and to `OLDER_MAPS`, raise `SAVE_VERSION`, and keep a save from before, like `test/old-96.json`.

## Sharing the engine

This repository is the home of the engine. Change it here, never in another game's copy. `bash tools/copy-engine.sh /path/to/castlecity` puts the
current engine into the other game and notes the commit in its `ENGINE` file; that game then runs its own tests and goes live when it is ready.
So an engine change never reaches another game by surprise. With `--check` before the folder, it only says whether that copy still matches the commit it came from.

## Working on it and going live

- `main` is the current work. `live` is what the server runs. The server follows `live` and updates itself within about a minute.
- To go live: commit to `main`, then `NODE=/path/to/node24 bash deploy/go-live.sh`. It runs the tests, moves `live`, and waits until the site shows the new version.
- To take a version back: `git revert` it on `main` and go live again. Never take back a change to the save format (`SAVE_VERSION` in `js/rules.js`) that way: older code cannot open newer saves. The same goes for a building type or a kind of terrain: a city that has one cannot open without it.
- The game answers at two addresses: `BASE_URL` and `OTHER_URLS` in `/etc/spacecity.env`. `site()` in `server/server.js` picks the one a visitor used.
- `deploy/` holds the server setup. `deploy/SETUP.md` is the guide. Changes to the `.service` and `.timer` files, or to `deploy/auto-update/`, do not apply themselves: the owner has to run a command on the server.
- The database only moves forward (`TABLES` in `server/store.js`), so a new step must not break the version before it.
- `server/node_modules` is committed on purpose, so the server never installs packages.
- Never commit `/etc/spacecity.env`, keys or databases.
