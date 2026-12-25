/* Spacecity 4096: how each world looks. Titan's own ground and sky are in titan.js; the Moon and Europa are painted here,
   along with the solar farm and the fission plant that stand on them. The rules for each world are in rules.js, under WORLDS. */
(function () {
'use strict';
const { tone, rng, sprite, HW, HH, kit } = Art, { IWIN, COOL } = kit, { ICE, BONE, SLATE, STEEL, RUST, OCHRE, CORAL, TEAL } = kit.C;
const N = Sim.N, AREA = Sim.NN / 9216, LONG = 14 * N / 96, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const PLAIN_INK = { map: {} };      // rocks here are lit in neutral greys, not the warm tones used under Titan's haze

/* ---- the ground: relief first, lit from the left, then colour. look.paint gives the colour of one spot ---- */
function ground(city, look) {
  const K = Math.min(innerWidth, innerHeight) < 600 ? 17 : 26, W = N * K, c = document.createElement('canvas'); c.width = c.height = W;
  const g = c.getContext('2d', { willReadFrequently: true }), r = rng(city.seed + 5), noise = Art.noise(r), low = city.terr.map(t => t === Sim.LAKE ? 1 : 0), deep = new Float32Array(N * N), shore = new Float32Array(N * N);
  const L = (arr, x, y) => arr[clamp(y, 0, N - 1) * N + clamp(x, 0, N - 1)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) s += L(low, x + a, y + b); deep[y * N + x] = s / 25; s = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) s += L(low, x + a, y + b); shore[y * N + x] = (L(low, x, y) + s / 9) / 2; }      // how far a spot is from the edge of a crater or a sheet of thin ice, and the edge itself with its corners rounded
  g.scale(K, K); look.marks(g, r); const mark = g.getImageData(0, 0, W, W).data, im = g.createImageData(W, W), d = im.data, wet = new Float32Array(W * W), pit = new Float32Array(W * W), ht = new Float32Array(W * W);
  for (let py = 0; py < W; py++) for (let px = 0; px < W; px++) {
    const x = px / K, y = py / K, fx = x - .5, fy = y - .5, i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, o = py * W + px, at = arr => (L(arr, i, j) * (1 - a) + L(arr, i + 1, j) * a) * (1 - b) + (L(arr, i, j + 1) * (1 - a) + L(arr, i + 1, j + 1) * a) * b;
    let m = at(shore); if (m > .02 && m < .98) m += (noise(x * 2.2, y * 2.2) - .5) * .2 + (noise(x * 7, y * 7) - .5) * .08;
    wet[o] = m; pit[o] = m > .1 ? at(deep) * Math.min(1, (m - .1) * 3) : 0; ht[o] = noise(x * 2.6, y * 2.6) * look.rough + noise(x * 9, y * 9) * .06 + look.relief(noise, x, y, m, pit[o], mark[o * 4 + 3] / 255);
  }
  for (const [n, from, more] of look.craters) for (let k = 0; k < n * AREA; k++) { const cx = r() * N, cy = r() * N, cr = from + r() * r() * more, q = Math.ceil(cr * 1.7 * K);
    for (let py = Math.max(0, cy * K - q | 0); py < Math.min(W, cy * K + q); py++) for (let px = Math.max(0, cx * K - q | 0); px < Math.min(W, cx * K + q); px++) { const e = Math.hypot(px / K - cx, py / K - cy) / cr, o = py * W + px; if (e > 1.7 || wet[o] > .3) continue; ht[o] += (e < 1 ? (e * e - .72) * .62 : (1.7 - e) * (1.7 - e) * .36) * Math.min(1, cr); } }
  const out = [0, 0, 0];
  for (let py = 0; py < W; py++) for (let px = 0; px < W; px++) {
    const o = py * W + px, z = o * 4, xa = px > 0 ? 1 : 0, xb = px < W - 1 ? 1 : 0, ya = py < W - 1 ? W : 0, yb = py > 0 ? W : 0, sl = (ht[o + xb - yb] - ht[o - xa + ya]) * K / 30, a = mark[z + 3] / 255 * (1 - clamp((wet[o] - .3) * 5, 0, 1));
    look.paint(out, noise, px / K, py / K, wet[o], pit[o]); if (a) for (let k = 0; k < 3; k++) out[k] = mix(out[k], mark[z + k], a);
    const l = clamp(sl * 2.5, -look.shade, .45), f = (r() - .5) * 10; for (let k = 0; k < 3; k++) d[z + k] = (l > 0 ? mix(out[k], look.sun[k], l) : mix(out[k], look.dusk[k], -l)) + f; d[z + 3] = 255;
  }
  g.putImageData(im, 0, 0); return c;
}

/* ---- skies: no air on either world, so black, with stars down to the horizon ---- */
function space(w, h, seed, tint) {
  const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); const g = c.getContext('2d'), r = rng(seed), u = Math.max(w, h * 1.2), f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#04050b'); f.addColorStop(1, tint); g.fillStyle = f; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h / 2600; i++) { const q = r(); g.fillStyle = `rgba(${q < .2 ? '255,226,196' : q < .4 ? '196,216,255' : '255,255,255'},${.2 + r() * .75})`; const s = q > .93 ? 2 : 1.1; g.fillRect(r() * w, r() * h * .75, s, s); }
  return { c, g, r, u };
}
function sun(g, x, y, s) { const f = g.createRadialGradient(x, y, 0, x, y, s * 9); [[0, 'rgba(255,255,255,1)'], [.1, 'rgba(255,255,250,1)'], [.14, 'rgba(255,248,226,.45)'], [.4, 'rgba(255,240,210,.1)'], [1, 'rgba(255,240,210,0)']].forEach(q => f.addColorStop(...q)); g.fillStyle = f; g.fillRect(x - s * 9, y - s * 9, s * 18, s * 18); }
/* a ball lit from the left, with its night side */
function globe(g, x, y, P, tilt, paint) {
  g.save(); g.translate(x, y); g.rotate(tilt); g.beginPath(); g.arc(0, 0, P, 0, 7); g.clip(); paint(P); g.rotate(-tilt);
  const f = g.createRadialGradient(-P * .55, -P * .35, P * .2, -P * .3, -P * .15, P * 1.4); f.addColorStop(0, 'rgba(255,255,255,.22)'); f.addColorStop(.45, 'rgba(10,10,24,0)'); f.addColorStop(1, 'rgba(3,4,12,.96)'); g.fillStyle = f; g.fillRect(-P, -P, 2 * P, 2 * P); g.restore();
}
/* ranges fading into the distance; round gives worn hills, otherwise they are jagged */
function ranges(g, r, w, h, list, round, lit) {
  for (const [top, foot, y, a, step] of list) { const pts = []; let e = 0, s = 0; for (let x = -20; x <= w + 40; x += step) { s = s * (round ? .9 : .7) + (r() - .5) * a * (round ? .22 : .7); e = (e + s) * .94; pts.push([x, h * (y + e)]); }
    g.beginPath(); g.moveTo(-20, h); pts.forEach(p => g.lineTo(...p)); g.lineTo(w + 40, h); const f = g.createLinearGradient(0, h * (y - .12), 0, h * (y + .22)); f.addColorStop(0, top); f.addColorStop(1, foot); g.fillStyle = f; g.fill();
    for (let i = 1; i < pts.length; i++) if (pts[i][1] < pts[i - 1][1]) { g.beginPath(); g.moveTo(...pts[i]); g.lineTo(...pts[i - 1]); g.lineTo(pts[i][0] - step * .6, pts[i][1] + 26 + r() * 22); g.fillStyle = lit; g.fill(); } }
}
function moonSky(w, h) {
  const { c, g, r, u } = space(w, h, 23, '#14151c'); sun(g, w * .16, h * .2, u * .02);
  globe(g, w * .74, h * .27, u * .085, -.35, P => { const q = rng(5); g.fillStyle = '#2468b8'; g.fillRect(-P, -P, 2 * P, 2 * P);
    for (const [x, y, s, col] of [[-.35, -.35, .36, '#5f8d4e'], [-.12, -.5, .26, '#8a9a5a'], [-.2, .3, .3, '#4f8a4a'], [-.1, .55, .2, '#8f8a58'], [.55, -.2, .34, '#a8935c'], [.6, .2, .28, '#5f8d4e']]) for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse((x + (q() - .5) * s) * P, (y + (q() - .5) * s) * P, s * P * (.2 + q() * .26), s * P * (.14 + q() * .2), q() * 3, 0, 7); g.fillStyle = col; g.fill(); }
    g.lineCap = 'round'; for (let i = 0; i < 90; i++) { const y = (q() * 2 - 1) * P, x = (q() * 2 - 1) * P, l = P * (.06 + q() * .3); g.beginPath(); g.moveTo(x - l, y); g.quadraticCurveTo(x, y - P * (q() - .3) * .3, x + l, y + P * .05); g.strokeStyle = `rgba(255,255,255,${.12 + q() * .4})`; g.lineWidth = P * (.015 + q() * .05); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.92)'; for (const y of [-1, 1]) { g.beginPath(); g.ellipse(0, y * P, P * .46, P * .14, 0, 0, 7); g.fill(); } });
  { const x = w * .74, y = h * .27, P = u * .085, f = g.createRadialGradient(x, y, P * .96, x, y, P * 1.16); f.addColorStop(0, 'rgba(120,190,255,.4)'); f.addColorStop(1, 'rgba(120,190,255,0)'); g.fillStyle = f; g.beginPath(); g.arc(x, y, P * 1.16, 0, Math.PI * 2); g.closePath(); g.moveTo(x + P, y); g.arc(x, y, P, 0, Math.PI * 2); g.fill('evenodd'); }
  ranges(g, r, w, h, [['#6d6e74', '#9b9b9e', .54, .1, 9], ['#7f7f84', '#a8a7a7', .63, .1, 8], ['#8e8d90', '#b4b2b0', .74, .1, 7], ['#77767a', '#a3a19f', .86, .08, 6]], true, 'rgba(255,255,255,.05)'); return c;
}
function europaSky(w, h) {
  const { c, g, r, u } = space(w, h, 37, '#0c1a2c'); sun(g, w * .14, h * .16, u * .009); const X = w * .7, Y = h * .3, J = u * .2;
  globe(g, X, Y, J, -.22, P => { const q = rng(9), B = ['#f0dfc2', '#b9805a', '#e9cfa6', '#a3664a', '#f4e8d2', '#c99a6e', '#dfc096', '#8f5d49']; g.fillStyle = '#e6cda6'; g.fillRect(-P, -P, 2 * P, 2 * P);
    for (let i = -17; i < 18; i++) { const y = i / 17 * P; g.beginPath(); g.moveTo(-P, y); for (let x = -P; x <= P; x += P / 26) g.lineTo(x, y + Math.sqrt(Math.max(0, 1 - (x / P) ** 2)) * P * .06 + Math.sin(x / P * 13 + i * 2.3) * P * .009); g.strokeStyle = B[(i + 17) * 5 % 8]; g.globalAlpha = .7; g.lineWidth = P * (.03 + q() * .06); g.stroke(); }
    g.globalAlpha = 1; for (const [a, b, col] of [[.2, .115, '#f3e2c6'], [.155, .083, '#c4573a'], [.09, .044, '#dd7a55']]) { g.beginPath(); g.ellipse(-P * .25, P * .36, P * a, P * b, .06, 0, 7); g.fillStyle = col; g.fill(); } });
  globe(g, w * .4, h * .13, u * .014, 0, P => { g.fillStyle = '#e8d36a'; g.fillRect(-P, -P, 2 * P, 2 * P); g.fillStyle = '#b8742e'; g.fillRect(-P * .3, -P * .1, P * .6, P * .4); });
  for (const [x, k] of [[.27, .3], [.9, .2]]) for (let i = 0; i < 26; i++) { const a = (r() - .5) * .75, l = h * k * (.6 + r() * .5), f = g.createLinearGradient(0, h * .6, 0, h * .6 - l); f.addColorStop(0, 'rgba(214,236,255,.17)'); f.addColorStop(1, 'rgba(214,236,255,0)'); g.beginPath(); g.moveTo(w * x, h * .62); g.lineTo(w * x + (a - .05) * l, h * .6 - l); g.lineTo(w * x + (a + .05) * l, h * .6 - l); g.fillStyle = f; g.fill(); }      // water thrown up from below the ice
  ranges(g, r, w, h, [['#7f9bb4', '#a9c0d2', .55, .05, 9], ['#93afc6', '#bdd1df', .64, .07, 8], ['#a9c3d6', '#d0dfe9', .74, .08, 7], ['#8fb0c8', '#c3d7e4', .85, .09, 6]], false, 'rgba(255,255,255,.2)'); return c;
}

/* ---- loose detail on open ground: the six kinds view.js deals out ---- */
const rock = (p, u, v, s, c) => { const [x, y] = p.at(u, v); p.poly([[x - s, y], [x - s * .7, y - s * .7], [x - s * .1, y - s], [x + s * .3, y + s * .25]], tone(c, .3)); p.poly([[x + s * .3, y + s * .25], [x - s * .1, y - s], [x + s * .7, y - s * .6], [x + s, y - s * .05]], tone(c, -.5)); };
const dent = (p, u, v, s) => { p.disc(u, v, s, '#c9c8c6'); const [x, y] = p.at(u, v), g = p.g; p.disc(u, v, s * .84, '#8d8c8e'); g.save(); g.beginPath(); g.ellipse(x, y, s * .84 * 45, s * .84 * 22.6, 0, 0, 7); g.clip(); g.beginPath(); g.ellipse(x - s * 13, y - s * 3, s * 34, s * 19, 0, 0, 7); g.rect(x + 60, y - 40, -120, 80); g.fillStyle = p.dark ? '#14121e' : '#55545a'; g.fill('evenodd'); g.restore(); };
const wreck = p => { p.turn(.46, .5, [[0, .15], [5, .13]], STEEL, { bands: [3] }); p.dish(.44, .46, 4, 4); p.line([p.at(.5, .5, 3), p.at(.82, .56, 0)], '#d5dade', 1.2); };
const DECOR = {
  moon: [
    p => { for (let i = 0; i < 5; i++) rock(p, .2 + p.r() * .6, .15 + i * .16, 1.6 + p.r() * 3.6, p.r() < .5 ? '#8f8e90' : '#a9a7a5'); },
    p => { rock(p, .5, .5, 5 + p.r() * 4, '#9c9a99'); rock(p, .74, .62, 2.4, '#8f8e90'); rock(p, .36, .72, 1.8, '#a9a7a5'); },
    p => dent(p, .5, .5, .3), p => { dent(p, .44, .42, .2); dent(p, .7, .7, .1); },
    p => { for (let i = 0; i < 3; i++) dent(p, .2 + p.r() * .6, .25 + i * .24, .04 + p.r() * .06); },
    p => { wreck(p); for (const k of [0, .07]) p.line(Array.from({ length: 8 }, (_, i) => p.at(.56 + k + i * .05, .62 + k + Math.sin(i * .8) * .05)), '#6f6e7299', 1); },      // an old probe and the tracks beside it
  ],
  europa: [
    p => { for (let i = 0; i < 5; i++) rock(p, .2 + p.r() * .6, .15 + i * .16, 1.6 + p.r() * 3.4, p.r() < .5 ? '#a9c6da' : '#d3e4ee'); },
    p => { for (let i = 0; i < 5; i++) { const [x, y] = p.at(.24 + p.r() * .5, .2 + i * .14), h = 8 + p.r() * 12, k = (p.r() - .5) * 5; p.poly([[x - 2.4, y], [x + k, y - h], [x + .4, y + 1]], '#f3fbff'); p.poly([[x + .4, y + 1], [x + k, y - h], [x + 2.6, y]], '#7fa9c6'); } },
    p => { p.turn(.5, .5, [[0, .3], [6, .1]], '#cfe2ee', { open: 1, fins: 8 }); rock(p, .76, .7, 3, '#a9c6da'); },
    p => { p.disc(.5, .5, .33, '#e4f3fb'); p.disc(.5, .5, .27, '#2f7ea8'); p.disc(.46, .54, .12, '#7cc4e4'); },
    p => { const g = p.g; for (let i = 0; i < 2; i++) { const a = p.at(.1, .3 + i * .3), b = p.at(.55, .36 + i * .34), c = p.at(.94, .24 + i * .4); for (const [w, col] of [[2, p.dark ? '#2c2430' : '#a5735c'], [.7, p.dark ? '#4a4660' : '#eadbd2']]) { g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(...b, ...c); g.strokeStyle = col; g.lineWidth = w; g.stroke(); } } },
    p => { wreck(p); rock(p, .7, .3, 2, '#a9c6da'); },
  ],
};
/* worn hills, for a world where nothing sharp has been cut by wind or frost */
const hill = (size, v) => sprite(`cm${size}${v % 9}`, 1, 28 + size * 16, p => {
  const r = p.r, g = p.g, base = ['#a3a2a2', '#b1afad', '#969597', '#aaa8a6', '#9d9b9b'][v % 5];
  for (let i = 0; i < 2 + (size ? 1 : 0); i++) { const [x, y] = p.at(.5 + (r() - .5) * .4, .34 + i * .24 + (r() - .5) * .1), w = 13 + size * 5 + r() * 7 - i * 3, h = (8 + size * 11) * (.7 + r() * .6) * (1 - i * .22), k = (r() - .5) * w * .5, t = h * 1.25; p.top = Math.min(p.top, y - h);
    if (!p.dark) { g.beginPath(); g.ellipse(x + w * .45, y + w * .04, w * .95, w * .3, 0, 0, 7); g.fillStyle = 'rgba(6,6,16,.34)'; g.fill(); }
    g.beginPath(); g.moveTo(x - w, y); g.bezierCurveTo(x - w * .62, y - h * .3, x + k - w * .42, y - t, x + k, y - h); g.bezierCurveTo(x + k + w * .4, y - h * .86, x + w * .6, y - h * .24, x + w, y); g.quadraticCurveTo(x, y + w * .42, x - w, y);
    g.fillStyle = p.grad(x - w, y - h, x + w * .9, y, [[0, tone(base, .42)], [.42, tone(base, .12)], [.62, tone(base, -.36)], [1, tone(base, -.68)]]); g.fill(); g.save(); g.clip();
    for (let j = 0; j < 7; j++) { const u = x + (r() - .6) * w * 1.3, q = y - r() * h * .8, s = 1 + r() * 2.4; g.beginPath(); g.ellipse(u, q, s, s * .6, 0, 0, 7); g.fillStyle = p.lo(.22); g.fill(); g.beginPath(); g.ellipse(u + s * .3, q + s * .25, s * .7, s * .4, 0, 0, 7); g.fillStyle = p.hi(.2); g.fill(); } g.restore(); }
  for (let i = 0; i < 4; i++) rock(p, .15 + r() * .7, .72 + r() * .22, 1.4 + r() * 1.8, base);
}, false, PLAIN_INK);
const decor = w => (kind, v) => sprite(`d${w}${kind}${v % 3}`, 1, 24, DECOR[w][kind], false, PLAIN_INK);

/* ---- what each world hands to the map view ----
   side: the cut edges of the map; map: minimap colours; crag: rock colours, cap, cap in shade, edge light, or hill to paint them another way; spray: what rises from vents; low: how long the shadow of a rough tile is, 26 if missing */
Art.LOOKS = {
  titan: { id: '', air: true, ground: Art.ground, sky: Art.sky, side: ['#b5764c', '#6e3d35', '#96593f', '#552c2d'], grid: '80,36,30', shadow: ['52,18,40', .34], glint: ['#a99ac0', '#ffcf96'], spray: '#fff0dc', tile: '#d79c62', map: ['#d79c62', '#472a34', '#b07a52', '#8a4a34'],
    crag: [['#cfa67e', '#dcb78f', '#c0926f', '#d3ad88', '#c79a78'], '#fff3dd', '#e6c9ab', '#fffaf0'], grit: ['90,40,24', '255,232,190', '84,38,26', '255,236,204', '60,24,30', '176,122,82', '238,200,150'] },
  moon: { id: 'm', low: 12, ground: c => ground(c, Art.LOOKS.moon), sky: moonSky, side: ['#8b8a8c', '#4b4a50', '#6e6d71', '#37363c'], grid: '20,20,30', shadow: ['6,6,16', .46], tile: '#a5a4a3', map: ['#a5a4a3', '#2b2b31', '#77767a', '#5c5b61'],
    hill, grit: ['40,40,48', '255,255,255', '44,44,52', '255,255,255', '20,20,28', '122,121,123', '205,204,202'], decor: decor('moon'),
    rough: .22, craters: [[26, 1, 2.6], [120, .3, 1], [900, .07, .26]], shade: .72, sun: [255, 253, 246], dusk: [12, 12, 20],
    /* bright rays thrown out by a few young craters */
    marks(g, r) { for (let i = 0; i < 5 * AREA; i++) { const x = r() * N, y = r() * N, s = 5 + r() * 9; for (let k = 0; k < 46; k++) { const a = r() * 6.283, l = s * (.25 + r() * r()), w = .05 + r() * .16; g.beginPath(); g.moveTo(x + Math.cos(a - w) * .8, y + Math.sin(a - w) * .8); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.lineTo(x + Math.cos(a + w) * .8, y + Math.sin(a + w) * .8); g.fillStyle = 'rgba(226,225,221,.16)'; g.fill(); } } },
    relief: (noise, x, y, m, pit) => -clamp((m - .22) * 1.5, 0, 1) * 1.9 - pit * 3.4 + clamp(1 - Math.abs(m - .16) * 7, 0, 1) * .3,
    paint(o, noise, x, y, m, pit) { const n = noise(x * .2, y * .2) + (noise(x * .9 + 70, y * .9) - .5) * .16 + (noise(x * 3.1, y * 3.1 + 40) - .5) * .06, t = n * .6 + noise(x * 1.1 + 9, y * 1.1) * .4, sea = clamp((.46 - n) * 5, 0, 1), k = clamp((m - .4) * 2.4, 0, 1) * (.3 + pit * .5); o[0] = mix(mix(142, 186, t), 112, sea); o[1] = mix(mix(141, 184, t), 112, sea); o[2] = mix(mix(141, 180, t), 117, sea); o[0] = mix(o[0], 20, k); o[1] = mix(o[1], 20, k); o[2] = mix(o[2], 28, k); } },
  europa: { id: 'e', low: 12, ground: c => ground(c, Art.LOOKS.europa), sky: europaSky, side: ['#a9c4d6', '#5b7f9b', '#7fa3bc', '#3d5f7c'], grid: '20,60,90', shadow: ['14,34,66', .4], glint: ['#8fb4e0', '#dff6ff'], spray: '#f2fbff', tile: '#d3e2ec', map: ['#d3e2ec', '#1f5c86', '#8fb4cc', '#f6fbff'],
    crag: [['#c3dbe9', '#d6e8f2', '#b3cfe0', '#cde1ed', '#bcd5e5'], '#ffffff', '#dcecf5', '#ffffff'], grit: ['60,100,130', '255,255,255', '110,84,76', '255,255,255', '40,70,100', '150,184,206', '240,249,255'], decor: decor('europa'),
    rough: .2, craters: [[7, .6, 1.4], [70, .1, .3]], shade: .5, sun: [255, 255, 255], dusk: [38, 66, 104],
    /* the long rust-coloured cracks that cross the whole moon: a stain, two dark edges and a pale middle */
    marks(g, r) { for (let i = 0; i < 26 * AREA + LONG; i++) { const x = r() * N, y = r() * N, a = [.35, 1.25, 2.3][i % 3] + (r() - .5) * .7, l = i < LONG ? N * 1.2 : 9 + r() * 26, bend = (r() - .5) * l * .4, w = i < LONG ? .34 + r() * .4 : .16 + r() * .2, ex = Math.cos(a), ey = Math.sin(a);
      for (const [off, wide, col] of [[0, 3.2, 'rgba(172,116,88,.16)'], [0, 1.7, 'rgba(160,98,70,.3)'], [-.42, .3, 'rgba(118,62,44,.72)'], [.42, .3, 'rgba(118,62,44,.72)'], [0, .36, 'rgba(240,228,220,.75)']]) { const u = x - ey * off * w, v = y + ex * off * w; g.beginPath(); g.moveTo(u - ex * l, v - ey * l); g.quadraticCurveTo(u - ey * bend, v + ex * bend, u + ex * l, v + ey * l); g.strokeStyle = col; g.lineWidth = wide * w; g.stroke(); } } },
    relief: (noise, x, y, m, pit, mark) => mark * .16 - clamp((m - .2) * 1.6, 0, 1) * .22,
    paint(o, noise, x, y, m, pit) {
      if (m > .5) { const t = clamp((m - .5) * 1.4 + pit * .5, 0, 1), f = Math.abs(noise(x * .8 + 20, y * .8 + 7) - .5), f2 = Math.abs(noise(x * 2.1 + 3, y * 2.1 + 41) - .5), s = Math.max(f < .016 ? .55 * (1 - f / .016) : 0, f2 < .02 ? .28 * (1 - f2 / .02) : 0) + Math.max(0, noise(x * .5 + 30, y * 1.4) - .58) * .7, e = m < .57 ? .7 : 0; o[0] = mix(mix(86, 16, t), 226, Math.max(s, e)); o[1] = mix(mix(158, 74, t), 244, Math.max(s, e)); o[2] = mix(mix(194, 116, t), 252, Math.max(s, e)); return; }
      const n = noise(x * .24, y * .24), t = n * .5 + noise(x * 1.1 + 9, y * 1.1) * .5, stain = clamp((noise(x * .16 + 60, y * .16 + 11) - .55) * 3, 0, 1) * noise(x * 3.4, y * 3.4) * .6, blue = clamp((.44 - n) * 2.4, 0, .6); o[0] = mix(mix(mix(188, 236, t), 150, blue), 178, stain); o[1] = mix(mix(mix(206, 243, t), 190, blue), 138, stain); o[2] = mix(mix(mix(220, 249, t), 216, blue), 116, stain); } },
};

/* ---- the two plants only these worlds have ---- */
Object.assign(kit.structs, {
  /* rows of dark blue panels, tipped toward the light */
  solar: [34, p => { kit.lot(p, 2, '#6f6a7c'); const row = (u0, u1, v, d) => { const n = Math.round((u1 - u0) / .2), m = (a, k) => p.at(u0 + (u1 - u0) * a, v + d * k, 14 - 11 * k);
      for (const u of [u0 + .1, u1 - .1]) { p.line([p.at(u, v + .04, 1), p.at(u, v + .04, 13)], '#5a616c', 1.6); }
      p.poly([m(0, 0), m(1, 0), m(1, 1), m(0, 1)], p.grad(...m(0, 1), ...m(1, 0), [[0, '#2f6fd6'], [.45, '#1d4696'], [1, '#142c66']]), '#dfe5ea', 1.1);
      if (!p.dark) p.veil([m(.1, 0), m(.32, 0), m(.2, 1), m(-.0, 1)], p.hi(.34)); const L = []; for (let i = 1; i < n; i++) L.push([m(i / n, 0), m(i / n, 1)]); for (const k of [.33, .66]) L.push([m(0, k), m(1, k)]); p.hair(L, p.dark ? '#5b7fc255' : '#a9cbf5', .5); p.line([m(0, 1), m(1, 1)], '#f3f5f7', 1.2); };
    for (const v of [.14, .6, 1.06]) { row(.12, .94, v, .36); row(1.06, 1.88, v, .36); } row(.12, .94, 1.52, .36);
    p.box(1.16, 1.56, 1.5, 1.82, 1, 11, ICE, { ...COOL, roof: 1 }); p.box(1.6, 1.6, 1.8, 1.8, 1, 7, SLATE, { lip: 0 }); p.pipe([[1.5, 1.7, 4], [1.6, 1.7, 4]], TEAL, 2); p.lamp(1.33, 1.69, 13, TEAL, 1.1); }],
  /* an older, dirtier kind of reactor: two cooling towers, a domed core and a turbine hall */
  fission: [96, p => { kit.lot(p, 3, '#7a5a4c'); const cool = (u, v) => { p.turn(u, v, [[1, .5], [14, .43], [32, .35], [48, .33], [66, .39]], ICE, { bands: [56, 62], open: 1 }); };
    cool(.62, .62); cool(1.72, .56); p.box(2.3, .2, 2.84, 1.3, 1, 18, SLATE, { ...IWIN, ribs: 9, bands: [10], roof: 5 });
    p.turn(.86, 1.86, [[1, .56], [26, .56]], ICE, { bands: [8, 20], fins: 14 }); p.dome(.86, 1.86, .56, 25, OCHRE, 26, { ribs: 14 }); p.lamp(.86, 1.86, 53, '#ff5a4d', 1.5);
    p.box(1.66, 1.44, 2.8, 2.2, 1, 22, BONE, { ...IWIN, ribs: 11, bands: [12], roof: 6 }); p.pipe([[1.36, 1.9, 16], [1.66, 1.9, 16]], STEEL, 4); p.pipe([[1.72, 1, 5], [1.9, 1.2, 5], [1.9, 1.44, 5]], CORAL, 3.4);
    for (let i = 0; i < 4; i++) p.turn(1.74 + i * .3, 2.6, [[1, .11], [13, .11]], RUST, { bands: [5, 10] }); p.box(.2, 2.58, 1.2, 2.84, 1, 9, SLATE, { ...IWIN, roof: 2 }); }],
});
Art.look = Art.LOOKS.titan;
})();
