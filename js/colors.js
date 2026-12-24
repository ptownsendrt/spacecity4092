/* Spacecity 4092: colour schemes. Buildings and ships are drawn in plain colours; each scheme swaps those for a
   bright toy-box set of white or grey, one strong colour, a dark trim, an accent and tinted glass. */
(function () {
'use strict';
/* the plain colours in buildings.js and families.js, grouped by the part they play */
const PART = {
  body: ['#ece3d4', '#f4ecdf'],
  second: ['#d9c4a8', '#e3c48f', '#a9bccb', '#b9b4b8'],
  main: ['#6d8fc4', '#86b7d3', '#a9573a', '#c08a86', '#4f9c8c', '#b8654b', '#a692b4', '#9db59a', '#5673a8', '#c8472f'],
  trim: ['#6d6f86', '#4d6796', '#6b4a66', '#3f4c78', '#4a4258', '#5d5068', '#74845c', '#5b4650', '#4d3b48', '#3f2c38'],
  accent: ['#e06d55', '#c98d3f', '#c77b4e', '#d9a441', '#f2c63c'],
  glass: ['#5fb6bd', '#a9ded0', '#bfeadd'],
  metal: ['#9a9aa6'],
};
/* small fittings that look the same everywhere */
const COMMON = { '#8d6b58': '#b4b9c0', '#7a5a4c': '#a3a8b0', '#7b6a5c': '#b4b9c0', '#94705a': '#b4b9c0', '#836350': '#a9aeb6', '#a48a78': '#c3c7cd', '#7a6f7c': '#b4b9c0', '#7c7a52': '#b4b9c0',
  '#cfc0b0': '#e9ecef', '#a08a86': '#8a919b', '#cdbba8': '#d3d7dc', '#4a3a48': '#3a3f48', '#f0dfc8': '#ffffff', '#b9a59a': '#aab0b8', '#f6e6cd': '#ffffff', '#8c7a78': '#6c737d', '#f3e8d6': '#ffffff', '#56703f': '#2c9440', '#4f6d3f': '#2c9440', '#c9a27c': '#e8b25c', '#8b5a48': '#a8552e', '#5f4b58': '#565c66', '#7dd6c8': '#7be3f5' };
const make = (body, second, main, trim, accent, glass, pane, glow, plate) => {
  const map = { ...COMMON }, v = { body, second, main, trim, accent, glass, metal: '#a7adb6' };
  for (const k in PART) for (const c of PART[k]) map[c] = v[k];
  if (plate) for (const c of ['#8d6b58', '#7a5a4c']) map[c] = plate;
  return { map, pane, glow, ...v };
};
const WHITE = '#f3f5f7', GREY = '#bcc3cb', DARK = '#5a616c', BLACK = '#2a2d34', BLUE = '#1c5fe0', AZURE = '#35b4ec', TEAL = '#0fa9a0', RED = '#e0242b', ORANGE = '#fb7d16', YELLOW = '#ffd21c', LIME = '#b3dc22', GREEN = '#10944a', PINK = '#ff8fc4', MAGENTA = '#d93599', PURPLE = '#7a4fd0', TAN = '#ecd9a0', BROWN = '#a3521f', RUST = '#c8571b', NAVY = '#24428f';
const ICE = '#5fd0ee', AQUA = '#7be3f5', NEON = '#cdf53a', AMBER = '#ffc531', CLEAR = '#a5e6f0';
const LIVERY = {
  azure: make(WHITE, GREY, BLUE, NAVY, YELLOW, AQUA, ICE, '#d8f6ff'),
  ice: make(WHITE, WHITE, AZURE, DARK, ORANGE, AQUA, '#58c8ea', '#cdf3ff'),
  teal: make(WHITE, TEAL, TEAL, DARK, '#ff7d6b', AQUA, CLEAR),
  orange: make(ORANGE, DARK, ORANGE, DARK, WHITE, ICE, ICE, '#d8f6ff'),
  lime: make(WHITE, LIME, LIME, DARK, ORANGE, AQUA, ICE),
  mtron: make(RED, WHITE, RED, BLACK, NEON, NEON, NEON, '#dcff5a', '#9298a1'),          // red and black under neon-green canopies
  night: make(BLACK, DARK, BLACK, '#3a3e47', YELLOW, AMBER, AMBER, '#ffe04a', '#9298a1'),
  diner: make(YELLOW, YELLOW, RED, BROWN, RED, AQUA, '#6b4630', '#ffd98a'),
  red: make(WHITE, WHITE, RED, DARK, YELLOW, AQUA, CLEAR),
  candy: make(WHITE, PINK, MAGENTA, PURPLE, YELLOW, '#c7a5f5', '#8fd8f2', '#ffc2e8'),
  party: make(AZURE, YELLOW, MAGENTA, NAVY, YELLOW, YELLOW, '#ffe04a', '#ffe98a'),
  green: make(WHITE, GREY, GREEN, BLACK, LIME, CLEAR, '#8edb6a', '#d7ff8a'),
  city: make(TAN, TAN, RUST, BROWN, TEAL, AQUA, '#8a5a34', '#ffc56e'),
  brick: make(RUST, TAN, RUST, BLACK, '#ff3b30', AQUA, '#5fd0ee', '#ffb0e0'),
  slab: make(GREY, WHITE, '#8f98a4', DARK, RED, LIME, '#a4d62c', '#d7ff5a'),
  tank: make(YELLOW, GREY, BLUE, DARK, YELLOW, ICE, ICE),
  rocket: make(WHITE, WHITE, GREY, DARK, BLUE, ICE, '#3f7ff0'),
  cliff: make(WHITE, GREY, ORANGE, DARK, ORANGE, AQUA, '#3f9fd0', '#ffcf7d'),      // the buildings on the mountains: clear blue glass by day, amber light by night
  works: make(YELLOW, GREY, YELLOW, BLACK, RED, AMBER, '#ff9a2e'),
};
/* which schemes a zone uses, dealt out so that neighbouring designs never share one */
const DEAL = {
  1: ['ice', 'teal', 'orange', 'lime', 'azure', 'candy', 'city', 'red', 'slab', 'mtron'],
  2: ['azure', 'diner', 'party', 'slab', 'red', 'teal', 'brick', 'candy', 'green', 'night', 'mtron'],
  3: ['mtron', 'tank', 'works', 'orange', 'night', 'rocket', 'green', 'azure', 'red'],
};
Object.assign(Art, { LIVERY, livery: (z, lvl, k) => LIVERY[DEAL[z][(k * 3 + lvl * 2 + (k / DEAL[z].length | 0)) % DEAL[z].length]] });
})();
