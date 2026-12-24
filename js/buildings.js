/* Spacecity 4092: every building, spaceport, road and ship, painted with the kit in art.js.
   Coordinates are in tiles across the footprint, heights in pixels. Paint back to front. */
(function () {
'use strict';
const { sprite, tone, rng, HW, HH } = Art;
const LIT = '#ffd98a', GLASS = '#5fb6bd', ICE = '#ece3d4', BONE = '#d9c4a8', SLATE = '#6d6f86', BLUE = '#6d8fc4', DEEP = '#4d6796', SKYB = '#86b7d3', OCHRE = '#c98d3f', RUST = '#a9573a', CORAL = '#e06d55', PLATE = '#8d6b58', DUSK = '#5d5068', TEAL = '#7df0e0', COPPER = '#c77b4e', STEEL = '#9a9aa6';
const ZONE = ['', '#58c79b', '#7aa0f5', '#f2c63c'];

function lot(p, n, c = PLATE, o = {}) {
  p.flat(.02, .02, n - .02, n - .02, tone(c, -.42)); p.flat(.05, .05, n - .05, n - .05, c, 1); p.flat(.1, .1, n - .1, n - .1, tone(c, .09), 1);
  if (!p.log) {                            // paving slabs, worn in places, with a kerb, drains and painted edges
    const m = n * 8, A = p.at.bind(p), k = (n - .2) / m; for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const q = p.f(); if (q > .28 && q < .8) continue; const a = .1 + i * k, b = .1 + j * k; p.veil([A(a, b, 1), A(a + k, b, 1), A(a + k, b + k, 1), A(a, b + k, 1)], q < .28 ? p.lo(.03 + q * .26) : p.hi((q - .78) * .9)); }
    const L = []; for (let i = 1; i < m; i++) { L.push([A(.1 + i * k, .1, 1), A(.1 + i * k, n - .1, 1)], [A(.1, .1 + i * k, 1), A(n - .1, .1 + i * k, 1)]); } p.hair(L, p.lo(.2), .24); p.hair(L.map(s => s.map(e => [e[0], e[1] + .28])), p.hi(.16), .2);
    p.hair([[A(.075, n - .075, 1), A(n - .075, n - .075, 1), A(n - .075, .075, 1)]], p.hi(.5), .35); for (let i = 0; i < n * 2; i++) { const [x, y] = p.f() < .5 ? A(.2 + p.f() * (n - .4), n - .16, 1) : A(n - .16, .2 + p.f() * (n - .4), 1); p.g.beginPath(); p.g.ellipse(x, y, 1.1, .55, 0, 0, 7); p.g.fillStyle = p.lo(.45); p.g.fill(); p.hair([[[x - .7, y], [x + .7, y]], [[x - .5, y - .22], [x + .5, y - .22]], [[x - .5, y + .22], [x + .5, y + .22]]], p.hi(.4), .14); }
  }
  if (o.lights !== false) for (let i = 0; i < n * 2; i++) { p.lamp(.25 + i / 2, n - .07, 2, LIT, .55); p.lamp(n - .07, .25 + i / 2, 2, LIT, .55); }
  p.line([p.at(.05, n - .05, 1.4), p.at(n - .05, n - .05, 1.4), p.at(n - .05, .05, 1.4)], tone(c, .45), .7);
  if (o.life !== false) { for (let i = 0; i < 5 * n; i++) { const k = .1 + p.r() * (n - .2), e = n - .06 - p.r() * .04; p.r() < .5 ? p.person(k, e, ['#f3e8d6', '#e06d55', '#7df0e0', '#f2c63c'][p.r() * 4 | 0]) : p.person(e, k); }
    for (let i = 0; i < n; i++) { const k = .15 + p.r() * (n - .35); p.r() < .6 ? p.box(k, n - .12, k + .09, n - .07, 1, 3, '#56703f', { lip: 0 }) : p.box(n - .13, k, n - .07, k + .08, 1, 4, STEEL, { lip: 0 }); } }
}
const door = (p, u, v, w = .12) => { p.box(u, v, u + w, v + .1, 1, 6, BONE, { lip: 0 }); const a = p.at(u + w * .2, v + .1, 1), b = p.at(u + w * .8, v + .1, 1); p.poly([a, b, [b[0], b[1] - 4], [a[0], a[1] - 4]], p.dark ? '!#fff0c4' : '#3f2c38'); };
const pane = (win, o) => ({ win, ...o });
const HWIN = pane('#5c5470', { gap: 5.4, pw: 3.4 }), WARM = pane('#7d5a50', { gap: 5.4, pw: 3.6, glow: '#ffc56e' }), CWIN = pane('#a9d3e6', { gap: 4.2, pw: 3, fill: .7, wide: .8, lit: .5, glow: '#ffe6ad' }), COOL = pane('#3f5583', { gap: 4.4, pw: 3, fill: .64, lit: .5, glow: '#c9f2f5' }), IWIN = pane('#6e3f2d', { gap: 7, pw: 5, lit: .4, glow: '#ffb45e' });

/* ---- one tile, levels 1 to 3 ---- */
const small = {
  1: [
    [ // first shelters: buried pods, long halls and greenhouses
      p => { lot(p, 1); p.dome(.42, .4, .28, 15, ICE, 1, { win: DUSK, rows: 2 }); p.vault(.5, .52, .84, .72, 1, 6, BONE, { win: DUSK }); p.bed(.14, .7, .42, .88, 1); p.rover(.62, .82); },
      p => { lot(p, 1); p.dome(.3, .3, .19, 11, BONE, 1, { win: DUSK, rows: 1 }); p.dome(.7, .36, .2, 12, ICE, 1, { win: DUSK, rows: 1 }); p.tube([.36, .42, 4], [.44, .62, 4], BONE, 4); p.dome(.46, .7, .22, 13, '#a9ded0', 1, { glass: 1 }); p.mast(.7, .36, 13, 22); },
      p => { lot(p, 1); p.vault(.12, .14, .84, .42, 1, 9, ICE, { win: DUSK }); p.vault(.12, .5, .7, .76, 1, 8, BONE, { win: DUSK }); door(p, .72, .62); p.dish(.84, .84, 1, 4); },
      p => { lot(p, 1); p.box(.14, .16, .8, .5, 1, 9, BONE, { ...WARM, roof: 2 }); p.dome(.34, .32, .13, 7, '#a9ded0', 9, { glass: 1 }); p.bed(.16, .62, .52, .86, 1); p.turn(.74, .72, [[1, .11], [9, .11]], ICE, { bands: [4, 7] }); },
      p => { lot(p, 1); for (const [u, v] of [[.3, .28], [.68, .3], [.3, .68], [.7, .7]]) { p.turn(u, v, [[1, .15], [5, .16]], tone(BONE, -.05), { win: DUSK, gap: 4 }); p.dome(u, v, .155, 7, u > .5 ? ICE : COPPER, 5, { ribs: 5 }); } p.pipe([[.42, .3, 4], [.56, .3, 4]], ICE); },
    ],
    [ // terraces and stacked decks
      p => { lot(p, 1); p.box(.12, .12, .86, .56, 1, 13, BONE, { ...WARM, bands: [7] }); p.box(.12, .12, .6, .42, 13, 23, ICE, { ...HWIN, roof: 2 }); p.dome(.5, .74, .2, 11, '#a9ded0', 1, { glass: 1 }); p.bed(.64, .16, .84, .5, 13); door(p, .74, .6); },
      p => { lot(p, 1); p.turn(.34, .36, [[1, .24], [24, .19]], ICE, { ...HWIN, bands: [12] }); p.dome(.34, .36, .19, 9, GLASS, 24, { base: ICE }); p.turn(.7, .66, [[1, .2], [13, .18]], BONE, WARM); p.dome(.7, .66, .18, 8, COPPER, 13); p.tube([.42, .46, 9], [.62, .58, 9], ICE); p.bed(.14, .74, .42, .88, 1); },
      p => { lot(p, 1); for (let i = 0; i < 4; i++) p.turn(.5, .5, [[1 + i * 7, .38 - i * .07], [6 + i * 7, .37 - i * .07]], i % 2 ? BONE : ICE, { ...HWIN, gap: 5, sill: 1.5, bands: [5.6 + i * 7] }); p.dome(.5, .5, .13, 8, '#a9ded0', 27, { glass: 1 }); },
      p => { lot(p, 1); p.vault(.1, .1, .88, .4, 12, 9, ICE, { win: DUSK }); p.box(.1, .1, .88, .4, 1, 12, BONE, WARM); p.box(.12, .52, .46, .88, 1, 17, COPPER, { ...WARM, roof: 2 }); p.dome(.7, .72, .16, 9, ICE, 1, { win: DUSK, rows: 1 }); },
      p => { lot(p, 1); p.box(.14, .14, .5, .5, 1, 27, ICE, { ...HWIN, bands: [9, 18], roof: 1 }); p.box(.52, .2, .88, .56, 1, 18, BONE, { ...WARM, roof: 2 }); p.box(.2, .54, .6, .88, 1, 11, tone(COPPER, .15), WARM); p.bed(.24, .58, .56, .84, 11); },
    ],
    [ // slim towers, wide at the crown because low gravity allows it
      p => { lot(p, 1); p.turn(.5, .5, [[1, .39], [7, .36]], BONE, { ...WARM, gap: 5 }); p.turn(.5, .5, [[7, .25], [26, .21], [46, .29]], ICE, { ...HWIN, bands: [20, 34, 46] }); p.dome(.5, .5, .28, 12, '#a9ded0', 46, { glass: 1, base: ICE }); },
      p => { lot(p, 1); p.sail(.12, .74, .42, .2, 1, [30, 52, 44, 58], ICE, HWIN); p.turn(.66, .7, [[1, .18], [24, .15]], BONE, { ...WARM, bands: [12, 24] }); p.dome(.66, .7, .14, 7, COPPER, 24); p.bed(.14, .62, .42, .86, 1); },
      p => { lot(p, 1); p.box(.12, .14, .48, .82, 1, 40, BONE, { ...WARM, bands: [14, 27], roof: 2 }); p.tube([.4, .5, 24], [.66, .5, 24], ICE, 4); p.turn(.7, .52, [[1, .2], [52, .15]], ICE, { ...HWIN, bands: [24, 38] }); p.dome(.7, .52, .15, 8, GLASS, 52); p.mast(.7, .52, 60, 70); },
      p => { lot(p, 1); p.turn(.5, .5, [[1, .2], [16, .17]], STEEL, { fins: 7 }); for (let i = 0; i < 4; i++) p.turn(.5, .5, [[14 + i * 9, .25 + i * .035], [21 + i * 9, .27 + i * .035]], i % 2 ? BONE : ICE, { ...HWIN, gap: 5, sill: 1.6, bands: [21 + i * 9] }); p.disc(.5, .5, .3, '#56703f', 48.6); for (let i = 0; i < 7; i++) p.tree(.32 + p.r() * .36, .32 + p.r() * .36, 48.6, .9); },
      p => { lot(p, 1); p.box(.16, .16, .84, .84, 1, 12, BONE, WARM); p.box(.24, .24, .76, .76, 12, 32, ICE, { ...HWIN, bands: [22] }); p.bed(.28, .6, .74, .74, 32); p.box(.3, .3, .62, .58, 32, 48, tone(ICE, -.06), HWIN); p.dome(.46, .44, .12, 8, GLASS, 48); },
    ],
  ],
  2: [
    [ // depots, markets and diners
      p => { lot(p, 1); p.box(.12, .16, .86, .7, 1, 10, BLUE, { ...CWIN, sill: 2 }); p.flat(.1, .7, .88, .84, CORAL, 7, tone(CORAL, .5), .6); p.sign(.3, .3, 12, 13, 8, CORAL); p.gear(.5, .2, .84, .6, 10, 3); p.rover(.2, .86, OCHRE); },
      p => { lot(p, 1); p.turn(.5, .48, [[1, .24], [7, .22]], SLATE, CWIN); p.turn(.5, .48, [[7, .37], [9.5, .4], [12, .3]], ICE, { fins: 9 }); p.dome(.5, .48, .17, 7, GLASS, 12); p.mast(.5, .48, 19, 32, '#7df0e0'); p.rover(.7, .84); p.rover(.16, .8, BLUE); },
      p => { lot(p, 1); p.vault(.1, .14, .88, .5, 1, 13, SKYB, { win: DEEP }); for (let i = 0; i < 4; i++) { const u = .14 + i * .18; p.box(u, .64, u + .13, .82, 1, 4, BONE, { lip: 0 }); p.flat(u - .01, .62, u + .14, .85, [CORAL, OCHRE, GLASS, BLUE][i], 7.5); } p.sign(.8, .26, 15, 10, 7, '#7aa0f5'); },
      p => { lot(p, 1); p.box(.12, .12, .5, .84, 1, 9, ICE, { ...COOL, roof: 2 }); p.box(.54, .3, .88, .84, 1, 14, DEEP, { ...CWIN, roof: 1 }); p.sign(.3, .5, 10, 14, 9, '#5fd8c4'); },
      p => { lot(p, 1); p.dome(.46, .44, .33, 17, SKYB, 1, { win: DEEP, rows: 3 }); p.box(.4, .72, .74, .84, 1, 6, ICE, COOL); p.sign(.8, .5, 3, 9, 12, '#f2a63c'); },
    ],
    [
      p => { lot(p, 1); p.box(.1, .1, .88, .88, 1, 11, ICE, { ...COOL, bands: [6] }); p.box(.18, .18, .72, .72, 11, 29, BLUE, { ...CWIN, roof: 3 }); p.sign(.78, .8, 12, 9, 7, CORAL); },
      p => { lot(p, 1); p.turn(.5, .5, [[1, .38], [24, .3]], BLUE, { ...CWIN, bands: [1.5, 12, 24], fins: 0 }); p.disc(.5, .5, .2, DEEP, 24, '#fff0d6', 1); p.mast(.38, .38, 24, 40); },
      p => { lot(p, 1); p.sail(.1, .84, .44, .26, 1, [18, 26, 38], SKYB, { ...CWIN, win: DEEP }); p.box(.14, .54, .78, .86, 1, 13, ICE, { ...COOL, roof: 3 }); },
      p => { lot(p, 1); p.box(.12, .14, .5, .84, 1, 31, SLATE, { ...CWIN, ribs: 5, roof: 2 }); p.box(.5, .28, .88, .84, 1, 16, BLUE, { ...CWIN, roof: 1 }); p.dish(.7, .52, 16, 5); p.sign(.3, .86, 10, 9, 13, '#5fd8c4'); },
      p => { lot(p, 1); p.turn(.36, .36, [[1, .25], [30, .22]], DEEP, { ...CWIN, bands: [15, 30] }); p.turn(.68, .66, [[1, .22], [20, .24]], ICE, { ...COOL, bands: [20] }); p.disc(.68, .66, .15, '#5b4650', 20, '#f2c63c', 1); p.tube([.44, .44, 14], [.6, .58, 14], ICE); },
    ],
    [
      p => { lot(p, 1); p.box(.1, .1, .9, .9, 1, 10, ICE, COOL); p.box(.2, .2, .8, .8, 10, 44, BLUE, { ...CWIN, bands: [27] }); p.box(.3, .3, .7, .7, 44, 54, DEEP, { ...CWIN, roof: 2 }); p.mast(.5, .5, 54, 70); },
      p => { lot(p, 1); p.turn(.5, .5, [[1, .38], [18, .27], [56, .35]], SKYB, { ...CWIN, win: DEEP, bands: [18, 37, 56] }); p.disc(.5, .5, .24, '#5b4650', 56, '#f2c63c', 1.2); p.lamp(.5, .2, 57, '#ff5a4d', 1); },
      p => { lot(p, 1); p.sail(.1, .88, .36, .22, 1, [66, 48, 30], SKYB, { ...CWIN, win: DEEP }); p.sail(.16, .9, .82, .24, 1, [22, 34, 48], ICE, COOL); p.sign(.24, .88, 6, 9, 10, CORAL); },
      p => { lot(p, 1); p.box(.12, .12, .5, .88, 1, 52, DEEP, { ...CWIN, ribs: 6, roof: 2 }); p.box(.5, .24, .88, .88, 1, 34, ICE, { ...COOL, bands: [18] }); p.bed(.56, .3, .84, .84, 34); },
      p => { lot(p, 1); for (let i = 0; i < 5; i++) { const s = .38 - i * .035; p.box(.5 - s, .5 - s, .5 + s, .5 + s, 1 + i * 11, 10 + i * 11, i % 2 ? BLUE : DEEP, { ...CWIN, sill: 1.5 }); p.flat(.5 - s - .03, .5 - s - .03, .5 + s + .03, .5 + s + .03, ICE, 11 + i * 11); } p.dome(.5, .5, .15, 8, GLASS, 56); },
    ],
  ],
  3: [
    [ // drills, tanks and sheds
      p => { lot(p, 1, '#7a5a4c'); p.box(.1, .12, .62, .6, 1, 11, OCHRE, { ...IWIN, ribs: 6, roof: 2 }); p.turn(.78, .36, [[1, .15], [14, .15]], BONE, { bands: [5, 10] }); p.pipe([[.62, .4, 8], [.7, .4, 8]], STEEL); for (let i = 0; i < 4; i++) p.box(.14 + i * .16, .72, .26 + i * .16, .86, 1, 4 + (i % 2) * 3, [RUST, BLUE, OCHRE, BONE][i], { lip: 0 }); },
      p => { lot(p, 1, '#7a5a4c'); p.turn(.28, .3, [[1, .19], [12, .19]], BONE, { bands: [6], fins: 9 }); p.turn(.7, .34, [[1, .2], [15, .2]], RUST, { bands: [5, 10], fins: 9 }); p.pipe([[.3, .52, 3], [.3, .7, 3], [.62, .7, 3]], STEEL); p.box(.6, .62, .86, .84, 1, 9, SLATE, IWIN); },
      p => { lot(p, 1, '#7a5a4c'); p.truss(.4, .38, 1, 36, 7, OCHRE); p.pipe([[.4, .38, 1], [.4, .38, 26]], STEEL, 2); p.box(.56, .2, .88, .56, 1, 9, RUST, IWIN); p.turn(.24, .74, [[1, .12], [8, .12]], BONE); p.turn(.56, .76, [[1, .12], [8, .12]], BONE); p.lamp(.4, .38, 37, '#ff5a4d', 1); },
      p => { lot(p, 1, '#7a5a4c'); p.vault(.08, .12, .88, .5, 1, 13, RUST, { win: '#6e3f2d', ribs: 9 }); p.box(.14, .6, .5, .86, 1, 7, SLATE, { ...IWIN, roof: 1 }); p.rover(.6, .7, OCHRE); p.rover(.7, .8, OCHRE); },
      p => { lot(p, 1, '#7a5a4c'); p.dome(.34, .36, .25, 14, COPPER, 1, { ribs: 9 }); p.box(.62, .16, .88, .5, 1, 13, OCHRE, { ...IWIN, ribs: 4 }); for (const u of [.2, .4, .6]) p.vault(u, .7, u + .14, .84, 1, 5, ICE, { ribs: 9 }); },
    ],
    [
      p => { lot(p, 1, '#7a5a4c'); p.box(.08, .1, .9, .52, 1, 16, RUST, { ...IWIN, ribs: 8, roof: 4 }); for (const u of [.24, .52, .78]) p.turn(u, .74, [[1, .12], [15, .12]], u > .5 ? STEEL : BONE, { bands: [5, 10] }); p.pipe([[.2, .56, 12], [.82, .56, 12]], OCHRE); },
      p => { lot(p, 1, '#7a5a4c'); p.turn(.24, .28, [[1, .13], [40, .07]], SLATE, { bands: [28, 34], open: 1 }); p.box(.4, .1, .9, .86, 1, 13, OCHRE, { ...IWIN, ribs: 7, roof: 3 }); p.turn(.22, .7, [[1, .15], [17, .15]], BONE, { bands: [9] }); p.pipe([[.24, .5, 14], [.42, .5, 14]], STEEL); },
      p => { lot(p, 1, '#7a5a4c'); p.dome(.32, .34, .25, 18, BONE, 1, { ribs: 10 }); p.dome(.7, .66, .23, 17, RUST, 1, { ribs: 9 }); p.truss(.72, .24, 1, 32, 5, STEEL); p.pipe([[.72, .24, 24], [.36, .34, 20]], OCHRE); p.box(.12, .7, .42, .88, 1, 7, SLATE, IWIN); },
      p => { lot(p, 1, '#7a5a4c'); p.box(.1, .1, .46, .88, 1, 21, COPPER, { ...IWIN, ribs: 5, roof: 2 }); p.poly([p.at(.46, .5, 18), p.at(.46, .62, 18), p.at(.86, .62, 5), p.at(.86, .5, 5)], tone(STEEL, .2), tone(STEEL, -.4), .8); p.turn(.72, .3, [[1, .17], [20, .17]], BONE, { fins: 10, bands: [20] }); p.turn(.74, .74, [[1, .18], [5, .02]], '#c9a27c'); },
      p => { lot(p, 1, '#7a5a4c'); for (const [u, v] of [[.26, .26], [.68, .26], [.26, .68]]) { p.turn(u, v, [[1, .17], [5, .17]], SLATE); p.dome(u, v, .17, 11, ICE, 5, { ribs: 7 }); } p.pipe([[.4, .28, 9], [.54, .28, 9]], CORAL); p.pipe([[.28, .42, 9], [.28, .54, 9]], CORAL); p.box(.54, .54, .88, .88, 1, 15, RUST, { ...IWIN, roof: 2 }); },
    ],
    [
      p => { lot(p, 1, '#7a5a4c'); for (const u of [.22, .52]) p.turn(u, .2, [[1, .12], [52, .065]], u > .4 ? BONE : SLATE, { bands: [36, 43], open: 1 }); p.box(.08, .34, .92, .9, 1, 19, RUST, { ...IWIN, ribs: 8, bands: [10], roof: 5 }); p.pipe([[.22, .34, 24], [.52, .34, 24], [.8, .4, 19]], OCHRE); },
      p => { lot(p, 1, '#7a5a4c'); p.box(.1, .1, .5, .9, 1, 27, OCHRE, { ...IWIN, ribs: 6, roof: 3 }); p.turn(.74, .3, [[1, .19], [29, .19]], BONE, { fins: 9, bands: [9, 18, 27] }); p.turn(.74, .72, [[1, .19], [22, .19]], COPPER, { fins: 9, bands: [11, 20] }); p.pipe([[.5, .32, 23], [.62, .32, 23]], STEEL); p.pipe([[.5, .7, 16], [.62, .7, 16]], STEEL); },
      p => { lot(p, 1, '#7a5a4c'); p.turn(.36, .36, [[1, .31], [20, .2], [38, .25]], BONE, { fins: 14, open: 1 }); p.box(.54, .5, .92, .92, 1, 17, RUST, { ...IWIN, roof: 3 }); p.turn(.22, .78, [[1, .12], [12, .12]], STEEL, { bands: [6] }); },
      p => { lot(p, 1, '#7a5a4c'); p.truss(.26, .26, 1, 58, 6, STEEL); p.pipe([[.26, .26, 1], [.26, .26, 52]], COPPER, 3); p.truss(.6, .24, 1, 46, 5, OCHRE); p.pipe([[.6, .24, 1], [.6, .24, 40]], BONE, 3.4); p.pipe([[.26, .26, 38], [.6, .24, 38]], STEEL); p.box(.1, .5, .9, .9, 1, 14, SLATE, { ...IWIN, roof: 5 }); p.lamp(.26, .26, 59, '#ff5a4d', 1.1); },
      p => { lot(p, 1, '#7a5a4c'); p.vault(.06, .08, .92, .46, 12, 13, COPPER, { ribs: 9, win: '#6e3f2d' }); p.box(.06, .08, .92, .46, 1, 12, RUST, IWIN); for (const u of [.18, .42, .66]) p.box(u, .54, u + .2, .88, 1, 9 + u * 12, OCHRE, { ...IWIN, roof: 1 }); },
    ],
  ],
};

/* ---- two by two, levels 4 and 5 ---- */
const ring = (p, u, v, r, z, col) => p.turn(u, v, [[z, r], [z + 3.4, r * 1.03]], col, { bands: [z + 3.4], win: '#5c5470', gap: 3, sill: .7, pw: 3 });
const large = {
  1: [
    [
      p => { lot(p, 2); p.turn(1, 1, [[1, .87], [9, .8]], BONE, { ...WARM, bands: [9] }); p.turn(.7, .74, [[9, .34], [44, .23], [82, .31]], ICE, { ...HWIN, bands: [27, 46, 64, 82] }); p.dome(.7, .74, .3, 14, '#a9ded0', 82, { glass: 1, base: ICE }); p.tube([.86, .9, 34], [1.24, 1.16, 34], ICE, 5); p.turn(1.38, 1.24, [[9, .27], [30, .19], [54, .25]], BONE, { ...WARM, bands: [24, 40, 54] }); p.dome(1.38, 1.24, .24, 11, COPPER, 54); p.bed(.5, 1.3, .9, 1.6, 9); },
      p => { lot(p, 2); for (let i = 0; i < 6; i++) { p.box(.14 + i * .1, .14 + i * .08, 1.86 - i * .12, 1.86 - i * .14, 1 + i * 11, 11 + i * 11, i % 2 ? ICE : BONE, i % 2 ? HWIN : WARM); const v1 = 1.86 - i * .14, u1 = 1.86 - i * .12; if (i < 5) { p.bed(.2 + i * .1, v1 - .12, u1 - .1, v1 - .02, 11 + i * 11); } } p.dome(1, .84, .28, 15, '#a9ded0', 66, { glass: 1 }); },
      p => { lot(p, 2); p.box(.12, .12, 1.88, 1.88, 1, 8, BONE, WARM); p.sail(.2, 1.7, .56, .3, 8, [58, 92, 70, 84], ICE, HWIN); p.sail(.3, 1.8, 1.24, .3, 8, [30, 44, 66], tone(BONE, .2), HWIN); p.bed(.3, 1.4, 1, 1.76, 8); p.dome(1.42, 1.58, .22, 12, '#a9ded0', 8, { glass: 1 }); },
      p => { lot(p, 2); p.turn(1, 1, [[1, .5], [16, .3]], STEEL, { fins: 12 }); for (let i = 0; i < 6; i++) { const r = .46 + Math.sin(i / 5 * 3) * .28; p.turn(1, 1, [[14 + i * 12, r * .9], [22 + i * 12, r]], i % 2 ? BONE : ICE, { ...HWIN, sill: 1.6 }); p.disc(1, 1, r * 1.05, tone(ICE, .3), 23 + i * 12); if (i % 2) p.disc(1, 1, r, '#56703f', 23.4 + i * 12); } p.dome(1, 1, .4, 20, '#a9ded0', 84, { glass: 1 }); },
    ],
    [
      p => { lot(p, 2); p.turn(1, 1, [[1, .88], [12, .72]], ICE, { ...HWIN, bands: [12] }); p.turn(1, 1, [[12, .54], [60, .28], [118, .4], [152, .28], [176, .05]], ICE, { ...HWIN, bands: [36, 60, 90] }); ring(p, 1, 1, .5, 114, GLASS); p.mast(1, 1, 174, 196); p.bed(.3, 1.3, .62, 1.6, 9); },
      p => { lot(p, 2); p.turn(1, 1, [[1, .88], [10, .82]], BONE, { ...WARM, bands: [10] }); p.turn(.62, .76, [[10, .37], [70, .22], [140, .3], [162, .06]], ICE, { ...HWIN, bands: [40, 70, 104, 138] }); p.tube([.74, .88, 66], [1.24, 1.04, 66], GLASS, 7); p.tube([.74, .88, 98], [1.24, 1.04, 98], GLASS, 6); p.turn(1.38, 1.12, [[10, .34], [56, .22], [106, .29], [126, .06]], BONE, { ...WARM, bands: [34, 56, 80, 104] }); p.mast(.62, .76, 160, 178); p.dome(.96, 1.52, .22, 12, '#a9ded0', 10, { glass: 1 }); },
      p => { lot(p, 2); p.box(.12, .12, 1.88, 1.88, 1, 10, ICE, HWIN); p.sail(.16, 1.5, .6, .36, 10, [96, 168, 122], ICE, { ...HWIN }); p.sail(.36, 1.8, 1.22, .34, 10, [62, 92, 138], BONE, WARM); p.tube([1, .6, 74], [1.1, 1, 74], GLASS, 6); p.bed(.24, 1.36, 1.3, 1.78, 10); p.mast(.83, .5, 166, 190); },
      p => { lot(p, 2); p.turn(1, 1, [[1, .86], [14, .6]], BONE, { ...WARM }); for (let i = 0; i < 11; i++) { const a = i * .55, r = .42 - Math.abs(i - 5) * .02; p.turn(1 + Math.cos(a) * .1, 1 - Math.cos(a) * .1, [[14 + i * 12, r], [24 + i * 12, r * 1.04]], i % 3 === 2 ? GLASS : i % 2 ? BONE : ICE, { ...HWIN, sill: 1.8, bands: [24 + i * 12] }); } p.dome(1, 1, .32, 20, '#a9ded0', 146, { glass: 1 }); p.mast(1.2, .8, 148, 172); },
    ],
  ],
  2: [
    [
      p => { lot(p, 2); p.box(.1, .1, 1.9, 1.9, 1, 12, ICE, { ...COOL, bands: [7] }); p.box(.24, .24, 1.56, 1.56, 12, 56, BLUE, { ...CWIN, bands: [34] }); p.box(.36, .36, 1.16, 1.16, 56, 94, DEEP, { ...CWIN, bands: [75], roof: 3 }); p.bed(1.2, .4, 1.5, 1.5, 56); p.mast(.75, .75, 94, 116); p.sign(1.72, 1.74, 14, 13, 14, CORAL); },
      p => { lot(p, 2); p.turn(1, 1, [[1, .88], [10, .85]], SLATE, { ...CWIN, bands: [10] }); p.turn(1, 1, [[10, .62], [52, .42], [102, .58]], SKYB, { ...CWIN, win: DEEP, bands: [30, 52, 78, 102] }); p.disc(1, 1, .38, '#5b4650', 103, '#f2c63c', 1.6); p.disc(1, 1, .18, null, 103, '#fff0d6', 1.2); p.box(.62, .62, .78, .78, 103, 109, ICE, COOL); },
      p => { lot(p, 2); p.box(.1, .1, 1.9, 1.9, 1, 9, SLATE, CWIN); p.sail(.16, 1.84, .7, .4, 9, [114, 76, 44], SKYB, { ...CWIN, win: DEEP }); p.sail(.2, 1.86, 1.5, .44, 9, [36, 58, 88], BLUE, CWIN); p.sign(.4, 1.72, 10, 13, 16, '#5fd8c4'); },
      p => { lot(p, 2); p.vault(.12, .16, 1.88, 1.1, 1, 40, SKYB, { win: DEEP, ribs: 7 }); p.box(.16, 1.2, .9, 1.84, 1, 46, DEEP, { ...CWIN, roof: 3 }); p.box(1, 1.24, 1.8, 1.84, 1, 24, ICE, { ...COOL, roof: 4 }); p.sign(1.4, 1.86, 7, 16, 11, '#f2a63c'); },
    ],
    [
      p => { lot(p, 2); p.turn(1, 1, [[1, .9], [14, .8]], ICE, { ...COOL, bands: [8, 14] }); p.turn(1, 1, [[14, .62], [80, .31], [150, .37], [206, .04]], '#6f9fd0', { ...CWIN, bands: [46, 80, 118] }); ring(p, 1, 1, .5, 96, ICE); ring(p, 1, 1, .44, 134, ICE); p.mast(1, 1, 200, 220); },
      p => { lot(p, 2); p.box(.08, .08, 1.92, 1.92, 1, 12, SLATE, { ...CWIN, bands: [12] }); p.box(.2, .2, 1.05, 1.72, 12, 150, DEEP, { ...CWIN, ribs: 7, bands: [58, 104], roof: 4 }); p.box(1.05, .46, 1.76, 1.76, 12, 102, SKYB, { ...COOL, bands: [57] }); p.bed(1.12, .56, 1.7, 1.7, 102); p.box(.4, .5, .86, 1.3, 150, 164, BLUE, CWIN); p.mast(.62, .9, 164, 192); p.sign(.6, 1.78, 100, 12, 24, CORAL); },
      p => { lot(p, 2); p.box(.1, .1, 1.9, 1.9, 1, 14, ICE, { ...COOL, bands: [8] }); p.sail(.14, 1.7, .74, .5, 14, [198, 156, 92, 60], SKYB, { ...CWIN, win: DEEP }); p.sail(.36, 1.84, 1.4, .46, 14, [50, 84, 132, 146], BLUE, CWIN); p.tube([.9, .74, 70], [1, 1, 70], ICE, 7); p.mast(.16, .5, 196, 216); },
      p => { lot(p, 2); for (let i = 0; i < 9; i++) { const s = .84 - i * .075; p.box(1 - s, 1 - s, 1 + s, 1 + s, 1 + i * 19, 19 + i * 19, i % 2 ? BLUE : DEEP, { ...CWIN, ribs: 8 - (i >> 1) }); p.flat(1 - s - .03, 1 - s - .03, 1 + s + .03, 1 + s + .03, tone(COPPER, .35), 20 + i * 19); } p.turn(1, 1, [[172, .2], [190, .12], [206, .01]], COPPER, { fins: 7 }); p.lamp(1, 1, 207, '#ff5a4d', 1.3); },
    ],
  ],
  3: [
    [
      p => { lot(p, 2, '#7a5a4c'); for (const u of [.34, .76]) p.turn(u, .28, [[1, .13], [78, .08]], u > .5 ? BONE : SLATE, { bands: [56, 66], open: 1 }); p.box(.1, .44, 1.2, 1.88, 1, 29, RUST, { ...IWIN, ribs: 10, bands: [15], roof: 9 }); p.turn(1.56, .4, [[1, .28], [32, .28]], BONE, { fins: 11, bands: [11, 22, 32] }); p.turn(1.56, 1.06, [[1, .28], [25, .28]], COPPER, { fins: 11, bands: [12, 25] }); p.pipe([[1.2, .6, 25], [1.4, .5, 25]], STEEL, 2); p.box(1.34, 1.5, 1.86, 1.86, 1, 13, OCHRE, { ...IWIN, roof: 3 }); },
      p => { lot(p, 2, '#7a5a4c'); p.dome(.58, .58, .46, 34, BONE, 1, { ribs: 14 }); p.dome(1.42, .56, .38, 28, RUST, 1, { ribs: 12 }); p.pipe([[.58, .58, 36], [1.42, .56, 32]], OCHRE, 2.4); p.box(.12, 1.16, 1.88, 1.88, 1, 21, OCHRE, { ...IWIN, ribs: 14, roof: 10 }); p.truss(1.7, 1.02, 1, 54, 6, STEEL); },
      p => { lot(p, 2, '#7a5a4c'); p.vault(.08, .1, 1.9, .66, 16, 22, COPPER, { ribs: 9, win: '#6e3f2d' }); p.box(.08, .1, 1.9, .66, 1, 16, RUST, IWIN); for (let i = 0; i < 4; i++) p.turn(.3 + i * .44, .98, [[1, .17], [26, .17]], i % 2 ? STEEL : BONE, { fins: 7, bands: [13, 26] }); p.pipe([[.2, 1.2, 14], [1.8, 1.2, 14]], CORAL, 2); p.box(.14, 1.34, 1.1, 1.86, 1, 15, SLATE, { ...IWIN, roof: 5 }); for (let i = 0; i < 8; i++) p.box(1.22 + (i % 4) * .15, 1.4 + (i >> 2) * .22, 1.34 + (i % 4) * .15, 1.56 + (i >> 2) * .22, 1, 5 + (i * 5 % 9), [RUST, BLUE, OCHRE, BONE][i % 4], { lip: 0 }); },
      p => { lot(p, 2, '#7a5a4c'); p.turn(.6, .6, [[1, .52], [34, .32], [62, .4]], BONE, { fins: 18, open: 1 }); p.turn(1.44, .5, [[1, .36], [26, .22], [46, .28]], tone(BONE, -.1), { fins: 14, open: 1 }); p.box(.12, 1.22, 1.88, 1.88, 1, 23, RUST, { ...IWIN, ribs: 13, roof: 9 }); },
    ],
    [
      p => { lot(p, 2, '#7a5a4c'); for (const u of [.36, .86, 1.36]) p.turn(u, .24, [[1, .14], [104, .08]], SLATE, { bands: [74, 86], open: 1 }); p.box(.08, .4, 1.92, 1.12, 1, 44, RUST, { ...IWIN, ribs: 13, bands: [22], roof: 9 }); for (const u of [.48, 1.4]) p.turn(u, 1.5, [[1, .35], [22, .23], [48, .29]], BONE, { fins: 14, open: 1 }); p.pipe([[.7, 1.14, 32], [.7, 1.4, 20]], OCHRE, 2.4); },
      p => { lot(p, 2, '#7a5a4c'); p.turn(.36, .26, [[1, .13], [112, .08]], SLATE, { bands: [80, 94], open: 1 }); p.box(.1, .42, 1.05, 1.9, 1, 56, OCHRE, { ...IWIN, ribs: 9, bands: [20, 38], roof: 7 }); p.turn(1.48, .5, [[1, .33], [60, .33]], BONE, { fins: 12, bands: [15, 30, 45, 60] }); p.turn(1.48, 1.32, [[1, .33], [45, .33]], RUST, { fins: 12, bands: [15, 30, 45] }); p.tube([1, .8, 50], [1.3, .6, 50], STEEL, 5); p.tube([1, 1.4, 36], [1.26, 1.36, 36], STEEL, 5); },
      p => { lot(p, 2, '#7a5a4c'); for (const [u, h, c] of [[.3, 92, BONE], [.72, 108, COPPER], [1.14, 84, STEEL], [1.56, 98, BONE]]) { p.truss(u, .36, 1, h, 9, SLATE); p.turn(u, .36, [[1, .13], [h - 12, .1]], c, { bands: [h * .3, h * .55, h * .8] }); p.lamp(u, .36, h + 1, '#ff5a4d', 1); } p.pipe([[.3, .5, 56], [1.56, .5, 56]], CORAL, 2.2); p.pipe([[.3, .5, 34], [1.56, .5, 34]], OCHRE, 2.2); p.box(.1, .7, 1.9, 1.3, 1, 26, SLATE, { ...IWIN, ribs: 12, roof: 9 }); for (const u of [.36, .88, 1.4]) p.dome(u, 1.6, .23, 17, u > 1 ? RUST : ICE, 1, { ribs: 9 }); },
      p => { lot(p, 2, '#7a5a4c'); p.dome(.98, .8, .72, 58, COPPER, 1, { ribs: 18, win: '#6e3f2d', rows: 3, glow: '#ffb45e' }); p.turn(.98, .8, [[56, .14], [72, .1], [76, .15]], STEEL, { open: 1 }); p.box(.1, 1.44, 1.9, 1.9, 1, 22, RUST, { ...IWIN, ribs: 13, roof: 8 }); p.turn(1.72, .5, [[1, .14], [70, .09]], BONE, { bands: [50, 60], open: 1 }); },
    ],
  ],
};
const tech = [[], [], [], [], []];      // high-tech industry, by level, filled in civic.js
const HEAD = 236;

/* ---- spaceports, power and civic ---- */
const pad = (p, u, v, r) => { p.disc(u, v, r, tone(PLATE, -.5), 1); p.disc(u, v, r * .95, '#4d3b48', 1, STEEL, 1); for (let i = 0; i < 8; i++) { const a = i * .785 + .39; p.line([p.at(u + Math.cos(a) * r * .5, v + Math.sin(a) * r * .5, 1), p.at(u + Math.cos(a) * r * .9, v + Math.sin(a) * r * .9, 1)], '#5f4b58', .7); } p.disc(u, v, r * .8, null, 1, '#f2c63c', 2); p.disc(u, v, r * .46, '#5b4650', 1, '#fff0d6', 1.4); p.line([p.at(u - r * .2, v, 1), p.at(u + r * .2, v, 1)], '#fff0d6', 2); p.line([p.at(u, v - r * .2, 1), p.at(u, v + r * .2, 1)], '#fff0d6', 2); for (let a = 0; a < 6.2; a += .524) p.lamp(u + Math.cos(a) * r * .9, v + Math.sin(a) * r * .9, 1, a % 1.05 < .1 ? '#7df0e0' : LIT, .9); };
const PADS = { frontier: [[1.25, 1.25]], cargo: [[1.45, 1.35]], passenger: [[1.15, 2.75], [2.85, 2.75]] };
const tower = (p, u, v, z0, h, r) => { p.turn(u, v, [[z0, r], [z0 + h * .7, r * .55], [z0 + h, r * .8]], ICE, { bands: [z0 + h * .3, z0 + h * .55], fins: 6 }); p.turn(u, v, [[z0 + h, r * 1.3], [z0 + h + 9, r * 1.5]], DEEP, { win: '#a9d3e6', gap: 8, fill: .8, sill: 1, pw: 4, lit: .95, glow: '#c9f2f5', bands: [z0 + h + 9] }); p.turn(u, v, [[z0 + h + 9, r * 1.2], [z0 + h + 13, r * .5]], ICE); p.mast(u, v, z0 + h + 13, z0 + h + 27); };
/* the inside of a dish, seen from above: rings of panels, a glowing middle, and a receiver held over it on three legs */
function bowl(p, u, v, z, r) {
  const g = p.g, [x, y] = p.at(u, v, z), W = r * 45.25, D = r * 22.6, deep = 15, P = (a, k) => [x + Math.cos(a) * W * k, y + Math.sin(a) * D * k + deep * (1 - k * k)], ring = k => Array.from({ length: 49 }, (_, i) => P(i * Math.PI / 24, k));
  p.disc(u, v, r, tone(ICE, .5), z); p.poly(ring(.96), p.grad(x - W, 0, x + W, 0, [[0, tone(SLATE, -.3)], [.45, tone(SKYB, -.1)], [1, tone(ICE, .4)]]));
  g.save(); p.path(ring(.96)); g.closePath(); g.clip(); for (let j = 0; j < 4; j++) for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, b = a + Math.PI / 12, q = p.f(), k = .2 + j * .19, m = k + .19; p.veil([P(a, k), P(b, k), P(b, m), P(a, m)], q < .5 ? p.lo(.03 + q * .2) : p.hi((q - .5) * .4)); }
  p.hair([ring(.2), ring(.39), ring(.58), ring(.77), ...Array.from({ length: 24 }, (_, i) => [P(i * Math.PI / 12, .2), P(i * Math.PI / 12, .96)])], p.lo(.4), .35); g.restore();
  p.poly(ring(.2), '!' + TEAL, tone(SLATE, -.4), .8); p.disc(u, v, r, null, z, tone(ICE, .8), 1.4);
  const top = p.at(u, v, z + 30); for (const a of [4.71, .45, 2.69]) p.line([P(a, .94), top], tone(STEEL, a < 3 ? .4 : -.1), 1.5); p.turn(u, v, [[z + 26, .05], [z + 30, .15], [z + 34, .11]], CORAL); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; p.lamp(u + Math.cos(a) * r, v + Math.sin(a) * r, z + 1, TEAL, .9); }
}
const structs = {
  frontier: [72, p => { lot(p, 3, '#94705a'); p.turn(.36, 2.36, [[1, .18], [17, .18]], BONE, { fins: 7, bands: [9, 17] }); p.turn(.36, .36, [[1, .16], [12, .16]], COPPER, { bands: [6, 12] }); pad(p, 1.25, 1.25, .92); p.vault(2.24, .2, 2.86, .8, 1, 17, ICE, { win: DEEP, ribs: 10 }); p.box(2.3, .9, 2.8, 1.36, 1, 11, BONE, { ...WARM, roof: 3 }); tower(p, 2.52, 1.76, 1, 26, .14); p.pipe([[.5, 2.36, 3], [.9, 2.36, 3], [.9, 2.1, 3]], STEEL, 2); for (let i = 0; i < 7; i++) p.box(1.2 + (i % 4) * .22, 2.36 + (i >> 2) * .24, 1.37 + (i % 4) * .22, 2.54 + (i >> 2) * .24, 1, 6 + i * 5 % 7, [RUST, OCHRE, BLUE, BONE][i % 4], { lip: 0 }); p.rover(2.3, 2.3); p.rover(2.5, 2.52, OCHRE); p.dish(2.72, 2.7, 1, 6); }],
  cargo: [92, p => { lot(p, 4, '#836350'); p.vault(.14, .1, 2.5, .34, 1, 12, SLATE, { win: DEEP }); pad(p, 1.45, 1.35, 1); p.box(2.8, .3, 3.84, 2.3, 1, 25, RUST, { ...IWIN, ribs: 11, bands: [14], roof: 9 }); for (let i = 0; i < 4; i++) { const v = .5 + i * .45, a = [p.at(3.84, v + .3, 1), p.at(3.84, v, 1), p.at(3.84, v, 11), p.at(3.84, v + .3, 11)]; p.poly(a, p.dark ? '!#ffd27d' : '#3f2c38', OCHRE, .8); } tower(p, 3.3, .7, 25, 26, .15);
    const C = [RUST, OCHRE, BLUE, BONE, '#5d9c86', CORAL], r = rng(4); for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) { const h = 1 + (r() * 4 | 0); for (let k = 0; k < h; k++) p.box(.22 + i * .4, 2.72 + j * .4, .57 + i * .4, 3 + j * .4, 1 + k * 5.4, 6.2 + k * 5.4, C[r() * 6 | 0], { ribs: 5, lip: 0 }); if (j === 0 && i === 4) { p.truss(2.5, 2.56, 1, 62, 6, '#f2c63c'); p.line([p.at(.9, 2.56, 52), p.at(3.3, 2.56, 63)], '#f2c63c', 2.6); p.line([p.at(2.5, 2.56, 74), p.at(.9, 2.56, 52)], '#fff0d6', .7); p.line([p.at(2.5, 2.56, 74), p.at(3.3, 2.56, 63)], '#fff0d6', .7); p.line([p.at(1.3, 2.56, 54), p.at(1.3, 2.56, 26)], '#fff0d6', .8); p.box(1.16, 2.5, 1.46, 2.66, 19, 25, CORAL, { ribs: 4, lip: 0 }); } } }],
  passenger: [128, p => { lot(p, 4, '#a48a78'); p.sail(.2, 2.8, .5, .28, 1, [16, 44, 30, 58], ICE, COOL); tower(p, 3.34, .68, 1, 72, .2); for (const [u, q, h] of [[.7, .5, 24], [2.36, .5, 27]]) p.dome(u, 1, q, h, ICE, 1, { win: DEEP, rows: 3 }); p.dome(1.52, 1.02, .6, 36, '#a9ded0', 1, { glass: 1, base: ICE }); p.vault(.2, 1.5, 3.8, 1.78, 1, 9, ICE, { win: GLASS, ribs: 6 }); for (const u of [1.15, 2.85]) p.tube([u, 1.74, 5], [u, 2.1, 5], ICE, 6); pad(p, 1.15, 2.75, .82); pad(p, 2.85, 2.75, .82); p.bed(.2, 3.66, 1.6, 3.84, 1); p.bed(2.3, 3.66, 3.8, 3.84, 1); p.bed(3.3, 1.1, 3.8, 1.36, 1); for (let i = 0; i < 4; i++) p.rover(1.78 + i % 2 * .2, 3.5 + (i >> 1) * .16, [CORAL, BLUE, ICE, OCHRE][i]); }],
  turbine: [80, p => { lot(p, 1, PLATE, { lights: false }); p.turn(.5, .5, [[1, .2], [6, .13]], STEEL, { fins: 7 }); p.box(.68, .62, .84, .8, 1, 7, ICE, { lip: 0 }); p.turn(.5, .5, [[6, .09], [53, .04]], ICE, { bands: [20, 36] }); p.turn(.5, .5, [[51, .07], [56, .06]], CORAL); }],
  methane: [92, p => { lot(p, 3, '#7a5a4c'); for (const u of [.5, 1.1]) p.turn(u, .34, [[1, .17], [82, .1]], BONE, { bands: [56, 66], open: 1 }); p.box(.18, .56, 1.9, 1.5, 1, 32, SLATE, { ...IWIN, ribs: 11, bands: [16], roof: 8 }); p.dome(2.42, .62, .42, 31, OCHRE, 1, { ribs: 14 }); p.dome(2.42, 1.56, .42, 31, COPPER, 1, { ribs: 14 }); p.pipe([[1.9, .8, 26], [2.42, .62, 33]], STEEL, 2.4); p.pipe([[1.9, 1.3, 26], [2.42, 1.56, 33]], STEEL, 2.4); p.box(.2, 1.78, 1.9, 2.78, 1, 15, RUST, { ...IWIN, ribs: 10, roof: 8 }); p.pipe([[1, 1.5, 22], [1, 1.9, 22], [1, 1.9, 15]], OCHRE, 3); p.turn(2.4, 2.42, [[1, .3], [20, .3]], BONE, { fins: 12, bands: [10, 20] }); }],
  /* a wide bowl that catches the power beamed down from solar panels in orbit; view.js draws the beam */
  orbital: [96, p => { lot(p, 3, '#6f6a7c'); p.box(.16, .16, .8, .62, 1, 17, ICE, { ...COOL, bands: [9], roof: 2 }); for (const [u, v] of [[2.62, .36], [.36, 2.62]]) p.turn(u, v, [[1, .17], [20, .1], [28, .13]], ICE, { cap: TEAL, bands: [12, 20] });
    p.turn(1.5, 1.5, [[1, .62], [9, .5]], SLATE, { win: TEAL, gap: 5, pw: 4, lit: 1, glow: TEAL, bands: [9] }); p.turn(1.5, 1.5, [[9, .4], [17, .62], [27, .98], [38, 1.2]], ICE, { fins: 20 }); bowl(p, 1.5, 1.5, 38, 1.2);
    p.box(2.2, 2.44, 2.8, 2.82, 1, 10, SLATE, { ...IWIN, roof: 1 }); p.pipe([[1.7, 2.1, 3], [1.7, 2.62, 3], [2.2, 2.62, 3]], TEAL, 2.4); for (let i = 0; i < 3; i++) p.box(.7 + i * .26, 2.6, .88 + i * .26, 2.8, 1, 7, STEEL, { lip: 0 }); }],
  fusion: [124, p => { lot(p, 4, '#7a6f7c'); for (const [u, v] of [[.42, .42], [3.58, .42]]) p.turn(u, v, [[1, .24], [30, .12], [44, .18]], ICE, { cap: TEAL, bands: [18, 30] }); p.turn(2, 2, [[1, 1.72], [11, 1.6]], SLATE, { win: TEAL, gap: 6, pw: 5, lit: 1, glow: TEAL, bands: [11] }); p.dome(2, 2, 1.28, 76, ICE, 11, { ribs: 22, win: '#6d6478', rows: 4, glow: '#a9fff2', rib: '#a99ca0' }); p.turn(2, 2, [[84, .34], [94, .26], [98, .34]], STEEL, { win: TEAL, gap: 5, lit: 1, glow: TEAL }); p.mast(2, 2, 98, 114, TEAL); for (const [u, v] of [[.42, 3.58], [3.58, 3.58]]) p.turn(u, v, [[1, .24], [30, .12], [44, .18]], ICE, { cap: TEAL, bands: [18, 30] }); }],
  heat: [70, p => { lot(p, 2, '#7a5a4c'); p.box(.14, .14, 1.3, .8, 1, 20, ICE, { ...IWIN, bands: [11], roof: 4 }); p.torus(.72, 1.28, .46, 8, 9, RUST, 'back'); p.turn(.72, 1.28, [[1, .36], [26, .3]], ICE, { bands: [9, 18] }); p.dome(.72, 1.28, .3, 13, CORAL, 26, { win: DUSK, rows: 2, glow: '#ff9a3d' }); p.torus(.72, 1.28, .46, 8, 9, RUST, 'front'); for (let i = 0; i < 6; i++) p.lamp(.72 + Math.cos(i * .5 - .5) * .46, 1.28 + Math.sin(i * .5 - .5) * .46, 11, '#ff9a3d', 1.4); p.turn(1.62, .4, [[1, .2], [38, .12], [46, .15]], RUST, { bands: [14, 28], open: 1 });
    for (const [k, z] of [[1.36, 13], [1.58, 9], [1.8, 5]]) { p.pipe([[1, k * .92, z], [1.84, k * .92, z], [1.84, k * .92, 0]], CORAL, 4); } p.box(1.3, 1.6, 1.62, 1.86, 1, 9, RUST, { ...IWIN }); }],
  security: [66, p => { lot(p, 2); p.box(.14, .14, 1.86, 1.2, 1, 17, '#5673a8', { ...COOL, bands: [9], roof: 4 }); p.box(.3, .3, 1.1, .96, 17, 27, ICE, COOL); tower(p, 1.46, .6, 17, 18, .13); pad(p, .56, 1.56, .32); p.sign(1.3, 1.24, 6, 13, 7, '#6fa8ff'); for (let i = 0; i < 3; i++) p.rover(1.05 + i * .24, 1.5, i % 2 ? ICE : '#5673a8'); }],
  rescue: [66, p => { lot(p, 2); p.vault(.14, .14, 1.2, .8, 13, 15, '#c8472f', { win: '#ffe6bd', ribs: 9 }); p.box(.14, .14, 1.2, .8, 1, 13, ICE, HWIN); p.box(.14, .86, .96, 1.8, 1, 15, '#c8472f', { bands: [11], roof: 3 }); for (let i = 0; i < 3; i++) { const u = .2 + i * .25, a = [p.at(u, 1.8, 1), p.at(u + .19, 1.8, 1), p.at(u + .19, 1.8, 10), p.at(u, 1.8, 10)]; p.poly(a, p.dark ? '!#ffd27d' : '#ffe6bd', '#7d2a1e', .7); } p.turn(1.58, .5, [[1, .22], [44, .1]], ICE, { bands: [14, 28], fins: 7 }); p.lamp(1.58, .5, 47, '#ff5a4d', 1.8); pad(p, 1.46, 1.4, .36); }],
  dome: [30, p => { lot(p, 1, '#7c7a52'); p.dome(.5, .5, .41, 21, '#bfeadd', 1, { glass: 1, base: ICE, collar: 2.2 }); p.box(.42, .86, .6, .96, 1, 6, ICE, { lip: 0 }); }],
};

Object.assign(Art, {
  ZONE, PADS,
  building(z, lvl, pick, soon, hi) { const set = hi ? tech[lvl - 1] : lvl < 4 ? small[z][lvl - 1] : large[z][lvl - 4], k = pick % set.length, key = `b${hi ? 't' : z}${lvl}-${k}`; if (soon && Art.spent > 22 && !Art.ready(key)) return null; return sprite(key, lvl < 4 ? 1 : 2, HEAD, set[k], false, set[k].livery ? Art.LIVERY[set[k].livery] : Art.livery(z, lvl, k), !hi); },
  /* where smoke leaves the big industrial buildings: level, then variant */
  SMOKE: { 4: { 0: [.34, .28, 78], 3: [.6, .6, 62], 4: [.3, .24, 60], 10: [1, 1, 46], 11: [1.72, .5, 60] }, 5: { 0: [.36, .24, 104], 1: [.36, .26, 112], 3: [1.72, .5, 70], 4: [.3, .24, 84], 10: [.42, .42, 80], 11: [1.72, .5, 84] } },
  variants(z, lvl) { return (lvl < 4 ? small[z][lvl - 1] : large[z][lvl - 4]).length; },
  kit: { small, large, tech, structs, lot, pad, door, tower, HWIN, WARM, CWIN, COOL, IWIN, C: { LIT, GLASS, ICE, BONE, SLATE, BLUE, DEEP, SKYB, OCHRE, RUST, CORAL, PLATE, DUSK, TEAL, COPPER, STEEL } },
  struct(type, look) { const id = look && structs[type + look] ? type + look : type, [h, f] = structs[id]; return sprite('s' + id, Sim.STRUCTS[type].size, h, f, false, Art.LIVERY[{ frontier: 'orange', cargo: 'tank', passenger: 'azure', turbine: 'red', solar: 'azure', fission: 'slab', methane: 'works', heat: 'orange', orbital: 'azure', fusion: 'teal', security: 'azure', rescue: 'red', terraces: 'cliff', cliffhotel: 'cliff', pods: 'cliff', summit: 'cliff', gateway: 'cliff', spire: 'cliff' }[type] || 'ice'], type === 'security' || type === 'rescue'); },
  zone(z) { return sprite('z' + z, 1, 6, p => { p.flat(.04, .04, .96, .96, ZONE[z] + '55', 0, ZONE[z], 1.2); for (const [u, v] of [[.08, .08], [.92, .08], [.08, .92], [.92, .92]]) { p.line([p.at(u, v), p.at(u, v, 4)], '#fff0d6', .8); p.lamp(u, v, 4, ZONE[z], .8); } }); },
  wire(mask, over) {       // over: carried across a monorail tube, 2 for a double-decker
    if (over > 1) return this.wireOver(mask);
    return sprite('w' + mask + (over ? 'o' : ''), 1, 32, p => {
      const top = p.at(.5, .5, 26); p.truss(.5, .5, over ? 19 : 0, 25, over ? 2 : 3.4, '#5b4650'); for (const z of [20, 24]) p.line([p.at(.38, .62, z), p.at(.62, .38, z)], '#5b4650', 1.3); p.lamp(.5, .5, 27, '#ff5a4d', .6);
      [[.5, 0], [1, .5], [.5, 1], [0, .5]].forEach((e, i) => { if (mask >> i & 1) for (const [o, z] of [[-7, 0], [7, 0], [0, -5]]) { const q = p.at(e[0], e[1], 17), g = p.g; for (const [w, c] of p.dark ? [[2.2, '#7df0e02a'], [.55, '#a9fff2']] : [[.7, '#1f6a66'], [.4, '#6fd8cc']]) { g.beginPath(); g.moveTo(top[0] + o, top[1] + 5 + z); g.quadraticCurveTo((top[0] + q[0]) / 2 + o, (top[1] + q[1]) / 2 + 7 + z, q[0] + o, q[1] + z); g.strokeStyle = c; g.lineWidth = w; g.stroke(); } } });
    });
  },
  wireOver(mask) {        // the mast stands on the upper tube, and the lines stay above it before they drop
    return sprite('w' + mask + 'oo', 1, 58, p => {
      const top = p.at(.5, .5, 47); p.truss(.5, .5, 38, 46, 2, '#5b4650'); for (const z of [41, 45]) p.line([p.at(.38, .62, z), p.at(.62, .38, z)], '#5b4650', 1.3); p.lamp(.5, .5, 48, '#ff5a4d', .6);
      [[.5, 0], [1, .5], [.5, 1], [0, .5]].forEach((e, i) => { if (mask >> i & 1) for (const [o, z] of [[-7, 0], [7, 0], [0, -5]]) { const q = p.at(e[0], e[1], 17), g = p.g; for (const [w, c] of p.dark ? [[2.2, '#7df0e02a'], [.55, '#a9fff2']] : [[.7, '#1f6a66'], [.4, '#6fd8cc']]) { g.beginPath(); g.moveTo(top[0] + o, top[1] + 5 + z); g.quadraticCurveTo(q[0] * .85 + o, top[1] + (q[1] - top[1]) * .3 + z, q[0] + o, q[1] + z); g.strokeStyle = c; g.lineWidth = w; g.stroke(); } } });
    });
  },
  /* ice peaks: size 0 to 2 grows toward the middle of a range */
  crag(size, v) {
    const K = Art.look; if (K.hill) return K.hill(size, v); const [cols, cap, capShade, edge] = K.crag;
    return sprite(`c${K.id}${size}${v % 9}`, 1, 28 + size * 24, p => { const r = p.r, col = cols[v % 5], big = .55 + r() * .75, n = size ? 2 : 3;
      for (let i = 0; i < n; i++) { const u = .5 + (r() - .5) * (size ? .34 : .5), w = .3 + i * .26 + (size ? (r() - .5) * .16 : 0), h = (size ? (20 + size * 15) * big : 8 + r() * 10) * (1 - i * .34) * (.8 + r() * .4), s = size ? .5 : .22 + r() * .08, T = p.at(u, w - .1, h), A = p.at(u - s * .8, w + s * .55), B = p.at(u + .05, w + s * .8), C = p.at(u + s * .8, w - s * .5), m = (a, b, t, j = 0) => [a[0] + (b[0] - a[0]) * t + j, a[1] + (b[1] - a[1]) * t];
        p.poly([A, m(A, T, .5, -2), T, m(T, B, .5, 1.5), B], tone(col, .2)); p.poly([B, m(T, B, .5, 1.5), T, m(T, C, .5, 2.5), C], tone(col, -.42));
        p.poly([m(A, T, .5, -2), T, m(T, B, .5, 1.5), m(A, B, .45)], tone(col, .42)); p.poly([m(B, C, .5), m(T, C, .5, 2.5), C], tone(col, -.55)); p.poly([m(T, A, .3, -1), T, m(T, B, .26, 1), m(T, B, .4, -1.6)], cap); p.poly([m(T, B, .26, 1), T, m(T, C, .24, 1)], tone(capShade, -.16));
        for (let k = 0; k < 3; k++) { const t = .35 + r() * .5; p.line([m(T, A, t), m(T, B, t + .08)], tone(col, -.12), .5); } p.line([m(A, T, .5, -2), T], edge, .8); }
      for (let i = 0; i < 4; i++) { const q = p.at(.15 + r() * .7, .7 + r() * .25), w = 1.5 + r() * 2; p.poly([[q[0] - w, q[1]], [q[0] - w * .3, q[1] - w * 1.3], [q[0] + w, q[1]]], tone(col, .15)); } }, false, K.id ? { map: {} } : null);
  },
  /* loose detail on open ice. Kinds 0 to 5 are rocks, shards, a vent, a pool, ripples and old probe wreckage */
  decor(kind, v) {
    if (Art.look.decor) return Art.look.decor(kind, v);
    return sprite(`d${kind}${v % 3}`, 1, 20, p => { const r = p.r, rock = (u, w, s, c) => { const [x, y] = p.at(u, w); p.poly([[x - s, y], [x - s * .7, y - s * .7], [x - s * .1, y - s], [x + s * .3, y + s * .25]], tone(c, .3)); p.poly([[x + s * .3, y + s * .25], [x - s * .1, y - s], [x + s * .7, y - s * .6], [x + s, y - s * .05]], tone(c, -.42)); };
      if (kind === 0) for (let i = 0; i < 5; i++) rock(.2 + r() * .6, .15 + i * .16, 1.8 + r() * 4, r() < .5 ? '#a87858' : '#c79a78');
      if (kind === 1) for (let i = 0; i < 4; i++) { const [x, y] = p.at(.28 + r() * .44, .25 + i * .15), h = 6 + r() * 10, k = (r() - .5) * 6; p.poly([[x - 2.4, y], [x + k, y - h], [x + .4, y + 1]], '#f5e3cd'); p.poly([[x + .4, y + 1], [x + k, y - h], [x + 2.6, y]], '#b18a7e'); }
      if (kind === 2) { p.turn(.5, .5, [[0, .3], [6, .1]], '#dcb78f', { open: 1, fins: 8 }); rock(.76, .7, 3, '#c79a78'); }
      if (kind === 3) { p.disc(.5, .5, .33, '#f3d3a4', 0); p.disc(.5, .5, .28, '#4a2c36', 0); p.disc(.46, .54, .12, '#8a5548', 0); }
      if (kind === 4) for (let i = 0; i < 5; i++) { const g = p.g, [x, y] = p.at(.5, .2 + i * .14); g.beginPath(); g.moveTo(x - 13, y); g.quadraticCurveTo(x - 3, y - 4, x + 12, y + 1); g.strokeStyle = ink2(p, '#fbe0b4', .6); g.lineWidth = 1; g.stroke(); }
      if (kind === 5) { p.turn(.46, .5, [[0, .15], [5, .13]], STEEL, { bands: [3] }); p.dish(.44, .46, 4, 4); p.line([p.at(.5, .5, 3), p.at(.82, .56, 0)], '#d9c4a8', 1.2); rock(.7, .3, 2, '#a87858'); } });
  },
});
const ink2 = (p, c, a) => p.dark ? 'rgba(90,70,110,.5)' : c + Math.round(a * 255).toString(16);
})();
