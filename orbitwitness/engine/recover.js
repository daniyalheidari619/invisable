/* OrbitWitness engine — coverage loss and recovery.
   Model: circular orbits with J2 nodal drift over a rotating spherical Earth. A satellite can serve a target
   when the target lies within `halfWidthKm` of its ground track. This is a planning model, not an imaging schedule. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./orbit.js'), require('./evidence.js'));
  else (root.OW = root.OW || {}).recover = factory(root.OW.orbit, root.OW.evidence);
})(typeof self !== 'undefined' ? self : this, function (orbit, evidence) {
  'use strict';
  var D2R = Math.PI / 180;

  /* Start times (s) of every access to the target by any satellite in `sats`, over `days`. */
  function accesses(sats, target, days, stepS) {
    stepS = stepS || 10;
    var lat = target.lat * D2R, lon = target.lon * D2R;
    var tx = Math.cos(lat) * Math.cos(lon), ty = Math.cos(lat) * Math.sin(lon), tz = Math.sin(lat);
    var pre = sats.map(function (s) {
      return { id: s.id, n: orbit.meanMotion(s.a_km), od: orbit.nodalRate(s.a_km, s.inc_deg), ci: Math.cos(s.inc_deg * D2R), si: Math.sin(s.inc_deg * D2R),
        u0: s.u0_deg * D2R, O0: s.raan_deg * D2R, cosMax: Math.cos(s.halfWidthKm / orbit.RE), inside: false };
    });
    var events = [], T = days * 86400;
    for (var t = 0; t <= T; t += stepS) {
      var th = orbit.OMEGA_E * t;
      for (var k = 0; k < pre.length; k++) {
        var p = pre[k], u = p.u0 + p.n * t, O = p.O0 + p.od * t - th;        // node in the Earth-fixed frame
        var cu = Math.cos(u), su = Math.sin(u), cO = Math.cos(O), sO = Math.sin(O);
        var x = cO * cu - sO * su * p.ci, y = sO * cu + cO * su * p.ci, z = su * p.si;
        var inside = (x * tx + y * ty + z * tz) >= p.cosMax;
        if (inside && !p.inside) events.push({ t: t, sat: p.id });
        p.inside = inside;
      }
    }
    events.sort(function (a, b) { return a.t - b.t; });
    return events;
  }
  function gapStats(events, days) {
    var T = days * 86400, times = [0].concat(events.map(function (e) { return e.t; })).concat([T]);
    var max = 0, sum = 0, n = 0;
    for (var i = 1; i < times.length; i++) { var g = times[i] - times[i - 1]; if (g > max) max = g; sum += g; n++; }
    return { passes: events.length, passesPerDay: events.length / days, maxGapH: max / 3600, meanGapH: n ? sum / n / 3600 : null };
  }
  /* Even out the satellites left in one plane with the smallest largest move. Returns per-satellite shift in degrees. */
  function rephase(planeSats) {
    var m = planeSats.length; if (m < 2) return planeSats.map(function (s) { return { id: s.id, shiftDeg: 0, newU0: s.u0_deg }; });
    var sorted = planeSats.slice().sort(function (a, b) { return a.u0_deg - b.u0_deg; });
    var d = sorted.map(function (s, k) { return s.u0_deg - k * 360 / m; });
    var c = (Math.max.apply(null, d) + Math.min.apply(null, d)) / 2;
    return sorted.map(function (s, k) { var sh = c - d[k]; return { id: s.id, shiftDeg: sh, newU0: ((s.u0_deg + sh) % 360 + 360) % 360 }; });
  }
  /* Full plan. cfg: {fleet:[sats], bridge:[sats], target:{lat,lon,name}, lostId, days, phasingDaKm, stepS} */
  function plan(cfg) {
    var days = cfg.days || 14, step = cfg.stepS || 10;
    var fleet = cfg.fleet, lost = fleet.filter(function (s) { return s.id === cfg.lostId; })[0];
    var survivors = fleet.filter(function (s) { return s.id !== cfg.lostId; });
    var mates = survivors.filter(function (s) { return lost && s.plane === lost.plane; });
    var moves = rephase(mates), maxShift = 0;
    var rephased = survivors.map(function (s) {
      var mv = moves.filter(function (m) { return m.id === s.id; })[0];
      if (!mv) return s;
      if (Math.abs(mv.shiftDeg) > maxShift) maxShift = Math.abs(mv.shiftDeg);
      var c = {}; for (var k in s) c[k] = s[k]; c.u0_deg = mv.newU0; return c;
    });
    var ph = lost && maxShift > 0 ? orbit.phasing(lost.a_km, maxShift, cfg.phasingDaKm || 20) : { days: 0, dvMs: 0, arcKm: 0 };
    function S(sats) { var ev = accesses(sats, cfg.target, days, step); var g = gapStats(ev, days); g.events = ev; return g; }
    var bridge = cfg.bridge || [];
    var out = {
      target: cfg.target, days: days, lostId: cfg.lostId,
      baseline: S(fleet), degraded: S(survivors), bridged: S(survivors.concat(bridge)),
      rephased: S(rephased), rephasedBridged: S(rephased.concat(bridge)),
      moves: moves.map(function (m) { return { id: m.id, shiftDeg: m.shiftDeg }; }),
      rephaseDays: ph.days, rephaseDvMsPerSat: ph.dvMs, phasingDaKm: cfg.phasingDaKm || 20
    };
    // an on-orbit spare in the lost satellite's plane can take the empty slot and restore the baseline
    var spare = (cfg.spares || []).filter(function (x) { return lost && x.plane === lost.plane; })[0];
    if (spare && lost) {
      var ang = ((lost.u0_deg - spare.u0_deg) % 360 + 540) % 360 - 180;
      var sp = orbit.phasing(lost.a_km, ang, out.phasingDaKm);
      out.spare = { id: spare.id, angleDeg: ang, days: sp.days, dvMs: sp.dvMs };
    } else out.spare = null;
    var digest = { spares: cfg.spares || [], spare: out.spare ? [out.spare.id, +out.spare.days.toFixed(3)] : null, fleet: fleet, bridge: bridge, target: cfg.target, lostId: cfg.lostId, days: days, stepS: step, phasingDaKm: out.phasingDaKm,
      result: ['baseline', 'degraded', 'bridged', 'rephased', 'rephasedBridged'].map(function (k) { return [k, out[k].passes, +out[k].maxGapH.toFixed(3)]; }), moves: out.moves.map(function (m) { return [m.id, +m.shiftDeg.toFixed(3)]; }) };
    out.planHash = evidence.sha256(evidence.canon(digest));
    return out;
  }
  /* Example fleet: six radar satellites in two sun-synchronous planes. Operator-neutral; replace with a real fleet. */
  function exampleFleet(halfWidthKm) {
    var f = [], hw = halfWidthKm || 350;
    ['A', 'B'].forEach(function (pl, pi) { for (var k = 0; k < 3; k++) f.push({ id: pl + (k + 1), plane: pl, a_km: 6918, inc_deg: 97.5, raan_deg: pi * 60, u0_deg: k * 120 + pi * 40, halfWidthKm: hw }); });
    return f;
  }
  /* One on-orbit spare, parked in plane A between two working slots. Plane B has none. */
  function exampleSpares() { return [{ id: 'A-spare', plane: 'A', u0_deg: 60 }]; }
  /* Sentinel-1 stand-in: two satellites at 693 km, 98.18 deg, half an orbit apart, 250 km swath. Nominal geometry, not the live acquisition plan. */
  function sentinel1() {
    return [0, 1].map(function (k) { return { id: 'S1-' + (k ? 'b' : 'a'), plane: 'S1', a_km: 7071, inc_deg: 98.18, raan_deg: 110, u0_deg: k * 180, halfWidthKm: 125 }; });
  }
  return { accesses: accesses, gapStats: gapStats, rephase: rephase, plan: plan, exampleFleet: exampleFleet, exampleSpares: exampleSpares, sentinel1: sentinel1 };
});
