/* The map view of the city engine: draws the city at an angle and turns screen positions into tiles. A game adds what moves in
   it and its weather by extending View; the methods it can fill in are at the end of the class. */
(function () {
'use strict';
const { N, NN, STRUCTS, HAB, IND, LAKE, CRAG, RIDGE, at, inside } = Sim, { HW, HH } = Art, FAR = 19 / N;      // the furthest the view can pull back
const DAY = 480;          // seconds for a full day and night
/* the colours of the pipes and their map layer, warm unless a game sends something else through them: the layer from without to with, a pipe
   that is not joined and one that is, each with its highlight, what flows in it, and the area a new one serves with its outline */
const PIPES = { layer: ['#3f78d8', '#8a6aa8', '#ff8f2e'], off: ['#7f8fa8', '#c3cedd'], on: ['#ff7a1c', '#ffd27a'], flow: '#fff6e0', area: ['#ff9a3c', '#ffd27a'], ghost: '#ffd9a0', ...Art.PIPES };
const ALL = {      // value from 0 to 1, colours from low to high
  value: [(c, i) => c.value[i] / 80, ['#5b2742', '#c4683c', '#ffe9a8']],
  dirt: [(c, i) => c.dirt[i] / 60, ['#f3d7a4', '#a5613a', '#2a0f1c']],
  crime: [(c, i) => c.crime[i] / 60, ['#f3d7a4', '#e2574a', '#5b0f2a']],
  traffic: [(c, i) => c.road[i] ? .15 + c.jam[i] / 70 : -1, ['#58c79b', '#f2c63c', '#d92f2f']],
  power: [(c, i) => c.zone[i] || c.st[i] || c.wire[i] ? (c.powered[i] ? 0 : 1) : -1, ['#7df0e0', '#7df0e0', '#d92f2f']],
  heat: [(c, i) => c.zone[i] || c.st[i] && STRUCTS[c.structs[c.st[i] - 1].type].heat ? (c.heated[i] || c.st[i] ? 1 : 0) : -1, PIPES.layer],
  tech: [(c, i) => c.zone[i] === IND && c.lvl[i] ? (c.tech(i) ? 1 : 0) : -1, ['#a5613a', '#c9b06a', '#7df0e0']],
  access: [(c, i) => c.road[i] ? (c.toPort.dist[i] < 0 ? 1 : 0) : c.zone[i] ? (c.access[i] < 0 ? 1 : .35) : c.st[i] && ['fun', 'learn', 'care', 'cliff'].includes(STRUCTS[c.structs[c.st[i] - 1].type].group) || c.st[i] && STRUCTS[c.structs[c.st[i] - 1].type].homes ? (c.structs[c.st[i] - 1].road < 0 ? 1 : .35) : Sim.JOINED && c.st[i] ? (c.apart(c.structs[c.st[i] - 1]) ? 1 : .35) : -1, ['#58c79b', '#d9e08a', '#d92f2f']],
};
/* the layers this game has, in its own order and words: name, value, colours, and the kind of building to point out on it. Art.LAYERS holds a game's own */
const LAYERS = Object.fromEntries(Object.entries(Words.layers).map(([id, name]) => [id, [name, ...(ALL[id] || Art.LAYERS[id])]]));
/* Buildings that do the same job, for showing where the city already has them: every park, every school, or just this one type. '' for anything else. */
const kin = t => { const S = STRUCTS[t]; return !S ? '' : ['park', 'fun', 'learn', 'care'].includes(S.group) ? S.group : S.covers || ''; };
const pick = Sim.pick;      // which design stands on a plot
const mixer = {}; let dot;      // one pixel, to see whether a building's picture covers a spot
function ramp(id, v) {
  const m = mixer[id] || (mixer[id] = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 1; const g = c.getContext('2d'), f = g.createLinearGradient(0, 0, 64, 0); LAYERS[id][2].forEach((k, i) => f.addColorStop(i / 2, k)); g.fillStyle = f; g.fillRect(0, 0, 64, 1); const d = g.getImageData(0, 0, 64, 1).data; return Array.from({ length: 64 }, (_, i) => `rgb(${d[i * 4]},${d[i * 4 + 1]},${d[i * 4 + 2]})`); })());
  return m[Math.min(63, Math.max(0, v * 63 | 0))];
}

class View {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.cam = { x: 0, y: N * HH, z: 1 };
    this.layer = ''; this.focus = ''; this.busy = false; this.ghost = null; this.pick = -1; this.light = 'cycle'; this.dark = 0; this.rain = 0; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    new ResizeObserver(() => this.fit()).observe(canvas); this.fit();
  }
  fit() {
    const r = this.cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height); this.d = d; this.cv.width = Math.round(this.w * d); this.cv.height = Math.round(this.h * d);
    this.sky = Art.look.sky(Math.round(this.w), Math.round(this.h)); this.clampCam();
  }
  show(city) {
    const look = Art.LOOKS[city.world]; if (look !== Art.look) { Art.look = look; this.pebbles = this.mc = null; this.fit(); }
    this.city = city; this.ground = look.ground(city); this.pick = -1;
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
    const up = this.over && Art.DECK && this.toTile(px, py + Art.DECK * this.cam.z); if (up && inside(...up) && (this.drag ? this.drag === 'up' : this.city.deck[at(...up)])) return up;      // a drag that began on a deck stays at that height
    if (up && this.drag) return this.toTile(px, py);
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
      const up = c.deck[i] ? Art.DECK : 0;
      if (e) { s = Art.struct(e.type, e.look); u = e.x; v = e.y; } else if (c.lvl[i]) { const big = a >= 0; if (big) { u = a % N; v = a / N | 0; } s = Art.building(c.zone[i], c.lvl[i], pick(big ? a : i), false, c.tech(i)); } else if (up) { const [a, b] = this.toTile(px, py + up * m.z); if (a === x && b === y) return [x, y]; continue; } else continue;
      const strip = Math.floor((X - (u - v) * HW + s.w / 2) / HW); if (s.n > 1 && !(y - v === s.n - 1 && strip === x - u) && !(x - u === s.n - 1 && strip === 2 * s.n - 1 - (y - v))) continue;
      const f = s.c.width / s.w, sx = Math.floor((X - (u - v) * HW + s.w / 2) * f), sy = Math.floor((Y - (u + v) * HH + s.h + (e && e.foot || 0) + up) * f); if (sx < 0 || sy < 0 || sx >= s.c.width || sy >= s.c.height) continue;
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
  tilePath(x, y, n = 1) { const g = this.g, k = this.cam.z * this.d, o = this.origin, H = this.city.high, M = N + 1, p = (u, v) => [(u - v) * HW * k + o[0], ((u + v) * HH - (H && inside(Math.round(u) - 1, Math.round(v) - 1) ? H[Math.round(v) * M + Math.round(u)] : 0) - (this.lift || 0)) * k + o[1]]; g.beginPath(); g.moveTo(...p(x, y)); g.lineTo(...p(x + n, y)); g.lineTo(...p(x + n, y + n)); g.lineTo(...p(x, y + n)); g.closePath(); }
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
    if (!this.layer) { this.clouds(t, k, true); if (this.dark || wet) { g.fillStyle = `rgba(${look.dusk || '16,9,38'},${this.dark * .74 + wet * .1 * (1 - this.dark)})`; g.fillRect(0, 0, W, H); }
      const hot = this.ground.glow; if (hot && this.dark) { const s = N / hot.width * k; g.globalAlpha = this.dark; g.setTransform(HW * s, HH * s, -HW * s, HH * s, o[0], o[1]); g.drawImage(hot, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; } }      // what still shines at night

    const seen = [], top = (c.high ? 390 : 230) * k;
    for (let q = 0; q <= 2 * N - 2; q++) { const Y = q * HH * k + o[1]; if (Y > H + top || Y < -HH * 2 * k) continue;
      for (let x = Math.max(0, q - N + 1); x <= Math.min(N - 1, q); x++) { const X = (2 * x - q) * HW * k + o[0]; if (X > -HW * k && X < W + HW * k) seen.push(at(x, q - x)); } }
    if (!this.still) { this.move(Math.min(.1, Math.max(0, (t - (this.was || t)) / 1000))); this.was = t; }
    const L = this.layer && LAYERS[this.layer], clock = this.still ? 0 : t / 1000;

    for (const i of seen) {               // flat things
      const x = i % N, y = i / N | 0;
      if (c.zone[i] && !c.lvl[i] && !c.road[i] && !c.deck[i]) this.stamp(Art.zone(c.zone[i]), x, y);
      else if (c.terr[i] === LAKE && !L && cam.z > .45) this.glint(i, x, y, clock, k, P);
      if (L) { const v = L[1](c, i); if (v >= 0) { this.tilePath(x, y); g.fillStyle = ramp(this.layer, v); g.globalAlpha = .78; g.fill(); g.globalAlpha = 1; } }
    }
    if (this.grid && cam.z > .55) { g.beginPath(); for (const i of seen) { const x = i % N, y = i / N | 0; g.moveTo(...P(x + 1, y)); g.lineTo(...P(x, y)); g.lineTo(...P(x, y + 1)); } g.strokeStyle = `rgba(${look.grid},.16)`; g.lineWidth = 1; g.stroke(); }

    if (!L) this.shadows(seen, k, P);
    const blink = this.still || (t / 600 | 0) % 2;
    for (const i of seen) {               // standing things, back to front
      const x = i % N, y = i / N | 0;
      if (L) g.globalAlpha = .28;
      if (!L) this.between(i, x, y, k, P);
      if (c.terr[i] === RIDGE) this.peak(i, x, y, k, o);
      if (c.road[i]) this.track(i, x, y, k, P, H, L);
      else if (c.terr[i] === CRAG) { let n = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (inside(x + a, y + b) && c.terr[i + b * N + a] === CRAG) n++; this.stamp(Art.crag(n > 7 ? 2 : n > 4 ? 1 : 0, (i * 2654435761 >>> 0) >> 7 & 255), x, y); }
      else if (!c.terr[i] && !c.road[i] && !c.zone[i] && !c.st[i] && !c.wire[i] && !c.deck[i] && cam.z > .4) { const q = (i * 2654435761 >>> 0) % 1000; if (q < 125) { const kind = q < 45 ? 0 : q < 72 ? 1 : q < 78 ? 2 : q < 90 ? 3 : q < 122 ? 4 : 5; this.stamp(Art.decor(kind, q), x, y); if (kind === 2 && !L && look.spray) this.smoke(x + .5, y + .5, 7, clock + q, k, P, look.spray); } }
      const wire = () => { const w = this.mask(c.wire, i, j => c.zone[j] && !c.deck[j] || c.st[j]); this.stamp(Art.wire(w, c.road[i]), x, y); }, up = c.deck[i] ? Art.DECK : 0;
      if (up) { if (c.wire[i]) wire(); if (this.under && !L) g.globalAlpha = .3; this.deck(i, x, y, k, P, L); this.lift = up; if (c.zone[i] && !c.lvl[i]) this.stamp(Art.zone(c.zone[i]), x, y); }
      this.out = c.lvl[i] ? !c.powered[i] : c.st[i] ? !c.structs[c.st[i] - 1].on : false;
      if (c.lvl[i]) {
        const z = c.zone[i], l = c.lvl[i], tech = c.tech(i), art = k => tech && Art.building(z, l, k, true, true) || Art.building(z, l, k, true);      // the old works stay up until the new picture is ready
        if (c.anc[i]) { const a = c.anc[i] - 1; this.slice(art(pick(a)), a % N, a / N | 0, x, y); if (z === IND && a === i - N - 1 && c.powered[i] && !L && !tech) { const q = Art.SMOKE?.[l]?.[pick(a) % Art.variants(z, l)]; if (q) this.smoke(x - 1 + q[0], y - 1 + q[1], q[2] + 2, clock, k, P); } }
        else this.stamp(art(pick(i)), x, y);
      }
      this.lift = 0;
      const q = c.st[i];
      if (q) { const e = c.structs[q - 1], S = STRUCTS[e.type]; this.lift = e.foot || 0; this.slice(Art.struct(e.type, e.look), e.x, e.y, x, y); this.lift = 0;
        if (x === e.x + S.size - 1 && y === e.y + S.size - 1) this.onBuilding(e, i, t, clock, k, P, L); }
      if (c.wire[i] && !up) wire();
      g.globalAlpha = 1; this.out = false;
      const corner = !c.anc[i] && !q || (c.anc[i] && i === c.anc[i] + N) || (q && !c.structs[q - 1].on && i === at(c.structs[q - 1].x + STRUCTS[c.structs[q - 1].type].size - 1, c.structs[q - 1].y + STRUCTS[c.structs[q - 1].type].size - 1));
      const said = !L && this.after(i, x, y, clock, k, P, corner);
      if (blink && !L && !said && corner && ((c.lvl[i] && !c.powered[i]) || (c.zone[i] && !c.lvl[i] && !c.powered[i] && (x + y) % 2 === 0) || (q && !c.structs[q - 1].on))) this.bolt(...P(x + .5, y + .5, (c.lvl[i] ? 24 : 6 + (q && c.structs[q - 1].foot || 0)) + up), k);
    }
    if (!L) this.overBuildings(clock, k, P);
    if (this.layer === 'heat') this.pipes(seen, k, P, clock);
    if (this.pick >= 0) { const e = c.st[this.pick] && c.structs[c.st[this.pick] - 1], a = c.anc[this.pick]; const [x, y, n] = e ? [e.x, e.y, STRUCTS[e.type].size] : a ? [(a - 1) % N, (a - 1) / N | 0, 2] : [this.pick % N, this.pick / N | 0, 1]; this.lift = c.deck[this.pick] ? Art.DECK : 0; this.tilePath(x, y, n); this.lift = 0; g.strokeStyle = '#fff6e0'; g.lineWidth = 2.5 * d; g.stroke(); }
    this.inTheAir(t, k, P, L);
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
    g.lineCap = g.lineJoin = 'round'; for (const hot of [false, true]) { run(hot, 11, '#2c1522'); const [col, light] = hot ? PIPES.on : PIPES.off; run(hot, 7.5, col); run(hot, 2.6, light); } run(true, 3, PIPES.flow, true); g.lineCap = 'butt';
  }
  smoke(u, v, z, t, k, P, col) { const g = this.g; for (let i = 0; i < 4; i++) { const s = (t * .22 + i / 4) % 1, p = P(u, v, z + s * 34); g.globalAlpha = .34 * (1 - s); g.beginPath(); g.arc(p[0] + s * 16 * k, p[1], (3 + s * 9) * k, 0, 7); g.fillStyle = this.dark > .5 ? '#6b5a78' : col || '#4d2f38'; g.fill(); } g.globalAlpha = 1; }
  /* detail too small for the ground picture, laid over it once the view is close */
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
    for (const i of seen) { const x = i % N, y = i / N | 0; if (c.deck[i]) { cast(x, y, 1, Art.DECK + [0, 14, 26, 50, 85, 150][c.lvl[i]], -.03); continue; }
      if (c.terr[i] === RIDGE) {      // a mountain throws its shadow behind it, not over itself
        const e = (a, b) => !inside(a, b) || c.terr[at(a, b)] !== RIDGE, h = (a, b) => c.high[Math.min(N, Math.max(0, b)) * (N + 1) + Math.min(N, Math.max(0, a))], side = (a, b, u, v, s) => { [[a, b], [a + s, b - s], [u + s, v - s], [u, v]].forEach((p, q) => q ? g.lineTo(...P(...p)) : g.moveTo(...P(...p))); g.closePath(); };
        if (e(x, y - 1)) side(x + 1, y, x, y, h(x, y + 3) / 80); }
      else if (c.lvl[i]) { if (c.anc[i]) { if (c.anc[i] === i + 1) cast(x, y, 2, c.zone[i] === IND ? 60 : c.lvl[i] === 4 ? 85 : 165, .3); } else cast(x, y, 1, [0, 14, 26, 50][c.lvl[i]], .12); }
      else if (c.st[i]) { const e = c.structs[c.st[i] - 1], n = STRUCTS[e.type].size; if (at(e.x, e.y) === i) cast(x, y, n, Art.TALL[e.type + (e.look || '')] || 16, n > 1 ? .15 : .3); }
      else if (c.terr[i] === CRAG && !Art.look.hill) cast(x, y, 1, Art.look.low ?? 26, .1); }      // painted hills carry their own shadow
    g.fillStyle = `rgba(${Art.look.shadow[0]},${Art.look.shadow[1] * (1 - this.dark)})`; g.fill();
  }
  glint(i, x, y, t, k, P) {
    const shine = Art.look.glint; if (!shine) return; const q = (i * 2654435761 >>> 0) % 97; if (q > 34) return; const a = Math.sin(t * .7 + q); if (a < .1) return;
    const g = this.g, p = P(x + q % 7 / 8, y + q % 5 / 6), w = (5 + q % 9) * k; g.globalAlpha = a * (.5 - this.dark * .22); g.fillStyle = shine[this.dark > .5 ? 0 : 1]; g.fillRect(p[0] - w / 2, p[1], w, Math.max(1, .8 * k)); g.globalAlpha = 1;
  }
  bolt(x, y, k) { const g = this.g, s = Math.max(.7, Math.min(1.6, k)) * 1.1; g.beginPath(); [[2, -10], [-5, 1], [-1, 1], [-2, 9], [5, -3], [1, -3]].forEach((p, i) => i ? g.lineTo(x + p[0] * s, y + p[1] * s) : g.moveTo(x + p[0] * s, y + p[1] * s)); g.closePath(); g.lineWidth = 3 * s; g.strokeStyle = '#3a1420'; g.stroke(); g.fillStyle = '#ffe14d'; g.fill(); }

  /* the area a new pipe would heat, tinted and outlined while it is being laid */
  warmth(tiles, k, P) {
    const g = this.g, R = Sim.HEAT_REACH, on = new Set();
    for (const i of tiles) { const x = i % N, y = i / N | 0; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (inside(x + a, y + b)) on.add(at(x + a, y + b)); }
    g.fillStyle = PIPES.area[0]; g.globalAlpha = .26; for (const i of on) { this.tilePath(i % N, i / N | 0); g.fill(); }
    const has = (x, y) => inside(x, y) && on.has(at(x, y)), edge = (...q) => { g.moveTo(...P(q[0], q[1])); g.lineTo(...P(q[2], q[3])); };
    g.globalAlpha = 1; g.beginPath(); for (const i of on) { const x = i % N, y = i / N | 0;
      if (!has(x, y - 1)) edge(x, y, x + 1, y); if (!has(x, y + 1)) edge(x, y + 1, x + 1, y + 1); if (!has(x - 1, y)) edge(x, y, x, y + 1); if (!has(x + 1, y)) edge(x + 1, y, x + 1, y + 1); }
    g.strokeStyle = PIPES.area[1]; g.lineWidth = 2 * this.d; g.stroke();
  }
  /* While a road is being doubled: how crowded every road is, drawn over the dimmed city like a route map so towers never hide it. A doubled one shows as two lines. */
  routes(seen, k, P) {
    const g = this.g, c = this.city; g.fillStyle = 'rgba(12,7,26,.42)'; g.fillRect(0, 0, this.cv.width, this.cv.height); g.lineCap = 'round'; const w = Math.max(this.cam.z, .45) * this.d;
    for (const over of [0, 1]) for (const edge of [1, 0]) for (const i of seen) { if (c.road[i] <= over) continue; const x = i % N, y = i / N | 0, z = 12 + over * (Art.UP || 0), m = P(x + .5, y + .5, z), sides = this.mask(c.road, i, null, over);
      g.beginPath(); g.moveTo(m[0] - .1, m[1]); g.lineTo(...m); Sim.SIDES.forEach(([a, b], s) => { if (sides >> s & 1) { g.moveTo(...m); g.lineTo(...P(x + .5 + a * .5, y + .5 + b * .5, z)); } }); g.strokeStyle = edge ? '#2c1522' : ramp('traffic', LAYERS.traffic[1](c, i)); g.lineWidth = (edge ? 9 : 5.5) * w; g.stroke(); }
    g.lineCap = 'butt';
  }
  /* what to point out: the kind being placed, or the security posts on the crime map */
  get lit() { return this.focus || (this.layer === 'crime' ? 'security' : LAYERS[this.layer]?.[3] || ''); }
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
    g.fillStyle = col; g.globalAlpha = .42; for (const i of G.tiles) { this.lift = G.tool === 'deck' || this.over && this.city.deck[i] ? Art.DECK : 0; this.tilePath(i % N, i / N | 0); g.fill(); } this.lift = 0; g.globalAlpha = 1;
    if (G.tool === 'pipe') { g.globalAlpha = .9; for (const i of G.tiles) { const p = P(i % N + .5, (i / N | 0) + .5); g.beginPath(); g.arc(...p, 5 * k, 0, 7); g.fillStyle = PIPES.ghost; g.fill(); } g.globalAlpha = 1; }
    if (S) { if (S.reach) { const p = P(G.x + S.size / 2, G.y + S.size / 2); g.beginPath(); g.ellipse(p[0], p[1], S.reach * 45.25 * k, S.reach * 22.6 * k, 0, 0, 7); g.strokeStyle = '#fff6e0'; g.setLineDash([8, 6]); g.lineWidth = 2; g.stroke(); g.setLineDash([]); }
      g.globalAlpha = G.ok ? .82 : .4; if (S.cliff && this.city.high) this.lift = this.city.high[Math.min(N, G.y + S.size) * (N + 1) + Math.min(N, G.x + S.size)]; this.stamp(Art.struct(G.tool, G.look), G.x, G.y); this.lift = 0; g.globalAlpha = 1; }
    else if (!G.tiles.length && inside(G.x, G.y)) { this.tilePath(G.x, G.y); g.strokeStyle = col; g.lineWidth = 2 * this.d; g.stroke(); }
  }

  /* ---- for each game to fill in. t is in milliseconds, clock in seconds, k is pixels for one unit, P(u, v, z) turns a place on the map into pixels, and L is the open map layer ---- */
  /* one tile of road, and whatever is moving along it. H is the height of the canvas */
  track(i, x, y, k, P, H, L) { this.stamp(Art.road(this.mask(this.city.road, i), this.city.terr[i] === LAKE), x, y); }
  between(i, x, y, k, P) {}      // what joins this tile to the ones behind it: drawn over those, and before anything on this one
  after(i, x, y, clock, k, P, front) {}      // over whatever stands on this tile; front says it is the front tile of its building, or the only one. True means it shows why the building is closed, so there is no need for the sign of a power cut
  deck(i, x, y, k, P, L) {}      // a raised deck, Art.DECK high, with its legs. What stands on it is drawn after this
  move(dt) {}      // dt seconds have passed for everything that travels
  onBuilding(e, i, t, clock, k, P, L) {}      // smoke, light and movement on one building placed by hand; i is the tile at its front
  overBuildings(clock, k, P) {}      // what rises above every building
  inTheAir(t, k, P, L) {}
  clouds(t, k, shade) {}      // called twice: for the shade on the ground, and for the clouds
  shower(t, a, W, H) {}      // rain or snow, a being how hard, on worlds whose look has air
  launch(t) {}      // every few seconds of play, for arrivals and departures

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
