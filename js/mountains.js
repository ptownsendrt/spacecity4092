/* Spacecity 4092: the mountains, and the buildings that cling to them. How high the land is comes from City.relief() in sim.js.
   In the buildings, D(s, a) is a spot s tiles in from the front corner and a tiles to the right of it, and heights are above the
   front corner. The rock behind is the mountain itself, cut to fit by the cliff entry in STRUCTS. Paint back to front. */
(function () {
'use strict';
const { kit, tone, ink, rng, HW, HH, R, Q } = Art, { N, NN } = Sim, M = N + 1, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t);
const noise = Art.noise(rng(4092)), LIGHT = [-.42, .56, .71];

/* ---- the rock. shape bends the smooth land into cliffs, ridges or worn hills; paint gives a colour from height, slope and place ---- */
const ROCK = {
  '': { sun: [255, 226, 176], dusk: [58, 22, 40], bright: .5, dim: .78,      // layered orange cliffs with flat ledges
    shape(h, u, v) { const n = noise(u * .9, v * .9), st = 21 + n * 5, q = h / st, i = Math.floor(q), f = q - i, cliff = st * (i + ease(clamp((f - .5) / .42, 0, 1))); return mix(h, cliff, .8) + (noise(u * 3.1 + 9, v * 3.1) - .5) * 11 + (noise(u * 6, v * 6 + 4) - .5) * 4; },
    paint(o, h, steep, u, v) { const b = noise(h * .21 + 30, u * .16 + v * .16), f = noise(h * .75 + 7, (u + v) * .1), t = clamp(b * 1.2 - .1 + (f - .5) * .5, 0, 1), top = clamp(1 - steep * 1.5, 0, 1) * .55; o[0] = mix(mix(150, 206, t), 226, top); o[1] = mix(mix(78, 128, t), 168, top); o[2] = mix(mix(50, 78, t), 110, top); } },
  m: { sun: [255, 254, 248], dusk: [16, 16, 26], bright: .5, dim: .86,      // soft gray crater rims
    shape(h, u, v) { let z = h * .96 + (noise(u * .8, v * .8) - .5) * 17 + (noise(u * 2.6 + 5, v * 2.6) - .5) * 6 + (noise(u * 8, v * 8) - .5) * 2.4; const i = Math.floor(u / 1.9), j = Math.floor(v / 1.9), r = .28 + noise(i * 3.7, j * 5.3) * .5, e = Math.hypot(u - (i + .5 + (noise(i * 9.1, j * 2.3) - .5) * .5) * 1.9, v - (j + .5 + (noise(i * 1.7, j * 8.9) - .5) * .5) * 1.9) / r; if (e < 1.5) z += (e < 1 ? (e * e - .75) * 1.1 : (1.5 - e) * (1.5 - e) * 1.1) * r * 17; return z; },
    paint(o, h, steep, u, v) { const t = noise(u * .7, v * .7 + 3) * .6 + noise(u * 3, v * 3) * .4, k = 128 + t * 52 + clamp(h / 130, 0, 1) * 22; o[0] = k; o[1] = k * .992; o[2] = k * .985; } },
  e: { sun: [255, 255, 255], dusk: [34, 74, 122], bright: .55, dim: .74,      // sharp ridges of blue ice with frost on top
    shape(h, u, v) { const r = 1 - Math.abs(noise(u * .62 + v * .2, v * .62 - u * .2 + 50) - .5) * 4, r2 = 1 - Math.abs(noise(u * 1.7 + 11, v * 1.7 + 80) - .5) * 4; return h * .9 + r * 14 + r2 * 9 + (noise(u * 6, v * 6) - .5) * 3; },
    paint(o, h, steep, u, v) { const c = Math.abs(noise(u * 1.3 + 3, v * 1.3 + h * .02) - .5), vein = c < .02 ? 1 - c / .02 : 0, frost = clamp(1.15 - steep * .95 + (h - 60) / 130, 0, 1), rust = clamp((noise(u * .35 + 8, v * .35 + h * .012) - .6) * 4, 0, .5); o[0] = mix(mix(116, 238, frost), 176, rust); o[1] = mix(mix(172, 247, frost), 142, rust); o[2] = mix(mix(208, 252, frost), 130, rust); o[0] = mix(o[0], 52, vein * .5); o[1] = mix(o[1], 128, vein * .5); o[2] = mix(o[2], 178, vein * .5); } },
};
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
/* the height of the rock at any spot; it meets the flat ground at 0 and the cut rock under a building without a step */
function land(city, u, v) {
  const i = Math.min(N - 1, u | 0), j = Math.min(N - 1, v | 0), a = u - i, b = v - j, o = j * M + i, on = q => (q[o] * (1 - a) + q[o + 1] * a) * (1 - b) + (q[o + M] * (1 - a) + q[o + M + 1] * a) * b;
  const h = on(city.high); if (h <= 0) return 0; const c = on(city.calm), k = clamp(h / 26, 0, 1) * (1 - c * .86); return k ? Math.max(0, mix(h, ROCK[Art.look.id].shape(h, u, v), k)) : h;
}
/* Each tile of mountain is a small picture, painted when first seen at each sharpness and kept until the land there changes.
   A frame that has painted enough already gets null, and the rest follow in the next ones. */
const SHARP = [[.3, 3], [.75, 5], [1.5, 9], [3, 14], [5, 20]]; let owner = null, was = null, tiles = [], look = null;
Art.peak = function (city, i, k, night) {
  if (owner !== city || look !== Art.look) { tiles = SHARP.map(() => new Map()); owner = city; look = Art.look; was = null; }
  if (was !== city.high) {      // forget only the tiles whose corners moved
    if (was) for (const m of tiles) for (const t of [...m.keys()]) { const o = (t / N | 0) * M + t % N; if ([o, o + 1, o + M, o + M + 1, ].some(q => was[q] !== city.high[q])) m.delete(t); }
    was = city.high; }
  let L = k < .36 ? 0 : k < .9 ? 1 : k < 1.7 ? 2 : k < 3.4 ? 3 : 4; let s = tiles[L].get(i);
  if (!s) { if (Art.spent > 30) for (let q = 0; q < SHARP.length; q++) if (tiles[q].has(i)) { s = tiles[q].get(i); break; }
    if (!s) { if (Art.spent > 60) return null; if (Art.spent > 30) L = Math.min(L, 1); const t0 = performance.now(); if (tiles[L].size > 3200) tiles[L].clear(); s = tiles[L].get(i) || paint(city, i, ...SHARP[L]); tiles[L].set(i, s); Art.spent += performance.now() - t0; } }
  if (!night) return s;
  if (!s.dark) { const c = document.createElement('canvas'); c.width = s.c.width; c.height = s.c.height; const g = c.getContext('2d'); g.drawImage(s.c, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(16,9,38,.74)'; g.fillRect(0, 0, c.width, c.height); s.dark = { ...s, c }; }
  return s.dark;
};
function paint(city, i, S, m) {
  const x = i % N, y = i / N | 0, rock = ROCK[Art.look.id], z = [], W = m + 1, zz = new Float32Array((W + 2) ** 2); let top = 0, low = -99;
  for (let b = 0; b <= m; b++) for (let a = 0; a <= m; a++) { const h = land(city, x + a / m, y + b / m), Y = (a + b) / m * HH - h; z.push(h); if (Y < top) top = Y; if (Y > low) low = Y; }
  for (let b = -1; b <= W; b++) for (let a = -1; a <= W; a++) zz[(b + 1) * (W + 2) + a + 1] = a >= 0 && b >= 0 && a < W && b < W ? z[b * W + a] : land(city, clamp(x + a / m, 0, N), clamp(y + b / m, 0, N));      // the corners again, with a row of the next tiles' round them
  const c = document.createElement('canvas'), pad = 2, wide = HW + pad; c.width = Math.ceil(wide * 2 * S); c.height = Math.max(1, Math.ceil((low - top + pad * 2) * S)); const g = c.getContext('2d'); g.scale(S, S); g.translate(wide, pad - top); g.lineWidth = .7; g.lineJoin = 'round';
  const o = [0, 0, 0], tile = hex(Art.look.tile), px = (a, b) => [(a - b) / m * HW, (a + b) / m * HH - z[b * W + a]];
  for (let q = 0; q <= 2 * m - 2; q++) for (let a = Math.max(0, q - m + 1); a <= Math.min(m - 1, q); a++) {
    const b = q - a, A = px(a, b), B = px(a + 1, b), C = px(a + 1, b + 1), D = px(a, b + 1), u = x + (a + .5) / m, v = y + (b + .5) / m, h = (z[b * W + a] + z[(b + 1) * W + a + 1]) / 2;
    const E = (p, q) => zz[(b + 1 + q) * (W + 2) + a + 1 + p], du = (E(1, 0) - E(0, 0) + E(1, 1) - E(0, 1)) * .3 + (E(2, 0) - E(-1, 0) + E(2, 1) - E(-1, 1)) * .0667, dv = (E(0, 1) - E(0, 0) + E(1, 1) - E(1, 0)) * .3 + (E(0, 2) - E(0, -1) + E(1, 2) - E(1, -1)) * .0667;      // the slope here, evened out a little with the ground beside it
    const nx = -du * m / 45, ny = -dv * m / 45, l = Math.hypot(nx, ny, 1), lit = (nx * LIGHT[0] + ny * LIGHT[1] + LIGHT[2]) / l - LIGHT[2], steep = Math.hypot(nx, ny);
    rock.paint(o, h, steep, u, v); const foot = clamp((h - .5) / 9, 0, 1), s = lit > 0 ? clamp(lit * rock.bright * 1.5, 0, .75) : 0, d = lit < 0 ? clamp(-lit * rock.dim, 0, .8) : 0, j = (noise(u * 9, v * 9) - .5) * 12;
    g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.lineTo(...C); g.lineTo(...D); g.closePath(); g.fillStyle = g.strokeStyle = `rgba(${o.map((w, n) => clamp(mix(mix(mix(tile[n], w, foot), rock.sun[n], s), rock.dusk[n], d) + j, 0, 255) | 0)},${foot.toFixed(2)})`; g.fill(); if (foot === 1) g.stroke();      // the foot fades into the open ground
  }
  return { c, S, x: -wide, y: top - pad };
}

/* ---- the buildings ---- */
const WHITE = '#f4f6f8', GUN = '#4a505c', IRON = '#2a2d35', STONE = '#dfe3e8', ORANGE = '#fb7d16', RED = '#e0242b', TEAL = '#0fa9a0', NAVY = '#24428f', GOLD = '#ffd21c', LAWN = '#3da84a', AMBER = '#ffb347', RAIL = '#c9f4fb';
const PANE = { win: 1, gap: 9, sill: 1.6, fill: .7, pw: 4.4, wide: .72, lit: .8, glow: '#ffcf7d' };
const spot = n => (s, a) => [n - s + a, n - s - a];
/* the front edge of a round floor, as points; k widens it */
const rim = (p, u, v, r, z, a0 = .02, a1 = .98, n = 26) => Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI * mix(a0, a1, i / n), [x, y] = p.at(u, v, z); return [x - Math.cos(t) * r * R, y + Math.sin(t) * r * Q]; });
/* a round balcony: slab with a lit underside, floor, people and planters, and a glass rail with a light in it */
function balcony(p, u, v, r, z, col = WHITE, o = {}) {
  p.turn(u, v, [[z - 3.4, r * .93], [z, r]], col); p.disc(u, v, r * .97, o.floor || '#d9c7a6', z + .2);
  if (p.dark) { const g = p.g, [x, y] = p.at(u, v, z + .2); g.save(); g.beginPath(); g.ellipse(x, y, r * .97 * R, r * .97 * Q, 0, 0, 7); g.clip(); glow(p, u, v, z, r * R * 1.1, r * Q * 1.1, '255,176,92', .75); g.restore(); }
  const g = p.g; p.line(rim(p, u, v, r * .95, z - 3.2), p.dark ? '!#ffb347' : tone(col, -.45), 1.1); if (o.garden) { const k = []; for (let i = 0; i < o.garden; i++) { const t = Math.PI * (-.08 + 1.16 * (i + p.r() * .5) / o.garden), q = r * (.86 - p.r() * .1); k.push([u - Math.cos(t) * q * .707 + Math.sin(t) * q * .707, v + Math.cos(t) * q * .707 + Math.sin(t) * q * .707]); } k.sort((a, b) => a[0] + a[1] - b[0] - b[1]).forEach(q => p.tree(q[0], q[1], z + .3, .5 + p.r() * .45)); }
  return () => { const a = rim(p, u, v, r, z), b = rim(p, u, v, r, z + 4); p.veil([...a, ...b.slice().reverse()], p.dark ? 'rgba(160,220,240,.16)' : 'rgba(214,246,252,.42)'); p.hair(a.map((q, i) => [q, b[i]]).filter((_, i) => i % 2 === 0), p.dark ? '#8fb4c8' : '#ffffff', .45); p.line(b, p.dark ? '!#ffd98a' : '#ffffff', .9); if (p.dark) { g.save(); g.globalAlpha = .28; p.line(b, '!#ffb347', 3.4); g.restore(); } };
}
/* a solid domed cap */
const cap = (p, u, v, r, h, col, z) => p.turn(u, v, [[z, r], [z + h * .45, r * .9], [z + h * .82, r * .56], [z + h, .012]], col, { fins: 9 });
/* someone standing on a floor z above the foot */
const folk = (p, u, v, z, c) => p.person(u - (z - 1) / 32, v - (z - 1) / 32, c);
/* a leaning strut from the rock to the floor it holds up */
const brace = (p, a, b, w = 3) => { p.tube(a, b, GUN, w); };
const glow = (p, u, v, z, w, h, col, a = .5) => { if (!p.dark) return; const g = p.g, [x, y] = p.at(u, v, z), f = g.createRadialGradient(0, 0, 0, 0, 0, w); f.addColorStop(0, `rgba(${col},${a})`); f.addColorStop(1, `rgba(${col},0)`); g.save(); g.translate(x, y); g.scale(1, h / w); g.fillStyle = f; g.fillRect(-w, -w, w * 2, w * 2); g.restore(); };
/* windows cut straight into the rock, facing the viewer; x and y are in pixels from the spot */
const seat = (p, u, v, z, w, h, a = .6) => { const g = p.g, [x, y] = p.at(u, v, z), f = g.createRadialGradient(0, 0, 0, 0, 0, w); f.addColorStop(0, `rgba(24,8,24,${a})`); f.addColorStop(.72, `rgba(24,8,24,${a * .8})`); f.addColorStop(1, 'rgba(24,8,24,0)'); g.save(); g.translate(x, y); g.scale(1, h / w); g.fillStyle = f; g.beginPath(); g.arc(0, 0, w, 0, 7); g.fill(); g.restore(); };      // the shade where a building meets the rock
const slots = (p, u, v, z, list) => { const [x, y] = p.at(u, v, z), g = p.g; for (const [a, b, w = 3, h = 4] of list) { const on = p.dark && p.r() < .9, X = x + a, Y = y + b, box = (e, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(X - e, Y - e, w + 2 * e, h + 2 * e, 1.2); g.fill(); }; if (on) { const f = g.createRadialGradient(X + w / 2, Y + h / 2, 0, X + w / 2, Y + h / 2, 11); f.addColorStop(0, 'rgba(255,150,60,.5)'); f.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = f; g.fillRect(X - 11, Y - 11, w + 22, h + 22); } box(1.2, 'rgba(30,14,24,.8)'); box(0, on ? '#ffc56e' : p.dark ? '#2b2438' : '#8fd3ea'); } };
/* a few rows of them, broken up at random; keep says which spots are bare rock */
const rows = (p, u, v, z, w, h, keep = () => true) => { const L = []; for (let y = -h; y < 0; y += 9) for (let x = -w; x < w; x += 8) if (p.r() < .5 && keep(x, y)) L.push([x + p.r() * 2, y + (p.r() < .2 ? 3 : 0), p.r() < .25 ? 6 : 3, 4]); slots(p, u, v, z, L); };

Object.assign(kit.structs, {
  /* homes stepping down the slope, each roof the garden of the home above */
  terraces: [200, p => {
    const D = spot(2), T = [[1.4, .46, 83, .1], [1.2, .6, 60, -.12], [.98, .74, 37, .1], [.76, .8, 14, 0]];
    glow(p, ...D(1, 0), 50, 64, 70, '255,170,80', .3);
    for (const [s, r, z, q] of T) seat(p, ...D(s, q), z - 12, r * 52, r * 40); seat(p, ...D(.76, 0), 1, 43, 20, .7);
    T.forEach(([s, r, z, q], i) => { const [u, v] = D(s, q); p.turn(u, v, [[z - (i > 2 ? 13 : 20), r * (i > 2 ? .96 : .86)], [z, r * .94]], i % 2 ? STONE : WHITE, { ...PANE, gap: 9.4, sill: 1.6, fill: .72 });
      p.turn(u, v, [[z, r * .97], [z + 1.6, r * .97]], [ORANGE, TEAL, ORANGE, TEAL][i]); const rail = balcony(p, u, v, r, z + 3.6, WHITE, { garden: 9 + i * 4, floor: i % 2 ? '#d9c7a6' : '#8fbf6a' });
      if (!i) { p.turn(u - .06, v - .06, [[z + 3.6, .24], [z + 17, .22]], WHITE, { ...PANE, gap: 11, pw: 4 }); p.dome(u - .06, v - .06, .23, 10, '#a9ded0', z + 17, { glass: 1, base: WHITE }); p.mast(u - .1, v - .1, z + 28, z + 42); }
      else { p.disc(u - .02 + (i % 2 ? .3 : -.3), v - .02 + (i % 2 ? -.3 : .3), .1, '#3cc4e8', z + 4, '#ffffff', .8); }
      for (let k = 0; k < 3; k++) { const a = (p.r() - .5) * r * .9; folk(p, u + r * .56 + a * .5, v + r * .56 - a * .5, z + 4, [RED, WHITE, NAVY, GOLD][(i + k) % 4]); } rail(); });
    for (const a of [-.56, .56]) { const [u, v] = D(.82, a); p.turn(u, v, [[8, .1], [82, .1]], '#bfe9f2', { bands: [24, 40, 57, 81], win: '#2f9bd8', gap: 6, glow: '#a9fff2', lit: 1 }); cap(p, u, v, .12, 8, ORANGE, 82); p.lamp(u, v, 91, '#ff5a4d', 1.2); }      // glass lifts
  }],

  /* a tower rising out of the rock behind one long lit balcony, with an observation deck held out over the drop */
  cliffhotel: [230, p => {
    const D = spot(3), [u, v] = D(1.62, 0); seat(p, u, v, 22, 58, 32, .7); for (const a of [-.86, .86]) seat(p, ...D(1.75, a), 38, 19, 13); glow(p, u, v, 64, 76, 52, '255,170,80', .34);
    rows(p, u, v, 0, 84, 62, (x, y) => Math.abs(x) > 42 && Math.abs(x) < 72 && y < -20);
    for (const a of [-.86, .86]) { const [x, y] = D(1.75, a); p.turn(x, y, [[34, .3], [82, .27]], GUN, { ...PANE, gap: 8, bands: [50, 66] }); cap(p, x, y, .28, 16, ORANGE, 82); p.lamp(x, y, 96, '#ff5a4d', 1.4); }
    p.turn(u, v, [[20, .84], [44, .98]], GUN, { ...PANE, gap: 8, fins: 0 }); p.turn(u, v, [[44, 1.02], [47, 1.02]], ORANGE);
    const long = balcony(p, u, v, 1.24, 52, WHITE, { garden: 15 }); const [a, b] = D(1.02, .34); p.disc(a, b, .22, '#ffffff', 52.4); p.disc(a, b, .19, p.dark ? '!#46d8e8' : '#3cc4e8', 52.6); glow(p, a, b, 53, 13, 7, '90,230,240', .7);
    for (let i = 0; i < 5; i++) { const [x, y] = D(.98 + Math.abs(i - 3) * .03, -.62 + i * .17), c = [RED, GOLD, WHITE, TEAL, ORANGE][i]; p.line([p.at(x, y, 52), p.at(x, y, 57)], WHITE, .6); p.disc(x, y, .07, c, 57); p.disc(x, y, .03, WHITE, 57.4); }
    p.turn(u, v, [[52, .7], [72, .62]], WHITE, { ...PANE, gap: 10 }); const mid = balcony(p, u, v, .8, 75, WHITE, { garden: 9 });
    p.turn(u, v, [[75, .46], [104, .4], [126, .46]], WHITE, { ...PANE, gap: 8, bands: [90, 106, 125] }); p.turn(u, v, [[126, .5], [130, .74], [134, .78]], GUN, { fins: 14 }); p.turn(u, v, [[134, .72], [143, .72]], NAVY, { ...PANE, gap: 9, fill: .84, sill: .6, lit: 1, glow: '#ffe0a0' }); p.turn(u, v, [[143, .8], [147, .76], [153, .3]], ORANGE, { fins: 16 }); p.dome(u, v, .3, 13, '#a9ded0', 153, { glass: 1, base: WHITE }); p.mast(u, v, 167, 186); p.line(rim(p, u, v, .78, 134), p.dark ? '!#7df0e0' : '#ffffff', 1.2); mid();
    for (let i = 0; i < 7; i++) { const t = (i - 3) * .27, [x, y] = D(1.0 - .1 * (1 - Math.abs(t)), t); folk(p, x, y, 52, [RED, WHITE, NAVY][i % 3]); } long();
    const [x, y] = D(.56, -.12), up = 34; brace(p, [...D(1.1, -.12), 14], [x, y, up - 3], 5); brace(p, [...D(.9, -.36), 20], [x, y, up - 3], 3); const [m, n] = D(1.0, -.12); p.tube([m, n, up + 7], [x, y, up + 1], WHITE, 7); p.turn(x, y, [[up - 8, .12], [up - 3, .4]], GUN, { fins: 9 }); const deck = balcony(p, x, y, .44, up, ORANGE, { floor: p.dark ? '#2b9aa8' : '#8fe0ee' }); glow(p, x, y, up, 28, 14, '90,230,240', .5); for (const [q, w] of [[.1, .16], [.2, 0], [0, .24]]) folk(p, x + q, y + w, up, [WHITE, RED, GOLD][q * 10 | 0]); deck();
    { const [X, Y] = p.at(...D(.9, .52), 30); p.poly([[X - 16, Y - 5], [X + 16, Y - 5], [X + 16, Y + 5], [X - 16, Y + 5]], IRON, WHITE, .8); const g = p.g; g.font = '700 8px "Saira Semi Condensed", sans-serif'; g.textAlign = 'center'; g.fillStyle = p.dark ? '#ffd98a' : '#ffd21c'; g.fillText('HOTEL', X, Y + 3); }
  }],

  /* round homes bolted to the face of the rock, joined by glowing glass walkways */
  pods: [170, p => {
    const D = spot(2), all = [[1.5, .1, 84, .25, TEAL], [1.3, -.5, 66, .23, ORANGE], [1.22, .56, 60, .24, WHITE], [1.0, .06, 52, .28, WHITE], [.8, -.44, 32, .24, RED], [.72, .42, 28, .25, ORANGE], [.5, -.02, 15, .26, TEAL]], at = i => [...D(all[i][0], all[i][1]), all[i][2]];
    const walk = (i, j) => { const a = p.at(...at(i)), b = p.at(...at(j)), g = p.g; g.save(); g.lineCap = 'round'; if (p.dark) { g.globalAlpha = .3; p.line([a, b], '!#7df0e0', 11); g.globalAlpha = 1; } p.line([a, b], GUN, 6.4); p.line([a, b], p.dark ? '!#7df0e0' : '#bdeef7', 4.4); p.line([[a[0], a[1] - 1], [b[0], b[1] - 1]], p.dark ? '!#e8fffb' : '#ffffff', 1.3); const n = Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 5); for (let k = 1; k < n; k++) { const x = mix(a[0], b[0], k / n), y = mix(a[1], b[1], k / n); p.line([[x, y - 2.8], [x, y + 2.8]], GUN, .8); } g.restore(); };
    glow(p, ...D(1, 0), 46, 62, 56, '110,230,220', .2);
    const done = new Set(), links = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6]];
    for (const [i, j] of links) walk(i, j);
    all.forEach(([s, a, z, r, col]) => { const [u, v] = D(s, a), g = p.g; for (const k of [-.13, .13]) brace(p, [...D(s + .16, a + k), z - 24], [...D(s, a + k * .7), z - 5], 2.6);
      { const [x, y] = p.at(...D(s + .1, a), z + 2); g.beginPath(); g.ellipse(x, y, r * R * 1.16, r * R * 1.1, 0, 0, 7); g.fillStyle = ink(GUN); g.fill(); g.strokeStyle = ink(STONE); g.lineWidth = .8; g.stroke(); for (let k = 0; k < 8; k++) { const t = k * .785 + .4; g.fillStyle = ink('#c9ced6'); g.beginPath(); g.arc(x + Math.cos(t) * r * R * 1.05, y + Math.sin(t) * r * R, .9, 0, 7); g.fill(); } }      // the plate bolted to the rock
      p.ball(u, v, r, z, col); const [x, y] = p.at(u, v, z), q = r * R; g.beginPath(); g.ellipse(x, y + q * .06, q * .66, q * .5, 0, 0, 7); g.fillStyle = ink(col === WHITE ? ORANGE : WHITE); g.fill(); g.beginPath(); g.ellipse(x, y + q * .06, q * .54, q * .39, 0, 0, 7); const f = g.createLinearGradient(x, y - q * .4, x, y + q * .5); if (p.dark) { f.addColorStop(0, '#ffe9b4'); f.addColorStop(1, '#ff9d3c'); } else { f.addColorStop(0, '#8fdcf2'); f.addColorStop(1, '#1f5f8e'); } g.fillStyle = f; g.fill(); p.line([[x, y - q * .33], [x, y + q * .45]], WHITE, .8); p.line([[x - q * .54, y + q * .06], [x + q * .54, y + q * .06]], WHITE, .8); if (!p.dark) { g.beginPath(); g.ellipse(x - q * .22, y - q * .1, q * .16, q * .09, -.5, 0, 7); g.fillStyle = '#ffffffcc'; g.fill(); } else glow(p, u, v, z - 1, q * 1.7, q * 1.4, '255,180,90', .4);
      const e = [x, y + q * .72]; p.poly([[x - q * .72, e[1]], [x + q * .72, e[1]], [x + q * .56, e[1] + 2.4], [x - q * .56, e[1] + 2.4]], WHITE); p.hair([[[x - q * .7, e[1] - 3.4], [x + q * .7, e[1] - 3.4]], ...[-.7, -.35, 0, .35, .7].map(k => [[x + q * k, e[1] - 3.4], [x + q * k, e[1]]])], ink('#ffffff'), .6); p.lamp(u, v, z + q + 1, col === RED ? '#ffd98a' : '#ff5a4d', 1); });      // each has its own small balcony
  }],

  /* a telescope dome on the peak, with a deck to look out from */
  summit: [150, p => {
    const D = spot(2), [u, v] = D(1, 0); glow(p, u, v, 30, 60, 40, '120,200,255', .3);
    seat(p, u, v, 1, 48, 24, .7); p.turn(u, v, [[2, .86], [9, .92]], GUN, { fins: 20 }); const rail = balcony(p, u, v, .96, 12, WHITE, { floor: STONE }); { const [x, y] = D(1.34, -.52); p.turn(x, y, [[12, .16], [30, .14]], WHITE, { ...PANE, gap: 7 }); p.dish(x, y, 30, 8); }
    { const [x, y] = D(1.32, .54); p.turn(x, y, [[12, .17], [24, .17]], ORANGE, { bands: [18] }); cap(p, x, y, .18, 11, WHITE, 24); p.mast(x, y, 34, 52); }
    p.turn(u, v, [[12, .58], [28, .56]], WHITE, { ...PANE, gap: 13, fill: .66, sill: 3 }); p.turn(u, v, [[28, .61], [31, .61]], TEAL); p.turn(u, v, [[31, .56], [44, .545], [57, .43], [66, .25], [70, .02]], WHITE, { bands: [44] });
    const g = p.g, [x, y] = p.at(u, v, 31), slit = (w, a) => Array.from({ length: 13 }, (_, i) => { const t = i / 12, ph = .16 + t * 1.5; return [x + 5 + (w - 0) * (.7 + .3 * Math.cos(ph)) - t * 5, y + Q * .56 * Math.cos(ph) * a - Math.sin(ph) * 38 - t * 2]; });
    p.poly([...slit(6.4, .92), ...slit(-6.4, .92).reverse()], IRON); p.poly([...slit(4.8, .9), ...slit(-4.8, .9).reverse()], p.dark ? '!#5ab8ff' : '#1b2c4a'); if (p.dark) { g.save(); g.globalAlpha = .3; p.line(slit(0, .9), '!#a9dcff', 7); g.restore(); }
    { const a = [x + 4, y - 24], b = [x + 21, y - 50]; g.save(); g.lineCap = 'butt'; p.line([a, b], IRON, 10); p.line([a, b], WHITE, 8); p.line([[a[0] - 1.6, a[1] - 1], [b[0] - 1.6, b[1] - 1]], '#ffffff', 2); p.line([[mix(a[0], b[0], .7), mix(a[1], b[1], .7)], [mix(a[0], b[0], .84), mix(a[1], b[1], .84)]], ORANGE, 8.6); g.restore(); g.beginPath(); g.ellipse(b[0], b[1], 4.6, 2.4, .58, 0, 7); g.fillStyle = p.dark ? '#a9dcff' : '#2f6fd6'; g.fill(); g.strokeStyle = ink(IRON); g.lineWidth = .8; g.stroke(); }
    for (let i = 0; i < 6; i++) { const t = (i - 2.5) * .2, [a, b] = D(.42 + Math.abs(t) * .24, t); folk(p, a, b, 12, [RED, WHITE, NAVY, GOLD][i % 4]); } for (const t of [-.5, .5]) { const [a, b] = D(.62, t); p.lamp(a, b, 17, '#ffd98a', 1.5); } rail();
  }],

  /* the lit way into a city inside the mountain, with a landing apron before it */
  gateway: [190, p => {
    const D = spot(3), g = p.g, [cu, cv] = D(1.24, 0), [x, y] = p.at(cu, cv, 3), arch = (w, h, q = 0) => { g.beginPath(); g.moveTo(x - w, y + q); g.lineTo(x - w, y - h * .5); g.bezierCurveTo(x - w, y - h * 1.12, x + w, y - h * 1.12, x + w, y - h * .5); g.lineTo(x + w, y + q); g.closePath(); };
    rows(p, cu, cv, 0, 72, 104, (x, y) => Math.hypot(x / 54, (y + 26) / 60) > 1 && Math.abs(x) * .5 - y < 118 && y < -34);
    { const z = 84, [a, b] = D(1.62, 0), rail = balcony(p, a, b, .46, z, WHITE, { garden: 5 }); p.turn(a, b, [[z, .3], [z + 13, .28]], WHITE, { ...PANE, gap: 11 }); cap(p, a, b, .29, 15, ORANGE, z + 13); p.mast(a, b, z + 27, z + 42); rail(); }      // a lookout over the door
    for (const [w, h, c] of [[49, 72, tone(GUN, -.3)], [47, 70, GUN], [42, 65, STONE], [39, 62, ORANGE], [36.5, 59.5, IRON]]) { arch(w, h); g.fillStyle = ink(c); g.fill(); }
    arch(34, 57); g.save(); g.clip(); const f = g.createLinearGradient(x, y - 56, x, y); if (p.dark) { f.addColorStop(0, '#c65a1c'); f.addColorStop(.55, '#ffc062'); f.addColorStop(1, '#fff0c0'); } else { f.addColorStop(0, '#5a3b34'); f.addColorStop(.6, '#c98544'); f.addColorStop(1, '#f2c983'); } g.fillStyle = f; g.fillRect(x - 40, y - 70, 80, 74);
    for (let i = 0; i < 5; i++) { const k = 1 - i * .15; g.beginPath(); g.moveTo(x - 34 * k, y - i * 3); g.lineTo(x - 34 * k, y - 28 * k - i * 3); g.bezierCurveTo(x - 34 * k, y - 62 * k - i * 3, x + 34 * k, y - 62 * k - i * 3, x + 34 * k, y - 28 * k - i * 3); g.lineTo(x + 34 * k, y - i * 3); g.strokeStyle = p.dark ? `rgba(120,48,20,${.75 - i * .1})` : `rgba(48,28,36,${.8 - i * .1})`; g.lineWidth = 3.4 - i * .4; g.stroke(); g.strokeStyle = p.dark ? '#fff4d0' : '#ffe9b4'; g.lineWidth = .8; g.stroke(); }
    for (const [a, h, c] of [[-13, 24, '#3a5a86'], [-7, 32, '#5a4a7a'], [0, 38, '#2f6f86'], [7, 28, '#5a4a7a'], [12, 20, '#3a5a86']]) { g.fillStyle = p.dark ? c : tone(c, -.2); g.fillRect(x + a - 3, y - 13 - h * .7, 6, h * .7); for (let k = 0; k < h * .7 - 3; k += 3) { g.fillStyle = '#ffe9a8'; g.fillRect(x + a - 1.8, y - 14 - h * .7 + k + 2, 1.2, 1.2); g.fillRect(x + a + .8, y - 14 - h * .7 + k + 2, 1.2, 1.2); } }      // towers of the city inside
    g.fillStyle = ink('#8f98a4'); g.beginPath(); g.moveTo(x - 13, y - 13); g.lineTo(x + 13, y - 13); g.lineTo(x + 30, y + 2); g.lineTo(x - 30, y + 2); g.fill(); g.restore();
    for (const s of [-1, 1]) { g.save(); arch(36.5, 59.5); g.clip(); p.poly([[x + s * 37, y - 60], [x + s * 26, y - 60], [x + s * 26, y - 30], [x + s * 23, y - 26], [x + s * 26, y - 22], [x + s * 26, y + 1], [x + s * 37, y + 1]], WHITE, IRON, .8); for (let i = 0; i < 6; i++) p.poly([[x + s * 26, y - 6 - i * 9], [x + s * 30, y - 6 - i * 9], [x + s * 30, y - 10 - i * 9], [x + s * 26, y - 10 - i * 9]], i % 2 ? GOLD : IRON); g.restore(); }      // blast doors, standing open
    for (let i = 0; i < 9; i++) { const t = Math.PI * (i + .5) / 9; g.fillStyle = p.dark ? '#ffe9a8' : '#fff6d8'; g.beginPath(); g.arc(x - Math.cos(t) * 40.6, y - 30 - Math.sin(t) * 31.6, 1.2, 0, 7); g.fill(); }
    for (const a of [-.86, .86]) { const [u, v] = D(1.2, a); seat(p, u, v, 1, 16, 9); p.turn(u, v, [[0, .22], [64, .16]], GUN, { ...PANE, gap: 9, pw: 3.4, bands: [22, 44, 62], glow: AMBER }); p.turn(u, v, [[64, .19], [68, .19]], ORANGE); cap(p, u, v, .17, 11, WHITE, 68); p.mast(u, v, 78, 92); p.lamp(u, v, 92, '#ff5a4d', 2); }
    const [u, v] = D(.78, 0); if (p.dark) glow(p, ...D(.95, 0), 4, 48, 20, '255,190,100', .6); p.disc(u, v, .72, GUN, 2.6); p.disc(u, v, .68, '#6d7480', 3); p.disc(u, v, .5, null, 3.2, GOLD, 1.4); { const [X, Y] = p.at(u, v, 3.2); p.poly([[X - 5, Y + 3.4], [X, Y - 4.6], [X + 5, Y + 3.4], [X, Y + 1.2]], GOLD); }
    for (let i = 0; i < 14; i++) { const t = i / 14 * 6.283; p.lamp(u + Math.cos(t) * .66, v + Math.sin(t) * .66, 3.6, i % 2 ? '#7df0e0' : '#ffd98a', 1); } p.rover(...D(.62, .3), ORANGE); p.rover(...D(1.02, -.34), WHITE); for (const t of [-.16, .02, .14]) folk(p, ...D(.98, t), 3, [RED, WHITE, NAVY][t * 10 + 2 | 0]);
  }],

  /* a dark needle grown out of the rock, ringed with amber light, over a cluster of domes */
  spire: [250, p => {
    const D = spot(2), [u, v] = D(1.12, 0); glow(p, u, v, 60, 56, 90, '255,150,60', .26);
    for (const a of [-.44, .44]) { const [x, y] = D(1.3, a); seat(p, x, y, 24, 13, 9); p.turn(x, y, [[22, .17], [92, .1], [100, .03]], tone(GUN, -.1), { ...PANE, gap: 7, pw: 2.8, glow: AMBER, fins: 7 }); p.mast(x, y, 100, 114); }
    seat(p, u, v, 16, 34, 20, .7); p.turn(u, v, [[14, .5], [40, .4]], GUN, { ...PANE, gap: 8, glow: AMBER, bands: [28] }); p.turn(u, v, [[40, .34], [96, .24], [150, .15]], IRON, { ...PANE, gap: 6.4, pw: 3, glow: AMBER, bands: [60, 82, 104, 126] });
    for (const [z, r] of [[58, .44], [92, .36], [124, .27]]) { p.turn(u, v, [[z - 3, r * .7], [z, r]], ORANGE); p.disc(u, v, r * .94, GUN, z + .2); p.line(rim(p, u, v, r, z), p.dark ? '!#ffc56e' : WHITE, 1.1); p.turn(u, v, [[z + .4, r * .62], [z + 7, r * .58]], WHITE, { ...PANE, gap: 6, sill: 1, pw: 3, lit: 1 }); }
    p.turn(u, v, [[150, .16], [164, .09], [186, .025]], RED, { fins: 7 }); p.mast(u, v, 186, 206); for (const z of [150, 176, 206]) p.lamp(u, v, z, '#ff4a3a', 2);
    for (const [s, a, r, c, z] of [[.86, -.5, .27, WHITE, 24], [.86, .5, .27, WHITE, 24], [.62, 0, .4, STONE, 12]]) { const [x, y] = D(s, a); seat(p, x, y, z - 6, r * 62, r * 34, .7); p.turn(x, y, [[z - 9, r * 1.1], [z - 2, r * 1.1]], GUN, { fins: 12 }); const rail = balcony(p, x, y, r * 1.22, z, WHITE); p.turn(x, y, [[z, r], [z + 9, r * .98]], c, { ...PANE, gap: 8, glow: AMBER }); cap(p, x, y, r, r * 42, a ? TEAL : ORANGE, z + 9); p.lamp(x, y, z + 12 + r * 45, '#ff5a4d', 1.2); rail(); }
  }],
});
Object.assign(Art.TALL, { terraces: 20, cliffhotel: 60, pods: 10, summit: 25, gateway: 10, spire: 70 });
})();
