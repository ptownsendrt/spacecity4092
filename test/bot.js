// A simple player that builds block after block, to check balance.
const S = require('../js/sim.js'); const { City, at, inside, N } = S;
const tryB = (c, t, ...a) => { const p = c.plan(t, ...a); return p.ok && c.build(p); };
function play(seed, port, years, o = {}) {
  const c = new City(seed, undefined, o.world); let spot;
  // the start nearest the middle with the most dry land
  let best = -1;
  for (let y = 20; y < N - 28; y++) for (let x = 20; x < N - 28; x++) { if (!c.plan(port, x, y).ok) continue; let n = 0; for (let b = -8; b < 16; b++) for (let a = -8; a < 16; a++) if (inside(x + a, y + b) && c.terr[at(x + a, y + b)] === 0) n++; if (n > best) { best = n; spot = [x, y]; } }
  const [px, py] = spot; tryB(c, port, px, py); const sz = S.STRUCTS[port].size;
  // grid of 7x7 cells: road on the edge, 6x6 zone inside
  const X = i => px + sz + i * 7, Y = j => py + j * 7 - 1, cells = [];
  for (let j = -6; j < 7; j++) for (let i = -6; i < 7; i++) if (!(i === -1 && j === 0)) cells.push([i, j]);
  cells.sort((a, b) => Math.hypot(a[0] + .4, a[1]) - Math.hypot(b[0] + .4, b[1]));
  if (o.tax) c.tax = [0, o.tax, o.tax, o.tax];
  const rows = []; let k = 0, n = 0, plants = 0;
  const cell = (tool, bare) => {
    while (k < cells.length) {
      const [i, j] = cells[k++], x = X(i), y = Y(j);
      if (!inside(x, y) || !inside(x + 7, y + 7)) continue;
      for (const r of [[x, y, x + 7, y], [x, y + 7, x + 7, y + 7], [x, y, x, y + 7], [x + 7, y, x + 7, y + 7]]) { for (let q = 0; q <= 7; q++) tryB(c, 'road', r[0] + (r[2] > r[0] ? q : 0), r[1] + (r[3] > r[1] ? q : 0)); }
      if (!o.cold && c.structs.some(s => s && s.type === 'heat')) { tryB(c, 'pipe', x, y + 3, x + 7, y + 3); tryB(c, 'pipe', x + 3, y, x + 3, y + 7); }
      tryB(c, 'wire', x, y + 3, x + 7, y + 3); tryB(c, 'wire', x + 3, y, x + 3, y + 7);
      if (tool === 'plant') { const t = c.funds > 30000 ? 'fusion' : c.has('methane') ? 'methane' : 'fission'; let near = -1, far = 1e9; for (let q = 0; q < N * N; q++) if (c.powered[q]) { const d = Math.abs(q % N - x - 1) + Math.abs((q / N | 0) - y - 1); if (d < far) { far = d; near = q; } }
        if (tryB(c, t, x + 1, y + 1)) plants++; tryB(c, 'wire', x + 1, y + 5, x + 6, y + 5); if (near >= 0) tryB(c, 'wire', near % N, near / N | 0, x + 1, y + 1); return; }      // joined to the grid that is already there
      if (bare) { tryB(c, tool, x + 4, y + 1, x + 6, y + 6); tryB(c, tool, x + 1, y + 4, x + 3, y + 6); return; }
      n++; if (n % 6 === 2) { tryB(c, 'security', x + 1, y + 1); tryB(c, 'rescue', x + 5, y + 5); }
      if (tool === 'hab' || tool === 'com') { tryB(c, 'dome', x + 3, y + 4); tryB(c, 'dome', x + 4, y + 4); }
      tryB(c, tool, x + 1, y + 1, x + 6, y + 6); return;
    }
  };
  // a heat plant takes the next cell, and the first one brings pipes to everything already built
  const warm = () => { while (k < cells.length) { const [i, j] = cells[k]; if (!inside(X(i), Y(j)) || !inside(X(i) + 7, Y(j) + 7)) { k++; continue; } const first = !c.structs.some(s => s && s.type === 'heat'); cell('hab', 1); tryB(c, 'heat', X(i) + 1, Y(j) + 1); if (first) for (const [a, b] of cells.slice(0, k)) if (inside(X(a), Y(b)) && inside(X(a) + 7, Y(b) + 7)) { tryB(c, 'pipe', X(a), Y(b) + 3, X(a) + 7, Y(b) + 3); tryB(c, 'pipe', X(a) + 3, Y(b), X(a) + 3, Y(b) + 7); } return; } };
  cell('plant'); cell('hab'); cell('com'); cell('ind');
  for (let m = 1; m <= years * 12; m++) {
    for (let t = 0; t < 4; t++) c.step();
    if (!o.idle && c.funds > 2500) {
      if (c.mwWanted > c.mwMade * .85 && c.funds > 4500) cell('plant');
      else if (c.mwWanted <= c.mwMade * .85) { const a = c.advice().map(q => q.id);
        if (a.includes('ships') && c.funds > 12000) { for (let q = k; q < cells.length; q++) { const [i, j] = cells[q]; if (inside(X(i) + 7, Y(j) + 7) && inside(X(i), Y(j)) && c.plan('passenger', X(i) + 1, Y(j) + 1).ok) { tryB(c, 'passenger', X(i) + 1, Y(j) + 1); [cells[k], cells[q]] = [cells[q], cells[k]]; cell('hab'); break; } } }
        else if (!o.cold && a.some(q => q === 'heat' || q === 'heatlow') && c.funds > 5000) warm();
        else { const d = c.demand, z = [1, 2, 3].sort((p, q) => d[q] - d[p])[0]; let bare = 0; for (let i = 0; i < N * N; i++) if (c.zone[i] === z && !c.lvl[i]) bare++; if (d[z] > .25 && bare < 10) cell(['', 'hab', 'com', 'ind'][z]); } }
    }
    if (m % 12 === 0) rows.push([m / 12, c.pop, c.jobsC, c.jobsI, Math.round(c.funds), c.last.income - c.last.spending, c.approval, c.demand.slice(1).map(v => v.toFixed(1)).join('/'), Math.round(c.waiting), Math.round(c.mean.value) + '/' + Math.round(c.mean.dirt) + '/' + Math.round(c.mean.crime) + '/' + Math.round(c.jamMean), c.advice().slice(0, 3).map(a => a.id).join(',')]);
  }
  return { c, rows };
}
module.exports = { play };
if (require.main === module) for (const [p, o] of [['frontier', {}], ['cargo', {}], ['passenger', {}], ['frontier', { tax: 14 }], ['frontier', { idle: 1 }]]) {
  const t = Date.now(), r = play(+process.argv[2] || 5, p, 20, o);
  console.log('\n' + p, JSON.stringify(o), (Date.now() - t) + 'ms\nyr pop com ind funds net appr demand wait val/dirt/crime/jam');
  r.rows.filter((_, i) => i < 6 || i % 3 === 1).forEach(x => console.log(x.join('  ')));
  const h = [0, 0, 0, 0, 0, 0]; r.c.lvl.forEach((l, i) => r.c.zone[i] && h[l]++); console.log('levels', h.join(' '), 'mw', Math.round(r.c.mwWanted), r.c.mwMade);
}
