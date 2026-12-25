/* Spacecity 4096: pictures for the tools and lists that are not a building of their own. put(sprite, size, x, y) places a sprite by its foot. */
(function () {
'use strict';
const LISTS = { parks: ['grand', .62, 64, 78], fun: ['basketball', .56, 64, 78], rewards: ['statue', .52, 64, 78], civic: ['hospital', .52, 64, 78], cliff: ['gateway', .5, 64, 79] };
Art.icon = (id, g, put, W, H) => {
  if (LISTS[id]) { const [t, k, x, y] = LISTS[id]; put(Art.struct(t), k, x, y); return true; }
  if (!['road', 'double', 'wire', 'pipe'].includes(id)) return false;
  g.fillStyle = Art.look.tile; g.beginPath(); g.moveTo(64, 4); g.lineTo(126, 40); g.lineTo(64, 76); g.lineTo(2, 40); g.fill();
  if (id === 'road') { for (const i of [-1, 0, 1]) put(Art.rail(10, false, 0, '', i === 0), .8, W / 2 + i * 25.6, H / 2 + 20 + i * 12.8); }
  else if (id === 'double') { for (const i of [-1, 0, 1]) put(Art.rail2(10, 10, false, 1), .8, W / 2 + i * 25.6, H / 2 + 24 + i * 12.8); }
  else if (id === 'wire') put(Art.wire(10), 1.1, W / 2, H - 12);
  else if (id === 'pipe') for (const [w, c] of [[17, '#2c1522'], [12, '#ff7a1c'], [4, '#ffd27a']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(30, 22); g.lineTo(64, 41); g.lineTo(98, 22); g.moveTo(64, 41); g.lineTo(64, 41); g.lineTo(34, 58); g.stroke(); }
  return true;
};
})();
