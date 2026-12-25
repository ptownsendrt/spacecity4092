/* Spacecity 4096: opens cities saved by older versions of the game. The engine calls Rules.openOld() for any save older than
   SAVE_VERSION, and gets back one of this version. Keep everything here: a player may come back to a city from any version. */
(function (root) {
'use strict';
/* A city saved on a smaller map goes in the middle of a new one. Its lakes run on into the new land, and so do its rivers. */
function openOld(o, { City, N, NN, LAKE, PLAIN, at, edge, clamp, pack, unpack }) {
  if (![1, 2, 3].includes(o.v)) return o;
  const M = o.v === 1 ? 64 : 96, E = edge(M), world = o.v === 3 ? o.world : 'titan', shift = i => at(i % M + E, (i / M | 0) + E), n = { ...o, v: 4, world };      // every city from before there were other worlds is on Titan
  const c = new City(o.seed, o.name, world); c.rng = c.seed; c.terr.fill(PLAIN); c.makeTerrain(false);
  const old = k => unpack(o[k], new Float64Array(M * M)), terr = old('terr'), near = (x, y) => terr[clamp(y - E, 0, M - 1) * M + clamp(x - E, 0, M - 1)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = at(x, y), d = Math.max(E - x, x - E - M + 1, E - y, y - E - M + 1);
    if (d <= 0) c.terr[i] = near(x, y);
    else { const e = near(x, y) === LAKE, here = c.terr[i] === LAKE; if (e && d < 3 + (c.seed + x * 7 + y * 5) % 3) c.terr[i] = LAKE; else if (here && !e && d < 3) c.terr[i] = PLAIN; }
  }
  // the narrowest inlet on an edge is taken for the river. Those on Titan and the Moon run from top to bottom; Europa has one from side to side as well
  for (const across of world === 'europa' ? [false, true] : [false]) for (const [row, step] of [[0, -1], [M - 1, 1]]) {
    const wet = x => terr[across ? x * M + row : row * M + x] === LAKE;
    let from = -1, best = 1e9; for (let x = 0; x < M; x++) if (wet(x)) { let w = 0; while (x + w < M && wet(x + w)) w++; if (w > 1 && w < best) { best = w; from = x + (w >> 1) - 1; } x += w; }
    if (from < 0) continue; let x = from + E, drift = 0;
    for (let y = row + E + step; y >= 0 && y < N; y += step) { drift = clamp(drift + (c.rand() - .5) * .7, -1, 1); x = clamp(x + drift, 2, N - 4); for (let w = 0; w < 2; w++) c.terr[across ? at(y, (x | 0) + w) : at((x | 0) + w, y)] = LAKE; }
  }
  n.terr = pack(c.terr);
  for (const k of ['zone', 'lvl', 'road', 'wire', 'anc', 'st', 'pipe', 'value', 'lock']) { if (!o[k]) continue; const a = old(k), b = new Float64Array(NN).fill(k === 'value' ? 27 : 0); for (let i = 0; i < M * M; i++) b[shift(i)] = k === 'anc' && a[i] ? shift(a[i] - 1) + 1 : a[i]; n[k] = pack(b); }
  n.structs = o.structs.map(s => s && { ...s, x: s.x + E, y: s.y + E });
  n.log = o.log.map(e => e.i === undefined || e.i === null ? e : { ...e, i: shift(e.i) });
  return n;
}
root.Rules.openOld = openOld;
})(typeof window !== 'undefined' ? window : globalThis);
