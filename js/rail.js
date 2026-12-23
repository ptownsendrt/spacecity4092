/* Spacecity 4092: the covered monorail. Two beams run through a raised glass tube with bright collars at every joint.
   A piece of line is painted in two layers so trains can be drawn between them: 'back' is the floor and beams,
   'front' is the glass on the near side. The city keeps rail under its old name, road. */
(function () {
'use strict';
const { sprite, tone } = Art, W = .235, RY = 7.8, CZ = 12.4, DECK = 6.6, LANE = .098, UP = 19;     // half width in tiles; height, centre and floor in pixels, and how far up the second level of a double-decker is
const LINES = [['#1c5fe0', '#a9e8f7'], ['#fb7d16', '#a9e8f7'], ['#e0242b', '#cdf53a'], ['#0fa9a0', '#c3f0f2'], ['#a5d01c', '#a9e8f7']];   // collar and glass
const ENDS = [[.5, 0], [1, .5], [.5, 1], [0, .5]];
const line = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]; return t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, n[0], n[1]]; };
/* the way through a tile from side i to side j, as points with a sideways direction; -1 is the middle */
function way(i, j) {
  const A = i < 0 ? [.5, .5] : ENDS[i], B = j < 0 ? [.5, .5] : ENDS[j]; if (i < 0 || j < 0 || (i + 2) % 4 === j || i === j) return line(A, B);
  const c = [A[0] === .5 ? B[0] : A[0], A[1] === .5 ? B[1] : A[1]], a0 = Math.atan2(A[1] - c[1], A[0] - c[0]); let da = Math.atan2(B[1] - c[1], B[0] - c[0]) - a0; if (da > 3.2) da -= 6.2832; if (da < -3.2) da += 6.2832;
  return t => { const a = a0 + da * t, s = da > 0 ? -1 : 1; return [c[0] + Math.cos(a) * .5, c[1] + Math.sin(a) * .5, Math.cos(a) * s, Math.sin(a) * s]; };
}
const span = (i, j) => i >= 0 && j >= 0 && (i + 2) % 4 !== j ? .785 : i < 0 || j < 0 ? .5 : 1;

function sweep(p, f, o) {
  const at = (t, a, k = 1) => { const q = f(t), c = Math.cos(a) * W * k; return p.at(q[0] + q[2] * c, q[1] + q[3] * c, CZ + Math.sin(a) * RY * k); };
  const seen = (t, a) => { const q = f(t); return (q[2] + q[3]) * Math.cos(a) / (W * 45) * .612 + Math.sin(a) / RY * .5; };
  const strip = (t0, t1, a0, a1, k, near, n = 8, m = 14) => { const out = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const u = t0 + (t1 - t0) * i / n, v = t0 + (t1 - t0) * (i + 1) / n, b = a0 + (a1 - a0) * j / m, c = a0 + (a1 - a0) * (j + 1) / m; if (seen((u + v) / 2, (b + c) / 2) > 0 === near) out.push([[at(u, b, k), at(v, b, k), at(v, c, k), at(u, c, k)], (b + c) / 2, (u + v) / 2]); } return out; };
  const fill = (qs, col) => { const g = p.g, h = new Path2D(); for (const [q] of qs) { const s = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) < 0 ? [...q].reverse() : q; h.moveTo(...s[0]); h.lineTo(...s[1]); h.lineTo(...s[2]); h.lineTo(...s[3]); h.closePath(); } g.fillStyle = col; g.fill(h, 'nonzero'); };
  const along = (t0, t1, a, col, w, k = 1) => p.line(Array.from({ length: 9 }, (_, i) => at(t0 + (t1 - t0) * i / 8, a, k)), col, w);
  const hoop = (t, col, w, k = 1) => { let run = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * 6.2832; if (seen(t, a) > 0) run.push([a, at(t, a, k)]); else if (run.length) { p.line(run.map(q => q[1]), col, w); run = []; } } if (run.length) p.line(run.map(q => q[1]), col, w); };
  const collar = (t0, t1, col, k = 1.13) => { strip(t0, t1, 0, 6.2832, k, true, 3, 18).sort((a, b) => a[0][0][1] - b[0][0][1]).forEach(([q, a, t]) => { const l = seen(t, a), n = f(t), left = -(n[2] - n[3]) * Math.cos(a) * .5; p.poly(q, tone(col, Math.max(-.6, Math.min(.5, Math.sin(a) * .42 + left * .5 - .12))), tone(col, Math.max(-.6, Math.min(.5, Math.sin(a) * .42 + left * .5 - .12))), .35); }); hoop(t0, tone(col, -.5), .5, k * 1.03); hoop(t0, tone(col, .6), .6, k); hoop(t1, tone(col, .6), .6, k); hoop((t0 + t1) / 2, p.lo(.3), .35, k); hoop((t0 + t1) / 2 + .006, p.hi(.4), .25, k);
    for (let i = 0; i < 22; i++) { const a = i / 22 * 6.2832; for (const t of [t0 + (t1 - t0) * .24, t0 + (t1 - t0) * .76]) if (seen(t, a) > .05) { const q = at(t, a, k); p.g.fillStyle = p.lo(.5); p.g.fillRect(q[0] - .2, q[1] - .1, .55, .55); p.g.fillStyle = p.hi(.75); p.g.fillRect(q[0] - .24, q[1] - .24, .4, .4); } } };
  return { at, seen, strip, fill, along, hoop, collar, near: f(.5)[2] + f(.5)[3] > 0 ? 0 : Math.PI };
}

function floor(p, f, t0, t1) {
  const n = 8, side = (o, z) => Array.from({ length: n + 1 }, (_, i) => { const q = f(t0 + (t1 - t0) * i / n); return p.at(q[0] + q[2] * o, q[1] + q[3] * o, z); });
  p.poly([...side(-.2, DECK - 2.2), ...side(.2, DECK - 2.2).reverse()], '#5a616c'); p.poly([...side(-.2, DECK), ...side(.2, DECK).reverse()], '#cfd5db', '#8b929c', .5);
  const across = (o0, o1, z, k) => Array.from({ length: k }, (_, i) => { const q = f(t0 + (t1 - t0) * (i + .5) / k); return [p.at(q[0] + q[2] * o0, q[1] + q[3] * o0, z), p.at(q[0] + q[2] * o1, q[1] + q[3] * o1, z)]; }), edge = side(.2, DECK - 1);      // floor grating, sleepers under each beam, and lights along the edge
  p.hair(across(-.2, .2, DECK, 22), p.lo(.2), .26); for (const o of [-LANE, LANE]) { p.hair(across(o - .05, o + .05, DECK + .1, 13), p.dark ? '#2a2f40' : '#59606b', .8); } p.hair([side(0, DECK + .1)], p.dark ? '#ffe9a8' : '#ffd21c', .5); for (const q of across(-.17, .17, DECK + .2, 7)) for (const e of q) { p.g.fillStyle = p.dark ? '#ffe9a8' : '#ffffff'; p.g.fillRect(e[0] - .3, e[1] - .3, .6, .6); } p.hair([edge], p.lo(.35), .5);
  for (const o of [-LANE, LANE]) { p.line(side(o, DECK + .2), '#6c737d', 3); p.line(side(o, DECK + 1.2), '#e6eaee', 1.7); p.hair([side(o - .009, DECK + 1.5)], p.hi(.9), .35); p.hair([side(o + .012, DECK + 1)], p.lo(.35), .3); }
}
const parts = mask => { const on = [0, 1, 2, 3].filter(i => mask >> i & 1); return on.length === 2 ? { ways: [[on[0], on[1]]], hub: 0 } : { ways: on.map(i => [i, -1]), hub: on.length > 2 ? 1 : 2 }; };

/* lift is set for the upper level of a double-decker, which stands on the lower one and not on the ground */
function back(p, mask, bridge, lift) {
  const { ways, hub } = parts(mask), g = p.g;
  g.lineCap = 'butt'; if (!lift) for (const [i, j] of ways) { const f = way(i, j); p.line(Array.from({ length: 9 }, (_, k) => { const q = f(k / 8); return p.at(q[0] + .1, q[1] + .02, bridge ? -5 : 0); }), bridge ? '#14081440' : '#3a182c40', 15); }
  const leg = (u, v) => { if (bridge) { p.disc(u, v, .13, '#dfe3e8', -6); p.line([p.at(u, v, -6), p.at(u, v, 5)], '#8b929c', 5); p.line([p.at(u - .03, v + .03, -6), p.at(u - .03, v + .03, 5)], '#e9edf1', 2.2); } else { p.disc(u + .03, v + .01, .16, '#3a182c55', 0); p.disc(u, v, .13, '#8b929c', 0); p.disc(u, v, .13, '#5a616c', .8); p.disc(u, v, .09, '#7c848f', 1.2); for (let i = 0; i < 6; i++) { const q = p.at(u + Math.cos(i * 1.047) * .11, v + Math.sin(i * 1.047) * .11, 1); p.g.fillStyle = p.hi(.8); p.g.fillRect(q[0] - .2, q[1] - .2, .4, .4); } p.turn(u, v, [[1, .055], [4.6, .04], [6.4, .1]], '#dfe3e8'); } };
  if (lift); else if (hub) { p.disc(.5, .5, .36, bridge ? '#14081440' : '#3a182c40', 0); leg(.36, .62); leg(.62, .36); leg(.62, .62); } else { const q = way(...ways[0])(.5); leg(q[0], q[1]); }
  for (const w of ways) { const s = sweep(p, way(...w)), a = 0, b = w[1] < 0 ? .52 : 1; s.fill(s.strip(a, b, 0, 6.2832, 1, false), p.dark ? '#ffe7a88c' : '#e8fbff4a'); }
  if (hub) { p.disc(.5, .5, .33, '#5a616c', DECK - 2.4); p.disc(.5, .5, .33, '#cfd5db', DECK, '#8b929c', .5); }
  ways.forEach(w => floor(p, way(...w), 0, 1)); if (hub === 1) p.disc(.5, .5, .1, '#eef1f4', DECK + 1.2, '#6c737d', .5);
}
/* under is set for the lower level of a double-decker: its halls are drums and its stops have no canopy, to carry the level above */
function front(p, mask, k, stop, under) {
  const { ways, hub } = parts(mask), [col, glass] = LINES[k], lit = p.dark && !p.off, day = !p.dark;
  const body = w => { const f = way(...w), s = sweep(p, f), b = w[1] < 0 ? .5 : 1, q = s.strip(0, b, 0, 6.2832, 1, true), low = q.filter(e => Math.sin(e[1]) < -.12), up = q.filter(e => Math.sin(e[1]) >= -.12);
    s.fill(up, day ? glass + '1c' : glass + '20'); if (!day) s.fill(up, '#ffdf9030'); s.fill(low, day ? '#eef1f4' : '#4c4a66');
    if (day) for (const [a0, a1, k] of [[1.95, 2.25, '#ffffff38'], [1.05, 1.2, '#ffffff28'], [s.near ? 3.5 : -.5, s.near ? 3.3 : -.2, '#ffffff1c']]) s.fill(s.strip(0, b, Math.min(a0, a1), Math.max(a0, a1), 1, true, 8, 2), k);      // sky mirrored along the glass
    for (const a of [.35, .8, 2.35, 2.8]) s.along(0, b, a, day ? '#ffffff70' : '#b9c4e055', .3); for (let i = 1; i < 14; i++) if (i * b / 14 > .1 && i * b / 14 < .9) s.hoop(i * b / 14, day ? '#ffffff4a' : '#b9c4e030', .24); s.along(0, b, s.near ? Math.PI + .42 : -.42, p.lo(.4), .4); s.along(0, b, s.near ? Math.PI + .08 : -.08, day ? '#ffffffb0' : '#ffffff30', .35, 1.02);
    s.along(0, b, s.near ? Math.PI + .2 : -.2, col, 1.7, 1.02); s.along(0, b, 1.9, '#ffffffc0', .9, .98); s.along(0, b, 1.35, '#ffffff66', .6);
    for (const t of w[1] < 0 ? [.3] : [.3, .5, .7]) s.hoop(t, day ? '#ffffffe0' : '#b9c4e0', .9, 1.02);
    s.collar(0, .1, col); if (w[1] >= 0) s.collar(.9, 1, col); if (lit) { const m = s.at(.05, 1.57, 1.13); p.g.fillStyle = '#ffe9a8'; p.g.fillRect(m[0] - .9, m[1] - .6, 1.8, 1.2); } };
  ways.filter(w => w[0] === 0 || w[0] === 3).forEach(body);
  if (hub) {                       // a round hall where lines meet, or a closed terminus where one ends
    const r = .335, g = p.g, [x, y] = p.at(.5, .5, 0), RX = r * 45.25, D = r * 22.6, z = 9.4, H = hub > 1 ? 15 : 17;
    const wall = (z0, z1, c) => { g.beginPath(); g.ellipse(x, y - z1, RX, D, 0, 0, Math.PI); g.ellipse(x, y - z0, RX, D, 0, Math.PI, 0, true); g.closePath(); g.fillStyle = p.grad(x - RX, 0, x + RX, 0, [[0, tone(c, .1)], [.25, tone(c, .4)], [.6, c], [1, tone(c, -.45)]]); g.fill(); };
    wall(4, 6.5, '#e9edf1'); wall(6.5, z, col);
    if (under) { const top = UP + 4, g0 = day ? '#c9e6ee' : '#5b5878'; wall(z, top - 2, lit ? '#ffe9a8' : g0); for (let i = 1; i < 8; i++) { const b = Math.PI * i / 8, X = x - Math.cos(b) * RX, Y = y + Math.sin(b) * D; p.line([[X, Y - z], [X, Y - top + 2]], '#ffffff', .8); } wall(top - 2, top, '#e9edf1'); p.disc(.5, .5, r, '#cfd5db', top); } else {
    g.beginPath(); g.ellipse(x, y - z, RX, H, 0, Math.PI, 0); g.ellipse(x, y - z, RX, D, 0, 0, Math.PI); g.closePath(); const c = hub > 1 ? col : glass, a = hub > 1 ? '' : day ? '88' : '70', q = p.grad(x - RX, 0, x + RX, 0, [[0, tone(c, .3) + a], [.3, tone(c, .55) + a], [.65, c + a], [1, tone(c, -.35) + a]]); g.fillStyle = q; g.fill();
    for (let i = 1; i < 6; i++) { const b = Math.PI * i / 6; p.line(Array.from({ length: 7 }, (_, j) => { const e = j / 6 * 1.45; return [x - Math.cos(b) * Math.cos(e) * RX, y - z + Math.sin(b) * Math.cos(e) * D - Math.sin(e) * H]; }), '#ffffffc8', .7); }
    g.beginPath(); g.ellipse(x, y - z - H * .6, RX * .8, D * .8, 0, 0, Math.PI); g.strokeStyle = day ? '#ffffffc8' : '#b9c4e0'; g.lineWidth = .7; g.stroke(); wall(z - .4, z + 1, '#ffffff');
    p.lamp(.5, .5, z + H, hub > 1 ? '#ffd21c' : '#ffffff', 1.1); }
  }
  ways.filter(w => w[0] === 1 || w[0] === 2).forEach(body);
  if (stop && !hub) {              // a stop: wide platform, bright canopy and a round sign
    const ns = mask === 5, R = (o, a, b, z0, z1, c) => ns ? p.box(.5 - o[0], a, .5 + o[1], b, z0, z1, c, { lip: 0, roof: 0 }) : p.box(a, .5 - o[0], b, .5 + o[1], z0, z1, c, { lip: 0, roof: 0 });
    R([-.2, .4], .2, .8, 0, 5.5, '#e3e7eb'); for (const t of [.24, .5, .76]) { const [u, v] = ns ? [.86, t] : [t, .86]; p.line([p.at(u, v, 5), p.at(u, v, under ? UP : 21)], '#ffffff', 1.2); }
    for (let i = 0; i < 5; i++) { const t = .26 + i * .11, [x, y] = ns ? p.at(.8, t, 5.5) : p.at(t, .8, 5.5); p.g.fillStyle = p.dark ? '#6a5f80' : ['#ffd21c', '#e0242b', '#1c5fe0', '#ffffff', '#10944a'][i]; p.g.fillRect(x - .7, y - 3, 1.4, 2.4); p.g.fillStyle = p.dark ? '#8a7f9c' : '#ffd9a0'; p.g.fillRect(x - .6, y - 4.2, 1.2, 1.2); }
    if (under) return; R([.24, .42], .16, .84, 21, 23.6, col); R([.12, .26], .26, .74, 23.6, 25.2, '#ffffff'); const [x, y] = ns ? p.at(.9, .84, 29) : p.at(.84, .9, 29); p.line([[x, y], [x, y + 9]], '#ffffff', 1.1); p.g.beginPath(); p.g.arc(x, y - 1, 3.6, 0, 7); p.g.fillStyle = p.dark ? '#fff3cf' : '#ffffff'; p.g.fill(); p.g.beginPath(); p.g.arc(x, y - 1, 2.5, 0, 7); p.g.fillStyle = col; p.g.fill();
    if (p.dark) for (let i = 0; i < 4; i++) { const t = .26 + i * .16; ns ? p.lamp(.9, t, 20.5, '#ffe9a8', .9) : p.lamp(t, .9, 20.5, '#ffe9a8', .9); }
  }
}

/* The frame that carries the upper level: a column on each side of the line and a beam across. side is -1 for the far column and 1 for the near one, which also brings the beam. */
function frame(p, mask, bridge, side, bare) {
  const { ways, hub } = parts(mask); if (hub) return; const q = way(...ways[0])(.5), s = q[2] + q[3] >= 0 ? side : -side, o = .33, z0 = bridge ? -6 : 0, at = (k, z) => p.at(q[0] + q[2] * o * k, q[1] + q[3] * o * k, z), u = q[0] + q[2] * o * s, v = q[1] + q[3] * o * s;
  if (side > 0) { p.line([at(-1, UP + 2.6), at(1, UP + 2.6)], '#5a616c', 4.4); p.line([at(-1, UP + 3.4), at(1, UP + 3.4)], '#dfe3e8', 2.4); }
  if (bare) return;
  p.disc(u, v, .085, '#8b929c', z0); p.line([p.at(u, v, z0), p.at(u, v, UP + 4.4)], '#8b929c', 3.6); p.line([p.at(u - .012, v + .012, z0), p.at(u - .012, v + .012, UP + 4.4)], '#eef1f4', 1.7); p.disc(u, v, .05, '#ffffff', UP + 4.6);
}
/* paints something one level up */
function upstairs(p, f) { const was = p.top; p.top = 0; p.g.save(); p.g.translate(0, -UP); f(); p.g.restore(); p.top = Math.min(was, p.top - UP); }

/* ---- trains ---- */
const TRAINS = [['#1c5fe0', '#ffffff', '#a9e8f7'], ['#f3f5f7', '#e0242b', '#a9e8f7'], ['#ffd21c', '#2a2d34', '#2a2d34'], ['#e0242b', '#2a2d34', '#cdf53a'], ['#fb7d16', '#ffffff', '#a9e8f7'], ['#0fa9a0', '#ffffff', '#c3f0f2'], ['#d93599', '#35b4ec', '#ffe04a'], ['#1c5fe0', '#ffd21c', '#a9e8f7']];
/* one car at tile position (u, v), heading du, dv; end is 1 for the nose, -1 for the tail */
function car(g, P, u, v, du, dv, end, c, dark, k, plain) {
  const [hull, trim, glass] = TRAINS[c], L = .205, w = .078, z0 = DECK + 1.2, z1 = z0 + 8, nx = -dv, ny = du, q = (a, b, z) => P(u + du * a + nx * b, v + dv * a + ny * b, z), sh = h => dark > .5 ? tone(h, -.12) : h;
  if (k > 2.1 && !plain) return coach(g, q, L, w, z0, du, dv, end, c, dark, k, nx, ny);
  const face = (pts, f) => { g.beginPath(); pts.forEach((s, i) => i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1])); g.closePath(); g.fillStyle = f; g.fill(); };
  const s = nx + ny > 0 ? 1 : -1, b = s * w, lit = s * (nx - ny) < 0, f = du + dv > 0 ? 1 : -1, cut = end * f > 0 ? .07 : 0, e = f * L, A = z => q(-e, b, z), top = cut ? e - f * cut : e;      // near side, near end
  const back2 = end && !cut ? -e + f * .07 : -e;
  face([q(-e, b, z0), q(e, b, z0), q(e, b, z0 + 3.6), q(top, b, z1), q(back2, b, z1), q(-e, b, end && !cut ? z0 + 3 : z1)], sh(tone(hull, lit ? .12 : -.28)));
  face([q(e, b, z0), q(e, -b, z0), q(e, -b, cut ? z0 + 3 : z1), q(e, b, cut ? z0 + 3 : z1)], sh(tone(hull, lit ? -.3 : .1)));
  if (cut) face([q(e, b, z0 + 3.6), q(e, -b, z0 + 3.6), q(top, -b, z1), q(top, b, z1)], dark > .5 ? '#fff3cf' : glass);
  face([q(back2, b, z1), q(top, b, z1), q(top, -b, z1), q(back2, -b, z1)], sh(tone(hull, .45)));
  if (k > .7) { face([q(-e * .8, b, z0 + 3.2), q(e * .72, b, z0 + 3.2), q(e * .66, b, z0 + 6.2), q(-e * .8, b, z0 + 6.2)], dark > .5 ? '#ffe6a0' : tone(glass, lit ? .1 : -.2)); face([q(-e, b, z0 + .7), q(e, b, z0 + .7), q(e, b, z0 + 1.7), q(-e, b, z0 + 1.7)], sh(trim)); }
}

/* the same car seen close up: doors, seats and riders behind the windows, bogies, roof units, lights and a driver */
function coach(g, q, L, w, z0, du, dv, end, c, dark, k, nx, ny) {
  const [hull, trim, glass] = TRAINS[c], night = dark > .5, H = 8, z1 = z0 + H, s = nx + ny > 0 ? 1 : -1, b = s * w, lit = s * (nx - ny) < 0, f = du + dv > 0 ? 1 : -1, sh = h => night ? tone(h, -.3) : h;
  const face = (pts, col) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = col; g.fill(); }, line = (pts, col, lw) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.strokeStyle = col; g.lineWidth = lw * k; g.stroke(); };
  const nose = end * f > 0, tail = end && !nose, cut = .075, E = f * L, T = nose ? E - f * cut : E, B = tail ? -E + f * cut : -E, X = t => -E + 2 * E * t, S = (t0, t1, h0, h1, col) => face([q(X(t0), b, z0 + h0), q(X(t1), b, z0 + h0), q(X(t1), b, z0 + h1), q(X(t0), b, z0 + h1)], col);      // S paints on the near side, t from far end to near end
  for (const t of [.2, .8]) { face([q(X(t - .1), b * .8, z0 - 1.3), q(X(t + .1), b * .8, z0 - 1.3), q(X(t + .1), b * .8, z0 + .2), q(X(t - .1), b * .8, z0 + .2)], '#23262d'); line([q(X(t - .08), b * .82, z0 - .9), q(X(t + .08), b * .82, z0 - .9)], '#8b929c', .4); }
  face([q(-E, b, z0), q(E, b, z0), q(E, b, z0 + 3.6), q(T, b, z1), q(B, b, z1), q(-E, b, tail ? z0 + 3.4 : z1)], sh(tone(hull, lit ? .1 : -.26)));
  S(0, 1, 0, 1, sh(tone(hull, lit ? -.35 : -.6))); S(0, 1, 1, 2, sh(tone(trim, lit ? 0 : -.3))); S(0, 1, 2, 2.3, night ? '#ffffff30' : '#ffffffb0'); line([q(X(0), b, z0 + 7.1), q(X(nose || tail ? .8 : 1), b, z0 + 7.1)], sh(tone(trim, lit ? .1 : -.2)), .5);
  const pane = night ? '#ffe6a0' : tone(glass, lit ? -.05 : -.3), dark2 = 'rgba(24,20,44,.75)', from = tail ? .2 : .05, to = nose ? .8 : .95, n = 6;
  for (let i = 0; i < n; i++) { const a = from + (to - from) * (i + .1) / n, e = from + (to - from) * (i + .9) / n, door = i === 1 || i === 4;
    if (door) { S(a, e, .5, 6.7, sh(tone(trim, lit ? .25 : -.1))); S(a + .012, (a + e) / 2 - .004, 2.8, 6.2, pane); S((a + e) / 2 + .004, e - .012, 2.8, 6.2, pane); line([q(X((a + e) / 2), b, z0 + .5), q(X((a + e) / 2), b, z0 + 6.7)], dark2, .28); continue; }
    S(a - .008, e + .008, 2.7, 6.5, dark2); S(a, e, 2.95, 6.3, pane); if ((i * 7 + c * 3) % 4) { const m = (a + e) / 2, p = q(X(m), b, z0 + 4.2), r = .72 * k; S(m - .028, m + .028, 2.95, 3.9, ['#e0242b', '#1c5fe0', '#10944a', '#7a4fd0', '#fb7d16'][(i + c) % 5]); g.beginPath(); g.arc(p[0], p[1] - .3 * k, r, 0, 7); g.fillStyle = ['#f2c9a0', '#b07a52', '#6d4630'][(i + c) % 3]; g.fill(); }
    face([q(X(a + .01), b, z0 + 4.6), q(X(a + .05), b, z0 + 4.6), q(X(a + .09), b, z0 + 6.3), q(X(a + .05), b, z0 + 6.3)], '#ffffff60'); }
  const e0 = lit ? -.32 : .06; face([q(E, b, z0), q(E, -b, z0), q(E, -b, nose ? z0 + 3.6 : z1), q(E, b, nose ? z0 + 3.6 : z1)], sh(tone(hull, e0))); face([q(E, b, z0), q(E, -b, z0), q(E, -b, z0 + 1.1), q(E, b, z0 + 1.1)], sh(tone(trim, e0)));
  if (nose) { face([q(E, b, z0 + 3.6), q(E, -b, z0 + 3.6), q(T, -b, z1), q(T, b, z1)], '#20242c'); const m = (o, h) => q(E - f * cut * h, b * o, z0 + 3.6 + (H - 3.6) * h); face([m(.84, .08), m(-.84, .08), m(-.84, .82), m(.84, .82)], night ? '#fff3cf' : tone(glass, .1)); face([m(.7, .12), m(.3, .12), m(-.05, .8), m(.35, .8)], '#ffffff66'); line([m(0, .08), m(0, .82)], '#20242c', .3); line([m(.6, .1), m(.1, .6)], '#20242c', .25);
    for (const o of [.68, -.68]) { const p = q(E, b * o, z0 + 2.3); if (night) { const r = 5 * k, h = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r); h.addColorStop(0, '#fff6d0cc'); h.addColorStop(1, '#fff6d000'); g.fillStyle = h; g.fillRect(p[0] - r, p[1] - r, r * 2, r * 2); } g.beginPath(); g.arc(p[0], p[1], .8 * k, 0, 7); g.fillStyle = '#20242c'; g.fill(); g.beginPath(); g.arc(p[0], p[1], .55 * k, 0, 7); g.fillStyle = end > 0 ? '#fffbe0' : '#ff3b30'; g.fill(); } }
  else if (!end || !nose) { face([q(E, b * .55, z0 + .8), q(E, -b * .55, z0 + .8), q(E, -b * .55, z0 + 6.6), q(E, b * .55, z0 + 6.6)], '#2a2d34'); for (let h = 1.4; h < 6.4; h += .9) line([q(E, b * .55, z0 + h), q(E, -b * .55, z0 + h)], '#596070', .28); }
  if (tail) face([q(-E, b, z0 + 3.4), q(-E, -b, z0 + 3.4), q(B, -b, z1), q(B, b, z1)], night ? '#fff3cf' : tone(glass, -.1));
  face([q(B, b, z1), q(T, b, z1), q(T, -b, z1), q(B, -b, z1)], sh(tone(hull, .42))); line([q(B, b, z1), q(T, b, z1), q(T, -b, z1)], night ? '#ffffff40' : '#ffffffd0', .4); line([q(B, b * .5, z1), q(T, b * .5, z1)], 'rgba(24,20,44,.25)', .25); line([q(B, -b * .5, z1), q(T, -b * .5, z1)], 'rgba(24,20,44,.25)', .25);
  for (const t of [.3, .66]) { const a = X(t), e = X(t + .14), r = b * .42; face([q(a, r, z1), q(e, r, z1), q(e, r, z1 + .9), q(a, r, z1 + .9)], sh('#aab1ba')); face([q(e * (f > 0 ? 1 : 1), r, z1), q(e, -r, z1), q(e, -r, z1 + .9), q(e, r, z1 + .9)], sh('#7c848f')); face([q(a, r, z1 + .9), q(e, r, z1 + .9), q(e, -r, z1 + .9), q(a, -r, z1 + .9)], sh('#e3e7eb')); for (let i = 1; i < 5; i++) { const x = a + (e - a) * i / 5; line([q(x, r * .8, z1 + .9), q(x, -r * .8, z1 + .9)], 'rgba(24,20,44,.5)', .22); } }
}

const SIDES = Sim.SIDES;
/* A double-decker carries trains on both levels. up is 1 for a train on the upper one, which ends where the upper level does.
   Trains leave ports, hubs and line ends, wander toward the busier track, and slip away where a line ends. */
class Trains {
  constructor() { this.list = []; this.at = new Map(); }
  mask(c, i, up = 0) { let m = 0; const N = Sim.N, x = i % N, y = i / N | 0; SIDES.forEach(([a, b], k) => { if (!Sim.inside(x + a, y + b)) return; const j = Sim.at(x + a, y + b), q = c.st[j]; if (c.road[j] > up) m |= 1 << k; else if (q && Sim.STRUCTS[c.structs[q - 1].type].group === 'port') m |= 16 << k; }); return m; }
  next(c, i, from, up) {                         // the side to leave by, or -1 to stop here
    const m = this.mask(c, i, up), N = Sim.N, o = []; for (let k = 0; k < 4; k++) { if (k === from) continue; if (m >> k & 1) { const j = i + SIDES[k][0] + SIDES[k][1] * N; o.push([k, 1 + Math.min(30, c.jam[j]) * .4]); } else if (m >> 4 + k & 1) o.push([k, 2]); }
    let r = Math.random() * o.reduce((a, b) => a + b[1], 0); for (const [k, w] of o) if ((r -= w) <= 0) return k; return -1;
  }
  begin(c, i, up) {
    const m = this.mask(c, i, up), sides = [0, 1, 2, 3].filter(k => m >> k & 1), port = [0, 1, 2, 3].filter(k => m >> 4 + k & 1), ends = sides.length + port.length;
    const from = port.length ? port[0] : ends === 2 ? sides[Math.random() * 2 | 0] : -1, out = this.next(c, i, from, up); if (out < 0) return null;
    return { up, legs: [{ i, a: from, b: out, l: span(from, out) }], d: Math.random() * .2, cars: 2 + (Math.random() * 3 | 0), c: Math.random() * TRAINS.length | 0, done: false };
  }
  step(c, dt) {
    const roads = []; if (this.city !== c) { this.city = c; this.list = []; } if (!this.when || (this.when -= dt) < 0) { this.when = 1.2; for (let i = 0; i < Sim.NN; i++) for (let up = 0; up < c.road[i]; up++) roads.push(i + up * Sim.NN); let busy = 0; for (const i of roads) busy += Math.min(3, c.jam[i % Sim.NN] / 8); this.want = c.pop ? Math.min(170, 1 + roads.length / 16 + busy * .6) : 0; this.roads = roads; }
    if (this.list.length < this.want && this.roads.length > 3) { const n = this.list.length < this.want * .5 ? 6 : 1; for (let q = 0; q < n; q++) { const r = this.roads[Math.random() * this.roads.length | 0], i = r % Sim.NN, up = r < Sim.NN ? 0 : 1; if (c.road[i] > up) { const s = this.begin(c, i, up); if (s) this.list.push(s); } } }
    this.at.clear();
    this.list = this.list.filter(s => {
      let head = s.legs[s.legs.length - 1]; s.d += dt * (c.jam[head.i] > 55 ? .5 : 1.25);
      let sum = s.legs.reduce((a, l) => a + l.l, 0);
      while (!s.done && s.d > sum) { const k = head.b, j = head.i + SIDES[k]?.[0] + SIDES[k]?.[1] * Sim.N; if (k < 0 || !(c.road[j] > s.up)) { s.done = true; break; } const a = (k + 2) % 4, b = this.next(c, j, a, s.up); head = { i: j, a, b, l: span(a, b) }; s.legs.push(head); sum += head.l; }
      const tail = s.d - s.cars * .43; while (s.legs.length > 1 && s.legs[0].l < tail - .3) { s.d -= s.legs[0].l; sum -= s.legs[0].l; s.legs.shift(); }
      if (s.done && s.d - s.cars * .43 > sum || s.legs.some(l => !(c.road[l.i] > s.up))) return false;
      for (let n = 0; n < s.cars; n++) { let d = s.d - .2 - n * .43; if (d < 0 || d > sum) continue; let k = 0; while (d > s.legs[k].l) d -= s.legs[k++].l; const l = s.legs[k], f = way(l.a, l.b), t = d / l.l, q = f(t), e = f(Math.min(1, t + .02)), h = f(Math.max(0, t - .02)), m = Math.hypot(e[0] - h[0], e[1] - h[1]) || 1, du = (e[0] - h[0]) / m, dv = (e[1] - h[1]) / m, N = Sim.N;
        const x = l.i % N, y = l.i / N | 0, o = { u: x + q[0] - dv * LANE, v: y + q[1] + du * LANE, du, dv, end: n === 0 ? 1 : n === s.cars - 1 ? -1 : 0, c: s.c, up: s.up };
        const add = (i, cut) => { let a = this.at.get(i); if (!a) this.at.set(i, a = []); a.push({ ...o, cut }); }; let side = 0;
        for (const [near, k2] of [[d < .24, l.a], [l.l - d < .24, l.b]]) if (near && k2 >= 0) { const j = l.i + SIDES[k2][0] + SIDES[k2][1] * N, E = ENDS[k2], X = x + E[0] - y - E[1], sg = Math.sign(SIDES[k2][0] - SIDES[k2][1]); side = [X, -sg]; if (c.road[j] > s.up) add(j, [X, sg]); }
        add(l.i, side || null); }
      return true; });
  }
  draw(g, i, Q, dark, k, H, plain, up = 0) {
    const a = this.at.get(i), P = up ? (u, v, z = 0) => Q(u, v, z + UP) : Q; if (!a) return; if (a.length > 1) a.sort((p, q) => p.u + p.v - q.u - q.v);
    for (const o of a) { if (o.up !== up) continue; if (o.cut) { const x = P(o.cut[0], 0)[0]; g.save(); g.beginPath(); o.cut[1] > 0 ? g.rect(x, 0, 1e5, H) : g.rect(x - 1e5, 0, 1e5, H); g.clip(); } car(g, P, o.u, o.v, o.du, o.dv, o.end, o.c, dark, k, plain); if (o.cut) g.restore(); }
  }
}

Object.assign(Art, { Trains, UP, RAILS: LINES,
  /* mask bits: north 1, east 2, south 4, west 8. line picks the colours. part is 'back', 'front' or both */
  rail(mask, bridge, k = 0, part = '', stop = false, soon = false) {
    stop = stop && (mask === 5 || mask === 10); const key = 'r' + mask + (part === 'front' ? '' : bridge ? 'b' : '') + (part === 'back' ? '' : k + (stop ? 's' : '')) + part; if (soon && Art.spent > 22 && !Art.ready(key)) return null;
    return sprite(key, 1, 36, p => { if (part !== 'front') back(p, mask, bridge); if (part !== 'back') front(p, mask, k, stop); }); },
  /* a double-decker. up is the mask of the upper level, which ends where the next tile has only one. Trains go between the parts: 'back', lower trains, 'mid', upper trains, 'top' */
  rail2(mask, up, bridge, k = 0, part = '', stop = false, soon = false) {
    stop = stop && mask === up && (mask === 5 || mask === 10); const key = 'rr' + mask + '.' + up + (bridge ? 'b' : '') + k + (stop ? 's' : '') + part; if (soon && Art.spent > 22 && !Art.ready(key)) return null;
    return sprite(key, 1, 66, p => {
      if (!part || part === 'back') { back(p, mask, bridge); frame(p, mask, bridge, -1); }
      if (!part || part === 'mid') { front(p, mask, k, stop, true); frame(p, mask, bridge, 1, stop); upstairs(p, () => back(p, up, bridge, true)); }
      if (!part || part === 'top') upstairs(p, () => front(p, up, k, stop)); }); },
});
})();
