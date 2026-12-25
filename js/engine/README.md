# The city engine

A city-building game without a theme. A game gives it rules, words and pictures. It has no build step: `index.html` loads plain scripts, in this order.

| Script | Whose | What it sets up |
|---|---|---|
| `rules.js` | game | `Rules`: buildings, worlds, prices, balance and messages |
| `engine/sim.js` | engine | `Engine.sim(rules)`, which returns the working game |
| `old-saves.js` | game | `Rules.openOld(save, Sim)`, only once a game has older saves to open |
| `sim.js` | game | `Sim = Engine.sim(Rules)`. The server and the tests load this one too |
| `engine/draw.js`, `engine/sets.js`, `engine/rock.js` | engine | `Art`: the drawing kit, the sets of buildings, and mountains if the game has them |
| pictures | game | fills in `Art`, see below |
| `words.js` | game | `Words`: every word of the panels, and which tools, lists and layers there are |
| `engine/view.js` | engine | `View`, the map |
| `effects.js` | game | extends `View` with movement and weather. Optional |
| `engine/cloud.js`, `engine/ui.js` | engine | accounts and saves, then the panels and the clock. `ui.js` starts the game |

Spacecity's own `js/rules.js`, `js/words.js` and `js/effects.js` are complete examples, and `test/castle-rules.js` is the smallest set of rules that plays.

## Rules

Every field is commented in Spacecity's `js/rules.js`. What matters most for a new game:

- `GAME`: `id` starts the name of every save in a player's browser, so two games need different ones and it can never change. `short` names the database, `port` is where the server listens. `year` is the first year on the clock. `bumps`, if given, is the number the rock pattern of the mountains comes from; without it that is `year`.
- `POWER: false` or `HEAT: false` leaves that system out: every plot counts as having it, and its tools and panels can be left out too.
- `JOINED: true` closes every building placed by hand, power plants and parks too, unless a road to the entrance is within reach. Without it only the ones that people visit, live or work in need one.
- `STRUCTS`: a building does its job by its fields, not by its name. `group: 'port'` brings people in, `mw` makes power, `heat` makes heat, `covers` with `reach` gives `security` or `rescue`, `teach` and `heal` serve residents, `fun` entertains, `green` lifts land value, `homes` and `jobs` hold people, `rank` makes it a reward, `cliff` puts it on a slope. A group the engine does not know is only paid for, on the `other` line of the budget.
- `WORLDS`: at least one. With only one, the game skips that choice.
- `MOUNTAINS.share: 0` for no mountains. A world can have a share of its own, as `mountains`. `card.mountain` in `Words` is what the card calls them, and `SAY.why.cliff` is said when a building for a slope is put anywhere else.
- `SAY` holds messages by the engine's own ids. An id such as `ships` says what happened (too few arrivals), not which words to use.
- Zones are always homes, shops and industry (1, 2, 3). `road`, `double`, `wire` and `pipe` are the engine's names for the things that are laid in lines.

## As an app on a phone

A game with `js/app/manifest.json` can be put on a phone's home screen. The folder also needs `icon-180.png` for iPhone, `icon-192.png`, and the icons the
manifest names. The server hands them out and links them from the page. A game without the folder works as before. `index.html` needs `viewport-fit=cover`.

## Pictures

- `Art.kit`: `small` (levels 1 to 3), `large` (levels 4 and 5, two tiles wide) and `tech` (improved industry) as lists of painters, `structs` as `[headroom, painter]`, and `HEAD`. The number of designs must match `DESIGNS` in the rules.
- `Art.LIVERY`, `Art.livery(zone, level, design)`, `Art.coat(type)`, `Art.planted(type)`: colour schemes. See `js/colors.js`. A scheme needs `map`, `body`, `glass`, `pane` and `glow`.
- `Art.LOOKS`, one for each world, and `Art.look`, the first of them: ground, sky, colours and light. See `js/worlds.js`.
- `Art.ZONE`, `Art.zone()`, `Art.crag()`, `Art.decor()`, `Art.wire()` if there is power, and `Art.road(mask, bridge)` unless the game paints roads itself in `View.track()`.
- `Art.PIPES`: colours for the pipes and their layer, if they carry something other than heat. See `PIPES` in `js/engine/view.js`. `card.heated` in `Words` is then the pair of words for a plot with and without it.
- `dim` and `dusk` in a look: how colours change at night, and the red, green and blue laid over the ground then. Without them a night is violet. What still shines then is up to the look: `glow` on the canvas that `ground` returns is a second one laid over the dark, and `glow(h, u, v)` in `rock` gives the colour of a spot on a mountain, or nothing.
- Raised decks, on which plots stand above roads, wires, wild ground and lakes: a game that wants them gives `deck`, `deckLake` and the monthly `deckKeep` in `PRICE`, a `deck` tool, `why.deck` and `why.onDeck` in `SAY`, `deck` and `deckWhy` in `card`, `Art.DECK` (how high they are, in pixels) and `deck` in `View`, which paints one.
- `between` in `View`: paints what joins a tile to the ones behind it, such as a tube between two buildings.
- `after` in `View`: paints over a finished building, and can say that it has shown why the building is closed.
- `Art.LAYERS`: map layers of the game's own, by the ids it also names in `Words.layers`: how to work out a tile's value from 0 to 1 (or -1 for none), three colours, and the kind of building to point out.
- `card.also(city, tile)` in `Words`: what a game adds to the card of a building, as `rows`, `why`, `state` and `button`. `card.press(city, tile)` is what that button does, and returns what to say about it.
- `start.options` in `Words`: switches on the card for a new city, as lists of id, name and text. Each sets the field of that name on the city, and is on unless the player turns it off.
- `Art.icon()`: pictures for tools that are not a building. Without it they get a plain sign.

## Keeping it shared

The engine is changed in the Spacecity repository only, and `tools/copy-engine.sh` puts it into other games. Before a change goes in, all of Spacecity's tests must pass,
`test/engine.test.js` included. Anything only one game needs belongs in that game, or in a field of the rules that the others can leave out.
`server/` is part of the engine too. It reads the game's name and port from `js/rules.js`.
