/* Turns element-set history for two objects into the derived series the app plots.
   node tools/export_real.js <other-object.tle> <your-satellite.tle> > data/real_cosmos2612.js
   Output holds separations and forecasts only, not the element sets themselves. */
const fs = require('fs'), path = require('path');
const T = require('../engine/tle.js'), sat = require('satellite.js');
const c = T.parse(fs.readFileSync(process.argv[2], 'utf8')), g = T.parse(fs.readFileSync(process.argv[3], 'utf8'));
const obs = T.observations(c, g);
const pos = (e, t) => { const pv = sat.propagate(e.rec, new Date(t)); return pv && pv.position ? [pv.position.x, pv.position.y, pv.position.z] : null; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const latest = (arr, t) => { let r = null; for (const e of arr) { if (e.t <= t) r = e; else break; } return r; };
const nearest = (arr, t) => arr.reduce((b, e) => Math.abs(e.t - t) < Math.abs(b.t - t) ? e : b, arr[0]);
const later = t => { const a = pos(nearest(c, t), t), b = pos(nearest(g, t), t); return a && b ? dist(a, b) : null; };
const U = (mo, d, h, mi) => Date.UTC(2026, mo - 1, d, h || 0, mi || 0);
const W = [U(9, 28), U(10, 27)];
/* The standard conjunction forecast: take the newest element sets, assume neither object manoeuvres, and look 72 h ahead. */
const fc = [];
for (const e of c) {
  if (e.t < W[0] || e.t > W[1]) continue;
  const ce = e, ge = latest(g, e.t); if (!ge) continue;
  let best = { d: 1e9, t: 0 };
  for (let t = e.t; t <= e.t + 72 * 3600e3; t += 60e3) { const a = pos(ce, t), b = pos(ge, t); if (a && b) { const d = dist(a, b); if (d < best.d) best = { d, t }; } }
  for (let t = best.t - 60e3; t <= best.t + 60e3; t += 1e3) { const a = pos(ce, t), b = pos(ge, t); if (a && b) { const d = dist(a, b); if (d < best.d) best = { d, t }; } }
  const l = later(best.t);
  fc.push([e.t, +best.d.toFixed(3), best.t, l == null ? null : +l.toFixed(2)]);
}
const arrive = obs.find(o => o.range_km <= 5);
const blind = [24, 48].map(h => { const t0 = arrive.t - h * 3600e3; return [h, +dist(pos(latest(c, t0), arrive.t), pos(latest(g, t0), arrive.t)).toFixed(1)]; });
const mn = obs.reduce((a, b) => b.range_km < a.range_km ? b : a);
const out = {
  obs: obs.map(o => [o.t, +o.range_km.toFixed(o.range_km < 100 ? 3 : 1), +o.along_km.toFixed(1), +o.da_km.toFixed(3), +o.plane_deg.toFixed(4)]),
  forecasts: fc, window: W, arrive: [arrive.t, +arrive.range_km.toFixed(2)], min: [mn.t, +mn.range_km.toFixed(2)], blind: blind,
  sets: [c.length, g.length]
};
process.stdout.write("/* Derived from Space-Track element-set history for NORAD 68762 and 59103, 1 May to 31 Oct 2026.\n   Separations and forecasts computed with SGP4. The element sets themselves are not included. */\n(function (root) { var d = " + JSON.stringify(out) + ";\n  if (typeof module === 'object' && module.exports) module.exports = d; else (root.OW = root.OW || {}).real = d;\n})(typeof self !== 'undefined' ? self : this);\n");
