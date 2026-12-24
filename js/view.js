/* Spacecity 4092: draws the city at an angle and turns screen positions into tiles. */
(function () {
'use strict';
const { N, NN, STRUCTS, HAB, IND, LAKE, CRAG, RIDGE, at, inside } = Sim, { HW, HH } = Art, FAR = 19 / N;      // the furthest the view can pull back
const DAY = 480;          // seconds for a full day and night
const LAYERS = {      // name, value from 0 to 1, colours from low to high
  value: ['Land value', (c, i) => c.value[i] / 80, ['#5b2742', '#c4683c', '#ffe9a8']],
  dirt: ['Pollution', (c, i) => c.dirt[i] / 60, ['#f3d7a4', '#a5613a', '#2a0f1c']],
  crime: ['Crime', (c, i) => c.crime[i] / 60, ['#f3d7a4', '#e2574a', '#5b0f2a']],
  traffic: ['Traffic', (c, i) => c.road[i] ? .15 + c.jam[i] / 70 : -1, ['#58c79b', '#f2c63c', '#d92f2f']],
  power: ['Power', (c, i) => c.zone[i] || c.st[i] || c.wire[i] ? (c.powered[i] ? 0 : 1) : -1, ['#7df0e0', '#7df0e0', '#d92f2f']],
  heat: ['Underground heat', (c, i) => c.zone[i] || c.st[i] && STRUCTS[c.structs[c.st[i] - 1].type].heat ? (c.heated[i] || c.st[i] ? 1 : 0) : -1, ['#3f78d8', '#8a6aa8', '#ff8f2e']],
  tech: ['High-tech industry', (c, i) => c.zone[i] === IND && c.lvl[i] ? (c.tech(i) ? 1 : 0) : -1, ['#a5613a', '#c9b06a', '#7df0e0']],
  access: ['Monorail access', (c, i) => c.road[i] ? (c.toPort.dist[i] < 0 ? 1 : 0) : c.zone[i] ? (c.access[i] < 0 ? 1 : .35) : c.st[i] && ['fun', 'learn', 'care', 'cliff'].includes(STRUCTS[c.structs[c.st[i] - 1].type].group) || c.st[i] && STRUCTS[c.structs[c.st[i] - 1].type].homes ? (c.structs[c.st[i] - 1].road < 0 ? 1 : .35) : -1, ['#58c79b', '#d9e08a', '#d92f2f']],
};
/* Buildings that do the same job, for showing where the city already has them: every park, every school, or just this one type. '' for anything else. */
const kin = t => { const S = STRUCTS[t]; return !S ? '' : ['park', 'fun', 'learn', 'care'].includes(S.group) ? S.group : S.group === 'civic' ? t : ''; };
const pick = Sim.pick;      // which design stands on a plot
const mixer = {}; let dot;      // one pixel, to see whether a building's picture covers a spot
function ramp(id, v) {
  const m = mixer[id] || (mixer[id] = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 1; const g = c.getContext('2d'), f = g.createLinearGradient(0, 0, 64, 0); LAYERS[id][2].forEach((k, i) => f.addColorStop(i / 2, k)); g.fillStyle = f; g.fillRect(0, 0, 64, 1); const d = g.getImageData(0, 0, 64, 1).data; return Array.from({ length: 64 }, (_, i) => `rgb(${d[i * 4]},${d[i * 4 + 1]},${d[i * 4 + 2]})`); })());
  return m[Math.min(63, Math.max(0, v * 63 | 0))];
}

class View {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.cam = { x: 0, y: N * HH, z: 1 };
    this.layer = ''; this.focus = ''; this.busy = false; this.ghost = null; this.pick = -1; this.ships = []; this.trains = new Art.Trains(); this.light = 'cycle'; this.dark = 0; this.rain = 0; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    new ResizeObserver(() => this.fit()).observe(canvas); this.fit();
  }
  fit() {
    const r = this.cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height); this.d = d; this.cv.width = Math.round(this.w * d); this.cv.height = Math.round(this.h * d);
    this.sky = Art.look.sky(Math.round(this.w), Math.round(this.h)); this.clampCam();
  }
  show(city) {
    const look = Art.LOOKS[city.world]; if (look !== Art.look) { Art.look = look; this.pebbles = this.mc = null; this.fit(); }
    this.city = city; this.ground = look.ground(city); this.ships = []; this.free = []; this.freeAt = 0; this.pick = -1;
  }
  clampCam() { const c = this.cam, b = N * HW; c.z = Math.min(4.5, Math.max(FAR, c.z)); c.x = Math.min(b, Math.max(-b, c.x)); c.y = Math.min(N * HH * 2, Math.max(0, c.y)); }
  toScreen(u, v, z = 0) { const c = this.cam; return [((u - v) * HW - c.x) * c.z + this.w / 2, ((u + v) * HH - z - c.y) * c.z + this.h / 2]; }
  toTile(px, py) { const c = this.cam, X = (px - this.w / 2) / c.z + c.x, Y = (py - this.h / 2) / c.z + c.y; return [Math.floor(X / HW / 2 + Y / HH / 2), Math.floor(Y / HH / 2 - X / HW / 2)]; }
  /* is this spot, in the units of the map, on the slope of this tile of mountain? */
  onSlope(x, y, X, Y) {
    const H = this.city.high, M = N + 1, p = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([u, v]) => [(u - v) * HW, (u + v) * HH - H[v * M + u]]); let inn = false;
    for (let i = 0, j = 3; i < 4; j = i++) { const [a, b] = p[i], [c, d] = p[j]; if (b > Y !== d > Y && X < (c - a) * (Y - b) / (d - b) + a) inn = !inn; } return inn;
  }
  /* the tile of ground at this spot: on a mountain, the slope nearest the front */
  land(px, py) {
    const [gx, gy] = this.toTile(px, py), c = this.city; if (!c || !c.high) return [gx, gy];
    const m = this.cam, X = (px - this.w / 2) / m.z + m.x, Y = (py - this.h / 2) / m.z + m.y, col = Math.floor(X / HW);
    for (let q = gx + gy + 12; q >= gx + gy - 1; q--) for (const d of [col + 1, col]) { if (q + d & 1) continue; const x = (q + d) / 2, y = (q - d) / 2; if (inside(x, y) && c.terr[at(x, y)] === RIDGE && this.onSlope(x, y, X, Y)) return [x, y]; }
    return [gx, gy];
  }
  /* The tile of whatever is drawn at this spot. A tall building hides the ground behind it, so look for one from the front backward, the way they are drawn. */
  hit(px, py) {
    const [gx, gy] = this.toTile(px, py), c = this.city; if (this.layer) return this.land(px, py);      // buildings are see-through on the map layers
    const m = this.cam, X = (px - this.w / 2) / m.z + m.x, Y = (py - this.h / 2) / m.z + m.y, col = Math.floor(X / HW); let rock = null;
    for (let q = gx + gy + (c.high ? 30 : 18); q >= gx + gy; q--) for (const d of [col + 1, col]) {      // the two columns of tiles that reach this spot, d being x - y
      if (q + d & 1) continue; const x = (q + d) / 2, y = (q - d) / 2; if (!inside(x, y)) continue;
      const i = at(x, y), e = c.st[i] && c.structs[c.st[i] - 1], a = c.anc[i] - 1; let s, u = x, v = y;
      if (c.terr[i] === RIDGE && this.onSlope(x, y, X, Y)) rock ||= [x, y];      // the slope hides what stands behind it, but not a building in front of it
      if (rock && x + y < rock[0] + rock[1]) return rock;
      if (e) { s = Art.struct(e.type, e.look); u = e.x; v = e.y; } else if (c.lvl[i]) { const big = a >= 0; if (big) { u = a % N; v = a / N | 0; } s = Art.building(c.zone[i], c.lvl[i], pick(big ? a : i), false, c.tech(i)); } else continue;
      const strip = Math.floor((X - (u - v) * HW + s.w / 2) / HW); if (s.n > 1 && !(y - v === s.n - 1 && strip === x - u) && !(x - u === s.n - 1 && strip === 2 * s.n - 1 - (y - v))) continue;
      const f = s.c.width / s.w, sx = Math.floor((X - (u - v) * HW + s.w / 2) * f), sy = Math.floor((Y - (u + v) * HH + s.h + (e && e.foot || 0)) * f); if (sx < 0 || sy < 0 || sx >= s.c.width || sy >= s.c.height) continue;
      if (!dot) { const o = document.createElement('canvas'); o.width = o.height = 1; dot = o.getContext('2d', { willReadFrequently: true }); }
      dot.clearRect(0, 0, 1, 1); dot.drawImage(s.c, sx, sy, 1, 1, 0, 0, 1, 1); if (dot.getImageData(0, 0, 1, 1).data[3] > 60) return [x, y];
    }
    return rock || [gx, gy];
  }
  centre(u, v) { this.cam.x = (u - v) * HW; this.cam.y = (u + v) * HH; this.clampCam(); }
  zoom(k, px = this.w / 2, py = this.h / 2) { const c = this.cam, x = (px - this.w / 2) / c.z + c.x, y = (py - this.h / 2) / c.z + c.y; c.z = Math.min(4.5, Math.max(FAR, c.z * k)); c.x = x - (px - this.w / 2) / c.z; c.y = y - (py - this.h / 2) / c.z; this.clampCam(); }

  /* Large sprites are cut into upright strips, one for each front tile, so neighbours overlap correctly. */
  stamp(s, x, y, strip) {
    if (!s) return;
    const g = this.g, k = this.cam.z * this.d, o = this.origin, X = (x - y) * HW, Y = (x + y) * HH - s.h - (this.lift || 0);
    const top = Math.round(Y * k + o[1]), bot = Math.round((Y + s.t) * k + o[1]);
    const a = strip === undefined ? 0 : strip * HW, b = strip === undefined ? s.w : a + HW;
    const L = Math.round((X - s.w / 2 + a) * k + o[0]), R = Math.round((X - s.w / 2 + b) * k + o[0]);
    const put = kind => { const c = s.at(k, kind), q = c.width / s.w; g.drawImage(c, a * q, 0, (b - a) * q, c.height, L, top, R - L, bot - top); }, late = Art.spent > 22 && !(this.out ? s.hasOff : s.hasNight), n = this.layer || late ? 0 : this.dark;
    if (n < .98) put('c');
    if (n > .02) { const was = g.globalAlpha; g.globalAlpha = was * Math.min(1, n * 1.02); put(this.out ? 'off' : 'night'); g.globalAlpha = was; }
  }
  tilePath(x, y, n = 1) { const g = this.g, k = this.cam.z * this.d, o = this.origin, H = this.city.high, M = N + 1, p = (u, v) => [(u - v) * HW * k + o[0], ((u + v) * HH - (H && inside(Math.round(u) - 1, Math.round(v) - 1) ? H[Math.round(v) * M + Math.round(u)] : 0)) * k + o[1]]; g.beginPath(); g.moveTo(...p(x, y)); g.lineTo(...p(x + n, y)); g.lineTo(...p(x + n, y + n)); g.lineTo(...p(x, y + n)); g.closePath(); }
  mask(arr, i, also, over = 0) { const x = i % N, y = i / N | 0; let m = 0; Sim.SIDES.forEach(([a, b], k) => { if (inside(x + a, y + b)) { const j = at(x + a, y + b); if (arr[j] > over || (also && also(j))) m |= 1 << k; } }); return m; }

  draw(t) {
    const { g, city: c, cam, d } = this; if (!c) return; Art.spent = 0;
    // a computer that stays under about 18 frames a second for a few seconds gets the lighter drawing
    const gap = t - (this.lastDraw || t); this.lastDraw = t; if (gap > 0 && gap < 500) this.lag = Math.max(0, Math.min(90, (this.lag || 0) + (gap > 55 ? 1 : -1))); this.plain = this.plain ? this.lag > 0 : this.lag >= 90;
    const k = cam.z * d, W = this.cv.width, H = this.cv.height, o = this.origin = [W / 2 - cam.x * k, H / 2 - cam.y * k];
    this.dark = this.light === 'day' ? 0 : this.light === 'night' ? 1 : this.still ? 0 : Math.min(1, Math.max(0, (-Math.sin(t / 1000 / DAY * 6.283 + .5) - .3) * 2.6));
    const look = Art.look, side = look.side, wet = this.still || !look.air ? 0 : Math.min(1, Math.max(0, Math.sin(t / 1000 / 170 * 6.283 - 1.2) * 4 - 2.7)); this.rain = wet;
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'medium'; g.drawImage(this.sky, 0, 0, W, H);
    const P = (u, v, z = 0) => [(u - v) * HW * k + o[0], ((u + v) * HH - z) * k + o[1]];
    const face = (pts, f) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.fillStyle = f; g.fill(); };
    face([P(0, N), P(N, N), P(N, N, -46), P(0, N, -46)], side[0]); face([P(N, N), P(N, 0), P(N, 0, -46), P(N, N, -46)], side[1]);
    face([P(0, N, -14), P(N, N, -14), P(N, N, -46), P(0, N, -46)], side[2]); face([P(N, N, -14), P(N, 0, -14), P(N, 0, -46), P(N, N, -46)], side[3]);
    const s = N / this.ground.width * k; g.setTransform(HW * s, HH * s, -HW * s, HH * s, o[0], o[1]); g.drawImage(this.ground, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    if (k > 1.3 && !this.plain) this.grit(k, o, Math.min(1, (k - 1.3) / 1.2));
    if (!this.layer) { this.clouds(t, k, true); if (this.dark || wet) { g.fillStyle = `rgba(16,9,38,${this.dark * .74 + wet * .1 * (1 - this.dark)})`; g.fillRect(0, 0, W, H); } }

    const seen = [], top = (c.high ? 390 : 230) * k;
    for (let q = 0; q <= 2 * N - 2; q++) { const Y = q * HH * k + o[1]; if (Y > H + top || Y < -HH * 2 * k) continue;
      for (let x = Math.max(0, q - N + 1); x <= Math.min(N - 1, q); x++) { const X = (2 * x - q) * HW * k + o[0]; if (X > -HW * k && X < W + HW * k) seen.push(at(x, q - x)); } }
    if (!this.still) { this.trains.step(c, Math.min(.1, Math.max(0, (t - (this.was || t)) / 1000))); this.was = t; }
    const L = this.layer && LAYERS[this.layer], clock = this.still ? 0 : t / 1000;

    for (const i of seen) {               // flat things
      const x = i % N, y = i / N | 0;
      if (c.zone[i] && !c.lvl[i] && !c.road[i]) this.stamp(Art.zone(c.zone[i]), x, y);
      else if (c.terr[i] === LAKE && !L && cam.z > .45) this.glint(i, x, y, clock, k, P);
      if (L) { const v = L[1](c, i); if (v >= 0) { this.tilePath(x, y); g.fillStyle = ramp(this.layer, v); g.globalAlpha = .78; g.fill(); g.globalAlpha = 1; } }
    }
    if (this.grid && cam.z > .55) { g.beginPath(); for (const i of seen) { const x = i % N, y = i / N | 0; g.moveTo(...P(x + 1, y)); g.lineTo(...P(x, y)); g.lineTo(...P(x, y + 1)); } g.strokeStyle = `rgba(${look.grid},.16)`; g.lineWidth = 1; g.stroke(); }

    if (!L) this.shadows(seen, k, P);
    const blink = this.still || (t / 600 | 0) % 2;
    for (const i of seen) {               // standing things, back to front
      const x = i % N, y = i / N | 0;
      if (L) g.globalAlpha = .28;
      if (c.terr[i] === RIDGE) this.peak(i, x, y, k, o);
      if (c.road[i]) this.track(i, x, y, k, P, H, L);
      else if (c.terr[i] === CRAG) { let n = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (inside(x + a, y + b) && c.terr[i + b * N + a] === CRAG) n++; this.stamp(Art.crag(n > 7 ? 2 : n > 4 ? 1 : 0, (i * 2654435761 >>> 0) >> 7 & 255), x, y); }
      else if (!c.terr[i] && !c.road[i] && !c.zone[i] && !c.st[i] && !c.wire[i] && cam.z > .4) { const q = (i * 2654435761 >>> 0) % 1000; if (q < 125) { const kind = q < 45 ? 0 : q < 72 ? 1 : q < 78 ? 2 : q < 90 ? 3 : q < 122 ? 4 : 5; this.stamp(Art.decor(kind, q), x, y); if (kind === 2 && !L && look.spray) this.smoke(x + .5, y + .5, 7, clock + q, k, P, look.spray); } }
      this.out = c.lvl[i] ? !c.powered[i] : c.st[i] ? !c.structs[c.st[i] - 1].on : false;
      if (c.lvl[i]) {
        const z = c.zone[i], l = c.lvl[i], tech = c.tech(i), art = k => tech && Art.building(z, l, k, true, true) || Art.building(z, l, k, true);      // the old works stay up until the new picture is ready
        if (c.anc[i]) { const a = c.anc[i] - 1; this.slice(art(pick(a)), a % N, a / N | 0, x, y); if (z === IND && a === i - N - 1 && c.powered[i] && !L && !tech) { const q = Art.SMOKE[l][pick(a) % Art.variants(z, l)]; if (q) this.smoke(x - 1 + q[0], y - 1 + q[1], q[2] + 2, clock, k, P); } }
        else this.stamp(art(pick(i)), x, y);
      }
      const q = c.st[i];
      if (q) { const e = c.structs[q - 1], S = STRUCTS[e.type]; this.lift = e.foot || 0; this.slice(Art.struct(e.type, e.look), e.x, e.y, x, y); this.lift = 0;
        if (x === e.x + S.size - 1 && y === e.y + S.size - 1) { if (e.type === 'turbine') this.blades(e.x + .5, e.y + .5, clock + i, k, P); if (e.type === 'orbital' && !L) this.beam(e.x + 1.5, e.y + 1.5, clock, k, P); if (e.type === 'methane' && !L) this.smoke(e.x + .55, e.y + .6, 76, clock, k, P); if (e.type === 'fission' && !L) { this.smoke(e.x + .62, e.y + .62, 66, clock, k, P, '#dfe5ea'); this.smoke(e.x + 1.72, e.y + .56, 66, clock + 2, k, P, '#dfe5ea'); } if (e.type === 'heat' && e.on && !L) this.smoke(e.x + 1.62, e.y + .4, 48, clock, k, P, '#fff4e4'); this.fly(t, k, P, e); } }
      if (c.wire[i]) { const w = this.mask(c.wire, i, j => c.zone[j] || c.st[j]); this.stamp(Art.wire(w, c.road[i]), x, y); }
      g.globalAlpha = 1; this.out = false;
      const corner = !c.anc[i] && !q || (c.anc[i] && i === c.anc[i] + N) || (q && !c.structs[q - 1].on && i === at(c.structs[q - 1].x + STRUCTS[c.structs[q - 1].type].size - 1, c.structs[q - 1].y + STRUCTS[c.structs[q - 1].type].size - 1));
      if (blink && !L && corner && ((c.lvl[i] && !c.powered[i]) || (c.zone[i] && !c.lvl[i] && !c.powered[i] && (x + y) % 2 === 0) || (q && !c.structs[q - 1].on))) this.bolt(...P(x + .5, y + .5, c.lvl[i] ? 24 : 6 + (q && c.structs[q - 1].foot || 0)), k);
    }
    if (!L) for (const e of c.structs) if (e && e.type === 'elevator') this.tether(e, clock, k, P);
    if (this.layer === 'heat') this.pipes(seen, k, P, clock);
    if (this.pick >= 0) { const e = c.st[this.pick] && c.structs[c.st[this.pick] - 1], a = c.anc[this.pick]; const [x, y, n] = e ? [e.x, e.y, STRUCTS[e.type].size] : a ? [(a - 1) % N, (a - 1) / N | 0, 2] : [this.pick % N, this.pick / N | 0, 1]; this.tilePath(x, y, n); g.strokeStyle = '#fff6e0'; g.lineWidth = 2.5 * d; g.stroke(); }
    if (!L) { this.cars(t, k, P); }
    this.fly(t, k, P); if (!L) this.passing(t, k);
    if (!L) { this.clouds(t, k, false); if (wet) this.shower(t, wet, W, H); }
    this.spotlight(k, P, blink);
    if (this.busy && !L) this.routes(seen, k, P);
    this.drawGhost(k, P);
  }
  slice(s, x, y, tx, ty) {
    if (!s) return; const n = s.n, i = tx - x, j = ty - y;
    if (n === 1) return this.stamp(s, x, y);
    if (j === n - 1) this.stamp(s, x, y, i);                  // left half of a front tile
    if (i === n - 1) this.stamp(s, x, y, 2 * n - 1 - j);      // right half
  }
  /* one tile of mountain, by day fading into night */
  peak(i, x, y, k, o) {
    const g = this.g, n = this.layer ? 0 : this.dark, X = (x - y) * HW * k + o[0], Y = (x + y) * HH * k + o[1], put = night => { const s = Art.peak(this.city, i, k, night); if (!s) { this.tilePath(x, y); g.fillStyle = night ? '#241829' : Art.look.map[3]; g.fill(); return; } const q = k / s.S; g.drawImage(s.c, X + s.x * k, Y + s.y * k, s.c.width * q, s.c.height * q); };
    g.imageSmoothingQuality = 'low';      // the pictures are close to the right size already, and this is much faster
    if (n < .98) put(false); if (n > .02) { const was = g.globalAlpha; g.globalAlpha = was * Math.min(1, n * 1.02); put(true); g.globalAlpha = was; } g.imageSmoothingQuality = 'medium';
  }
  /* the underground view: every heat pipe, glowing where it is joined to a working plant */
  pipes(seen, k, P, t) {
    const g = this.g, c = this.city, run = (hot, w, col, dash) => { g.beginPath(); for (const i of seen) { if (!c.pipe[i] || (c.warm[i] >= 0) !== hot) continue; const x = i % N, y = i / N | 0, m = P(x + .5, y + .5); let any = 0;
      for (const [a, b] of Sim.SIDES) if (inside(x + a, y + b)) { const j = at(x + a, y + b), s = c.st[j]; if (c.pipe[j] || s && STRUCTS[c.structs[s - 1].type].heat) { any = 1; g.moveTo(...m); g.lineTo(...P(x + .5 + a * .5, y + .5 + b * .5)); } }
      if (!any) { g.moveTo(m[0] - .1, m[1]); g.lineTo(m[0] + .1, m[1]); } } g.strokeStyle = col; g.lineWidth = w * k; g.setLineDash(dash ? [3 * k, 11 * k] : []); g.lineDashOffset = -t * 22 * k; g.stroke(); g.setLineDash([]); };
    g.lineCap = g.lineJoin = 'round'; for (const hot of [false, true]) { run(hot, 11, '#2c1522'); run(hot, 7.5, hot ? '#ff7a1c' : '#7f8fa8'); run(hot, 2.6, hot ? '#ffd27a' : '#c3cedd'); } run(true, 3, '#fff6e0', true); g.lineCap = 'butt';
  }
  /* one tile of monorail, with whatever trains are on it between the floor and the near glass */
  track(i, x, y, k, P, H, L) {
    const c = this.city, m = this.mask(c.road, i, j => { const q = c.st[j]; return q && STRUCTS[c.structs[q - 1].type].group === 'port'; }), lake = c.terr[i] === LAKE;
    const line = Sim.mix(((x >> 3) - 2) * 31 + ((y >> 3) - 2) * 7) % Art.RAILS.length, stop = !lake && c.toPort.dist[i] >= 0 && pick(i) % 5 === 0 && Sim.SIDES.some(([a, b]) => inside(x + a, y + b) && c.lvl[at(x + a, y + b)]);
    if (c.road[i] > 1) {
      const up = this.mask(c.road, i, j => { const q = c.st[j]; return q && STRUCTS[c.structs[q - 1].type].group === 'port'; }, 1), part = (p, s) => this.stamp(Art.rail2(m, up, lake, line, p, s, true), x, y);
      if (L || !this.trains.at.has(i) || this.cam.z < .4) return part('', stop);
      part('back', false); this.trains.draw(this.g, i, P, this.dark, k, H, this.plain, 0); part('mid', stop); this.trains.draw(this.g, i, P, this.dark, k, H, this.plain, 1); return part('top', stop);
    }
    if (L || !this.trains.at.has(i) || this.cam.z < .4) return this.stamp(Art.rail(m, lake, line, '', stop, true), x, y);
    this.stamp(Art.rail(m, lake, line, 'back', false, true), x, y); this.trains.draw(this.g, i, P, this.dark, k, H, this.plain); this.stamp(Art.rail(m, lake, line, 'front', stop, true), x, y);
  }
  smoke(u, v, z, t, k, P, col) { const g = this.g; for (let i = 0; i < 4; i++) { const s = (t * .22 + i / 4) % 1, p = P(u, v, z + s * 34); g.globalAlpha = .34 * (1 - s); g.beginPath(); g.arc(p[0] + s * 16 * k, p[1], (3 + s * 9) * k, 0, 7); g.fillStyle = this.dark > .5 ? '#6b5a78' : col || '#4d2f38'; g.fill(); } g.globalAlpha = 1; }
  /* pebbles, frost and ripples too small for the ground picture, laid over it once the view is close */
  grit(k, o, a) {
    if (!this.pebbles) { const n = 512, C = Art.look.grit, c = document.createElement('canvas'), r = Art.rng(31); c.width = c.height = n; const g = c.getContext('2d'), wrap = (x, y, q, f) => { for (const X of [x, x < q * 3 ? x + n : x > n - q * 3 ? x - n : NaN]) for (const Y of [y, y < q * 3 ? y + n : y > n - q * 3 ? y - n : NaN]) if (X === X && Y === Y) f(X, Y); };
      for (let i = 0; i < 90; i++) { const x = r() * n, y = r() * n, q = 14 + r() * 40, d = r() < .5; wrap(x, y, q, (X, Y) => { const f = g.createRadialGradient(X, Y, 0, X, Y, q); f.addColorStop(0, `rgba(${d ? C[0] : C[1]},.13)`); f.addColorStop(1, `rgba(${d ? C[0] : C[1]},0)`); g.fillStyle = f; g.fillRect(X - q, Y - q, q * 2, q * 2); }); }
      for (let i = 0; i < 4200; i++) { g.fillStyle = r() < .5 ? `rgba(${C[2]},${.12 + r() * .25})` : `rgba(${C[3]},${.12 + r() * .3})`; g.fillRect(r() * n, r() * n, .7 + r() * 1.3, .7 + r() * 1.3); }
      for (let i = 0; i < 330; i++) { const x = r() * n, y = r() * n, q = 1 + r() * r() * 4.4; wrap(x, y, q, (X, Y) => { g.beginPath(); g.ellipse(X + q * .6, Y - q * .6, q * 1.15, q * .8, -.78, 0, 7); g.fillStyle = `rgba(${C[4]},.34)`; g.fill(); g.beginPath(); g.ellipse(X, Y, q, q * .85, .4, 0, 7); g.fillStyle = `rgb(${C[5]})`; g.fill(); g.beginPath(); g.ellipse(X - q * .25, Y + q * .25, q * .6, q * .5, .4, 0, 7); g.fillStyle = `rgb(${C[6]})`; g.fill(); }); }
      this.pebbles = c; }
    const g = this.g, c = this.city, s = 4 / 512 * k, W = this.cv.width, H = this.cv.height, f = g.createPattern(this.pebbles, 'repeat'); f.setTransform(new DOMMatrix([HW * s, HH * s, -HW * s, HH * s, o[0], o[1]])); g.beginPath();
    for (let q = 0; q <= 2 * N - 2; q++) { const Y = q * HH * k + o[1]; if (Y > H || Y < -HH * 2 * k) continue; for (let x = Math.max(0, q - N + 1); x <= Math.min(N - 1, q); x++) { const X = (2 * x - q) * HW * k + o[0], i = at(x, q - x); if (X < -HW * k || X > W + HW * k || c.st[i] || c.lvl[i]) continue; let wet = 0; for (const [a, b] of [[0, 0], ...Sim.SIDES]) if (inside(x + a, q - x + b) && c.terr[at(x + a, q - x + b)] === LAKE) wet = 1; if (wet) continue; g.moveTo(X, Y); g.lineTo(X + HW * k, Y + HH * k); g.lineTo(X, Y + 2 * HH * k); g.lineTo(X - HW * k, Y + HH * k); g.closePath(); } }
    g.globalAlpha = a; g.fillStyle = f; g.fill(); g.globalAlpha = 1;
  }
  /* long soft shadows falling away from the light on the left */
  shadows(seen, k, P) {
    if (this.dark > .9) return; const g = this.g, c = this.city; g.beginPath();
    const cast = (x, y, n, h, m) => { const s = h / 100, a = x + m, b = y + m, e = x + n - m, f = y + n - m; [[a, f], [a, b], [a + s, b - s], [e + s, b - s], [e + s, f - s], [e, f]].forEach((p, i) => i ? g.lineTo(...P(...p)) : g.moveTo(...P(...p))); g.closePath(); };
    for (const i of seen) { const x = i % N, y = i / N | 0;
      if (c.terr[i] === RIDGE) {      // a mountain throws its shadow behind it, not over itself
        const e = (a, b) => !inside(a, b) || c.terr[at(a, b)] !== RIDGE, h = (a, b) => c.high[Math.min(N, Math.max(0, b)) * (N + 1) + Math.min(N, Math.max(0, a))], side = (a, b, u, v, s) => { [[a, b], [a + s, b - s], [u + s, v - s], [u, v]].forEach((p, q) => q ? g.lineTo(...P(...p)) : g.moveTo(...P(...p))); g.closePath(); };
        if (e(x, y - 1)) side(x + 1, y, x, y, h(x, y + 3) / 80); }
      else if (c.lvl[i]) { if (c.anc[i]) { if (c.anc[i] === i + 1) cast(x, y, 2, c.zone[i] === IND ? 60 : c.lvl[i] === 4 ? 85 : 165, .3); } else cast(x, y, 1, [0, 14, 26, 50][c.lvl[i]], .12); }
      else if (c.st[i]) { const e = c.structs[c.st[i] - 1], n = STRUCTS[e.type].size; if (at(e.x, e.y) === i) cast(x, y, n, { fusion: 90, orbital: 55, methane: 45, fission: 55, solar: 12, turbine: 26 }[e.type] || Art.TALL[e.type + (e.look || '')] || 16, n > 1 ? .15 : .3); }
      else if (c.terr[i] === CRAG && !Art.look.hill) cast(x, y, 1, Art.look.id ? 12 : 26, .1); }      // the Moon's hills carry their own shadow
    g.fillStyle = `rgba(${Art.look.shadow[0]},${Art.look.shadow[1] * (1 - this.dark)})`; g.fill();
  }
  glint(i, x, y, t, k, P) {
    const shine = Art.look.glint; if (!shine) return; const q = (i * 2654435761 >>> 0) % 97; if (q > 34) return; const a = Math.sin(t * .7 + q); if (a < .1) return;
    const g = this.g, p = P(x + q % 7 / 8, y + q % 5 / 6), w = (5 + q % 9) * k; g.globalAlpha = a * (.5 - this.dark * .22); g.fillStyle = shine[this.dark > .5 ? 0 : 1]; g.fillRect(p[0] - w / 2, p[1], w, Math.max(1, .8 * k)); g.globalAlpha = 1;
  }
  clouds(t, k, shade) {
    if (this.still || !Art.look.air) return;
    const puff = this.puff || (this.puff = [0, 1].map(d => { const c = document.createElement('canvas'); c.width = 512; c.height = 200; const g = c.getContext('2d'), r = Art.rng(8); for (let i = 0; i < 46; i++) { const x = 70 + r() * 372, y = 60 + r() * 80, s = (22 + r() * 46) * (1 - Math.abs(x - 256) / 420), f = g.createRadialGradient(x, y, 0, x, y, s); f.addColorStop(0, d ? 'rgba(60,20,40,.2)' : 'rgba(255,226,180,.2)'); f.addColorStop(1, d ? 'rgba(60,20,40,0)' : 'rgba(255,226,180,0)'); g.fillStyle = f; g.fillRect(x - s, y - s, s * 2, s * 2); } return c; }));
    const g = this.g, o = this.origin, span = N * HW * 2 + 1600; g.globalAlpha = shade ? .5 * (1 - this.dark) : (.55 + this.rain * .3) * (1 - this.dark * .75);
    for (let i = 0; i < NN / 1024; i++) { const s = 1.5 + i % 3 * .6, X = ((t * .011 * (1 + i * .13) + i * 1370) % span) - span / 2, Y = (i * 811 % 1900) * N / 64 + 60; g.drawImage(puff[shade ? 1 : 0], (X - 256 * s + (shade ? 130 : 0)) * k + o[0], (Y - 100 * s - (shade ? 0 : 230)) * k + o[1], 512 * s * k, 200 * s * k); }
    g.globalAlpha = 1;
  }
  /* methane falls slowly here, in fat drops */
  shower(t, a, W, H) {
    const g = this.g, d = this.d; g.beginPath(); for (let i = 0; i < 190; i++) { const q = i * 7919 % 1000 / 1000, v = .05 + q * .05, y = (t * v * d + i * 613 * d) % (H + 40) - 20, x = ((i * 397.3 * d + t * .012 * d) % (W + 40)) - 20, l = (7 + q * 8) * d; g.moveTo(x, y); g.lineTo(x + l * .16, y + l); }
    g.strokeStyle = this.dark > .5 ? `rgba(180,170,210,${.4 * a})` : `rgba(255,236,206,${.62 * a})`; g.lineWidth = 1.5 * d; g.lineCap = 'round'; g.stroke(); g.lineCap = 'butt';
  }
  /* small craft crossing between the taller districts */
  cars(t, k, P) {
    const c = this.city, g = this.g; if (this.still || this.cam.z < .45) return;
    if (!this.lanes || t > this.lanes.until || this.lanes.c !== c) { const hubs = []; for (let i = 0; i < NN; i++) if (c.lvl[i] > 1) hubs.push(i); const n = hubs.length < 20 ? 0 : Math.min(46, 3 + hubs.length / 14 | 0); this.lanes = { c, until: t + 30000, t0: t, k: Array.from({ length: n }, () => [hubs[Math.random() * hubs.length | 0], hubs[Math.random() * hubs.length | 0], 50 + Math.random() * 90, Math.random()]) }; }
    const life = (t - this.lanes.t0) / 30000, fade = Math.min(1, life * 12, (1 - life) * 12);
    for (const [a, b, z, q] of this.lanes.k) { const ax = a % N, ay = a / N | 0, bx = b % N, by = b / N | 0, len = Math.hypot(ax - bx, ay - by) || 1, s = (life * 60 / len + q) % 1, at2 = v => P(ax + (bx - ax) * v + .5, ay + (by - ay) * v + .5, z), p = at2(s), e = at2(Math.max(0, s - .9 / len)); g.globalAlpha = fade * Math.min(1, s * 8, (1 - s) * 8); g.beginPath(); g.moveTo(...e); g.lineTo(...p); g.strokeStyle = this.dark > .5 ? '#7df0e0' : 'rgba(255,250,236,.55)'; g.lineWidth = Math.max(1, 1.3 * k); g.stroke(); this.car(p, e, k, q); }
    g.globalAlpha = 1;
  }
  /* a small flying car: body, cabin, thrusters and lights */
  car(p, e, k, q) {
    const g = this.g, night = this.dark > .5; if (k < 1.2) { const r = Math.max(1, 1.7 * k); g.fillStyle = night ? '#fffbe8' : '#3a2436'; g.fillRect(p[0] - r, p[1] - r * .6, r * 2, r * 1.2); return; }
    const s = p[0] >= e[0] ? 1 : -1, col = ['#e0242b', '#ffd21c', '#1c5fe0', '#f3f5f7', '#fb7d16', '#0fa9a0'][q * 6 | 0]; g.save(); g.translate(...p); g.rotate(Math.atan2(p[1] - e[1], Math.abs(p[0] - e[0]) || 1) * s * .8); g.scale(s * k, k); const f = (d, c) => { g.fillStyle = c; g.fill(new Path2D(d)); };
    f('M-4 .4 C-3.8 -1.2 -2 -1.3 -1 -1.4 L2 -1.2 C3.6 -.8 4.2 -.1 4.2 .6 L3.6 1.3 L-3.6 1.3Z', night ? Art.tone(col, -.4) : col); f('M-1.8 -1.3 C-1 -2.7 1.2 -2.7 2.2 -1.1Z', night ? '#ffe9b4' : '#a9e8f7'); f('M-1 -1.4 L-.4 -2.3 L.1 -2.3 L-.3 -1.4Z', '#ffffffb0'); f('M.4 -2.5 h.3 v1.3 h-.3Z M-3.6 .7 h7.2 v.6 h-7.2Z', '#22252c'); f('M-3 -.1 h5.6 v.3 h-5.6Z', '#ffffffa0'); f('M-2.8 1.2 h1.6 v.7 h-1.6Z M1.2 1.2 h1.6 v.7 h-1.6Z', '#7df0e0'); f('M3.7 -.1 h.6 v.6 h-.6Z', '#fffbe0'); f('M-4.2 -.2 h.5 v.7 h-.5Z', '#ff3b30'); g.restore();
  }
  blades(u, v, t, k, P) { const g = this.g, p = P(u, v, 53); g.strokeStyle = this.dark > .5 ? '#77708f' : '#fff6e6'; g.lineWidth = 2.4 * k; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { const a = t * .9 + i * 2.094; g.beginPath(); g.moveTo(...p); g.lineTo(p[0] + Math.cos(a) * 21 * k, p[1] + Math.sin(a) * 21 * k); g.stroke(); } g.lineCap = 'butt'; }
  /* power coming down from orbit to a receiver dish: a soft column that fades into the haze, with pulses running down it */
  beam(u, v, t, k, P) {
    const g = this.g, [x, y] = P(u, v, 72), tall = 420 * k, w = 9 * k, a = (.34 + this.dark * .3) * (.88 + Math.sin(t * 2.2) * .12), col = o => `rgba(150,255,238,${o.toFixed(3)})`;
    const column = (w, a) => { const f = g.createLinearGradient(0, y - tall, 0, y); f.addColorStop(0, col(0)); f.addColorStop(.55, col(a * .6)); f.addColorStop(1, col(a)); g.fillStyle = f; g.fillRect(x - w / 2, y - tall, w, tall); };
    for (let i = 1; i < 10; i++) column(w * .3 * i, a * .26);      // many thin layers, so the edge is soft
    if (!this.still) for (let i = 0; i < 3; i++) { const s = (t * .45 + i / 3) % 1; g.fillStyle = col(a * s * 1.5); g.beginPath(); g.ellipse(x, y - tall * (1 - s), w * .75, w * .3, 0, 0, 7); g.fill(); }
    const f = g.createRadialGradient(x, y, 0, x, y, 20 * k); f.addColorStop(0, col(a * 1.4)); f.addColorStop(1, col(0)); g.fillStyle = f; g.fillRect(x - 20 * k, y - 20 * k, 40 * k, 40 * k);
  }
  /* the cable of the space elevator, fading into the sky, with cars climbing and coming down while it has power */
  tether(e, t, k, P) {
    const g = this.g, [x, y] = P(e.x + 1.5, e.y + 1.5, 172), tall = 1500 * k; if (x < -40 * k || x > this.cv.width + 40 * k || y < 0) return;
    const night = this.dark > .5, fade = (c, a) => { const f = g.createLinearGradient(0, y - tall, 0, y); f.addColorStop(0, `rgba(${c},0)`); f.addColorStop(.5, `rgba(${c},${a * .7})`); f.addColorStop(1, `rgba(${c},${a})`); return f; };
    for (const d of [-3.2, 3.2]) { g.fillStyle = fade('42,45,53', .85); g.fillRect(x + (d - .9) * k, y - tall, 1.8 * k, tall); g.fillStyle = fade(night ? '125,240,224' : '244,246,248', .95); g.fillRect(x + (d - .7) * k, y - tall, Math.max(.6, .8 * k), tall); }
    if (!e.on || this.still) return;
    for (let i = 0; i < 8; i++) { const s = (t * .03 + i / 8) % 1, up = i % 2, h = (up ? s : 1 - s) * tall * .8, X = x + (up ? 3.2 : -3.2) * k, Y = y - h, a = Math.min(1, s * 14, (1 - s) * 5) * (1 - h / tall * .6); g.globalAlpha = a;
      g.fillStyle = '#2a2d35'; g.beginPath(); g.roundRect(X - 4 * k, Y - 8 * k, 8 * k, 14 * k, 3 * k); g.fill(); g.fillStyle = night ? '#ffe9b4' : up ? '#fb7d16' : '#f4f6f8'; g.beginPath(); g.roundRect(X - 3.2 * k, Y - 7.2 * k, 6.4 * k, 12.4 * k, 2.6 * k); g.fill(); g.fillStyle = night ? '#7df0e0' : '#2f9bd8'; g.fillRect(X - 3.2 * k, Y - 3.4 * k, 6.4 * k, 3 * k); }
    g.globalAlpha = 1;
  }
  bolt(x, y, k) { const g = this.g, s = Math.max(.7, Math.min(1.6, k)) * 1.1; g.beginPath(); [[2, -10], [-5, 1], [-1, 1], [-2, 9], [5, -3], [1, -3]].forEach((p, i) => i ? g.lineTo(x + p[0] * s, y + p[1] * s) : g.moveTo(x + p[0] * s, y + p[1] * s)); g.closePath(); g.lineWidth = 3 * s; g.strokeStyle = '#3a1420'; g.stroke(); g.fillStyle = '#ffe14d'; g.fill(); }

  /* ships: how often they land follows how many people and goods are moving */
  launch(now) {
    const c = this.city; if (this.still) return;
    c.structs.forEach((e, q) => { if (!e || !Art.PADS[e.type]) return; Art.PADS[e.type].forEach((pad, n) => {
      if (this.ships.some(s => s.q === q && s.n === n)) return;
      const busy = e.type === 'cargo' ? .3 + Math.min(.6, c.jobsI / 900) : .25 + Math.min(.65, (c.last.arrivals + c.last.departures) / 160);
      if (Math.random() < busy) this.ships.push({ q, n, e, id: this.nextShip(e.type), u: e.x + pad[0], v: e.y + pad[1], t0: now + Math.random() * 2500, side: Math.random() < .5 ? -1 : 1 }); }); });
  }
  /* parked ships are drawn with their port, so taller buildings in front hide them; the rest fly over everything */
  nextShip(kind) {       // mostly the port's own kind, dealt like cards so every type turns up
    const key = Math.random() < .3 ? 'any' : kind, bags = this.bags || (this.bags = {}); let b = bags[key];
    if (!b || !b.length) { b = bags[key] = Art.FLEET.filter(f => key === 'any' || f.kind === key).map(f => f.id); b.sort(() => Math.random() - .5); }
    return b.pop();
  }
  /* ships that are only passing through: single craft, wings of three, slow giants, and sightseers circling the city */
  passing(t, k) {
    if (this.still) return; const g = this.g, cam = this.cam, o = this.origin, list = this.free || (this.free = []), W = this.w / cam.z / 2, H = this.h / cam.z / 2;
    if (t > (this.freeAt || 0)) {
      this.freeAt = t + 2500 + Math.random() * 6000;
      if (list.length < 8) { const q = Math.random(), dir = Math.random() < .5 ? -1 : 1, mode = q < .56 ? 'pass' : q < .74 ? 'wing' : q < .86 ? 'giant' : 'loop';
        list.push({ id: this.nextShip('any'), mode, dir, t0: t, v: mode === 'giant' ? 42 : 80 + Math.random() * 110, x0: cam.x - dir * (W + 170), y0: cam.y + (Math.random() - .55) * H * 1.7, alt: mode === 'giant' ? 260 : 90 + Math.random() * 150, amp: 8 + Math.random() * 46, w: .25 + Math.random() * .4, size: mode === 'giant' ? 1.75 : mode === 'wing' ? .5 : .6 + Math.random() * .3, cx: cam.x, cy: cam.y - H * .2, rx: Math.min(W, 420) * (.6 + Math.random() * .4), life: 45 + Math.random() * 30 }); } }
    this.free = list.filter(s => { const a = (t - s.t0) / 1000; return s.mode === 'loop' ? a < s.life : a < 150 && (a < 4 || Math.abs(s.x0 + s.dir * s.v * a - cam.x) < W + 420); });
    const one = (s, x, y, face, tilt, a) => {
      const f = Art.FLEET[s.id], spr = Art.ship(s.id), m = s.size * f.size * k, X = x * k + o[0], Y = y * k + o[1]; g.globalAlpha = .2 * a * (1 - this.dark * .7); g.beginPath(); g.ellipse(X + s.alt * .35 * k, Y + s.alt * k, 40 * m, 13 * m, 0, 0, 7); g.fillStyle = '#1d0a14'; g.fill();
      g.globalAlpha = a; g.save(); g.translate(X, Y); g.rotate(tilt); g.scale(face * m, m); g.drawImage(spr.at(m, this.dark > .5 ? 'night' : 'c'), -96, -60, spr.w, spr.t); g.restore(); if ((t / 90 | 0) % 11 === s.id % 11) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(X, Y - 8 * m, Math.max(1.2, 1.7 * m), 0, 7); g.fill(); } g.globalAlpha = 1;
    };
    for (const s of this.free) { const a = (t - s.t0) / 1000;
      if (s.mode === 'loop') { const q = a * s.v / s.rx * .8 + s.amp, yaw = -Math.sin(q), face = Math.sign(yaw || 1) * Math.max(.22, Math.min(1, Math.abs(yaw) * 2.4)); one(s, s.cx + Math.cos(q) * s.rx, s.cy + Math.sin(q) * s.rx * .42, face, 0, Math.min(1, a / 2, (s.life - a) / 2)); continue; }
      const x = s.x0 + s.dir * s.v * a, wave = z => Math.sin(z * s.w) * (s.mode === 'giant' ? 4 : s.amp), y = s.y0 + wave(a), tilt = Math.cos(a * s.w) * s.w * (s.mode === 'giant' ? 4 : s.amp) / s.v * s.dir * .8;
      one(s, x, y, s.dir, tilt, 1); if (s.mode === 'wing') for (const e of [-1, 1]) one(s, x - s.dir * 62, y + e * 30, s.dir, tilt, 1); }
  }
  fly(t, k, P, port) {
    const g = this.g, c = this.city;
    this.ships = this.ships.filter(s => t - s.t0 < 13000 && c.structs[s.q] === s.e);
    for (const s of this.ships) {
      const a = (t - s.t0) / 1000; if (a < 0) continue;
      let h, dx; const ease = q => q * q * q;
      if (a < 4) { h = ease(1 - a / 4); dx = -h; } else if (a < 9) { h = 0; dx = 0; } else { h = ease((a - 9) / 4); dx = h; }
      if (port ? s.e !== port || h > .004 : h <= .004) continue;
      const spr = Art.ship(s.id), p = P(s.u, s.v, 6 + h * 620), x = p[0] + dx * 420 * k * s.side, m = .84 * Art.FLEET[s.id].size * k, f = P(s.u, s.v);
      if (h < .5) { g.globalAlpha = .4 * (1 - h * 2); g.beginPath(); g.ellipse(f[0], f[1], 28 * k, 11 * k, 0, 0, 7); g.fillStyle = '#1d0a14'; g.fill(); g.globalAlpha = 1; }
      if (h > 0) { g.fillStyle = 'rgba(150,240,230,.75)'; for (const e of [-14, 10]) { g.beginPath(); g.moveTo(x + (e - 4) * k, p[1]); g.lineTo(x + (e + 4) * k, p[1]); g.lineTo(x + e * k, p[1] + (12 + Math.sin(t / 40 + e) * 4) * k); g.fill(); } }
      g.save(); g.translate(x, p[1]); g.scale(s.side * m, m); g.drawImage(spr.at(m, this.dark > .5 ? 'night' : 'c'), -96, -60, spr.w, spr.t); g.restore();
    }
  }
  /* the area a new pipe would heat, tinted and outlined while it is being laid */
  warmth(tiles, k, P) {
    const g = this.g, R = Sim.HEAT_REACH, on = new Set();
    for (const i of tiles) { const x = i % N, y = i / N | 0; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (inside(x + a, y + b)) on.add(at(x + a, y + b)); }
    g.fillStyle = '#ff9a3c'; g.globalAlpha = .26; for (const i of on) { this.tilePath(i % N, i / N | 0); g.fill(); }
    const has = (x, y) => inside(x, y) && on.has(at(x, y)), edge = (...q) => { g.moveTo(...P(q[0], q[1])); g.lineTo(...P(q[2], q[3])); };
    g.globalAlpha = 1; g.beginPath(); for (const i of on) { const x = i % N, y = i / N | 0;
      if (!has(x, y - 1)) edge(x, y, x + 1, y); if (!has(x, y + 1)) edge(x, y + 1, x + 1, y + 1); if (!has(x - 1, y)) edge(x, y, x, y + 1); if (!has(x + 1, y)) edge(x + 1, y, x + 1, y + 1); }
    g.strokeStyle = '#ffd27a'; g.lineWidth = 2 * this.d; g.stroke();
  }
  /* While upgrading monorail: how crowded every line is, drawn over the dimmed city like a route map so towers never hide it. A double-decker shows as two lines. */
  routes(seen, k, P) {
    const g = this.g, c = this.city; g.fillStyle = 'rgba(12,7,26,.42)'; g.fillRect(0, 0, this.cv.width, this.cv.height); g.lineCap = 'round'; const w = Math.max(this.cam.z, .45) * this.d;
    for (const over of [0, 1]) for (const edge of [1, 0]) for (const i of seen) { if (c.road[i] <= over) continue; const x = i % N, y = i / N | 0, z = 12 + over * Art.UP, m = P(x + .5, y + .5, z), sides = this.mask(c.road, i, null, over);
      g.beginPath(); g.moveTo(m[0] - .1, m[1]); g.lineTo(...m); Sim.SIDES.forEach(([a, b], s) => { if (sides >> s & 1) { g.moveTo(...m); g.lineTo(...P(x + .5 + a * .5, y + .5 + b * .5, z)); } }); g.strokeStyle = edge ? '#2c1522' : ramp('traffic', LAYERS.traffic[1](c, i)); g.lineWidth = (edge ? 9 : 5.5) * w; g.stroke(); }
    g.lineCap = 'butt';
  }
  /* what to point out: the kind being placed, or the security posts on the crime map */
  get lit() { return this.focus || (this.layer === 'crime' ? 'security' : ''); }
  /* Dims the city and draws one kind of building over it in full daylight, so none is lost at night or behind a tower. A map layer stays undimmed, since its buildings are faint already. */
  spotlight(k, P, blink) {
    const g = this.g, c = this.city, d = this.d, W = this.cv.width, H = this.cv.height; if (!this.lit) return;
    if (!this.layer) { g.fillStyle = 'rgba(12,7,26,.62)'; g.fillRect(0, 0, W, H); }
    const all = c.structs.filter(e => e && kin(e.type) === this.lit).sort((a, b) => a.x + a.y - b.x - b.y || a.x - b.x), dark = this.dark, far = this.cam.z < .8;
    for (const e of all) { const S = STRUCTS[e.type]; if (!S.reach || !e.on) continue; const p = P(e.x + S.size / 2, e.y + S.size / 2); g.beginPath(); g.ellipse(p[0], p[1], S.reach * 45.25 * k, S.reach * 22.6 * k, 0, 0, 7); if (!this.layer) { g.fillStyle = 'rgba(255,225,77,.07)'; g.fill(); } g.strokeStyle = 'rgba(44,21,34,.55)'; g.lineWidth = 3.5 * d; g.stroke(); g.strokeStyle = 'rgba(255,225,77,.8)'; g.lineWidth = 1.5 * d; g.stroke(); }
    this.dark = 0;
    for (const e of all) {
      const n = STRUCTS[e.type].size, s = Art.struct(e.type, e.look), p = P(e.x + n / 2, e.y + n / 2), r = n * HW * k + 40 * d; if (p[0] < -r || p[0] > W + r || p[1] < -r || p[1] > H + r + s.h * k) continue;
      const col = e.on ? '#ffe14d' : '#ff5a4d'; this.tilePath(e.x - .12, e.y - .12, n + .24); g.fillStyle = col; g.globalAlpha = .5; g.fill(); g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = 2.5 * d; g.stroke();
      this.stamp(s, e.x, e.y);
      if (far) this.pin(p[0], p[1] - n * 14 * k, (n > 1 ? 1 : .7) * d, col); else if (blink && !e.on) this.bolt(p[0], p[1] - 6 * k, k);
    }
    this.dark = dark;
  }
  /* a map pin that keeps its size however far the view pulls back */
  pin(x, y, s, col) { const g = this.g; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 5.2 * s, y - 9 * s); g.arc(x, y - 12.5 * s, 6.3 * s, 2.55, .59); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 2.5 * s; g.strokeStyle = '#2c1522'; g.stroke(); g.fillStyle = col; g.fill(); g.beginPath(); g.arc(x, y - 12.5 * s, 2.3 * s, 0, 7); g.fillStyle = '#2c1522'; g.fill(); }
  drawGhost(k, P) {
    const G = this.ghost, g = this.g; if (!G) return;
    const S = STRUCTS[G.tool], col = G.ok ? '#7df0e0' : '#ff5a4d';
    if (G.tool === 'pipe' && G.ok) this.warmth(G.tiles, k, P);
    g.fillStyle = col; g.globalAlpha = .42; for (const i of G.tiles) { this.tilePath(i % N, i / N | 0); g.fill(); } g.globalAlpha = 1;
    if (G.tool === 'pipe') { g.globalAlpha = .9; for (const i of G.tiles) { const p = P(i % N + .5, (i / N | 0) + .5); g.beginPath(); g.arc(...p, 5 * k, 0, 7); g.fillStyle = '#ffd9a0'; g.fill(); } g.globalAlpha = 1; }
    if (S) { if (S.reach) { const p = P(G.x + S.size / 2, G.y + S.size / 2); g.beginPath(); g.ellipse(p[0], p[1], S.reach * 45.25 * k, S.reach * 22.6 * k, 0, 0, 7); g.strokeStyle = '#fff6e0'; g.setLineDash([8, 6]); g.lineWidth = 2; g.stroke(); g.setLineDash([]); }
      g.globalAlpha = G.ok ? .82 : .4; if (S.cliff && this.city.high) this.lift = this.city.high[Math.min(N, G.y + S.size) * (N + 1) + Math.min(N, G.x + S.size)]; this.stamp(Art.struct(G.tool, G.look), G.x, G.y); this.lift = 0; g.globalAlpha = 1; }
    else if (!G.tiles.length && inside(G.x, G.y)) { this.tilePath(G.x, G.y); g.strokeStyle = col; g.lineWidth = 2 * this.d; g.stroke(); }
  }

  minimap(cv) {
    const c = this.city, g = cv.getContext('2d'), im = g.createImageData(N, N), d = im.data, id = this.layer || (this.busy ? 'traffic' : ''), L = LAYERS[id], lit = this.lit;
    const px = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const C = this.mc || (this.mc = { land: px(Art.look.map[0]), lake: px(Art.look.map[1]), crag: px(Art.look.map[2]), ridge: px(Art.look.map[3]), road: px('#f3f5f7'), z: Art.ZONE.map(h => h ? px(h) : 0), st: px('#ff5fb0'), lit: px('#ffe14d'), mark: px('#1c5fe0'), wire: px('#2b8d84') });
    for (let i = 0; i < NN; i++) {
      let p = c.road[i] ? C.road : c.st[i] ? C.st : c.zone[i] ? C.z[c.zone[i]] : c.wire[i] ? C.wire : c.terr[i] === LAKE ? C.lake : c.terr[i] === CRAG ? C.crag : c.terr[i] === RIDGE ? C.ridge : C.land, m = c.zone[i] && !c.lvl[i] ? .7 : 1;
      if (L) { const v = L[1](c, i); if (v >= 0) { p = ramp(id, v).match(/\d+/g).map(Number); m = 1; } }
      if (lit) { const e = c.st[i] && c.structs[c.st[i] - 1]; if (e && kin(e.type) === lit) { p = L ? C.mark : C.lit; m = 1; } else if (!L) m *= .4; }
      d.set([p[0] * m, p[1] * m, p[2] * m, 255], i * 4);
    }
    const q = this.mt || (this.mt = document.createElement('canvas')); q.width = q.height = N; q.getContext('2d').putImageData(im, 0, 0);
    const W = cv.width, s = W / (2 * N); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, cv.height); g.imageSmoothingEnabled = false;
    g.setTransform(s, s / 2, -s, s / 2, W / 2, 0); g.drawImage(q, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    const r = W / (2 * N * HW), x = W / 2 + this.cam.x * r, y = this.cam.y * r, w = this.w / this.cam.z * r, h = this.h / this.cam.z * r; g.strokeStyle = '#fff6e0'; g.lineWidth = 2; g.strokeRect(x - w / 2, y - h / 2, w, h);
  }
}
View.LAYERS = LAYERS; View.kin = kin;
window.View = View;
})();
