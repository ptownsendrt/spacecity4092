/* Paints the app icon from the game's own pictures into js/app/.  node tools/icon.js  (needs Playwright) */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'js/app');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); await p.route(/googleapis|gstatic/, r => r.abort());
  await p.goto('file://' + path.join(ROOT, 'index.html')); await p.waitForFunction(() => window.game);
  /* size in pixels, and how much of it the picture fills: Android trims up to a fifth off each side of a "maskable" icon */
  const paint = ([size, fill]) => {
    const c = document.createElement('canvas'), S = 1024; c.width = c.height = size; const g = c.getContext('2d'); g.scale(size / S, size / S); g.imageSmoothingQuality = 'high';
    let f = g.createLinearGradient(0, 0, 0, S); [[0, '#3a1a2e'], [.45, '#a4502c'], [.8, '#e59d50'], [1, '#f3c587']].forEach(s => f.addColorStop(...s)); g.fillStyle = f; g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2); g.scale(fill, fill); g.translate(-S / 2, -S / 2);
    // the ringed giant
    const P = 285; g.save(); g.translate(560, 400); g.rotate(-.34);
    const ring = (a, z) => { for (const [k, w, col] of [[1.42, 34, '#f6d8a4'], [1.62, 46, '#e2a869'], [1.8, 20, '#f6d8a4']]) { g.beginPath(); g.ellipse(0, 0, P * k, P * k * .25, 0, a, z); g.lineWidth = w; g.strokeStyle = col; g.stroke(); } };
    ring(Math.PI, 0); g.save(); g.beginPath(); g.arc(0, 0, P, 0, 7); g.clip(); ['#fbe3b2', '#efc386', '#f7d9a4', '#dc9c5e', '#efc386', '#c98350', '#dc9c5e'].forEach((col, i) => { g.fillStyle = col; g.fillRect(-P, -P + i * P * 2 / 7, 2 * P, P * 2 / 7 + 1); });
    f = g.createRadialGradient(-P * .4, -P * .4, P * .3, 0, 0, P * 1.1); f.addColorStop(0, 'rgba(255,244,214,.3)'); f.addColorStop(.5, 'rgba(120,50,40,0)'); f.addColorStop(1, 'rgba(70,24,38,.7)'); g.fillStyle = f; g.fillRect(-P, -P, 2 * P, 2 * P); g.restore(); ring(0, Math.PI); g.restore();
    // the city in front of it, back to front
    const put = (s, x, y, h) => { const k = h / s.t; g.drawImage(s.at(k), x - s.w * k / 2, y - h, s.w * k, h); };
    put(Art.building(1, 5, 0), 235, 850, 560); put(Art.building(1, 5, 11), 800, 860, 540); put(Art.struct('arcology'), 512, 985, 800);
    return c.toDataURL('image/png');
  };
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, size, fill] of [['icon-180', 180, 1], ['icon-192', 192, 1], ['icon-512', 512, 1], ['icon-maskable', 512, .8]]) fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from((await p.evaluate(paint, [size, fill])).split(',')[1], 'base64'));
  await b.close();
})();
