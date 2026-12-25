/* Spacecity 4096: the rewards a city earns as it grows. Coordinates are in tiles across the footprint and heights in
   pixels, as in buildings.js. Paint back to front. The cable of the space elevator is drawn in view.js. */
(function () {
'use strict';
const { kit, tone } = Art, { lot, C: { TEAL } } = kit;
const WHITE = '#f4f6f8', BLACK = '#2a2d35', STONE = '#dfe3e8', GOLD = '#e8b52e', BRONZE = '#c98a3c', RED = '#c8202a', ORANGE = '#fb7d16', NAVY = '#24428f', LAWN = '#3da84a';
const PANE = { win: 1, gap: 9, sill: 2.4, fill: .62, pw: 5, wide: .62 };
const garden = (p, u, v, r, h) => p.dome(u, v, r, h, '#a9ded0', 1, { glass: 1, base: WHITE, collar: 2 });
/* a flag on a pole, flying to the right */
const flag = (p, u, v, z, h, col, s = 1) => { const a = p.at(u, v, z), b = p.at(u, v, z + h); p.line([a, b], WHITE, 1); p.poly([b, [b[0] + 11 * s, b[1] + 1.6], [b[0] + 9.6 * s, b[1] + 4], [b[0] + 11 * s, b[1] + 6.6], [b[0], b[1] + 5.6]], col); p.disc(u, v, .02, GOLD, z + h); };
/* a planted ledge round a building: grass with trees and bushes on the part that shows */
function ledge(p, u, v, r, z, inner, n) {
  p.disc(u, v, r, WHITE, z); p.disc(u, v, r * .96, LAWN, z + .4); const all = [];
  for (let i = 0; i < n; i++) { const a = -.75 + i / n * (Math.PI + 1.5) - Math.PI / 4 + p.r() * .1, q = inner + (r * .93 - inner) * (.35 + p.r() * .55); all.push([u + Math.cos(a + .02) * q, v + Math.sin(a + .02) * q, .8 + p.r() * .55]); }
  all.sort((a, b) => a[0] + a[1] - b[0] - b[1]).forEach(([a, b, s]) => p.tree(a, b, z + .5, s));
}

Object.assign(kit.structs, {
  /* white halls with a columned front under a gold dome, and two garden domes beside the red carpet */
  mansion: [96, p => {
    lot(p, 2, '#7c7a52'); p.flat(.1, .1, 1.9, 1.9, '#e9dcc4', 1.2); p.flat(.14, 1.34, .8, 1.86, LAWN, 1.5, WHITE, .8); p.flat(1.2, 1.34, 1.86, 1.86, LAWN, 1.5, WHITE, .8);
    p.box(.16, .24, .62, 1.12, 1, 21, WHITE, { ...PANE, lip: 0, roof: 0 }); p.prism(.39, .68, .4, 21, 27, 4, Math.PI / 4, NAVY, { top: .5 });
    p.box(1.38, .24, 1.84, 1.12, 1, 21, WHITE, { ...PANE, lip: 0, roof: 0 }); p.prism(1.61, .68, .4, 21, 27, 4, Math.PI / 4, NAVY, { top: .5 });
    p.box(.56, .16, 1.44, 1.06, 1, 30, WHITE, { ...PANE, lip: 0, roof: 0 }); p.box(.52, .12, 1.48, 1.1, 30, 32.4, STONE, { lip: 0, roof: 0 });
    p.turn(1, .6, [[32, .33], [43, .33]], WHITE, { win: 1, gap: 10, fill: .74, sill: 1.4, pw: 4, bands: [42.6] }); p.turn(1, .6, [[43, .34], [51, .31], [58, .21], [63, .08]], GOLD, { fins: 13 }); p.turn(1, .6, [[63, .09], [69, .08]], WHITE); p.turn(1, .6, [[69, .1], [74, .01]], GOLD); flag(p, 1, .6, 74, 13, RED);
    p.box(.6, 1.06, 1.4, 1.36, 1, 3.4, STONE, { lip: 0, roof: 0 }); for (let i = 0; i < 6; i++) { const u = .64 + i * .144; p.turn(u, 1.32, [[3.4, .034], [22, .028]], WHITE); p.box(u - .035, 1.285, u + .035, 1.355, 21.6, 23, WHITE, { lip: 0, roof: 0 }); }
    p.box(.58, 1.04, 1.42, 1.38, 23, 26, WHITE, { lip: 0, roof: 0 }); const a = p.at(.58, 1.38, 26), b = p.at(1.42, 1.38, 26), t = p.at(1, 1.38, 37), q = p.at(1, 1.02, 37), c = p.at(1.42, 1.02, 26); p.poly([t, q, c, b], NAVY, tone(NAVY, .3), .5); p.poly([a, b, t], WHITE, STONE, 1); { const [x, y] = p.at(1, 1.38, 29.6); p.g.beginPath(); p.g.arc(x, y, 2.5, 0, 7); p.g.fillStyle = Art.ink(GOLD); p.g.fill(); }
    p.flat(.9, 1.38, 1.1, 1.94, RED, 1.8, GOLD, .6); for (let i = 0; i < 3; i++) p.box(.84 - i * .03, 1.38 + i * .035, 1.16 + i * .03, 1.42 + i * .035, 1, 3 - i * .7, STONE, { lip: 0, roof: 0 });
    garden(p, .46, 1.6, .22, 13); garden(p, 1.54, 1.6, .22, 13);
    for (const [u, v] of [[.8, 1.56], [1.2, 1.56], [.8, 1.86], [1.2, 1.86]]) { p.line([p.at(u, v, 1), p.at(u, v, 9)], BLACK, .8); p.lamp(u, v, 9.6, '#ffe9a8', 1.2); }
    for (const [u, v, k] of [[.86, 1.7, NAVY], [1.14, 1.7, NAVY], [.86, 1.84, NAVY], [1.14, 1.84, NAVY], [1, 1.6, WHITE]]) p.person(u, v, k);
  }],

  /* a settler in a space suit, in bronze and gold, holding up a star */
  statue: [150, p => {
    lot(p, 2, '#7c7a52'); p.flat(.1, .1, 1.9, 1.9, '#e9dcc4', 1.2); for (const [u, v] of [[.14, .14], [1.42, .14], [.14, 1.42], [1.42, 1.42]]) p.bed(u, v, u + .44, v + .44, 1.5);
    p.disc(1, 1, .78, STONE, 1.6); p.turn(1, 1, [[1, .7], [5, .7]], WHITE); p.turn(1, 1, [[5, .58], [9, .58]], WHITE); p.prism(1, 1, .46, 9, 33, 8, .39, STONE, { bands: [12, 30] }); p.prism(1, 1, .5, 33, 37, 8, .39, WHITE);
    { const [x, y] = p.at(1.2, 1.38, 21); p.poly([[x - 8, y - 4.6], [x + 5, y - .4], [x + 5, y + 6.6], [x - 8, y + 2.4]], GOLD, tone(GOLD, -.4), .6); if (!p.log) p.hair([0, 1, 2].map(i => [[x - 6.4, y - 2.2 + i * 1.9], [x + 3.4, y + 1 + i * 1.9]]), '#6b4a12', .5); }
    const z = 37, B = BRONZE, D = tone(BRONZE, -.15);
    p.box(.86, .84, 1.06, 1.04, z + 28, z + 52, D, { lip: 0, roof: 0 });                                   // the pack on the back
    for (const [u, v] of [[.9, 1.1], [1.1, .96]]) { p.turn(u, v, [[z, .12], [z + 5, .115], [z + 7, .085], [z + 16, .095], [z + 29, .12]], B, { bands: [z + 6, z + 17] }); }
    p.turn(1, 1.03, [[z + 26, .17], [z + 30, .18], [z + 42, .2], [z + 51, .19], [z + 54, .11]], B, { bands: [z + 30] });
    { const at = (u, v, h) => p.at(u, v, z + h), limb = (pts, w) => { const g = p.g; g.save(); g.lineCap = g.lineJoin = 'round'; for (const [k, c, d] of [[w, tone(B, -.45), .5], [w * .8, B, 0], [w * .3, tone(B, .5), -w * .2]]) p.line(pts.map(q => [q[0] + d * .6, q[1] + d]), c, k); g.restore(); };
      limb([at(.8, 1.14, 48), at(.7, 1.24, 38), at(.84, 1.22, 29)], 6.2);                                    // one hand at the hip
      const h = p.at(1, 1, z + 62); p.ball(1, 1, .19, z + 61, tone(B, .1)); { const g = p.g, [x, y] = h; g.beginPath(); g.ellipse(x - .4, y + 1.4, 6.4, 5, .06, 0, 7); g.fillStyle = Art.ink(tone(GOLD, -.35)); g.fill(); g.beginPath(); g.ellipse(x - .4, y + 1.2, 5.6, 4.2, .06, 0, 7); g.fillStyle = p.dark ? '#ffe9a0' : Art.ink(tone(GOLD, .25)); g.fill(); g.beginPath(); g.ellipse(x - 2.4, y - .4, 1.8, 1, -.5, 0, 7); g.fillStyle = p.hi(.8); g.fill(); }
      const hand = at(1.3, .8, 78); limb([at(1.17, .92, 48), at(1.3, .84, 60), hand], 6.2);
      const [x, y] = [hand[0], hand[1] - 11]; if (p.dark) p.lamp(1.3, .8, z + 89, '#ffe37a', 4.5); p.g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4.4 : 10.5; p.g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } p.g.closePath(); p.g.fillStyle = p.dark ? '#fff3b8' : '#ffd21c'; p.g.fill(); p.g.strokeStyle = Art.ink(tone(GOLD, -.35)); p.g.lineWidth = .9; p.g.stroke(); p.at(1.3, .8, z + 104); }
    for (const [u, v] of [[1, 1.84], [1.84, 1]]) { p.line([p.at(u, v, 1), p.at(u, v, 10)], BLACK, .8); p.lamp(u, v, 10.6, '#ffe9a8', 1.2); } for (const [u, v] of [[.8, 1.42], [1.42, .8], [1.16, 1.3]]) p.lamp(u, v, u > 1.1 && v > 1.1 ? 46 : 10, '#ffd98a', u > 1.1 && v > 1.1 ? 3.4 : 2.2); for (let i = 0; i < 9; i++) p.person(.5 + p.f() * 1.2, 1.76 + p.f() * .12, [RED, WHITE, NAVY, ORANGE][i % 4]);
  }],

  /* eight legs rise to a ring where the cable is made fast, over halls that load the climbing cars */
  elevator: [190, p => {
    lot(p, 3, '#6f6a7c'); p.disc(1.5, 1.5, 1.34, '#565c66', 1.3); p.disc(1.5, 1.5, 1.26, null, 1.4, '#ffd21c', 1.6); for (const [u, v] of [[.42, .42], [2.58, .42]]) { p.turn(u, v, [[1, .26], [16, .26]], WHITE, { bands: [8] }); p.dome(u, v, .26, 9, ORANGE, 16); }
    p.turn(1.5, 1.5, [[1, 1.06], [13, 1]], WHITE, { win: 1, gap: 11, fill: .66, sill: 2.4, pw: 5 }); p.turn(1.5, 1.5, [[13, .98], [16, .98]], ORANGE); p.turn(1.5, 1.5, [[16, .74], [29, .66]], WHITE, { win: 1, gap: 12, fill: .66, sill: 2, pw: 5 });
    const leg = i => { const a = i * Math.PI / 4 + .39, f = (r, z) => p.at(1.5 + Math.cos(a) * r, 1.5 + Math.sin(a) * r, z), P = Array.from({ length: 13 }, (_, k) => { const t = k / 12; return f(1.22 * (1 - t) ** 2.1 + .22, 4 + 124 * t); }); p.line(P, tone('#8f97a3', -.5), 6); p.line(P.map(([x, y]) => [x - .7, y]), WHITE, 3.6); p.line(P.map(([x, y]) => [x - 1.7, y]), '#ffffff', .8); p.box(1.5 + Math.cos(a) * 1.4 - .08, 1.5 + Math.sin(a) * 1.4 - .08, 1.5 + Math.cos(a) * 1.4 + .08, 1.5 + Math.sin(a) * 1.4 + .08, 1, 7, '#8f97a3', { lip: 0, roof: 0 }); };
    const near = i => Math.sin(i * Math.PI / 4 + .39) + Math.cos(i * Math.PI / 4 + .39); const order = [0, 1, 2, 3, 4, 5, 6, 7].sort((a, b) => near(a) - near(b));
    order.filter(i => near(i) <= 0).forEach(leg);
    p.turn(1.5, 1.5, [[29, .34], [70, .24], [128, .2]], '#aab2bd', { win: '#2f9bd8', gap: 8, fill: .5, sill: 2, pw: 4, glow: '#a9fff2', bands: [48, 72, 96] });
    for (const [z, r] of [[52, .6], [88, .4]]) { p.torus(1.5, 1.5, r, z, 4.4, ORANGE, 'back'); p.torus(1.5, 1.5, r, z, 4.4, ORANGE, 'front'); }
    order.filter(i => near(i) > 0).forEach(leg);
    p.turn(1.5, 1.5, [[122, .22], [130, .5], [134, .54]], WHITE, { fins: 14 }); p.turn(1.5, 1.5, [[134, .5], [143, .5]], NAVY, { win: '#8fe3ff', gap: 8, fill: .8, sill: .6, pw: 4, lit: 1, glow: '#c9fff6' }); p.turn(1.5, 1.5, [[143, .55], [147, .52], [156, .2]], WHITE, { fins: 14 }); p.turn(1.5, 1.5, [[156, .15], [173, .11]], ORANGE, { bands: [162, 168] }); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; p.lamp(1.5 + Math.cos(a) * .54, 1.5 + Math.sin(a) * .54, 144, i % 2 ? '#ff5a4d' : TEAL, 1.2); }
    p.box(.24, 2.5, .74, 2.84, 1, 11, WHITE, { win: 1, gap: 9, sill: 2, pw: 5, lip: 0, roof: 1 }); for (let i = 0; i < 6; i++) p.box(1.1 + i * .2, 2.66, 1.26 + i * .2, 2.84, 1, 6 + i % 3 * 4, [ORANGE, NAVY, '#ffd21c'][i % 3], { ribs: 4, lip: 0, roof: 0 }); p.rover(2.56, 2.5, ORANGE); p.rover(2.6, 2.72, WHITE);
  }],

  /* a city in one building: planted ledges stepping up round a glass core, under a garden dome */
  arcology: [262, p => {
    lot(p, 4, '#7a6f7c'); p.disc(2, 2, 1.9, '#565c66', 1.3); for (const [u, v] of [[.36, .36], [3.64, .36], [.36, 3.64]]) { p.turn(u, v, [[1, .24], [30, .15], [40, .2]], WHITE, { cap: TEAL, bands: [16, 30] }); }
    const steps = [[1.78, 1.66, 1, 36], [1.5, 1.38, 36, 74], [1.22, 1.12, 74, 112], [.96, .88, 112, 148], [.72, .66, 148, 180]], W = [WHITE, STONE, WHITE, STONE, WHITE];
    steps.forEach(([r0, r1, z0, z1], i) => {
      p.turn(2, 2, [[z0, r0], [z0 + 5, r0]], '#8f97a3', { fins: 26 - i * 3 }); p.turn(2, 2, [[z0 + 5, r0], [z1, r1]], W[i], { win: 1, gap: 6.4, fill: .56, sill: 1.6, pw: 4.4, wide: .74, lit: .72 });
      // tall glass bays, glowing from within
      const n = 5; for (let k = 0; k < n; k++) { const a = Math.PI / 4 + (k - (n - 1) / 2) * .62, w = .085, f = (t, z) => { const s = (z - z0 - 5) / (z1 - z0 - 5), r = (r0 + (r1 - r0) * s) * 1.012, b = a + (t - .5) * 2 * w; return p.at(2 + Math.cos(b) * r, 2 + Math.sin(b) * r, z); }, e = z0 + 5, h = z1 - 3; p.poly([f(-.2, e), f(1.2, e), f(1.2, h), f(-.2, h)], WHITE); p.poly([f(0, e), f(1, e), f(1, h), f(0, h)], p.dark ? '!#8ff5e4' : tone('#3fb8d8', .1 - (k - 2) * .16)); if (!p.log) { const L = []; for (let y = e + 3; y < h; y += 3.4) L.push([f(0, y), f(1, y)]); p.hair(L, p.dark ? '#1d6a66' : '#e8fbff', .5); } }
      const next = steps[i + 1]; ledge(p, 2, 2, r1 * 1.05, z1, next ? next[0] : .5, 34 - i * 5);
    });
    p.turn(2, 2, [[180, .46], [190, .46]], WHITE, { win: 1, gap: 9, fill: .7, sill: 1, pw: 4 }); p.dome(2, 2, .46, 30, '#a9ded0', 190, { glass: 1, base: WHITE, collar: 2 }); p.mast(2, 2, 224, 246);
    for (let i = 0; i < 16; i++) { const a = -.6 + i / 15 * (Math.PI + 1.2) - Math.PI / 4; p.lamp(2 + Math.cos(a) * 1.84, 2 + Math.sin(a) * 1.84, 2, '#ffd98a', 1); }
    p.box(3.3, 3.3, 3.8, 3.8, 1, 12, WHITE, { win: 1, gap: 10, sill: 2, pw: 5, lip: 0, roof: 0 }); p.dome(3.55, 3.55, .2, 9, TEAL, 12); for (const u of [1.4, 1.7, 2, 2.3]) p.rover(u, 3.86, [ORANGE, WHITE, NAVY, RED][u * 10 % 4 | 0]);
  }],
});
Object.assign(Art.TALL, { mansion: 30, statue: 60, elevator: 90, arcology: 150 });
})();
