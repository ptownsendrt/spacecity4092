/* Paints mountains, for the city engine. City.relief() in sim.js says how high the land is. Each world's look may have a rock entry:
   shape(height, u, v) bends the smooth land, paint(out, height, steep, u, v) gives a colour, sun and dusk are the light and the shade,
   and bright and dim say how strong they are. A game without mountains needs none of this. */
(function () {
'use strict';
const { rng, HW, HH } = Art, { N } = Sim, M = N + 1, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const noise = Art.bumps = Art.noise(rng(Sim.GAME.bumps ?? Sim.GAME.year)), LIGHT = [-.42, .56, .71];

const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
/* the height of the rock at any spot; it meets the flat ground at 0 and the cut rock under a building without a step */
function land(city, u, v) {
  const i = Math.min(N - 1, u | 0), j = Math.min(N - 1, v | 0), a = u - i, b = v - j, o = j * M + i, on = q => (q[o] * (1 - a) + q[o + 1] * a) * (1 - b) + (q[o + M] * (1 - a) + q[o + M + 1] * a) * b;
  const h = on(city.high); if (h <= 0) return 0; const c = on(city.calm), k = clamp(h / 26, 0, 1) * (1 - c * .86); return k ? Math.max(0, mix(h, Art.look.rock.shape(h, u, v), k)) : h;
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
  if (!s.dark) { const c = document.createElement('canvas'); c.width = s.c.width; c.height = s.c.height; const g = c.getContext('2d'); g.drawImage(s.c, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(${Art.look.dusk || '16,9,38'},.74)`; g.fillRect(0, 0, c.width, c.height);
    g.scale(s.S, s.S); g.translate(-s.x, -s.y); for (const [q, col] of s.hot) { g.beginPath(); q.forEach(p => g.lineTo(...p)); g.closePath(); g.fillStyle = col; g.fill(); } s.dark = { ...s, c }; }
  return s.dark;
};
function paint(city, i, S, m) {
  const x = i % N, y = i / N | 0, rock = Art.look.rock, z = [], W = m + 1, zz = new Float32Array((W + 2) ** 2); let top = 0, low = -99;
  for (let b = 0; b <= m; b++) for (let a = 0; a <= m; a++) { const h = land(city, x + a / m, y + b / m), Y = (a + b) / m * HH - h; z.push(h); if (Y < top) top = Y; if (Y > low) low = Y; }
  for (let b = -1; b <= W; b++) for (let a = -1; a <= W; a++) zz[(b + 1) * (W + 2) + a + 1] = a >= 0 && b >= 0 && a < W && b < W ? z[b * W + a] : land(city, clamp(x + a / m, 0, N), clamp(y + b / m, 0, N));      // the corners again, with a row of the next tiles' round them
  const c = document.createElement('canvas'), pad = 2, wide = HW + pad; c.width = Math.ceil(wide * 2 * S); c.height = Math.max(1, Math.ceil((low - top + pad * 2) * S)); const g = c.getContext('2d'); g.scale(S, S); g.translate(wide, pad - top); g.lineWidth = .7; g.lineJoin = 'round';
  const hot = [], o = [0, 0, 0], tile = hex(Art.look.tile), px = (a, b) => [(a - b) / m * HW, (a + b) / m * HH - z[b * W + a]];
  for (let q = 0; q <= 2 * m - 2; q++) for (let a = Math.max(0, q - m + 1); a <= Math.min(m - 1, q); a++) {
    const b = q - a, A = px(a, b), B = px(a + 1, b), C = px(a + 1, b + 1), D = px(a, b + 1), u = x + (a + .5) / m, v = y + (b + .5) / m, h = (z[b * W + a] + z[(b + 1) * W + a + 1]) / 2;
    const E = (p, q) => zz[(b + 1 + q) * (W + 2) + a + 1 + p], du = (E(1, 0) - E(0, 0) + E(1, 1) - E(0, 1)) * .3 + (E(2, 0) - E(-1, 0) + E(2, 1) - E(-1, 1)) * .0667, dv = (E(0, 1) - E(0, 0) + E(1, 1) - E(1, 0)) * .3 + (E(0, 2) - E(0, -1) + E(1, 2) - E(1, -1)) * .0667;      // the slope here, evened out a little with the ground beside it
    const nx = -du * m / 45, ny = -dv * m / 45, l = Math.hypot(nx, ny, 1), lit = (nx * LIGHT[0] + ny * LIGHT[1] + LIGHT[2]) / l - LIGHT[2], steep = Math.hypot(nx, ny);
    rock.paint(o, h, steep, u, v); const foot = clamp((h - .5) / 9, 0, 1), s = lit > 0 ? clamp(lit * rock.bright * 1.5, 0, .75) : 0, d = lit < 0 ? clamp(-lit * rock.dim, 0, .8) : 0, j = (noise(u * 9, v * 9) - .5) * 12;
    g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.lineTo(...C); g.lineTo(...D); g.closePath(); g.fillStyle = g.strokeStyle = `rgba(${o.map((w, n) => clamp(mix(mix(mix(tile[n], w, foot), rock.sun[n], s), rock.dusk[n], d) + j, 0, 255) | 0)},${foot.toFixed(2)})`; g.fill(); if (foot === 1) g.stroke();      // the foot fades into the open ground
    const fire = rock.glow && foot === 1 && rock.glow(h, u, v); if (fire) hot.push([[A, B, C, D], fire]);
  }
  return { c, S, x: -wide, y: top - pad, hot };
}
})();
