/* Spacecity 4092: everything that moves on the map or belongs to its weather: trains, ships, flying cars, the beam from orbit, the cable of
   the space elevator, clouds and methane rain. It fills in the empty methods at the end of View in engine/view.js. */
(function () {
'use strict';
const { N, NN, STRUCTS, LAKE, at, inside, pick } = Sim, { HW, HH } = Art;
Object.assign(Art.TALL, { fusion: 90, orbital: 55, methane: 45, fission: 55, solar: 12, turbine: 26 });
window.View = class extends View {
  constructor(canvas) { super(canvas); this.trains = new Art.Trains(); this.ships = []; }
  show(city) { super.show(city); this.ships = []; this.free = []; this.freeAt = 0; }
  move(dt) { this.trains.step(this.city, dt); }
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
  onBuilding(e, i, t, clock, k, P, L) {
    if (e.type === 'turbine') this.blades(e.x + .5, e.y + .5, clock + i, k, P);
    if (e.type === 'orbital' && !L) this.beam(e.x + 1.5, e.y + 1.5, clock, k, P);
    if (e.type === 'methane' && !L) this.smoke(e.x + .55, e.y + .6, 76, clock, k, P);
    if (e.type === 'fission' && !L) { this.smoke(e.x + .62, e.y + .62, 66, clock, k, P, '#dfe5ea'); this.smoke(e.x + 1.72, e.y + .56, 66, clock + 2, k, P, '#dfe5ea'); }
    if (e.type === 'heat' && e.on && !L) this.smoke(e.x + 1.62, e.y + .4, 48, clock, k, P, '#fff4e4'); this.fly(t, k, P, e);
  }
  overBuildings(clock, k, P) { for (const e of this.city.structs) if (e && e.type === 'elevator') this.tether(e, clock, k, P); }
  inTheAir(t, k, P, L) { if (!L) this.cars(t, k, P); this.fly(t, k, P); if (!L) this.passing(t, k); }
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
};
})();
