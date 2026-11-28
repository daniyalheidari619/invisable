/* OrbitWitness engine — real element sets in, ladder observations out. Needs satellite.js (SGP4). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./orbit.js'), require('satellite.js'));
  else (root.OW = root.OW || {}).tle = factory(root.OW.orbit, root.satellite);
})(typeof self !== 'undefined' ? self : this, function (orbit, sat) {
  'use strict';
  /* Parse a text file of element sets (2-line or 3-line format, any number of sets, one object). */
  function parse(text) {
    var lines = text.split(/\r?\n/).map(function (l) { return l.replace(/\s+$/, ''); }).filter(Boolean), out = [];
    for (var i = 0; i < lines.length - 1; i++) {
      if (lines[i].charAt(0) === '1' && lines[i + 1].charAt(0) === '2' && lines[i].length >= 68 && lines[i + 1].length >= 68) {
        var rec = sat.twoline2satrec(lines[i], lines[i + 1]);
        if (rec && !rec.error) out.push({ rec: rec, t: (rec.jdsatepoch + (rec.jdsatepochF || 0) - 2440587.5) * 86400e3, norad: lines[i].substr(2, 5).trim(), l1: lines[i], l2: lines[i + 1] });
        i++;
      }
    }
    out.sort(function (a, b) { return a.t - b.t; });
    return out.filter(function (e, k) { return k === 0 || e.t !== out[k - 1].t; });
  }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm(a) { return Math.sqrt(dot(a, a)); }
  function unit(a) { var n = norm(a); return [a[0] / n, a[1] / n, a[2] / n]; }
  function state(e, t) {
    var pv = sat.propagate(e.rec, new Date(t));
    if (!pv || !pv.position || !isFinite(pv.position.x)) return null;
    return { r: [pv.position.x, pv.position.y, pv.position.z], v: [pv.velocity.x, pv.velocity.y, pv.velocity.z] };
  }
  /* Relative state of the chaser against the target at time t, each from its own element set. */
  function relative(chaserSet, targetSet, t) {
    var c = state(chaserSet, t), g = state(targetSet, t);
    if (!c || !g) return null;
    var dr = [c.r[0] - g.r[0], c.r[1] - g.r[1], c.r[2] - g.r[2]];
    var hc = unit(cross(c.r, c.v)), hg = unit(cross(g.r, g.v));
    var plane = Math.acos(Math.max(-1, Math.min(1, dot(hc, hg)))) * orbit.R2D;
    // along-track: angle between the target and the chaser's position projected into the target's plane
    var rg = unit(g.r), ig = cross(hg, rg);
    var ang = Math.atan2(dot(c.r, ig), dot(c.r, rg));
    var aC = orbit.smaFromMeanMotion(chaserSet.rec.no / 60), aG = orbit.smaFromMeanMotion(targetSet.rec.no / 60);
    return { t: t, range_km: norm(dr), along_km: ang * aG, da_km: aC - aG, plane_deg: plane, a_km: aG };
  }
  /* One observation per new chaser element set, paired with the freshest target set at or before it. */
  function observations(chaserSets, targetSets, opts) {
    opts = opts || {};
    var maxAgeH = opts.maxTargetAgeH || 72, obs = [], j = 0;
    chaserSets.forEach(function (c) {
      while (j + 1 < targetSets.length && targetSets[j + 1].t <= c.t) j++;
      var g = targetSets[j]; if (!g) return;
      if (g.t > c.t && j === 0) { /* target history starts later: use its first set */ }
      if (Math.abs(c.t - g.t) > maxAgeH * 3600e3) return;
      var rel = relative(c, g, c.t);
      if (rel) { rel.src = 'element sets ' + c.norad + ' / ' + g.norad; rel.targetAgeH = (c.t - g.t) / 3600e3; obs.push(rel); }
    });
    return obs;
  }
  /* Co-planar screen: which objects in a catalogue snapshot share the target's plane right now. */
  function coplanarScreen(targetSet, catalogueSets, t, maxPlaneDeg) {
    var hits = [];
    catalogueSets.forEach(function (c) {
      if (c.norad === targetSet.norad) return;
      var rel = relative(c, targetSet, t);
      if (rel && rel.plane_deg <= (maxPlaneDeg || 0.16)) hits.push({ norad: c.norad, plane_deg: rel.plane_deg, da_km: rel.da_km, along_km: rel.along_km, range_km: rel.range_km });
    });
    hits.sort(function (a, b) { return a.range_km - b.range_km; });
    return hits;
  }
  /* Build a valid element set from mean elements (used by the tests and the examples). */
  function makeTle(o) {
    function pad(s, n) { s = String(s); while (s.length < n) s = ' ' + s; return s; }
    function zpad(s, n) { s = String(s); while (s.length < n) s = '0' + s; return s; }
    function ck(l) { var s = 0; for (var i = 0; i < 68; i++) { var ch = l.charAt(i); if (ch >= '0' && ch <= '9') s += +ch; else if (ch === '-') s += 1; } return s % 10; }
    var d = new Date(o.epoch), y = d.getUTCFullYear(), doy = (o.epoch - Date.UTC(y, 0, 1)) / 86400e3 + 1;
    var ep = zpad(y % 100, 2) + zpad(doy.toFixed(8), 12);
    var n = Math.sqrt(orbit.MU / Math.pow(o.a_km, 3)) * 86400 / (2 * Math.PI);
    var l1 = '1 ' + zpad(o.norad, 5) + 'U 26001A   ' + ep + '  .00000000  00000-0  00000-0 0  999';
    var l2 = '2 ' + zpad(o.norad, 5) + ' ' + pad(o.inc_deg.toFixed(4), 8) + ' ' + pad((((o.raan_deg % 360) + 360) % 360).toFixed(4), 8) + ' ' + zpad(Math.round((o.ecc || 0.0001) * 1e7), 7) + ' ' + pad((o.argp_deg || 0).toFixed(4), 8) + ' ' + pad((((o.ma_deg % 360) + 360) % 360).toFixed(4), 8) + ' ' + pad(n.toFixed(8), 11) + zpad(1, 5);
    return [l1 + ck(l1), l2 + ck(l2)];
  }
  return { parse: parse, relative: relative, observations: observations, coplanarScreen: coplanarScreen, makeTle: makeTle };
});
