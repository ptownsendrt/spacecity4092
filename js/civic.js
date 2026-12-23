/* Spacecity 4092: schools, hospitals, and the high-tech works that take over from ordinary industry as people learn.
   Coordinates are in tiles across the footprint and heights in pixels, as in buildings.js. Paint back to front. */
(function () {
'use strict';
const { kit, tone } = Art, { lot, pad, tech, CWIN, COOL } = kit, { GLASS, ICE, BONE, SLATE, BLUE, DEEP, SKYB, CORAL, TEAL, STEEL } = kit.C;
const WHITE = '#f4f6f8', CREAM = '#f6e7c4', BRICK = '#c4583a', NAVY = '#24428f', SKY = '#35b4ec', YELLOW = '#ffd21c', RED = '#e0242b', GREEN = '#12a36a', MINT = '#bfeadd', GREY = '#bcc3cc', DARK = '#3a3f48', GOLD = '#e8b23a', TAN = '#e0c79a', PLUM = '#7a4fd0', S4 = Math.PI / 4;
const win = (pane, glow, o) => ({ win: pane, glow, gap: 6, pw: 4.4, fill: .6, wide: .76, lit: .7, ...o });
const CLASS = win('#7cc4e4', '#ffe2a0'), WARD = win('#8fd0dc', '#d9fbff', { gap: 5.6, pw: 4 });

/* ---- pieces ---- */
const left = (p, u0, u1, v) => (t, z) => p.at(u0 + (u1 - u0) * t, v, z), right = (p, u, v0, v1) => (t, z) => p.at(u, v1 + (v0 - v1) * t, z);
const wall = (p, f, t0, t1, z0, z1, fill, line, w) => p.poly([f(t0, z0), f(t1, z0), f(t1, z1), f(t0, z1)], fill, line, w);
/* a white cross on a lit green plate: k is how many pixels tall it is and len the length of the wall in tiles */
function cross(p, f, len, t, z, k) {
  const a = k / (len * 35), b = a * .34, c = k * .34; wall(p, f, t - a * .72, t + a * .72, z - k * .72, z + k * .72, '!' + GREEN, WHITE, .7);
  wall(p, f, t - b / 2, t + b / 2, z - k * .5, z + k * .5, '!#ffffff'); wall(p, f, t - a / 2, t + a / 2, z - c / 2, z + c / 2, '!#ffffff');
}
/* a clock on a wall */
const clock = (p, f, t, z, r) => { const [x, y] = f(t, z), g = p.g, dot = (k, c) => { g.beginPath(); g.ellipse(x, y, r * k * .86, r * k, 0, 0, 7); g.fillStyle = Art.ink(c); g.fill(); }; dot(1.18, DARK); dot(1, '!#fff6d8'); p.line([[x, y], [x, y - r * .74]], '!#2a2d34', r * .2); p.line([[x, y], [x + r * .5, y + r * .12]], '!#2a2d34', r * .2); };
const flag = (p, u, v, z, h, c) => { const a = p.at(u, v, z), b = p.at(u, v, z + h); p.line([a, b], WHITE, .9); p.poly([b, [b[0] + 8, b[1] + 2], [b[0], b[1] + 5]], c); };
/* two sloping sides of a pitched roof over a block, with its gable toward the right */
function pitched(p, u0, v0, u1, v1, z, h, col, end) {
  const m = (v0 + v1) / 2, e = .03, A = p.at.bind(p); p.poly([A(u0 - e, v0 - e, z), A(u1 + e, v0 - e, z), A(u1 + e, m, z + h), A(u0 - e, m, z + h)], tone(col, -.35)); p.poly([A(u1, v1, z), A(u1, v0, z), A(u1, m, z + h)], tone(end, -.32));
  p.poly([A(u0 - e, v1 + e, z - .6), A(u1 + e, v1 + e, z - .6), A(u1 + e, m, z + h), A(u0 - e, m, z + h)], tone(col, .1), tone(col, .5), .5);
  if (!p.log) { const L = []; for (let i = 1; i < (u1 - u0) * 14; i++) { const u = u0 + i / 14; L.push([A(u, v1 + e, z - .6), A(u, m, z + h)]); } for (let k = 1; k < 5; k++) L.push([A(u0 - e, v1 + e + (m - v1 - e) * k / 5, z + h * k / 5), A(u1 + e, v1 + e + (m - v1 - e) * k / 5, z + h * k / 5)]); p.hair(L, p.lo(.26), .3); } p.line([A(u0 - e, m, z + h), A(u1 + e, m, z + h)], tone(col, .6), .9);
}
/* a row of columns under a pediment, facing left */
function portico(p, u0, u1, v, z, h, n) {
  p.box(u0, v - .12, u1, v + .1, 1, z, '#e9ebee', { lip: 0, roof: 0 }); wall(p, left(p, u0, u1, v - .1), .04, .96, z, z + h, p.dark ? '!#ffd98a' : '#5a6b86');
  for (let i = 0; i < n; i++) p.turn(u0 + .06 + (u1 - u0 - .12) * i / (n - 1), v + .03, [[z, .035], [z + h, .03]], WHITE); p.box(u0 - .03, v - .12, u1 + .03, v + .1, z + h, z + h + 4, WHITE, { lip: 0, roof: 0 });
  const f = left(p, u0 - .03, u1 + .03, v + .1), t = z + h + 4; p.poly([f(0, t), f(1, t), f(.5, t + (u1 - u0) * 13)], WHITE, GREY, .6); p.poly([f(.14, t + 1.2), f(.86, t + 1.2), f(.5, t + (u1 - u0) * 10)], tone(SKY, .3));
}
const bus = (p, u, v) => { p.box(u, v, u + .36, v + .13, 2, 8, YELLOW, { lip: 0, roof: 0 }); const f = left(p, u, u + .36, v + .13); for (let i = 0; i < 4; i++) wall(p, f, .08 + i * .22, .24 + i * .22, 4.6, 7, p.dark ? '!#ffe9b4' : '#27405e'); p.line([f(0, 3.6), f(1, 3.6)], DARK, .6); for (const t of [.2, .8]) { const [x, y] = f(t, 1.8); p.g.beginPath(); p.g.arc(x, y, 1.3, 0, 7); p.g.fillStyle = Art.ink('#22252c'); p.g.fill(); } };
const ambulance = (p, u, v) => { p.box(u, v, u + .24, v + .13, 2, 8, WHITE, { lip: 0, roof: 0 }); const f = left(p, u, u + .24, v + .13); wall(p, f, 0, 1, 3.4, 4.6, GREEN); wall(p, f, .66, .92, 5, 7.2, '#27405e'); p.lamp(u + .12, v + .06, 9, SKY, 1); for (const t of [.22, .78]) { const [x, y] = f(t, 1.8); p.g.beginPath(); p.g.arc(x, y, 1.2, 0, 7); p.g.fillStyle = Art.ink('#22252c'); p.g.fill(); } };
const garden = (p, u, v, r, h, z = 1) => p.dome(u, v, r, h, '#a9ded0', z, { glass: 1, base: WHITE, collar: 2 });
/* a landing circle on a roof */
const helipad = (p, u, v, r, z) => { p.disc(u, v, r, DARK, z); p.disc(u, v, r * .9, '#4d5663', z); p.disc(u, v, r * .74, null, z, '#ffffff', 1.4); const q = (a, b) => p.at(u + a * r, v + b * r, z); for (const s of [-.24, .24]) p.line([q(s, -.34), q(s, .34)], '#ffffff', 1.5); p.line([q(-.24, 0), q(.24, 0)], '#ffffff', 1.5); for (let i = 0; i < 8; i++) p.lamp(u + Math.cos(i * S4) * r * .96, v + Math.sin(i * S4) * r * .96, z, i % 2 ? TEAL : '#ffd98a', .8); };
const folk = (p, u0, v0, u1, v1, n) => { for (let i = 0; i < n; i++) p.person(u0 + (u1 - u0) * p.f(), v0 + (v1 - v0) * p.f(), [RED, YELLOW, SKY, WHITE, GREEN, PLUM][p.f() * 6 | 0]); };

const places = {
  /* two brick wings, a clock tower, a playground under glass and the school bus */
  school: [78, p => { lot(p, 2, '#c9b48e');
    p.box(.14, .14, 1.86, .66, 1, 21, BRICK, { ...CLASS, gap: 9, sill: 3, bands: [11], roof: 0, lip: 0 }); pitched(p, .14, .14, 1.86, .66, 21, 11, NAVY, BRICK);
    p.box(.14, .66, .62, 1.34, 1, 19, CREAM, { ...CLASS, gap: 8.6, sill: 3, bands: [10], roof: 2 }); p.box(.7, .5, 1.02, .84, 1, 44, CREAM, { lip: 0, roof: 0, bands: [22, 32] }); clock(p, left(p, .7, 1.02, .84), .5, 37, 4); clock(p, right(p, 1.02, .5, .84), .5, 37, 4); wall(p, left(p, .7, 1.02, .84), .28, .72, 1, 9, p.dark ? '!#ffe2a0' : '#27405e', WHITE, .8);
    p.prism(.86, .67, .26, 44, 60, 4, S4, NAVY, { top: .03 }); p.ball(.86, .67, .03, 61, GOLD); flag(p, 1.7, .86, 1, 30, RED);
    garden(p, 1.34, 1.3, .42, 25); { const x = [[1.2, 1.28, RED], [1.34, 1.42, YELLOW], [1.48, 1.3, SKY]]; for (const [u, v, c] of x) p.ball(u, v, .05, 5, c); }
    bus(p, .3, 1.62); folk(p, .7, 1.7, 1.2, 1.9, 7); }],
  /* a long hall with a pediment, two glass wings and an observatory */
  academy: [104, p => { lot(p, 3, '#c3c7cd');
    p.box(.16, .16, 2.84, .84, 1, 34, TAN, { ...CLASS, gap: 10, sill: 4, bands: [12, 23], roof: 5 }); p.box(1.1, .3, 1.9, .84, 34, 44, CREAM, { ...CLASS, roof: 0 }); p.turn(1.5, .56, [[44, .26], [50, .26]], WHITE, { fins: 14 }); p.dome(1.5, .56, .25, 17, SKY, 50, { win: '#1f6f9c', rows: 1 }); p.mast(1.5, .56, 67, 80, GOLD);
    p.box(.16, .84, .84, 2.3, 1, 27, WHITE, { ...CLASS, gap: 8.4, bands: [9.6, 18], roof: 4 }); portico(p, 1.02, 1.98, 1.06, 5, 19, 6); 
    p.box(2.18, .84, 2.84, 1.7, 1, 23, WHITE, { ...CLASS, gap: 8.4, bands: [9.6], roof: 0 }); p.turn(2.5, 1.26, [[23, .27], [29, .27]], NAVY, { fins: 12 }); p.dome(2.5, 1.26, .27, 17, GREY, 29, { ribs: 9 }); { const a = p.at(2.42, 1.4, 36), b = p.at(2.3, 1.62, 53); p.line([a, b], DARK, 5); p.line([a, b], '#7f8894', 3.2); }
    p.flat(1, 1.3, 2.02, 2.2, '#d9c3a0', 1.3); garden(p, 1.5, 1.78, .4, 25); 
    p.flat(1.96, 1.94, 2.86, 2.62, p.dark ? '!#24603f' : '#2b8f6a', 1.3, WHITE, .9); p.line([p.at(2.41, 1.94, 1.5), p.at(2.41, 2.62, 1.5)], WHITE, .8); p.disc(2.41, 2.28, .13, null, 1.5, WHITE, .8); folk(p, 2.02, 2, 2.8, 2.56, 9);
    bus(p, .3, 2.6); bus(p, .82, 2.6); for (const u of [1.16, 1.84]) flag(p, u, 2.4, 1, 26, u < 1.5 ? NAVY : GOLD); folk(p, 1.1, 2.3, 1.9, 2.8, 14); }],
  /* a domed library at the head of a court, lecture halls, laboratories and a tall bell tower */
  university: [150, p => { lot(p, 4, '#c3c7cd');
    p.box(.2, .2, 1.24, 1.1, 1, 66, WHITE, { ...COOL, win: '#5fb3dc', gap: 6, bands: [22, 44], roof: 4 }); p.box(.3, .3, .9, .84, 66, 78, SKY, { ...COOL, win: '#cfeefa', roof: 2 }); p.dish(1.04, .9, 66, 8);
    p.box(2.84, .2, 3.8, 1.2, 1, 40, TAN, { ...CLASS, gap: 9.4, sill: 4, bands: [20], roof: 0, lip: 0 }); pitched(p, 2.84, .2, 3.8, 1.2, 40, 16, NAVY, TAN);
    p.box(1.3, .3, 2.76, 1.3, 1, 30, CREAM, { ...CLASS, gap: 13, pw: 5.4, sill: 5, bands: [29], roof: 0 }); p.turn(2.03, .8, [[30, .5], [48, .5]], WHITE, { ...CLASS, gap: 16, sill: 2, fill: .7, bands: [32, 47] }); p.dome(2.03, .8, .5, 36, '#2fa58f', 48, { ribs: 14 }); p.turn(2.03, .8, [[84, .09], [93, .08]], WHITE); p.dome(2.03, .8, .09, 6, GOLD, 93, { ribs: 3 }); p.mast(2.03, .8, 99, 110, GOLD); portico(p, 1.52, 2.54, 1.42, 6, 21, 6);
    p.box(.2, 1.4, .92, 3.1, 1, 30, BRICK, { ...CLASS, gap: 9, sill: 3.4, bands: [10, 19.4], roof: 0, lip: 0 }); pitched(p, .2, 1.4, .92, 3.1, 30, 15, NAVY, BRICK);
    p.box(3.1, 1.46, 3.8, 2.7, 1, 26, WHITE, { ...COOL, win: '#5fb3dc', bands: [13], roof: 4 }); p.vault(3.14, 1.5, 3.76, 1.94, 26, 12, SKY, { win: '#cfeefa', ribs: 9 });
    p.flat(1.12, 1.7, 2.94, 3.5, '#dcc8a4', 1.3); for (const [u, v] of [[1.5, 2.06], [2.56, 2.06]]) garden(p, u, v, .3, 20); garden(p, 2.03, 2.72, .54, 34);
    p.box(1.06, 3.1, 1.38, 3.42, 1, 84, CREAM, { lip: 0, roof: 0, bands: [28, 56, 66] }); clock(p, left(p, 1.06, 1.38, 3.42), .5, 74, 4.6); clock(p, right(p, 1.38, 3.1, 3.42), .5, 74, 4.6); for (const f of [left(p, 1.06, 1.38, 3.42), right(p, 1.38, 3.1, 3.42)]) for (const z of [10, 32, 46]) wall(p, f, .38, .62, z, z + 9, p.dark ? '!#ffe2a0' : '#4b6a90', WHITE, .5); p.prism(1.22, 3.26, .25, 84, 106, 4, S4, NAVY, { top: .03 }); p.ball(1.22, 3.26, .035, 107, GOLD);
    p.turn(3.34, 3.2, [[1, .36], [19, .33]], TAN, { ...CLASS, gap: 8, bands: [19] }); p.dome(3.34, 3.2, .33, 14, NAVY, 19, { ribs: 11 }); for (const u of [1.7, 2.1, 2.5]) flag(p, u, 3.62, 1, 25, [RED, GOLD, SKY][Math.round((u - 1.7) / .4)]); folk(p, 1.2, 3.4, 2.9, 3.86, 26); folk(p, 2.5, 2.4, 2.9, 3.4, 8); bus(p, .24, 3.6); }],
  /* a small white surgery */
  clinic: [52, p => { lot(p, 1, '#c3c7cd'); p.box(.12, .12, .88, .7, 1, 17, WHITE, { ...WARD, gap: 7.4, bands: [9], roof: 1 }); p.box(.12, .12, .5, .5, 17, 28, MINT, { ...WARD, roof: 0 }); cross(p, left(p, .5, .88, .7), .38, .5, 21, 12); p.box(.2, .7, .56, .82, 1, 8, GREEN, { lip: 0, roof: 0 }); wall(p, left(p, .2, .56, .82), .2, .8, 1, 6.6, p.dark ? '!#e4fff4' : '#bff2ff', WHITE, .5); garden(p, .69, .32, .13, 8, 17); ambulance(p, .62, .78); }],
  /* two ward blocks around a glass entrance, with a landing pad on the roof */
  hospital: [124, p => { lot(p, 3, '#c3c7cd');
    p.box(.18, .18, 1.5, 1.02, 1, 74, WHITE, { ...WARD, bands: [18, 35, 52], roof: 3 }); p.box(1.5, .18, 2.82, 1.24, 1, 46, '#e3edf0', { ...WARD, bands: [18, 35], roof: 0 }); helipad(p, 2.16, .7, .42, 47); p.box(.3, .3, .86, .74, 74, 84, GREEN, { lip: 0, roof: 1 }); p.mast(.5, .5, 84, 98);
    cross(p, left(p, .18, 1.5, 1.02), 1.32, .5, 62, 18); cross(p, right(p, 2.82, .18, 1.24), 1.06, .5, 36, 14);
    p.box(.18, 1.02, .84, 2.3, 1, 29, MINT, { ...WARD, bands: [15], roof: 3 }); p.box(.84, 1.24, 2.82, 1.9, 1, 17, WHITE, { ...WARD, gap: 7.4, bands: [9], roof: 0 }); garden(p, 1.3, 1.54, .22, 13, 17); garden(p, 2.42, 1.54, .22, 13, 17); p.turn(1.86, 1.86, [[1, .3], [22, .3]], '#8fd8ea', { ...WARD, pw: 5, fill: .8, wide: .88, bands: [22] }); p.flat(1.5, 2.1, 2.26, 2.34, GREEN, 10, WHITE, .8); for (const u of [1.54, 2.22]) p.line([p.at(u, 2.32, 1), p.at(u, 2.32, 10)], WHITE, 1.1);
    ambulance(p, 1.4, 2.5); ambulance(p, 1.78, 2.5); ambulance(p, 2.16, 2.5); garden(p, .5, 2.58, .25, 15); folk(p, 1, 2.1, 2.7, 2.46, 12); }],
  /* a curved main tower and a round one joined by bridges, over a campus of clinics and a healing garden */
  medcenter: [178, p => { lot(p, 4, '#c3c7cd');
    p.box(.2, .2, 3.8, 1.5, 1, 20, MINT, { ...WARD, gap: 7, bands: [11], roof: 0 }); p.sail(.36, 2.24, 1.2, .6, 20, [104, 138, 128, 98], WHITE, { ...WARD, gap: 6.6, pw: 4.6 }); cross(p, left(p, .36, 2.24, 1.2), 1.88, .5, 110, 20); p.mast(.98, .9, 138, 156);
    p.tube([2.1, .9, 58], [2.8, .9, 58], SKY, 7); p.tube([2.1, .9, 82], [2.8, .9, 82], SKY, 7); p.turn(3.04, .86, [[20, .5], [96, .5]], '#e3edf0', { ...WARD, bands: [44, 70, 96] }); p.turn(3.04, .86, [[96, .52], [100, .6]], GREEN); helipad(p, 3.04, .86, .54, 101);
    p.box(.2, 1.5, 1.2, 2.9, 1, 38, WHITE, { ...WARD, bands: [19], roof: 5 }); cross(p, right(p, 1.2, 1.5, 2.9), 1.4, .36, 27, 14); p.box(2.8, 1.5, 3.8, 2.6, 1, 32, '#e3edf0', { ...WARD, bands: [16], roof: 0 }); garden(p, 3.06, 1.98, .2, 12, 32); garden(p, 3.52, 1.98, .2, 12, 32); 
    p.turn(2, 1.62, [[1, .4], [27, .4]], '#8fd8ea', { ...WARD, pw: 5, fill: .8, wide: .88, bands: [14, 27] }); p.flat(1.5, 1.98, 2.5, 2.26, GREEN, 11, WHITE, .8); for (const u of [1.54, 2.46]) p.line([p.at(u, 2.24, 1), p.at(u, 2.24, 11)], WHITE, 1.1);
    garden(p, 1.98, 2.98, .56, 34); p.box(.3, 3.14, 1.16, 3.7, 1, 15, MINT, { ...WARD, gap: 7, roof: 2 }); pad(p, 3.24, 3.2, .46); ambulance(p, 1.4, 3.66); ambulance(p, 1.8, 3.66); ambulance(p, 2.2, 3.66); folk(p, 1.4, 3.84, 3.6, 3.92, 12); folk(p, 2.6, 2.8, 2.76, 3.8, 9); }],
};
Object.assign(kit.structs, places); Object.assign(Art.TALL, { school: 26, academy: 36, university: 44, clinic: 18, hospital: 56, medcenter: 70 });

/* ================= high-tech works: clean white shells, wide glass and no chimneys. h is the height and L the level ================= */
const LAB = { ...CWIN, gap: 5.4, pw: 4.4, fill: .7, wide: .84 }, line = (p, u0, v0, u1, v1, z, c = '!' + TEAL) => p.line([p.at(u0, v1, z), p.at(u1, v1, z), p.at(u1, v0, z)], c, 1.1);
const add = (livery, f, one) => (one ? [14, 25, 44] : [66, 96]).forEach((h, i) => { const d = p => f(p, h, i + 1); d.livery = livery; tech[one ? i : i + 3].push(d); });
add('azure', (p, h, L) => { // laboratory block beside a glass-roofed clean room
  lot(p, 1); p.box(.1, .1, .54, .88, 1, h, ICE, { ...LAB, bands: [h * .5], roof: L }); line(p, .1, .1, .54, .88, h - 2); p.box(.54, .18, .9, .82, 1, h * .45, BONE, { lip: 0, roof: 0 }); p.vault(.54, .18, .9, .82, h * .45, 10, GLASS, { ribs: 12, win: DEEP }); p.dish(.3, .36, h, 3 + L); if (L > 2) p.mast(.2, .7, h, h + 14, TEAL); }, 1);
add('teal', (p, h, L) => { // robot works under a white dome
  lot(p, 1); p.turn(.42, .42, [[1, .33], [6, .33]], SLATE, { bands: [6] }); p.dome(.42, .42, .32, 12 + L * 3, ICE, 6, { win: DEEP, rows: 2 }); p.turn(.78, .74, [[1, .13], [h, .1]], BLUE, { ...LAB, bands: [h * .5, h] }); p.disc(.78, .74, .06, '!' + TEAL, h + .4); p.box(.12, .78, .5, .92, 1, 5 + L, ICE, { lip: 0, roof: 0 }); line(p, .12, .78, .5, .92, 4); if (L > 1) p.tube([.56, .54, h * .5], [.72, .68, h * .5], ICE, 4); }, 1);
add('ice', (p, h, L) => { // computing stack: dark racks between white decks
  lot(p, 1); const n = L + 1, f = (h - 1) / n; for (let i = 0; i < n; i++) { const s = .38 - i * .035, z = 1 + i * f; p.box(.5 - s, .5 - s, .5 + s, .5 + s, z, z + f - 2.4, DEEP, { ribs: 9, lip: 0, roof: 0 }); line(p, .5 - s, .5 - s, .5 + s, .5 + s, z + f * .5); p.box(.47 - s, .47 - s, .53 + s, .53 + s, z + f - 2.4, z + f, ICE, { lip: 0, roof: 0 }); } p.turn(.5, .5, [[h, .15], [h + 5, .12]], ICE, { cap: TEAL }); p.mast(.72, .3, h, h + 10, TEAL); }, 1);
add('rocket', (p, h, L) => { // assembly hall under tilted solar panels
  lot(p, 1); const w = h * .7 + 2; p.box(.08, .1, .92, .74, 1, w, ICE, { ...LAB, roof: 0, bands: [w * .55] }); for (let i = 0; i < 4; i++) { const u = .12 + i * .2, q = [p.at(u, .7, w + 6), p.at(u + .16, .7, w + 1), p.at(u + .16, .14, w + 1), p.at(u, .14, w + 6)]; p.poly(q, '#1d4fa8', '#dfe8f2', .6); } p.turn(.2, .84, [[1, .09], [h, .08]], SKYB, { ...LAB, bands: [h] }); p.box(.42, .78, .9, .92, 1, 7, BLUE, { lip: 0, roof: 0 }); line(p, .42, .78, .9, .92, 5); }, 1);
add('azure', (p, h, L) => { // research ring around a glass tower
  lot(p, 2); p.disc(1, 1, .84, SLATE, 1.2); p.torus(1, 1, .7, 12, 17, ICE, 'back', { win: DEEP }); if (L > 1) p.torus(1, 1, .6, 32, 15, ICE, 'back', { win: DEEP }); p.dome(1, 1, .42, 12, '#a9ded0', 1, { glass: 1 }); p.turn(1, 1, [[1, .26], [h * .6, .2], [h, .3]], SKYB, { ...LAB, bands: [h * .3, h * .6, h] }); p.dome(1, 1, .28, 13, GLASS, h, { ribs: 8 }); p.torus(1, 1, .7, 12, 17, ICE, 'front', { win: DEEP }); if (L > 1) p.torus(1, 1, .6, 32, 15, ICE, 'front', { win: DEEP }); p.mast(1, 1, h + 14, h + 28, TEAL); });
add('teal', (p, h, L) => { // two curved laboratories joined by a bridge
  lot(p, 2); p.box(.1, .1, 1.9, 1.9, 1, 9, SLATE, { ...LAB, roof: 0 }); line(p, .1, .1, 1.9, 1.9, 8); p.sail(.2, 1.7, .72, .4, 9, [h * .8, h, h * .6], ICE, LAB); p.tube([1, .66, h * .42], [1, 1.2, h * .42], BLUE, 7); p.sail(.3, 1.8, 1.5, .4, 9, [h * .4, h * .55, h * .78], ICE, LAB); p.dome(.4, 1.72, .14, 8, '#a9ded0', 9, { glass: 1 }); p.dish(1.72, .5, 9, 9); if (L > 1) p.mast(.95, .5, h, h + 18, TEAL); });
add('ice', (p, h, L) => { // chip works: a long white hall, glass pyramids and a control tower
  lot(p, 2); const w = h * .4; p.box(.1, .1, 1.9, 1.24, 1, w, ICE, { ...LAB, sill: 5, bands: [w * .5], roof: 0 }); line(p, .1, .1, 1.9, 1.24, w - 2.4); for (let i = 0; i < 3; i++) p.prism(.44 + i * .56, .66, .3, w, w + 15 + L * 3, 4, S4, GLASS, { top: .04 }); p.turn(.44, 1.56, [[1, .24], [h * .74, .16], [h, .26]], ICE, { bands: [h * .3, h * .55], fins: 9 }); p.turn(.44, 1.56, [[h, .28], [h + 9, .3]], DEEP, { ...LAB, gap: 8 }); p.turn(.44, 1.56, [[h + 9, .3], [h + 12, .12]], ICE); p.mast(.44, 1.56, h + 12, h + 26, TEAL); p.box(.86, 1.36, 1.88, 1.88, 1, 13 + L * 5, BLUE, { ...LAB, roof: 0 }); for (let i = 0; i < 4; i++) p.poly([p.at(.92 + i * .24, 1.8, 19 + L * 5), p.at(1.1 + i * .24, 1.8, 14 + L * 5), p.at(1.1 + i * .24, 1.42, 14 + L * 5), p.at(.92 + i * .24, 1.42, 19 + L * 5)], '#1d4fa8', '#dfe8f2', .6); });
})();
