/* The pictures of buildings, for the city engine. A game puts its designs in Art.kit: small and large by zone and level, tech for
   workshops that education has improved, structs for everything placed by hand as [headroom, painter], HEAD, the headroom of the
   designs on plots, and gardens: false if none of those may carry a rooftop greenhouse. It also gives Art.LIVERY and Art.livery() for colour schemes, and Art.coat() and Art.planted() for structs. */
(function () {
'use strict';
const { sprite } = Art, set = (z, lvl, hi) => { const { small, large, tech } = Art.kit; return hi ? tech[lvl - 1] : lvl < 4 ? small[z][lvl - 1] : large[z][lvl - 4]; };
Object.assign(Art, {
  TALL: {},      // how far up a building's shadow is cast from, where the usual height does not fit
  building(z, lvl, pick, soon, hi) { const all = set(z, lvl, hi), k = pick % all.length, key = `b${hi ? 't' : z}${lvl}-${k}`; if (soon && Art.spent > 22 && !Art.ready(key)) return null; return sprite(key, lvl < 4 ? 1 : 2, Art.kit.HEAD, all[k], false, all[k].livery ? Art.LIVERY[all[k].livery] : Art.livery(z, lvl, k), !hi && Art.kit.gardens !== false); },
  variants: (z, lvl) => set(z, lvl).length,
  struct(type, look) { const { structs } = Art.kit, id = look && structs[type + look] ? type + look : type, [h, f] = structs[id]; return sprite('s' + id, Sim.STRUCTS[type].size, h, f, false, Art.coat(type), Art.planted(type)); },
  /* paints everything ahead of time while the page is idle, so a growing city never stutters: by day, and then by night */
  warm() {
    const todo = []; for (let l = 1; l < 6; l++) for (let k = 0; k < 20; k++) for (let z = 1; z < 4; z++) if (k < Art.variants(z, l)) todo.push([z, l, k]);
    (Art.kit.tech || []).forEach((list, i) => list.forEach((_, k) => todo.push([3, i + 1, k, false, true])));
    const idle = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 6 }), 60)), work = [...todo]; let night = false;
    const step = d => { let n = 0; while (work.length && n++ < 3 && (n === 1 || d.timeRemaining() > 8)) { const s = Art.building(...work.shift()); if (night) s.night; } if (!work.length && !night) { night = true; work.push(...todo); } if (work.length) idle(step); };
    idle(step);
  },
});
})();
