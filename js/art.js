/* Spacecity 4092: the drawing kit. Everything is painted by code into sprites, once by day and once by night.
   The buildings themselves are in buildings.js. Light always comes from the left. */
(function () {
'use strict';
const small = Math.min(innerWidth, innerHeight) < 600, S = small ? 2 : 3, HW = 32, HH = 16, R = 45.25, Q = 22.6;   // sprite sharpness, half tile, and a circle's width and depth per tile
const cache = new Map();
let NIGHT = false, OUT = false;           // OUT is a night with the power gone
let LIV = null;                           // the colour scheme being painted: swaps the plain colours in a drawing for bright ones, see colors.js

const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const to2 = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
function tone(c, k) {                     // k above 0 lightens, below 0 darkens toward plum shadow
  if (LIV) c = LIV.map[c] || c;
  const a = hex(c), b = k > 0 ? (LIV ? [255, 255, 255] : [255, 244, 222]) : LIV ? [a[0] * .3 + 10, a[1] * .3 + 6, a[2] * .3 + 22] : [40, 18, 36], t = Math.min(1, Math.abs(k));
  return '#' + a.map((v, i) => to2(v + (b[i] - v) * t)).join('') + c.slice(7);
}
/* Colours starting with "!" give off light, so night does not dim them. */
function ink(c) {
  if (c[0] === '!') return OUT ? '#231b30' : c.slice(1);
  if (LIV) c = LIV.map[c] || c;
  if (!NIGHT || c[0] !== '#') return c;
  const [r, g, b] = hex(c); return '#' + to2(r * .27 + 8) + to2(g * .25 + 7) + to2(b * .38 + 20) + c.slice(7);
}
function rng(seed) { let t = seed * 7919 + 13; return () => { t = (t + 0x6D2B79F5) | 0; let r = Math.imul(t ^ t >>> 15, t | 1); r ^= r + Math.imul(r ^ r >>> 7, r | 61); return ((r ^ r >>> 14) >>> 0) / 4294967296; }; }
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

/* A sprite covers an n by n footprint. (0,0) is the top corner of the footprint, h is headroom.
   Sprites are painted when first needed, a few per frame, and the empty space above them is cut off.
   Each is painted again at a finer level when the view is close enough to need it, so nothing is ever stretched.
   The finer copies are dropped when they have not been looked at for a while. */
const FINE = small ? [4, 6] : [5, 8], ROOM = small ? 80e6 : 230e6;      // the finer levels, and the memory they may use
const scratch = document.createElement('canvas'), fines = new Set(); let spent = 0, sharpening = 0, held = 0, grain;
function finish(g, W, H) {                // a faint grain over everything painted, so surfaces do not look like flat plastic
  if (!grain) { grain = document.createElement('canvas'); grain.width = grain.height = 160; const q = grain.getContext('2d'), im = q.createImageData(160, 160), r = rng(77); for (let i = 0; i < im.data.length; i += 4) { const v = r(); im.data[i] = im.data[i + 1] = im.data[i + 2] = v > .5 ? 255 : 20; im.data[i + 3] = Math.abs(v - .5) * 20; } q.putImageData(im, 0, 0); }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = g.createPattern(grain, 'repeat'); g.fillRect(0, 0, W, H); g.restore();
}
function sprite(key, n, h, paint, whole, livery, garden) {
  let s = cache.get(key); if (s) return s;
  let plot;                               // the roof that carries this building's greenhouse, found once by a trial painting
  const make = (night, out, top, S) => { const W = n * HW * 2 * S, H = (n * HH * 2 + h + 4) * S, t0 = performance.now(); if (scratch.width < W || scratch.height < H) { scratch.width = Math.max(W, scratch.width); scratch.height = Math.max(H, scratch.height); }
    const g = scratch.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.scale(S, S); g.translate(n * HW, h); g.lineJoin = 'round';
    let pen = new Pen(g, hash(key), S); NIGHT = night; OUT = !!out; LIV = livery || null; try { if (garden && plot === undefined) { pen.log = { roofs: [], solid: [], pts: [], glass: 0 }; paint(pen); plot = pen.findPlot(); s0.garden = !!(plot || pen.log.glass); g.clearRect(-n * HW, -h, W / S, H / S); pen = new Pen(g, hash(key), S); } pen.plot = plot; paint(pen); finish(g, W, H); } finally { NIGHT = OUT = false; LIV = null; g.restore(); g.setLineDash([]); g.globalAlpha = 1; }
    const cut = top ?? (whole ? 0 : Math.max(0, Math.floor(h + pen.top - 18))), c = document.createElement('canvas'); c.width = W; c.height = H - cut * S; c.getContext('2d').drawImage(scratch, 0, -cut * S); spent += performance.now() - t0; return [c, cut]; };
  const s0 = {}, [c, cut] = make(false, false, undefined, S), fine = {}; let dark, out;
  const base = kind => kind === 'c' ? c : s[kind];
  s = { garden: s0.garden, c, get night() { return dark || (dark = make(true, false, cut, S)[0]); }, get off() { return out || (out = make(true, true, cut, S)[0]); }, get hasNight() { return !!dark; }, get hasOff() { return !!out; }, n, h: h - cut, w: n * HW * 2, t: n * HH * 2 + h + 4 - cut,
    /* the picture to use when one unit covers k screen pixels; kind is c, night or off */
    at(k, kind = 'c') {
      const now = performance.now();
      if (k < .85) { const q = kind + 'S'; if (!fine[q]) { const b = base(kind), e = document.createElement('canvas'); e.width = b.width >> 1; e.height = Math.max(1, b.height >> 1); const g = e.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, e.width, e.height); fine[q] = { c: e }; } return fine[q].c; }
      if (k <= S * 1.06) return base(kind);
      const L = k > FINE[0] * 1.06 ? 1 : 0, q = kind + L, e = fine[q]; if (e) { e.seen = now; return e.c; }
      const near = fine[kind + (1 - L)]; if (sharpening > 14) { if (near) near.seen = now; return near ? near.c : base(kind); }
      const z = FINE[L], bytes = this.w * this.t * z * z * 4;
      if (held + bytes > ROOM) for (const f of [...fines].sort((a, b) => a.seen - b.seen)) { if (held + bytes <= ROOM || now - f.seen < 1500) break; f.drop(); }
      if (held + bytes > ROOM) return near ? near.c : base(kind);
      const made = { c: make(kind !== 'c', kind === 'off', cut, z)[0], seen: now, drop() { fines.delete(made); held -= bytes; made.c.width = 0; delete fine[q]; } };
      sharpening += performance.now() - now; spent -= performance.now() - now; fine[q] = made; fines.add(made); held += bytes; return made.c;
    } };
  cache.set(key, s); return s;
}
const ready = key => cache.has(key);

class Pen {
  constructor(g, seed, S) { this.g = g; this.r = rng(seed); this.f = rng(seed + 4242); this.S = S; this.fine = S >= 4; this.top = 0; this.soft = 0; }      // r places things, f only decorates them, so every sharpness shows the same building
  get dark() { return NIGHT; }
  get liv() { return LIV; }
  at(u, v, z = 0) { const y = (u + v) * HH - z; if (y < this.top) this.top = y; if (this.log && !this.soft) this.log.pts.push([u, v, z]); return [(u - v) * HW, y]; }
  path(pts) { const g = this.g; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); }
  poly(pts, fill, line, w = 1) { const g = this.g; this.path(pts); g.closePath(); if (fill) { g.fillStyle = typeof fill === 'string' ? ink(fill) : fill; g.fill(); } if (line) { g.strokeStyle = ink(line); g.lineWidth = w; g.stroke(); } }
  line(pts, col, w = 1) { this.path(pts); this.g.strokeStyle = ink(col); this.g.lineWidth = w; this.g.stroke(); }
  grad(x0, y0, x1, y1, stops) { const f = this.g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => f.addColorStop(o, ink(c))); return f; }
  flat(u0, v0, u1, v1, fill, z = 0, line, w) { this.poly([this.at(u0, v0, z), this.at(u1, v0, z), this.at(u1, v1, z), this.at(u0, v1, z)], fill, line, w); }
  disc(u, v, r, fill, z = 0, line, w = 1) { const g = this.g, [x, y] = this.at(u, v, z); g.beginPath(); g.ellipse(x, y, r * R, r * Q, 0, 0, 7); if (fill) { g.fillStyle = ink(fill); g.fill(); } if (fill && line && !this.log && r > .1) { const at = (a, k) => [x + Math.cos(a) * r * R * k, y + Math.sin(a) * r * Q * k], ring = k => Array.from({ length: 41 }, (_, i) => at(i * .15708, k)); this.hair([ring(.36), ring(.7), ...Array.from({ length: 12 }, (_, i) => [at(i * .5236, .36), at(i * .5236, .94)])], this.hi(.5), .26); if (r < .34) { const q = r * .22; for (const [a, b] of [[[-q, -q], [-q, q]], [[q, -q], [q, q]], [[-q, 0], [q, 0]]]) { g.beginPath(); g.moveTo(...this.at(u + a[0], v + a[1], z)); g.lineTo(...this.at(u + b[0], v + b[1], z)); g.strokeStyle = ink('#f3f5f7'); g.lineWidth = Math.max(.5, r * 4); g.stroke(); } } g.beginPath(); g.ellipse(x, y, r * R, r * Q, 0, 0, 7); } if (line) { g.strokeStyle = ink(line); g.lineWidth = w; g.stroke(); } }
  /* a point of light, with a halo after dark */
  lamp(u, v, z, col = '#ffd98a', r = .8) {
    if (OUT) return; const g = this.g, [x, y] = this.at(u, v, z);
    if (NIGHT) { const f = g.createRadialGradient(x, y, 0, x, y, r * 6); f.addColorStop(0, col + 'aa'); f.addColorStop(1, col + '00'); g.fillStyle = f; g.fillRect(x - r * 6, y - r * 6, r * 12, r * 12); }
    g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  /* ---- surface detail: shading laid over a colour that is already there ---- */
  hi(a) { return `rgba(255,252,244,${(a * (NIGHT ? .22 : 1)).toFixed(3)})`; }
  lo(a) { return `rgba(18,10,38,${(a * (NIGHT ? 1.2 : 1)).toFixed(3)})`; }
  veil(pts, fill) { this.path(pts); this.g.closePath(); this.g.fillStyle = fill; this.g.fill(); }
  hair(segs, col, w) { const g = this.g; g.beginPath(); for (const s of segs) s.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
  /* a wall of fitted panels with joints, rivets, stains and fittings. f(t, z) is a point on the wall, t from 0 to 1. */
  clad(f, len, z0, z1, o = {}) {
    if (this.log) return; const w = len * 35, H = z1 - z0; if (w < 3 || H < 4) return; const r = this.f, nx = Math.max(1, Math.round(w / (o.win ? 8 : 5.4))), dz = o.win ? o.gap || 5 : 4.4, zs = []; for (let z = z0 + (o.win ? 1.6 : dz); z < z1 - 1; z += dz) zs.push(z);
    const rows = [z0, ...zs, z1];
    for (let j = 1; j < rows.length; j++) for (let i = 0; i < nx; i++) { const q = r(); if (q > .3 && q < .76) continue; const a = i / nx, b = (i + 1) / nx; this.veil([f(a, rows[j - 1]), f(b, rows[j - 1]), f(b, rows[j]), f(a, rows[j])], q < .3 ? this.lo(.02 + q * .22) : this.hi((q - .76) * .55)); }
    const across = zs.map(z => [f(0, z), f(1, z)]), up = Array.from({ length: nx - 1 }, (_, i) => [f((i + 1) / nx, z0), f((i + 1) / nx, z1)]), shift = (L, x, y) => L.map(s => s.map(p => [p[0] + x, p[1] + y]));
    this.hair(across, this.lo(.3), .3); this.hair(up, this.lo(.22), .28); this.hair(shift(across, 0, .32), this.hi(.3), .25); this.hair(shift(up, .3, 0), this.hi(.18), .22);
    if (this.fine) { const g = this.g, e = .9 / w; g.fillStyle = this.lo(.34); for (const z of zs) for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) { const t = i / nx + s * e; if (t < .01 || t > .99) continue; const p = f(t, z - .8); g.fillRect(p[0] - .14, p[1] - .14, .3, .3); } }
    for (let i = 0; i < w / 7; i++) { const t = .03 + r() * .94, z = z0 + H * (.35 + r() * .6), l = 3 + r() * Math.min(16, H * .4), A = f(t, z), B = f(t, Math.max(z0, z - l)), k = this.g.createLinearGradient(0, A[1], 0, B[1]); k.addColorStop(0, this.lo(.15)); k.addColorStop(1, this.lo(0)); this.line2([A, B], k, .4 + r() * .7); }
    if (!o.win) for (let i = 0; i < w * H / 210; i++) { const t = .06 + r() * .8, z = z0 + 2.4 + r() * Math.max(0, H - 8), a = 3.2 / w, h = 2.6, q = r(); if (t + a > .97 || z + h > z1 - 1) continue; const Q = (k = 0) => [f(t - k / w, z - k), f(t + a + k / w, z - k), f(t + a + k / w, z + h + k), f(t - k / w, z + h + k)];
      this.veil(Q(.3), this.hi(.28)); this.veil(Q(), this.lo(q < .5 ? .5 : .16)); if (q < .5) this.hair(Array.from({ length: 4 }, (_, j) => [f(t, z + .4 + j * .62), f(t + a, z + .4 + j * .62)]), this.hi(.5), .26); else { this.hair([[f(t, z + h), f(t, z), f(t + a, z)]], this.lo(.4), .3); const p = f(t + a * .8, z + h * .5); this.g.fillStyle = this.hi(.8); this.g.fillRect(p[0] - .2, p[1] - .3, .4, .6); } }
    const A = f(0, z0), B = f(1, z0), k = this.g.createLinearGradient(0, Math.max(A[1], B[1]), 0, Math.max(A[1], B[1]) - Math.min(H, 13)); k.addColorStop(0, this.lo(z0 < 3 ? .3 : .1)); k.addColorStop(1, this.lo(0)); this.veil([f(0, z0), f(1, z0), f(1, z1), f(0, z1)], k);      // the foot of a wall sees less sky
  }
  line2(pts, css, w) { this.path(pts); this.g.strokeStyle = css; this.g.lineWidth = w; this.g.stroke(); }
  /* the surface of a flat roof: sheets, seams, stains, a walkway and the shade under its raised edge */
  deck(u0, v0, u1, v1, z) {
    if (this.log) return; const w = u1 - u0, d = v1 - v0; if (w < .16 || d < .16) return; const A = this.at.bind(this), r = this.f, nx = Math.max(2, Math.round(w * 9)), ny = Math.max(2, Math.round(d * 9)), e = .055;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const q = r(); if (q < .62) continue; const a = u0 + w * i / nx, b = v0 + d * j / ny; this.veil([A(a, b, z), A(a + w / nx, b, z), A(a + w / nx, b + d / ny, z), A(a, b + d / ny, z)], q < .82 ? this.lo((q - .6) * .5) : this.hi((q - .8) * 1.1)); }
    this.hair([...Array.from({ length: nx - 1 }, (_, i) => [A(u0 + w * (i + 1) / nx, v0, z), A(u0 + w * (i + 1) / nx, v1, z)]), ...Array.from({ length: ny - 1 }, (_, i) => [A(u0, v0 + d * (i + 1) / ny, z), A(u1, v0 + d * (i + 1) / ny, z)])], this.lo(.17), .24);
    this.veil([A(u0, v0, z), A(u1, v0, z), A(u1, v0 + e, z), A(u0 + e, v0 + e, z), A(u0 + e, v1, z), A(u0, v1, z)], this.lo(.2));
    if (w > .34 && d > .34) { const g = this.g; for (let i = 0; i < 2; i++) { const p = A(u0 + w * (.2 + r() * .6), v0 + d * (.2 + r() * .6), z), q = 2 + r() * 4; g.beginPath(); g.ellipse(p[0], p[1], q, q * .5, 0, 0, 7); g.fillStyle = this.lo(.07); g.fill(); }
      for (const [a, b] of [[.12, .12], [.88, .12], [.12, .88]]) { const p = A(u0 + w * a, v0 + d * b, z); g.beginPath(); g.ellipse(p[0], p[1], .8, .4, 0, 0, 7); g.fillStyle = this.lo(.6); g.fill(); } }
  }
  fan(u, v, z, r) { const g = this.g, [x, y] = this.at(u, v, z), a = r * R, b = r * Q, el = (k, c) => { g.beginPath(); g.ellipse(x, y, a * k, b * k, 0, 0, 7); g.fillStyle = c; g.fill(); }; el(1, ink('#e8ecf0')); el(.86, ink('#20242c')); g.beginPath(); for (let i = 0; i < 5; i++) { const t = i * 1.257 + r * 90; g.moveTo(x, y); g.ellipse(x, y, a * .8, b * .8, 0, t, t + .62); g.closePath(); } g.fillStyle = ink('#8f98a4'); g.fill(); el(.2, ink('#dfe4e9')); g.beginPath(); g.ellipse(x, y, a, b, 0, Math.PI * .9, Math.PI * 1.7); g.strokeStyle = this.hi(.9); g.lineWidth = .3; g.stroke(); }
  /* street doors with a lit canopy; f is the wall, t the middle of the doors */
  entry(f, len, z, t, col) {
    const w = len * 35, a = 1.7 / w, F = (k, h) => f(t + k * a, z + h), g = this.g; this.veil([F(-1.3, 0), F(1.3, 0), F(1.3, 5.2), F(-1.3, 5.2)], ink('#e9edf2')); this.veil([F(-1, 0), F(1, 0), F(1, 4.7), F(-1, 4.7)], NIGHT && !OUT ? '#ffe9b4' : ink('#27405e')); this.veil([F(-1, 2.4), F(-.2, 4.7), F(-.75, 4.7), F(-1, 4)], this.hi(.4)); this.hair([[F(0, 0), F(0, 4.7)], [F(-1, 3.6), F(1, 3.6)]], ink('#e9edf2'), .32); this.hair([[F(-.16, 1.7), F(-.16, 2.7)], [F(.16, 1.7), F(.16, 2.7)]], ink('#ffd21c'), .22);
    const L = F(-1.8, 5.4), M = F(1.8, 5.4), o = (M[1] > L[1] ? [-1.4, .9] : [1.4, .9]), P = p => [p[0] + o[0], p[1] + o[1]]; this.veil([L, M, P(M), P(L)], ink(tone(col, .2))); this.hair([[P(L), P(M)]], ink(tone(col, -.4)), .7); const s = this.lo(.25); this.veil([F(-1.8, 0), F(1.8, 0), P(F(1.8, 0)), P(F(-1.8, 0))], s);
  }
  /* windows over a wall; f(t, z) gives a point t of the way along at height z */
  panes(f, len, z0, z1, o, shade) {
    if (LIV) o = { ...o, win: LIV.pane, glow: LIV.glow || o.glow };
    const gap = o.gap || 5, n = Math.max(1, Math.round(len * 35 / (o.pw || 3.4))), hi = gap * (o.fill || .56), m = o.inset ?? .06, s = (1 - 2 * m) / n, lit = o.lit ?? .62, W = s * (o.wide || .68) * len * 35, e = Math.min(.36, W * .13), k = e / (len * 35), wave = this.f() * 9, memo = {}, sill = [], lip = [], bars = [], slats = [], shine = [], shadeQ = [];
    const col = (c, v) => { v = Math.round(v * 40) / 40; const q = c + v; return memo[q] || (memo[q] = ink(tone(c, v))); }, frame = ink(NIGHT ? '#3a3f52' : tone(o.win, -.6)), glow = o.glow || '#ffcf7d', trial = this.log;
    for (let z = z0 + (o.sill ?? 3); z + hi < z1 - 1; z += gap) { const full = this.r() < .1; for (let i = 0; i < n; i++) {
      const a = m + i * s, b = a + s * (o.wide || .68), q = this.r(), A = f(a, z), C = f(b, z + hi), t = (a + b) / 2; if (trial) continue;
      const B = f(b, z), D = f(a, z + hi), on = NIGHT && !OUT && (q < lit || full), I = (x, h) => f(a + (b - a) * x, z + hi * h), d = this.f();
      // glass set back in a frame. Reflections run across the whole wall instead of changing from pane to pane.
      this.veil([A, B, C, D], frame); const v = Math.sin(t * 5.2 * Math.max(1, len) + wave + z * .05) + Math.sin(z * .12 - t * 2.4 + wave * 2), lightest = (z - z0) / (z1 - z0 + 1), g0 = [f(a + k, z + e), f(b - k, z + e), f(b - k, z + hi - e), f(a + k, z + hi - e)];
      this.veil(g0, on ? (memo['g' + (q * 20 | 0)] ||= tone(glow, q * .5 - .06)) : NIGHT ? col(o.win, -.52 + v * .05) : col(o.win, (typeof shade === 'function' ? shade(t) : shade) + v * .15 + lightest * .16 - .06 + (q - .5) * .14));
      if (on) { this.veil([I(.06, .06), I(.94, .06), I(.94, .3), I(.06, .3)], 'rgba(120,50,20,.2)'); shine.push([I(.15, .88), I(.85, .88)]); if (d < .3) this.veil([I(.2 + d, .06), I(.42 + d, .06), I(.42 + d, .5), I(.31 + d, .62), I(.2 + d, .5)], 'rgba(40,18,40,.5)'); }
      else if (!NIGHT) { if (v > .35) this.veil([I(.12, .08), I(.38, .08), I(.86, .92), I(.6, .92)], this.hi(.12 + (v - .35) * .16)); if (this.fine && d > .72) this.veil([I(.78, .12), I(.9, .12), I(.68, .88), I(.56, .88)], 'rgba(255,255,255,.10)'); shadeQ.push([I(.08, .9), I(.92, .9)]); if (d < .05) this.veil([I(.1, .08), I(.9, .08), I(.9, .5), I(.1, .5)], '#ffcf7d88'); else if (d > .86 && this.fine) { const p = I(.3 + (d - .86) * 3, .16), g = this.g; g.fillStyle = ink('#2c9440'); g.beginPath(); g.ellipse(p[0], p[1] - .3, .5, .62, 0, 0, 7); g.fill(); } }
      if (q > .8 || (on && q < .06)) { const h = .42 + d * .3; this.veil([I(.1, h), I(.9, h), I(.9, .93), I(.1, .93)], NIGHT ? 'rgba(60,40,60,.45)' : 'rgba(250,240,220,.72)'); for (let y = h + .06; y < .92; y += .11) slats.push([I(.1, y), I(.9, y)]); }
      else if (q > .7 && W > 1.5) this.veil([I(.08, .06), I(.26, .06), I(.2, .94), I(.08, .94)], NIGHT ? 'rgba(60,40,60,.4)' : 'rgba(250,236,214,.6)');
      if (W > 2.1) bars.push([I(.5, .06), I(.5, .94)]); if (hi > 3.2) bars.push([I(.06, .72), I(.94, .72)]);
      lip.push([[A[0], A[1] + .25], [B[0], B[1] + .25]]); sill.push([[A[0], A[1] + .75], [B[0], B[1] + .75]]);
      if (gap > 4.8 && d > .4 && d < .455 && W > 1.6) { const y = z - 1.5, w = 1.5 / (len * 35), c = (x, h) => f(a + x, y + h); this.veil([c(0, 0), c(w, 0), c(w, 1.2), c(0, 1.2)], ink('#dfe4e9')); this.hair([[c(0, .4), c(w, .4)], [c(0, .8), c(w, .8)]], this.lo(.5), .2); this.hair([[c(0, -.2), c(w, -.2)]], this.lo(.4), .4); } } }
    this.hair(shadeQ, this.lo(.42), Math.min(.7, hi * .16)); this.hair(slats, this.lo(.3), .16); this.hair(shine, '#fff8dcaa', .4); this.hair(bars, frame, .26); this.hair(sill, this.lo(.26), .4); this.hair(lip, this.hi(.75), .32);
  }
  /* box: left face catches the light, right face is in shade */
  box(u0, v0, u1, v1, z0, z1, col, o = {}) {
    const A = this.at.bind(this), L = [A(u0, v1, z0), A(u1, v1, z0), A(u1, v1, z1), A(u0, v1, z1)], K = [A(u1, v1, z0), A(u1, v0, z0), A(u1, v0, z1), A(u1, v1, z1)], w = u1 - u0, d = v1 - v0, H = z1 - z0, FL = (t, z) => A(u0 + w * t, v1, z), FR = (t, z) => A(u1, v1 - d * t, z);
    this.poly(L, this.grad(0, L[1][1], 0, L[3][1], [[0, tone(col, -.12)], [.6, tone(col, .08)], [1, tone(col, .2)]]));
    this.poly(K, this.grad(0, K[0][1], 0, K[2][1], [[0, tone(col, -.56)], [.6, tone(col, -.42)], [1, tone(col, -.3)]]));
    if (H > 5) { this.clad(FL, w, z0, z1, o); this.clad(FR, d, z0, z1, o); }
    if (o.ribs) for (let i = 1; i < o.ribs; i++) { const t = i / o.ribs; for (const [F, a, b] of [[FL, .45, -.32], [FR, -.12, -.72]]) { const p = F(t, z0), q = F(t, z1); this.line([p, q], tone(col, b), .9); this.line([[p[0] - .35, p[1]], [q[0] - .35, q[1]]], tone(col, a), .4); } }
    if (H > 6) { const q = Math.min(2.4, H * .16); this.poly([FL(0, z0), FL(1, z0), FL(1, z0 + q), FL(0, z0 + q)], tone(col, -.32)); this.poly([FR(0, z0), FR(1, z0), FR(1, z0 + q), FR(0, z0 + q)], tone(col, -.68)); this.hair([[FL(0, z0 + q), FL(1, z0 + q)]], this.hi(.45), .3); this.hair([[FR(0, z0 + q), FR(1, z0 + q)]], this.hi(.2), .3); }
    if (o.win) { this.panes(FL, w, z0, z1, o, .08); this.panes(FR, d, z0, z1, o, -.28); }
    if (!this.log && z0 <= 1.5 && H > 8.5 && !o.ribs) { if (w > .3 && this.f() < .8) this.entry(FL, w, z0, .3 + this.f() * .4, LIV ? LIV.map['#e06d55'] || '#e0242b' : '#e06d55'); if (d > .3 && this.f() < .6) this.entry(FR, d, z0, .3 + this.f() * .4, LIV ? LIV.map['#e06d55'] || '#e0242b' : '#e06d55'); }
    if (H > 7 && !this.log) { const e = Math.min(2.2, H * .12); for (const [F, a] of [[FL, .26], [FR, .34]]) { const y = F(.5, z1)[1], g = this.g.createLinearGradient(0, y - 4, 0, y + e + 4); g.addColorStop(0, this.lo(a)); g.addColorStop(1, this.lo(0)); this.veil([F(0, z1 - e), F(1, z1 - e), F(1, z1), F(0, z1)], g); } }
    this.line([A(u1, v1, z0), A(u1, v1, z1)], tone(col, .55), .7); if (H > 9) { const p = FR(.05, z0), q = FR(.05, z1); this.line([p, q], tone(col, -.72), .55); this.hair([[[p[0] - .3, p[1]], [q[0] - .3, q[1]]]], this.hi(.3), .22); }      // bright corner and a drainpipe beside it
    if (o.bal) for (let z = z0 + o.bal; z < z1 - 2; z += o.bal) { const k = .035, X = [A(u0, v1 + k, z), A(u1 + k, v1 + k, z), A(u1 + k, v0, z)], up = (h) => [A(u0, v1 + k, z + h), A(u1 + k, v1 + k, z + h), A(u1 + k, v0, z + h)]; this.hair([[A(u0, v1, z - 1.7), A(u1, v1, z - 1.7), A(u1, v0, z - 1.7)]], this.lo(.3), 1.1); this.poly([A(u0, v1, z), X[0], X[1], X[2], A(u1, v0, z), A(u1, v1, z)], tone(col, .55)); this.line([A(u0, v1 + k, z - .7), A(u1 + k, v1 + k, z - .7), A(u1 + k, v0, z - .7)], tone(col, -.4), .9);
      if (!this.log) { this.veil([X[0], X[1], up(1.8)[1], up(1.8)[0]], NIGHT ? 'rgba(150,190,220,.1)' : 'rgba(214,244,251,.4)'); this.veil([X[1], X[2], up(1.8)[2], up(1.8)[1]], NIGHT ? 'rgba(150,190,220,.06)' : 'rgba(190,226,240,.24)'); const posts = [], a = Math.round(w * 12), b = Math.round(d * 12); for (let i = 0; i <= a; i++) posts.push([A(u0 + w * i / a, v1 + k, z), A(u0 + w * i / a, v1 + k, z + 1.8)]); for (let i = 0; i <= b; i++) posts.push([A(u1 + k, v0 + d * i / b, z), A(u1 + k, v0 + d * i / b, z + 1.8)]); this.hair(posts, this.hi(.8), .24);
        for (let i = 0; i < w * 5; i++) if (this.f() < .35) { const p = A(u0 + w * this.f(), v1 + k * .6, z + .2), g = this.g; g.fillStyle = ink(['#2c9440', '#7ccf2b', '#ff8fc4'][this.f() * 3 | 0]); g.beginPath(); g.ellipse(p[0], p[1] - .5, .7, .6, 0, 0, 7); g.fill(); } }
      this.line(up(1.8), tone(col, .8), .45); }
    for (const z of o.bands || []) { this.hair([[FL(0, z - 1), FL(1, z - 1)], [FR(0, z - 1), FR(1, z - 1)]], this.lo(.3), .7); this.line([FL(0, z), FL(1, z)], tone(col, .5), 1.3); this.line([FR(0, z), FR(1, z)], tone(col, -.12), 1.3); this.hair([[FL(0, z + .5), FL(1, z + .5)]], this.hi(.7), .25); }
    this.flat(u0, v0, u1, v1, tone(col, .42), z1);
    if (o.lip !== 0) { const e = Math.min(.05, w * .12); this.flat(u0 + e, v0 + e, u1 - e, v1 - e, tone(col, .06), z1); this.deck(u0 + e, v0 + e, u1 - e, v1 - e, z1); }
    this.line([A(u0, v1, z1), A(u1, v1, z1), A(u1, v0, z1)], tone(col, .75), .6); if (H > 5) this.hair([[FL(0, z1 - .7), FL(1, z1 - .7)], [FR(0, z1 - .7), FR(1, z1 - .7)]], this.lo(.3), .3);
    this.roof(u0, v0, u1, v1, z0, z1, 0, o.bare);
    if (o.lip !== 0 && w > .3 && d > .3 && !o.roof) o = { ...o, roof: 1 + (w * d > .8 ? 3 : 0) };
    if (o.roof) this.gear(u0, v0, u1, v1, z1, o.roof);
  }
  gear(u0, v0, u1, v1, z, n) {            // rooftop plant, sorted so nearer pieces overlap
    const w = u1 - u0, d = v1 - v0, k = [], r = this.f; for (let i = 0; i < n; i++) k.push([u0 + w * (.12 + this.r() * .56), v0 + d * (.12 + this.r() * .56), this.r()]);
    if (!this.log && w > .36 && d > .36) {      // ducts between the units, then small vents, cable runs and solar panels
      for (let i = 1; i < k.length; i++) this.pipe([[k[i - 1][0] + .04, k[i - 1][1] + .04, z + .8], [k[i][0] + .04, k[i - 1][1] + .04, z + .8], [k[i][0] + .04, k[i][1] + .04, z + .8]], '#c3cad2', .9);
      for (let i = 0; i < 2 + w * d * 5; i++) { const a = u0 + w * (.1 + r() * .8), b = v0 + d * (.1 + r() * .8), q = r(); k.push([a, b, 2 + q]); } }
    k.sort((a, b) => a[0] + a[1] - b[0] - b[1]).forEach(([u, v, q]) => {
      if (q >= 2) { q -= 2; if (q < .5) { const [x, y] = this.at(u, v, z), g = this.g; g.strokeStyle = ink('#7f8894'); g.lineWidth = .8; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 1.8); g.stroke(); g.fillStyle = ink('#e9edf1'); g.beginPath(); g.ellipse(x, y - 1.9, .85, .5, 0, 0, 7); g.fill(); }
        else if (q < .75 && w > .5 && d > .5) for (let i = 0; i < 3; i++) { const a = u + i * .07, P = [this.at(a, v, z + 1.6), this.at(a + .055, v, z + .5), this.at(a + .055, v + .12, z + .5), this.at(a, v + .12, z + 1.6)], m = (p, s, t) => [p[0] + (s[0] - p[0]) * t, p[1] + (s[1] - p[1]) * t]; this.poly(P, '#1d3f8a', '#dfe4e9', .3); this.hair([[m(P[0], P[3], .33), m(P[1], P[2], .33)], [m(P[0], P[3], .66), m(P[1], P[2], .66)], [m(P[0], P[1], .5), m(P[3], P[2], .5)]], this.hi(.6), .18); }
        else this.box(u, v, u + .06, v + .05, z, z + 1.6, '#cdd3da', { lip: 0 }); return; }
      const s = Math.min(w, d) * (.12 + q * .14), h = z + 2 + q * 3; this.veil([this.at(u, v + s, z), this.at(u + s * 1.3, v + s, z), this.at(u + s * 1.6, v + s * .8, z), this.at(u + s * 1.6, v - s * .1, z), this.at(u + s * 1.3, v, z)], this.lo(.22));
      if (q < .3) { this.turn(u + s / 2, v + s / 2, [[z, s * .7], [z + 3, s * .7]], '#cfc0b0'); if (s > .05) this.fan(u + s / 2, v + s / 2, z + 3.1, s * .52); }
      else { this.box(u, v, u + s * 1.3, v + s, z, h, q > .7 ? '#a08a86' : '#cdbba8', { lip: 0 }); const lines = []; for (let y = z + .8; y < h - .5; y += .55) { lines.push([this.at(u + s * .15, v + s, y), this.at(u + s * 1.15, v + s, y)]); lines.push([this.at(u + s * 1.3, v + s * .85, y), this.at(u + s * 1.3, v + s * .15, y)]); } this.hair(lines, this.lo(.4), .24);
        if (q > .55) this.fan(u + s * .65, v + s / 2, h, s * .36); else this.hair([[this.at(u + s * .2, v + s * .5, h), this.at(u + s * 1.1, v + s * .5, h)]], this.lo(.35), .3); } });
    if (n > 2) { const u = u0 + w * (.2 + this.r() * .6), v = v0 + d * (.2 + this.r() * .6), a = this.at(u, v, z), b = this.at(u, v, z + 9); this.line([a, b], '#f0dfc8', .5); this.hair([[[b[0] - 1.3, b[1] + 2], [b[0] + 1.3, b[1] + 2.6]], [[b[0] - .9, b[1] + 3.4], [b[0] + .9, b[1] + 3.8]]], ink('#f0dfc8'), .3); this.pipe([[u0 + w * .15, v1 - d * .15, z + .5], [u1 - w * .2, v1 - d * .15, z + .5]], '#b9a59a', .8); }
  }
  /* turned form from a list of [height, radius]: tanks, stacks and curved towers */
  turn(u, v, prof, col, o = {}) {
    this.soft++; this.at(u, v, prof[prof.length - 1][0] + prof[prof.length - 1][1] * Q); this.soft--; const g = this.g, [x, y] = this.at(u, v), m = Math.max(...prof.map(p => p[1])) * R, b = prof[0], t = prof[prof.length - 1];
    const side = (pts, s) => { for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], mz = (p[0] + q[0]) / 2; g.bezierCurveTo(x + s * p[1] * R, y - mz, x + s * q[1] * R, y - mz, x + s * q[1] * R, y - q[0]); } };
    g.beginPath(); g.moveTo(x - b[1] * R, y - b[0]); side(prof, -1); g.ellipse(x, y - t[0], t[1] * R, t[1] * Q, 0, Math.PI, 0); side([...prof].reverse(), 1); g.ellipse(x, y - b[0], b[1] * R, b[1] * Q, 0, 0, Math.PI); g.closePath();
    g.fillStyle = this.grad(x - m, 0, x + m, 0, [[0, tone(col, .06)], [.24, tone(col, .52)], [.5, col], [.86, tone(col, -.52)], [1, tone(col, -.4)]]); g.fill();
    const rad = this.radius(prof), P = (a, z, k = 1) => { const r = rad(z) * k; return [x - Math.cos(a) * r * R, y - z + Math.sin(a) * r * Q]; };
    if (!o.fins && m > 7) for (let i = 1; i < 7; i++) { const a = Math.PI * i / 7, pts = []; for (let z = b[0]; z <= t[0]; z += 4) pts.push(P(a, z)); pts.push(P(a, t[0])); this.line(pts, tone(col, .1 - i * .09), .35); }
    if (t[0] - b[0] > 8 && m > 5) for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(x, y - b[0] - k * .8, b[1] * R, b[1] * Q, 0, 0, Math.PI); g.strokeStyle = ink(tone(col, -.6) + '66'); g.lineWidth = .9; g.stroke(); }
    if (!this.log && t[0] - b[0] > 4 && m > 4) {      // fitted plates with ring seams, a long highlight, and shade near the ground
      const H = t[0] - b[0], n = Math.max(6, Math.round(m / 3)), dz = o.win ? o.gap || 5 : 4.6, seam = [], glint = [], arc = (z, k = 0) => Array.from({ length: 13 }, (_, i) => { const p = P(Math.PI * i / 12, z); return [p[0], p[1] + k]; });
      for (let z = b[0] + (o.win ? 1.6 : 0); z < t[0] - 1; z += dz) { if (z > b[0]) { seam.push(arc(z)); glint.push(arc(z, .32)); } const y = Math.min(t[0], z + dz); for (let i = 0; i < n; i++) { const q = this.f(); if (q > .34 && q < .74) continue; const a = Math.PI * i / n, c = Math.PI * (i + 1) / n; this.veil([P(a, z), P(c, z), P(c, y), P(a, y)], q < .34 ? this.lo(.02 + q * .2) : this.hi((q - .74) * .5)); } }
      this.hair(seam, this.lo(.28), .3); this.hair(glint, this.hi(.24), .24); if (this.fine) { g.fillStyle = this.lo(.36); for (let z = b[0] + dz; z < t[0] - 1; z += dz) for (let i = 1; i < n * 2; i++) { const p = P(Math.PI * i / n / 2, z - .7); g.fillRect(p[0] - .14, p[1] - .14, .3, .3); } }
      const rail = []; for (let z = b[0]; z <= t[0]; z += 3) rail.push(P(.92, z)); this.line2(rail, this.hi(.3), Math.min(1.4, m * .09)); g.save(); this.path([...arc(b[0]), ...arc(Math.min(t[0], b[0] + 12)).reverse()]); g.closePath(); const k = g.createLinearGradient(0, y - b[0] + m * .5, 0, y - b[0] - 12); k.addColorStop(0, this.lo(b[0] < 3 ? .34 : .08)); k.addColorStop(1, this.lo(0)); g.fillStyle = k; g.fill(); g.restore();
      if (!o.win && !o.fins && H > 13 && m > 4.5) { const A = [], B = [], S = []; for (let z = b[0]; z <= t[0]; z += 1.3) { const p = P(1.95, z), q = P(1.95 + 1.7 / m, z); A.push([p[0], p[1] + .5]); B.push([q[0], q[1] + .5]); S.push([[p[0], p[1] + .5], [q[0], q[1] + .5]]); } this.hair([A, B], this.lo(.5), .5); this.hair([A, B, ...S], ink('#f1f4f7'), .26); }
      if (o.win && b[0] <= 1.5 && H > 8 && m > 7) this.entry((q, z) => P(q * Math.PI, z), m / R * 2.2, b[0], .42, col); }
    if (o.fins) for (let i = 1; i < o.fins; i++) { const a = Math.PI * i / o.fins, pts = []; for (let z = b[0]; z <= t[0]; z += 3) pts.push(P(a, z)); pts.push(P(a, t[0])); this.line(pts, tone(col, .5 - i / o.fins * 1.1), o.finw || .7); }
    if (o.win) this.panes((q, z) => P(.12 + q * (Math.PI - .24), z, 1), m / R * 2.2, b[0], t[0], { inset: 0, ...o }, q => .3 - q * .72);
    for (const z of o.bands || []) { const r = rad(z); g.beginPath(); g.ellipse(x, y - z, r * R + .5, r * Q + .5, 0, 0, Math.PI); g.strokeStyle = this.grad(x - r * R, 0, x + r * R, 0, [[0, tone(col, .5)], [.3, tone(col, .8)], [1, tone(col, -.3)]]); g.lineWidth = o.bandw || 1.5; g.stroke(); }
    for (const z of o.bands || []) { const r = rad(z); g.beginPath(); g.ellipse(x, y - z + 1.1, r * R + .3, r * Q + .3, 0, 0, Math.PI); g.strokeStyle = this.lo(.28); g.lineWidth = .7; g.stroke(); }
    if (t[1] > .03 && !o.open) { this.disc(u, v, t[1], tone(o.cap || col, .46), t[0]); this.disc(u, v, t[1] * .84, tone(o.cap || col, .1), t[0]); if (!this.log && t[1] > .07) { const W = t[1] * .84, [X, Y] = this.at(u, v, t[0]); for (const k of [.35, .68]) { g.beginPath(); g.ellipse(X, Y, W * R * k, W * Q * k, 0, 0, 7); g.strokeStyle = this.lo(.2); g.lineWidth = .28; g.stroke(); } this.hair(Array.from({ length: 12 }, (_, i) => { const a = i * .5236; return [[X + Math.cos(a) * W * R * .35, Y + Math.sin(a) * W * Q * .35], [X + Math.cos(a) * W * R, Y + Math.sin(a) * W * Q]]; }), this.lo(.18), .24); g.beginPath(); g.ellipse(X, Y, W * R, W * Q, 0, Math.PI * .85, Math.PI * 1.9); g.strokeStyle = this.lo(.3); g.lineWidth = .8; g.stroke(); if (t[1] > .12) this.box(u - W * .3, v - W * .5, u - W * .3 + .07, v - W * .5 + .07, t[0], t[0] + 1.8, '#cdd3da', { lip: 0 }); } }
    if (this.log || this.plot) { const q = t[1] * .72; this.roof(u - q, v - q, u + q, v + q, b[0], t[0], t[1], o.open || o.cap); }
    if (o.open) { this.disc(u, v, t[1], tone(col, .3), t[0]); this.disc(u, v, t[1] * .72, '#2b1620', t[0]); }
  }
  /* upright prism with any number of sides; top narrows it, twist turns it, lattice braces the faces */
  prism(u, v, r, z0, z1, n, rot, col, o = {}) {
    const tp = o.top ?? 1, tw = o.twist || 0, V = (i, k) => { const a = rot + tw * k + i * 2 * Math.PI / n, q = r * (1 + (tp - 1) * k); return this.at(u + Math.cos(a) * q, v + Math.sin(a) * q, z0 + (z1 - z0) * k); }, F = [];
    for (let i = 0; i < n; i++) { const m = rot + tw / 2 + (i + .5) * 2 * Math.PI / n, d = Math.cos(m) + Math.sin(m); if (d > .02) F.push([d, i, (Math.sin(m) - Math.cos(m)) / 1.414]); }
    F.sort((a, b) => a[0] - b[0]).forEach(([, i, l]) => { const A = V(i, 0), B = V(i + 1, 0), C = V(i + 1, 1), D = V(i, 1), s = -.15 + .36 * l, f = (t, z) => { const k = (z - z0) / (z1 - z0), a = V(i + 1, k), b = V(i, k); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
      this.poly([A, B, C, D], this.grad(0, Math.max(A[1], B[1]), 0, Math.min(C[1], D[1]), [[0, tone(col, s - .16)], [1, tone(col, s + .1)]]), tone(col, s), .3);
      { const e = 2 * r * (1 + tp) / 2 * Math.sin(Math.PI / n); if (z1 - z0 > 5) this.clad(f, e, z0, z1, o); if (o.win) this.panes(f, e, z0, z1, o, s - .02); if (!this.log && z0 <= 1.5 && z1 - z0 > 9 && e > .26 && !o.lattice) this.entry(f, e, z0, .5, col); }
      if (o.lattice) { const h = o.lattice; for (let z = z0; z < z1 - 1; z += h) { const y = Math.min(z1, z + h); for (const [a, b] of [[f(0, z), f(1, y)], [f(1, z), f(0, y)]]) { this.line([[a[0], a[1] + .5], [b[0], b[1] + .5]], tone(o.brace || col, s - .45), .9); this.line([a, b], tone(o.brace || col, s + .45), .8); this.hair([[[a[0], a[1] - .25], [b[0], b[1] - .25]]], this.hi(.5), .22); } } }
      for (const z of o.bands || []) this.line([f(0, z), f(1, z)], tone(col, s + .5), 1.1);
      this.line([B, C], tone(col, s + .42), .6); });
    const T = Array.from({ length: n }, (_, i) => V(i, 1)); if (tp > .05) { this.poly(T, tone(o.cap || col, .36), tone(col, .65), .7); if (r * tp > .15) { const [x, y] = this.at(u, v, z1); this.poly(T.map(q => [x + (q[0] - x) * .82, y + (q[1] - y) * .82]), tone(o.cap || col, .1)); } }
    if (this.log || this.plot) { const q = r * tp * (n === 4 ? 1 : n === 3 ? .5 : .86), e = q * .72; this.roof(u - e, v - e, u + e, v + e, z0, z1, n === 4 ? 0 : q, tp <= .05 || o.bare); }
  }
  /* ring lying flat; draw the back half, then what stands inside, then the front half */
  torus(u, v, r, z, w, col, half, o = {}) {
    if (LIV && o.win) o = { ...o, win: LIV.pane, glow: LIV.glow };
    const g = this.g, [x, y] = this.at(u, v, z), a = half === 'back' ? Math.PI : 0, b = a + Math.PI, go = (dy, lw, c) => { g.beginPath(); g.ellipse(x, y + dy, r * R, r * Q, 0, a, b); g.strokeStyle = c; g.lineWidth = lw; g.stroke(); };
    const f = k => this.grad(x - r * R, 0, x + r * R, 0, [[0, tone(col, k + .3)], [.35, tone(col, k + .1)], [1, tone(col, k - .4)]]); go(w * .12, w, f(-.3)); go(-w * .08, w * .74, f(0)); go(-w * .28, w * .26, f(.5));
    if (!this.log) { const s = [], n = Math.max(8, Math.round(r * 60)); for (let i = 0; i <= n; i++) { const t = a + Math.PI * i / n, X = x + Math.cos(t) * r * R, Y = y + Math.sin(t) * r * Q; s.push([[X, Y - w * .42], [X, Y + w * .5]]); } this.hair(s, this.lo(.26), .32); this.hair(s.map(q => q.map(p => [p[0] + .35, p[1]])), this.hi(.22), .22); }
    if (o.win) { go(w * .16, w * .36, ink(tone(col, -.6))); g.setLineDash([2.6, 1.1]); go(w * .16, w * .24, NIGHT && !OUT ? tone(o.glow || '#ffcf7d', 0) : ink(tone(o.win, -.1))); g.setLineDash([]); }
  }
  ball(u, v, r, z, col, o = {}) {      // z is the height of the centre
    if (LIV && o.win) o = { ...o, win: LIV.pane, glow: LIV.glow };
    const g = this.g, [x, y] = this.at(u, v, z), q = r * R; if (y - q < this.top) this.top = y - q; g.beginPath(); g.arc(x, y, q, 0, 7); const f = g.createRadialGradient(x - q * .4, y - q * .45, q * .05, x - q * .1, y - q * .1, q * 1.2); [[0, .8], [.35, .25], [.7, -.12], [1, -.6]].forEach(([k, t]) => f.addColorStop(k, ink(tone(col, t)))); g.fillStyle = f; g.fill();
    for (const k of [-.55, -.2, .2, .55]) { const c = Math.sqrt(1 - k * k); g.beginPath(); g.ellipse(x, y - k * q * .9, c * q, c * q * .42, 0, 0, Math.PI); if (o.win && Math.abs(k) < .5) { g.setLineDash([2.4, 1.8]); g.strokeStyle = NIGHT && !OUT ? (o.glow || '#ffcf7d') : ink(o.win); g.lineWidth = Math.min(3, q * .16); } else { g.strokeStyle = ink(tone(col, -.25)); g.lineWidth = .5; } g.stroke(); g.setLineDash([]); }
  }
  awning(u0, u1, v, z, col) { const n = Math.max(3, Math.round((u1 - u0) * 14)); for (let i = 0; i < n; i++) { const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n; this.poly([this.at(a, v, z), this.at(b, v, z), this.at(b, v + .1, z - 3), this.at(a, v + .1, z - 3)], i % 2 ? '#f6ead6' : col); } this.hair([[this.at(u0, v + .1, z - 3), this.at(u1, v + .1, z - 3)]], this.lo(.4), .5); this.hair([[this.at(u0, v, z), this.at(u1, v, z)]], this.hi(.8), .4); this.hair([[this.at(u0, v + .1, z - 3.6), this.at(u1, v + .1, z - 3.6)]], ink(tone(col, -.2)), .5); }
  person(u, v, c = '#f3e8d6') { if (this.log) return; const g = this.g, [x, y] = this.at(u, v, 1), k = this.f(), box = (a, b, w, h, q) => { g.fillStyle = ink(q); g.fillRect(x + a, y + b, w, h); }; g.beginPath(); g.ellipse(x + .4, y, .9, .35, 0, 0, 7); g.fillStyle = this.lo(.35); g.fill(); box(-.4, -1.1, .34, 1.1, '#2f3a52'); box(.08, -1.1, .34, 1, '#263046'); box(-.55, -2.4, 1.1, 1.4, c); box(-.8, -2.2, .28, 1, tone(c, -.2)); box(.52, -2.2, .28, 1, tone(c, -.35)); g.beginPath(); g.arc(x, y - 2.95, .5, 0, 7); g.fillStyle = ink(['#f2c9a0', '#b07a52', '#6d4630'][k * 3 | 0]); g.fill(); g.beginPath(); g.arc(x, y - 3.1, .5, Math.PI, 0); g.fillStyle = ink(['#3a2436', '#7a4a22', '#e0242b', '#ffd21c'][k * 40 % 4 | 0]); g.fill(); }
  radius(prof) { return z => { const t = prof[prof.length - 1]; for (let i = 1; i < prof.length; i++) if (z <= prof[i][0]) { const p = prof[i - 1], q = prof[i], k = Math.max(0, (z - p[0]) / (q[0] - p[0] || 1)); return p[1] + (q[1] - p[1]) * k * k * (3 - 2 * k); } return t[1]; }; }
  /* dome with ribs; glass domes show what grows inside */
  dome(u, v, r, h, col, z = 0, o = {}) {
    if (LIV && o.win) o = { ...o, win: LIV.pane, glow: LIV.glow || o.glow };
    if (LIV && !o.win && !o.glass && z > 8 && r > .12) { o = { ...o, glass: 1, base: LIV.body }; col = LIV.glass; }      // capping domes hold gardens too
    if (this.log && o.glass && z > 6) this.log.glass++;
    const g = this.g, [x, y0] = this.at(u, v), y = y0 - z, H = Math.hypot(h, r * Q), W = r * R, d = r * Q; this.at(u, v, z + H);
    const shape = () => { g.beginPath(); g.ellipse(x, y, W, H, 0, Math.PI, 0); g.ellipse(x, y, W, d, 0, 0, Math.PI); g.closePath(); };
    if (o.glass) { this.disc(u, v, r, '#4f6d3f', z); const n = Math.round(r * r * 90) + 3, k = []; for (let i = 0; i < n; i++) { const a = this.r() * 6.3, q = Math.sqrt(this.r()) * r * .8; k.push([u + Math.cos(a) * q, v + Math.sin(a) * q]); } k.sort((a, b) => a[0] + a[1] - b[0] - b[1]).forEach(p => this.tree(p[0], p[1], z, (.5 + this.r() * .5) * Math.min(1, h / 16))); if (NIGHT) this.lamp(u, v, z + h * .3, '#ffe9a8', Math.max(1.6, W * .13)); }
    shape(); const f = g.createRadialGradient(x - W * .38, y - H * .55, W * .05, x - W * .1, y - H * .2, W * 1.25), a = o.glass ? '66' : '';
    [[0, tone(col, .75)], [.35, tone(col, .25)], [.7, tone(col, -.1)], [1, tone(col, -.55)]].forEach(([q, c]) => f.addColorStop(q, ink(c) + a)); g.fillStyle = f; g.fill();
    const P = (th, ph) => [x - Math.cos(th) * Math.cos(ph) * W, y + Math.sin(th) * Math.cos(ph) * d - Math.sin(ph) * h];
    const rib = o.rib || tone(col, o.glass ? .6 : -.18), n = o.ribs ?? Math.max(4, Math.round(r * 13));
    if (o.win) { const L = o.rows || 3; for (let j = 0; j < L; j++) { const p0 = .1 + j * 1.1 / L, p1 = p0 + .55 / L, c = Math.max(4, Math.round(n * 1.6 * Math.cos(p0))); for (let i = 0; i < c; i++) { const a0 = (i + .2) / c * Math.PI, a1 = (i + .8) / c * Math.PI, q = this.r(); this.poly([P(a0, p0), P(a1, p0), P(a1, p1), P(a0, p1)], NIGHT ? (q < .7 ? '!' + tone(o.glow || '#ffcf7d', q * .3) : tone(o.win, -.5)) : tone(o.win, .3 - i / c * .7)); } } }
    if (!this.log && r > .07) { const c = Math.max(4, n || 6), L = h > 14 ? 4 : 3, D = []; for (let j = 0; j < L; j++) for (let i = 0; i < c; i++) { const p0 = j * 1.45 / L, p1 = (j + 1) * 1.45 / L, a = Math.PI * i / c, b = Math.PI * (i + 1) / c, q = this.f(); if (q < .26) this.veil([P(a, p0), P(b, p0), P(b, p1), P(a, p1)], o.glass ? this.hi(.08 + q * .9) : this.lo(.04 + q * .3)); else if (q > .8) this.veil([P(a, p0), P(b, p0), P(b, p1), P(a, p1)], this.hi((q - .74) * (o.glass ? 1.1 : .7))); if (o.glass && W > 6) D.push((i + j) % 2 ? [P(a, p0), P(b, p1)] : [P(b, p0), P(a, p1)]); } this.hair(D, NIGHT ? 'rgba(190,205,235,.35)' : 'rgba(255,255,255,.7)', .26); if (!o.glass) { const s = []; for (const ph of [.24, .5, .76, 1.02]) s.push(Array.from({ length: 13 }, (_, i) => P(Math.PI * i / 12, ph))); this.hair(s, this.lo(.2), .26); } }
    if (n) { for (let i = 1; i < n; i++) { const pts = []; for (let k = 0; k <= 8; k++) pts.push(P(Math.PI * i / n, k / 8 * 1.5)); this.line(pts, rib, .55); }
      for (const ph of h > 14 ? [.4, .8, 1.15] : [.6]) { g.beginPath(); g.ellipse(x, y - Math.sin(ph) * h, Math.cos(ph) * W, Math.cos(ph) * d, 0, 0, Math.PI); g.strokeStyle = ink(rib); g.lineWidth = .55; g.stroke(); } }
    g.beginPath(); g.ellipse(x, y, W, d, 0, 0, Math.PI); g.strokeStyle = ink(tone(o.base || '#d9c4a8', .1)); g.lineWidth = o.collar || 1.6; g.stroke();
    if (!this.log && W > 5) { const k = Math.round(W * 1.1); g.fillStyle = this.lo(.5); for (let i = 1; i < k; i++) { const a = Math.PI * i / k; g.fillRect(x - Math.cos(a) * W - .2, y + Math.sin(a) * d - .2, .4, .4); } }
    if (!NIGHT) { const f = g.createRadialGradient(x - W * .42, y - H * .58, 0, x - W * .42, y - H * .58, W * .34); f.addColorStop(0, 'rgba(255,254,248,.85)'); f.addColorStop(.35, 'rgba(255,252,240,.35)'); f.addColorStop(1, 'rgba(255,252,240,0)'); g.fillStyle = f; g.fillRect(x - W, y - H * 1.2, W, H); g.beginPath(); g.ellipse(x, y, W * .93, d * .93, 0, .35, 1.25); g.strokeStyle = this.hi(.4); g.lineWidth = .7; g.stroke(); }
  }
  /* every flat roof passes through here. The trial painting notes them; the real one plants the chosen roof. */
  roof(u0, v0, u1, v1, z0, z, round = 0, open) {
    if (this.log) { if (this.soft) return; this.log.solid.push([u0, v0, u1, v1, z0]); if (!open) this.log.roofs.push([u0, v0, u1, v1, z, round]); return; }
    const q = this.plot; if (q && !open && Math.abs(q[4] - z) < .01 && Math.abs(q[0] - u0) < .001 && Math.abs(q[1] - v0) < .001) { this.planted = 1; this.greenhouse(...q); }
  }
  /* the best roof is wide, high and has nothing standing on it */
  findPlot() {
    const { roofs, solid, pts } = this.log; let best = null, top = 0;
    for (const q of roofs) { const [a, b, c, d, z] = q, w = Math.min(c - a, d - b); if (z < 6 || w < .2) continue; const e = .04;
      if (solid.some(t => t[4] >= z - 1 && t[4] < z + 14 && t[0] < c - e && t[2] > a + e && t[1] < d - e && t[3] > b + e) || pts.some(t => t[2] > z + 1.5 && t[2] < z + 14 && t[0] > a + e && t[0] < c - e && t[1] > b + e && t[1] < d - e)) continue;
      const k = Math.min(1.2, w) * (1 + z / 40); if (k > top) { top = k; best = q; } }
    return best;
  }
  /* glass over a roof garden: barrel shaped on square roofs, domed on round ones */
  greenhouse(u0, v0, u1, v1, z, round) {
    if (round) { const r = Math.min(round * .86, .5); this.dome((u0 + u1) / 2, (v0 + v1) / 2, r, 7 + r * 22, LIV.glass, z, { glass: 1, base: LIV.body, collar: 1.4 }); return; }
    const e = Math.min(.07, (u1 - u0) * .1), a = u0 + e, b = v0 + e, c = u1 - e, d = v1 - e, w = Math.min(c - a, d - b), H = 3.2, h = 3 + w * 9, A = this.at.bind(this), g = this.g, long = c - a >= d - b, n = 9;
    this.flat(a, b, c, d, '#5a3a22', z + .2); this.flat(a + .02, b + .02, c - .02, d - .02, '#2c9440', z + .3);
    const k = [], N = Math.min(60, Math.round((c - a) * (d - b) * 60) + 4); for (let i = 0; i < N; i++) k.push([a + .05 + this.r() * (c - a - .1), b + .05 + this.r() * (d - b - .1), this.r()]);
    k.sort((p, q) => p[0] + p[1] - q[0] - q[1]).forEach(([u, v, q]) => { this.tree(u, v, z, (.55 + q * .45) * Math.min(1.25, (H + h) / 8.5)); if (q > .7) { const [x, y] = A(u, v, z + 2.6); g.fillStyle = ink(['#ff8fc4', '#ffd21c', '#fb7d16'][q * 97 % 3 | 0]); g.fillRect(x, y, 1.2, 1.2); } });
    if (NIGHT && !OUT) this.lamp((a + c) / 2, (b + d) / 2, z + H, '#d9ff9a', 1.6 + w * 3.4);
    const P = (t, i) => { const q = Math.PI * i / n, s = -Math.cos(q), y = z + H + Math.sin(q) * h; return long ? A(a + (c - a) * t, (b + d) / 2 + s * (d - b) / 2, y) : A((a + c) / 2 + s * (c - a) / 2, b + (d - b) * t, y); };      // t along, i across
    const G = NIGHT ? OUT ? '#5a6a9030' : '#e6ffb03a' : '#d4f6fb', rib = NIGHT ? '#98a6c8' : '#ffffff', raw = (pts, f) => { this.path(pts); g.closePath(); g.fillStyle = f; g.fill(); };
    const across = t => Array.from({ length: n + 1 }, (_, i) => P(t, i)), bars = Math.max(2, Math.round((long ? c - a : d - b) * 6));
    const hull = [...across(0), ...across(1).reverse()]; raw(hull, NIGHT ? G : G + '3c'); raw(Array.from({ length: 4 }, (_, i) => P(0, i + 3)).concat(Array.from({ length: 4 }, (_, i) => P(1, 6 - i))), NIGHT ? '#ffffff0c' : '#ffffff4a');
    raw([A(a, d, z), A(c, d, z), A(c, d, z + H), A(a, d, z + H)], NIGHT ? G : G + '40'); raw([A(c, d, z), A(c, b, z), A(c, b, z + H), A(c, d, z + H)], NIGHT ? G : G + '30');
    const end = across(1); raw(end, NIGHT ? G : G + '38'); g.lineWidth = .6; const L = (pts, w) => { this.path(pts); g.strokeStyle = rib; g.lineWidth = w; g.stroke(); };
    if (!this.log) { const fine = []; for (let i = 0; i < bars * 2; i++) fine.push(across((i + .5) / bars / 2 * 1)); this.hair(fine, NIGHT ? 'rgba(170,185,220,.25)' : 'rgba(255,255,255,.45)', .22); for (let i = 0; i < bars * 3; i++) { const t = Math.floor(this.f() * bars) / bars, j = 2 + (this.f() * 5 | 0); raw([P(t, j), P(t + 1 / bars, j), P(t + 1 / bars, j + 1), P(t, j + 1)], NIGHT ? '#ffffff10' : this.f() < .5 ? '#ffffff5a' : '#bfeefa40'); } }
    for (let i = 0; i <= bars; i++) L(across(i / bars), i % bars ? .5 : .9); for (const i of [0, 3, 6, 9]) L([P(0, i), P(1, i)], i % 9 ? .5 : .9);
    for (let i = 1; i < 4; i++) { const x = end[0][0] + (end[n][0] - end[0][0]) * i / 4, y = end[0][1] + (end[n][1] - end[0][1]) * i / 4; L([[x, y], [x, y - Math.sin(Math.acos(1 - i / 2)) * h]], .5); }
    this.line([A(a, d, z), A(c, d, z), A(c, b, z)], LIV.body, 1.5); for (const [u, v] of [[a, d], [c, d], [c, b]]) L([A(u, v, z), A(u, v, z + H)], .8);
  }
  /* long half-round roof running along u */
  vault(u0, v0, u1, v1, z, h, col, o = {}) {
    if (LIV && o.win) o = { ...o, win: LIV.pane };
    const m = (v0 + v1) / 2, w = (v1 - v0) / 2, n = 10, P = (u, i) => { const a = Math.PI * i / n; return this.at(u, m + Math.cos(a) * w, z + Math.sin(a) * h); };
    for (let i = n - 1; i >= 0; i--) this.poly([P(u0, i), P(u1, i), P(u1, i + 1), P(u0, i + 1)], tone(col, .5 - Math.abs(i - 3) * .12), tone(col, .5 - Math.abs(i - 3) * .12), .3);
    if (!this.log) { const J = [], B = [], m2 = Math.max(3, Math.round((u1 - u0) * 16)); for (let k = 0; k < m2; k++) for (let i = 0; i < n - 1; i++) { const q = this.f(), a = u0 + (u1 - u0) * k / m2, b = a + (u1 - u0) / m2; if (q > .3 && q < .76) continue; this.veil([P(a, i), P(b, i), P(b, i + 1), P(a, i + 1)], q < .3 ? this.lo(.02 + q * .3) : this.hi((q - .74) * .6)); } for (let k = 1; k < m2; k++) J.push(Array.from({ length: 9 }, (_, i) => P(u0 + (u1 - u0) * k / m2, i))); for (const i of [1, 2.6, 4.2, 5.8, 7.4]) J.push([P(u0, i), P(u1, i)]); this.hair(J, this.lo(.22), .26); }
    const c = Math.round((u1 - u0) * (o.ribs || 7)); for (let k = 0; k <= c; k++) { const u = u0 + (u1 - u0) * k / c; this.line(Array.from({ length: 8 }, (_, i) => P(u, i)), tone(col, -.22), .6); }
    if (o.win) for (let k = 0; k < c; k++) { const a = u0 + (u1 - u0) * (k + .22) / c, b = u0 + (u1 - u0) * (k + .78) / c, q = this.r(); this.poly([P(a, 1), P(b, 1), P(b, 2.4), P(a, 2.4)], NIGHT && q < .8 ? '!' + tone('#ffcf7d', q * .4) : tone(o.win, .05)); }
    this.poly(Array.from({ length: n + 1 }, (_, i) => P(u1, i)), tone(col, -.4)); this.line(Array.from({ length: n + 1 }, (_, i) => P(u1, i)), tone(col, .4), .8);
    const q = Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * i / n; return this.at(u1, m + Math.cos(a) * w * .6, z + Math.sin(a) * h * .6); }); this.poly(q, NIGHT ? '!#ffcf7d' : tone(o.win || '#6b5b70', -.2)); if (!this.log) { const g = this.g, F = (k, s) => { const a = Math.PI * k; return this.at(u1, m + Math.cos(a) * w * s, z + Math.sin(a) * h * s); }; this.hair([...[.25, .5, .75].map(k => [this.at(u1, m, z), F(k, .6)]), Array.from({ length: 9 }, (_, i) => F(i / 8, .34))], ink(tone(col, .3)), .5); this.veil([F(.62, .58), F(.8, .58), F(.8, .3), F(.7, .2)], this.hi(.35)); g.fillStyle = this.lo(.5); for (let i = 1; i < 12; i++) { const p = F(i / 12, .82); g.fillRect(p[0] - .2, p[1] - .2, .4, .4); } }
  }
  /* curved blade standing along u: heights are spaced evenly from u0 to u1, t is its thickness */
  sail(u0, u1, v, t, z0, heights, col, o = {}) {
    const n = 20, H = q => { const p = q * (heights.length - 1), i = Math.min(heights.length - 2, p | 0), k = p - i; return heights[i] + (heights[i + 1] - heights[i]) * k * k * (3 - 2 * k); };
    const U = q => u0 + (u1 - u0) * q, e = Array.from({ length: n + 1 }, (_, i) => i / n), A = this.at.bind(this), top = Math.max(...heights);
    for (let i = 0; i < n; i++) { const a = e[i], b = e[i + 1], up = H(b) >= H(a); this.poly([A(U(a), v, H(a)), A(U(b), v, H(b)), A(U(b), v - t, H(b)), A(U(a), v - t, H(a))], tone(col, up ? .6 : -.2), tone(col, up ? .6 : -.2), .4); }
    this.poly([A(u1, v, z0), A(u1, v - t, z0), A(u1, v - t, H(1)), A(u1, v, H(1))], tone(col, -.45)); if (H(1) - z0 > 5) { const F = (q, z) => A(u1, v - t * q, z), o2 = o.win && t > .16 ? { ...o, inset: .14 } : {}; this.clad(F, t, z0, H(1), o2); if (o2.win) this.panes(F, t, z0, H(1), o2, -.28); }
    if (!this.log) { const J = []; for (let i = 1; i < 40; i++) { const q = i / 40; J.push([A(U(q), v, H(q)), A(U(q), v - t, H(q))]); } for (const k of [.25, .5, .75]) J.push(e.map(q => A(U(q), v - t * k, H(q)))); this.hair(J, this.lo(.2), .26); this.hair([e.map(q => A(U(q), v - t, H(q)))], this.hi(.6), .4); }
    const f = [A(u0, v, z0), ...e.map(q => A(U(q), v, H(q))), A(u1, v, z0)]; this.poly(f, this.grad(A(u0, v)[0], 0, A(u1, v)[0], 0, [[0, tone(col, .35)], [.5, tone(col, .08)], [1, tone(col, -.16)]]));
    if (o.win) { const g = this.g; g.save(); this.path(f); g.closePath(); g.clip(); this.clad((q, z) => A(U(q), v, z), u1 - u0, z0, top, o); this.panes((q, z) => A(U(q), v, z), u1 - u0, z0, top, o, q => .16 - q * .3); g.restore(); if (!this.log && z0 <= 1.5 && u1 - u0 > .4) this.entry((q, z) => A(U(q), v, z), u1 - u0, z0, .5, col); }
    this.line(e.map(q => A(U(q), v, H(q))), tone(col, .85), 1.3);
  }
  tube(a, b, col, w = 3) { const A = this.at(...a), B = this.at(...b), o = (p, d) => [p[0], p[1] + d]; this.line([A, B], tone(col, -.4), w); this.line([o(A, -w * .22), o(B, -w * .22)], tone(col, .4), w * .45); }
  pipe(pts, col, w = 1.6) { const p = pts.map(q => this.at(...q)); this.line(p, tone(col, -.62), w + .8); this.line(p, tone(col, -.1), w); this.line(p.map(q => [q[0] - .2, q[1] - w * .2]), tone(col, .5), w * .36); if (this.log || w < 1) return; const f = []; for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d / 7)), X = -(b[1] - a[1]) / (d || 1) * (w * .5 + .7), Y = (b[0] - a[0]) / (d || 1) * (w * .5 + .7); for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; f.push([[x - X, y - Y], [x + X, y + Y]]); } } this.hair(f, ink(tone(col, -.5)), .95); this.hair(f.map(s => s.map(q => [q[0] - .25, q[1] - .15])), ink(tone(col, .45)), .4); }
  truss(u, v, z0, z1, w, col) { const a = this.at(u, v, z0), b = this.at(u, v, z1), n = Math.max(2, Math.round((z1 - z0) / 5)); this.line([[a[0] - w, a[1]], [b[0] - w * .6, b[1]]], col, .9); this.line([[a[0] + w, a[1]], [b[0] + w * .6, b[1]]], tone(col, -.35), .9); for (let i = 0; i < n; i++) { const y0 = a[1] + (b[1] - a[1]) * i / n, y1 = a[1] + (b[1] - a[1]) * (i + 1) / n; this.line([[a[0] - w, y0], [a[0] + w * .8, y1]], tone(col, -.1), .5); this.line([[a[0] + w, y0], [a[0] - w * .8, y1]], tone(col, -.3), .5); } }
  mast(u, v, z0, z1, tip = '#ff5a4d') { const a = this.at(u, v, z0), b = this.at(u, v, z1); this.line([a, b], '#f6e6cd', 1); this.line([[b[0] - 2, b[1] + 5], [b[0] + 2, b[1] + 5]], '#f6e6cd', .7); if (tip) this.lamp(u, v, z1, tip, 1); }
  dish(u, v, z, r) { const g = this.g, [x, y] = this.at(u, v, z); this.line([[x, y], [x, y - r]], '#8c7a78', 1); g.beginPath(); g.ellipse(x - r * .2, y - r * 1.5, r, r * .62, -.6, 0, 7); g.fillStyle = ink('#f3e8d6'); g.fill(); g.beginPath(); g.ellipse(x - r * .3, y - r * 1.6, r * .72, r * .42, -.6, 0, 7); g.fillStyle = ink('#b9a59a'); g.fill(); }
  tree(u, v, z, s = 1) {                  // a trunk and clumps of leaves, lit from the left
    const g = this.g, [x, y] = this.at(u, v, z), c = (LIV ? ['#22a04a', '#7ccf2b', '#12833c', '#b4dd2e'] : ['#5f9c4e', '#80b257', '#467f45', '#97a94c'])[this.r() * 4 | 0], h = 7 * s, r = this.f; if (this.log) return;
    g.beginPath(); g.ellipse(x + h * .14, y + .1, h * .42, h * .17, 0, 0, 7); g.fillStyle = this.lo(.3); g.fill(); this.line2([[x, y], [x, y - h * .4]], ink('#6b4428'), Math.max(.4, h * .09));
    const blob = (a, b, q, t) => { g.beginPath(); g.ellipse(x + a * h, y - b * h, q * h, q * h * 1.08, 0, 0, 7); g.fillStyle = ink(tone(c, t)); g.fill(); }; blob(0, .58, .34, -.42); for (let i = 0; i < 7; i++) { const a = r() * 6.28, q = .1 + r() * .16; blob(Math.cos(a) * q * 1.1, .6 + Math.sin(a) * q * 1.6, .13 + r() * .07, -.2 - Math.cos(a) * .12 + Math.sin(a) * .14); }
    for (let i = 0; i < 5; i++) blob(-.05 - r() * .17, .6 + r() * .32, .06 + r() * .06, .18 + r() * .22); if (this.fine) { g.fillStyle = this.hi(.5); for (let i = 0; i < 6; i++) g.fillRect(x - h * (r() * .26), y - h * (.6 + r() * .36), .3, .3); g.fillStyle = this.lo(.4); for (let i = 0; i < 6; i++) g.fillRect(x + h * (r() * .28 - .05), y - h * (.3 + r() * .4), .32, .32); }
  }
  bed(u0, v0, u1, v1, z = 0) { this.flat(u0, v0, u1, v1, '#56703f', z); this.line([this.at(u0, v1, z), this.at(u1, v1, z), this.at(u1, v0, z)], '#d9c4a8', .8); const n = Math.round((u1 - u0) * (v1 - v0) * 70) + 1, k = []; for (let i = 0; i < n; i++) k.push([u0 + (u1 - u0) * this.r(), v0 + (v1 - v0) * this.r()]); k.sort((a, b) => a[0] + a[1] - b[0] - b[1]).forEach(p => this.tree(p[0], p[1], z, .55 + this.r() * .3)); }
  rover(u, v, col = '#e06d55') {
    const A = this.at.bind(this), g = this.g; if (!this.log) { this.veil([A(u - .01, v + .08, 1), A(u + .15, v + .09, 1), A(u + .17, v + .01, 1), A(u + .02, v, 1)], this.lo(.3)); for (const [a, b] of [[.025, .07], [.105, .07], [.13, .012], [.13, .058]]) { const [x, y] = A(u + a, v + b, 1.3); g.beginPath(); g.ellipse(x, y, .75, .85, 0, 0, 7); g.fillStyle = ink('#22252c'); g.fill(); g.beginPath(); g.ellipse(x, y, .32, .38, 0, 0, 7); g.fillStyle = ink('#c9d0d8'); g.fill(); } }
    this.box(u, v, u + .13, v + .07, 1.5, 3, col, { lip: 0 }); this.box(u + .02, v + .008, u + .1, v + .062, 3, 4.6, NIGHT ? '#5b6a86' : '#9fd8ea', { lip: 0 }); this.flat(u + .022, v + .008, u + .096, v + .062, tone(col, .3), 4.7);
    if (this.log) return; for (const b of [.012, .056]) { const p = A(u + .13, v + b, 2.4); g.fillStyle = NIGHT ? '#fff3cf' : '#fffbe8'; g.fillRect(p[0] - .3, p[1] - .3, .6, .6); } this.hair([[A(u + .06, v + .07, 1.6), A(u + .06, v + .07, 4.4)]], this.lo(.45), .22);
  }
  sign(u, v, z, w, h, col) { const a = this.at(u, v, z), g = this.g; if (NIGHT && !OUT) { const f = g.createRadialGradient(a[0], a[1] - h / 2, 0, a[0], a[1] - h / 2, w * 1.5); f.addColorStop(0, col + '88'); f.addColorStop(1, col + '00'); g.fillStyle = f; g.fillRect(a[0] - w * 1.5, a[1] - h / 2 - w * 1.5, w * 3, w * 3); } const F = (x, y) => [a[0] + w * (x - .5), a[1] + w * (x - .5) / 2 - h * y]; this.veil([F(-.05, -.07), F(1.05, -.07), F(1.05, 1.07), F(-.05, 1.07)], ink('#2a2d38')); this.poly([F(0, 0), F(1, 0), F(1, 1), F(0, 1)], '!' + col); const k = [this.r(), this.r()]; if (OUT || this.log) return;
    this.veil([F(0, .62), F(1, .62), F(1, 1), F(0, 1)], 'rgba(255,255,255,.16)'); const dots = []; for (let i = 0; i <= 10; i++) dots.push([F(i / 10, 1.02), F(i / 10, .97)], [F(i / 10, .03), F(i / 10, -.02)]); this.hair(dots, '#fff8d0', .5);      // little bulbs round the edge
    this.veil([F(.09, .2), F(.33, .2), F(.33, .8), F(.09, .8)], '#fffaf0'); const c = F(.21, .5); g.fillStyle = tone(col, -.25); g.beginPath(); g.arc(c[0], c[1], Math.min(w * .09, h * .22), 0, 7); g.fill();
    for (const [y, n, t] of [[.68, 5, k[0]], [.44, 6, k[1]], [.22, 4, k[0]]]) for (let i = 0; i < n; i++) { const x = .41 + i * .09; if (x > .92) break; this.veil([F(x, y - .08), F(x + .065, y - .08), F(x + .065, y + .1 - (i * 7 + t * 9) % 3 * .02), F(x, y + .1 - (i * 5 + t * 9) % 3 * .02)], '#fffaf0'); } }
}

/* Small fittings do not stop a roof from being planted: they are left off that roof, and masts rise from the glass. */
for (const name of ['mast', 'dish', 'gear', 'bed', 'tree', 'disc', 'lamp', 'person', 'sign', 'truss']) {
  const draw = Pen.prototype[name], spot = { gear: a => [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2, a[4]], bed: a => [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2, a[4] || 0], disc: a => [a[0], a[1], a[4] || 0] }[name] || (a => [a[0], a[1], a[2]]);
  Pen.prototype[name] = function (...a) {
    if (this.log) { this.soft++; try { return draw.apply(this, a); } finally { this.soft--; } }
    const q = this.plot; if (q && !this.inside) { const [u, v, z] = spot(a); if (Math.abs(z - q[4]) < 1.6 && u > q[0] && u < q[2] && v > q[1] && v < q[3]) { if (name === 'mast' || name === 'truss') a[2] += 6 + Math.min(q[2] - q[0], q[3] - q[1]) * 8; else if (name !== 'lamp') return; } }
    return draw.apply(this, a);
  };
}
for (const name of ['greenhouse', 'dome']) { const draw = Pen.prototype[name]; Pen.prototype[name] = function (...a) { const was = this.inside, soft = this.soft; this.inside = 1; try { return draw.apply(this, a); } finally { this.inside = was; this.soft = soft; } }; }

/* smooth random bumps, from 0 to 1 */
function noiser(r) {
  const G = 64;
  const tab = new Float32Array(G * G).map(() => r()), sm = new Float32Array(257).map((_, i) => { const t = i / 256; return t * t * (3 - 2 * t); });
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = sm[(x - i) * 256 | 0], b = sm[(y - j) * 256 | 0], i0 = i & 63, i1 = (i + 1) & 63, j0 = (j & 63) * G, j1 = ((j + 1) & 63) * G, p = tab[j0 + i0], q = tab[j1 + i0], s = p + (tab[j0 + i1] - p) * a, t = q + (tab[j1 + i1] - q) * a; return s + (t - s) * b; };
}

/* ---- the ground as one square picture, tilted into place by the map view ---- */
function ground(city) {
  const N = Sim.N, K = Math.min(innerWidth, innerHeight) < 600 ? 17 : 26, W = N * K, c = document.createElement('canvas'); c.width = c.height = W;
  const g = c.getContext('2d'), im = g.createImageData(W, W), d = im.data, r = rng(city.seed + 5);
  const noise = noiser(r);
  const L = (x, y) => city.terr[Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))] === 1 ? 1 : 0;
  // relief first: dunes, craters and fractures, then light it from the left
  const wet = new Float32Array(W * W), ht = new Float32Array(W * W), low = new Float32Array(W * W), craters = [];
  for (let i = 0; i < N * N / 159; i++) craters.push([r() * N, r() * N, .5 + r() * r() * 3.4]);
  for (let py = 0; py < W; py++) for (let px = 0; px < W; px++) {
    const x = px / K, y = py / K, fx = x - .5, fy = y - .5, i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, o = py * W + px;
    let m = (L(i, j) * (1 - a) + L(i + 1, j) * a) * (1 - b) + (L(i, j + 1) * (1 - a) + L(i + 1, j + 1) * a) * b;
    if (m > .02 && m < .98) m += (noise(x * 2.2, y * 2.2) - .5) * .16 + (noise(x * 7, y * 7) - .5) * .07;
    wet[o] = m; const n1 = low[o] = noise(x * .27, y * .27); if (m > .6) continue;
    const dune = Math.sin((x * .8 - y * 1.5 + n1 * 8 + noise(x * .9, y * .9) * 1.6) * 3.4), field = Math.max(0, n1 - .38) * 2.2;
    const f = Math.abs(noise(x * .62 + 20, y * .62 + 7) - .5), f2 = Math.abs(noise(x * 1.7 + 3, y * 1.7 + 41) - .5);
    ht[o] = dune * .11 * field + noise(x * 2.6, y * 2.6) * .3 + noise(x * 9, y * 9) * .06 + (f < .011 && noise(x * .33 + 5, y * .33 + 28) > .52 ? -(1 - f / .011) * .16 : 0) + (f2 < .014 && n1 < .36 ? -(1 - f2 / .014) * .06 : 0) - Math.max(0, m - .25) * .8;
  }
  for (const [cx, cy, cr] of craters) { const q = Math.ceil(cr * 1.7 * K); for (let py = Math.max(0, cy * K - q | 0); py < Math.min(W, cy * K + q); py++) for (let px = Math.max(0, cx * K - q | 0); px < Math.min(W, cx * K + q); px++) { const e = Math.hypot(px / K - cx, py / K - cy) / cr, o = py * W + px; if (e > 1.7 || wet[o] > .3) continue; ht[o] += (e < 1 ? (e * e - .72) * .62 * Math.min(1, cr) : (1.7 - e) * (1.7 - e) * .36 * Math.min(1, cr)); } }
  const mix = (a, b, t) => a + (b - a) * t;
  for (let py = 0; py < W; py++) for (let px = 0; px < W; px++) {
    const o = py * W + px, m = wet[o], x = px / K, y = py / K, n1 = low[o]; let A, B, C;
    if (m > .5) {
      const t = Math.min(1, (m - .5) * 2.2), w = noise(x * .8 + 30, y * 3.6), s = Math.max(0, w - .6) * 1.25 * (.4 + t * .6), rip = noise(x * 3 + y * 2, y * 13) - .5;
      A = mix(126, 44, t) + s * 120 + rip * 13; B = mix(74, 28, t) + s * 78 + rip * 9; C = mix(62, 46, t) + s * 56 + rip * 9;
      if (m < .56) { const e = 1 - (m - .5) / .06; A += e * 52; B += e * 38; C += e * 26; }
    } else {
      const xa = px > 0 ? 1 : 0, xb = px < W - 1 ? 1 : 0, ya = py < W - 1 ? W : 0, yb = py > 0 ? W : 0, sl = (ht[o + xb - yb] - ht[o - xa + ya]) * K / 30;
      const n2 = noise(x * 1.1 + 9, y * 1.1), ice = Math.max(0, noise(x * .5 + 50, y * .5 + 12) - .56) * 2.6, t = n1 * .55 + n2 * .45;
      A = mix(172, 230, t); B = mix(104, 164, t); C = mix(66, 106, t); A = mix(A, 240, ice); B = mix(B, 212, ice); C = mix(C, 178, ice);
      const dk = Math.max(0, .42 - n1) * 1.1; A = mix(A, 118, dk); B = mix(B, 66, dk); C = mix(C, 56, dk);
      const l = Math.max(-.5, Math.min(.42, sl * 2.5)); if (l > 0) { A = mix(A, 255, l); B = mix(B, 226, l); C = mix(C, 178, l); } else { A = mix(A, 70, -l); B = mix(B, 32, -l); C = mix(C, 44, -l); }
      if (m > .2) { const e = (m - .2) / .3; if (e > .8) { A = mix(A, 104, .5); B = mix(B, 60, .5); C = mix(C, 54, .5); } else { A = mix(A, 250, e * .75); B = mix(B, 222, e * .75); C = mix(C, 180, e * .75); } }
    }
    const f = (r() - .5) * 11, z = o * 4; d[z] = A + f; d[z + 1] = B + f; d[z + 2] = C + f; d[z + 3] = 255;
  }
  g.putImageData(im, 0, 0); return c;
}

/* ---- haze, distant ranges and the ringed giant this moon circles ---- */
function sky(w, h) {
  const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); const g = c.getContext('2d'), u = Math.max(w, h * 1.2), r = rng(11);
  let f = g.createLinearGradient(0, 0, 0, h); [[0, '#4f2430'], [.2, '#87402f'], [.45, '#c4702f'], [.75, '#e59d50'], [1, '#f3c587']].forEach(s => f.addColorStop(...s)); g.fillStyle = f; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,238,210,${r() * .5})`; g.fillRect(r() * w, r() * r() * h * .3, 1.2, 1.2); }
  f = g.createRadialGradient(w * .16, h * .2, 0, w * .16, h * .2, u * .34); [[0, 'rgba(255,240,205,.95)'], [.035, 'rgba(255,232,184,.8)'], [.06, 'rgba(255,214,150,.4)'], [1, 'rgba(255,190,110,0)']].forEach(s => f.addColorStop(...s)); g.fillStyle = f; g.fillRect(0, 0, w, h);
  // the giant: banded clouds, a storm, night side, and rings with their shadow
  const X = w * .74, Y = h * .24, P = u * .15; g.save(); g.translate(X, Y); g.rotate(-.32);
  const ring = (a, b) => { for (let i = 0; i < 44; i++) { const k = i / 44, gap = k > .6 && k < .68 ? .06 : 1; g.beginPath(); g.ellipse(0, 0, P * (1.32 + k * .98), P * (.27 + k * .2), 0, a, b); g.strokeStyle = `rgba(255,${222 - k * 26},${176 - k * 20},${(.12 + .5 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * .6))) * gap * (1 - k * .45)})`; g.lineWidth = P * .026; g.stroke(); } };
  ring(Math.PI, 0); g.save(); g.beginPath(); g.arc(0, 0, P, 0, 7); g.clip(); g.fillStyle = '#e8b476'; g.fillRect(-P, -P, 2 * P, 2 * P);
  const B = ['#f7d9a4', '#dc9c5e', '#efc386', '#c98350', '#f3d096', '#d79a62', '#b9714a', '#eec48c']; for (let i = -16; i < 17; i++) { const y = i / 16 * P; g.beginPath(); g.moveTo(-P, y); for (let x = -P; x <= P; x += P / 14) g.lineTo(x, y + Math.sqrt(Math.max(0, 1 - (x / P) ** 2)) * P * .09 + Math.sin(x / P * 9 + i * 2.1) * P * .008); g.strokeStyle = B[(i + 16) * 5 % 8]; g.globalAlpha = .62; g.lineWidth = P * (.035 + r() * .05); g.stroke(); }
  g.globalAlpha = .8; g.beginPath(); g.ellipse(-P * .3, P * .42, P * .15, P * .065, .1, 0, 7); g.fillStyle = '#fbe6bf'; g.fill(); g.beginPath(); g.ellipse(-P * .29, P * .425, P * .09, P * .034, .1, 0, 7); g.fillStyle = '#bd6a46'; g.fill();
  g.globalAlpha = .3; g.beginPath(); g.ellipse(0, -P * .1, P * 1.2, P * .3, 0, 0, Math.PI); g.lineWidth = P * .13; g.strokeStyle = '#4d2430'; g.stroke(); g.globalAlpha = 1;
  f = g.createRadialGradient(-P * .5, -P * .35, P * .2, -P * .2, -P * .1, P * 1.35); f.addColorStop(0, 'rgba(255,244,214,.35)'); f.addColorStop(.5, 'rgba(120,50,40,0)'); f.addColorStop(1, 'rgba(70,24,38,.85)'); g.fillStyle = f; g.fillRect(-P, -P, 2 * P, 2 * P); g.restore(); ring(0, Math.PI); g.restore();
  const moon = (x, y, q, col) => { g.beginPath(); g.arc(x, y, q, 0, 7); const m = g.createRadialGradient(x - q * .5, y - q * .4, 0, x, y, q * 1.2); m.addColorStop(0, tone(col, .6)); m.addColorStop(1, tone(col, -.6)); g.fillStyle = m; g.fill(); }; moon(w * .42, h * .12, u * .011, '#d9b08c'); moon(w * .93, h * .5, u * .007, '#c99a86');
  // haze banks and four ranges fading into the distance
  for (let i = 0; i < 9; i++) { const y = h * (.2 + i * .06), x = r() * w; f = g.createRadialGradient(x, 0, 0, x, 0, w * .5); f.addColorStop(0, 'rgba(255,206,140,.17)'); f.addColorStop(1, 'rgba(255,206,140,0)'); g.save(); g.translate(0, y); g.scale(1, .06); g.fillStyle = f; g.fillRect(0, -h * 3, w, h * 6); g.restore(); }
  [['#d28a50', .5, .06, 9], ['#bd7445', .58, .09, 8], ['#9f5a3d', .68, .12, 7], ['#7c4137', .8, .13, 6]].forEach(([col, y, a, step]) => { const pts = []; let e = 0, s = 0; for (let x = -20; x <= w + 40; x += step) { s = s * .82 + (r() - .5) * a * .5; e = (e + s) * .93; pts.push([x, h * (y + e)]); }
    g.beginPath(); g.moveTo(-20, h); pts.forEach(p => g.lineTo(...p)); g.lineTo(w + 40, h); f = g.createLinearGradient(0, h * (y - .12), 0, h * (y + .22)); f.addColorStop(0, col); f.addColorStop(1, '#e8ab66'); g.fillStyle = f; g.fill();
    for (let i = 1; i < pts.length; i++) if (pts[i][1] < pts[i - 1][1]) { g.beginPath(); g.moveTo(...pts[i]); g.lineTo(...pts[i - 1]); g.lineTo(pts[i][0] - step * .6, pts[i][1] + 26 + r() * 22); g.fillStyle = 'rgba(255,226,170,.17)'; g.fill(); } });
  return c;
}

window.Art = { ready, get spent() { return spent; }, set spent(v) { spent = v; sharpening = v; }, get held() { return held; }, S, HW, HH, R, Q, Pen, sprite, tone, ink, rng, hash, noise: noiser, ground, sky };
})();
