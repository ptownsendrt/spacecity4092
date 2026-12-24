/* Spacecity 4092: Titan's own ground and sky. The Moon and Europa are in worlds.js. */
(function () {
'use strict';
const { tone, rng, noise: noiser } = Art;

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

Object.assign(Art, { ground, sky });
})();
