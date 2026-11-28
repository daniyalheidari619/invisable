/* OrbitWitness engine — the alert ladder.
   Input: a time-ordered list of relative-state observations of one object against the defended satellite.
   Each observation is made when a NEW element set for the other object is published:
     { t: ms UTC, range_km, along_km, da_km, plane_deg, src }   (any of the four numbers may be null)
   Output: the level at every evaluation tick, and the list of level changes with reasons. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.OW = root.OW || {}).ladder = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var LEVELS = ['CLEAR', 'WATCH', 'PARKED', 'APPROACH', 'CO-LOCATED', 'CLOSE'];
  var H = 3600e3;

  var DEFAULTS = {
    watchEnterDeg: 0.16,      // plane angle to join the watchlist (0.16 deg keeps cross-track under ~20 km)
    watchExitDeg: 0.32,       // plane angle to leave it (hysteresis)
    parkedMaxDaKm: 1.0,       // same orbit: |semi-major-axis difference|
    parkedMaxAlongKm: 1000,   // same orbit: holding within this along-track distance
    approachMaxRangeKm: 1000, // closing counts only inside this range
    approachMaxDaKm: 5.0,     // a large altitude offset is a fly-by, not an arrival
    approachMinClosingKmDay: 50,
    approachHorizonH: 72,     // projected arrival within this many hours
    colocRadiusKm: 20,        // co-location radius
    colocMinObs: 3,
    colocMinSpanH: 24,        // persistence needed for CO-LOCATED
    floorKm: 1.0,             // below this the pair cannot be told apart from public element sets
    darkH: 24                 // no new element set for this long counts as silence (12 h gave 13 false escalations on real data)
  };

  function cfgWith(over) { var c = {}, k; for (k in DEFAULTS) c[k] = DEFAULTS[k]; for (k in (over || {})) c[k] = over[k]; return c; }
  function num(x) { return typeof x === 'number' && isFinite(x); }
  /* An observation may carry `te`, the epoch its orbit refers to, separate from `t`, the time it became available. */
  function te(o) { return o.te != null ? o.te : o.t; }

  /* Evaluate the ladder at time `now` given every observation with t <= now (already sorted). */
  function assess(obs, now, cfg, watchState) {
    var out = { level: 0, reasons: [], dark: false, closingKmDay: null, etaH: null, last: null, watch: false };
    if (!obs.length) return out;
    var last = obs[obs.length - 1], prev = obs.length > 1 ? obs[obs.length - 2] : null;
    out.last = last;
    out.watch = watchState;
    if (!watchState) return out;
    out.level = 1; out.reasons.push('WATCH: orbit plane within ' + cfg.watchExitDeg + ' deg of yours since joining at ' + cfg.watchEnterDeg + ' deg');

    // PARKED: same orbit, holding station, on two consecutive element sets
    function isParked(o) { return o && num(o.da_km) && num(o.along_km) && Math.abs(o.da_km) <= cfg.parkedMaxDaKm && Math.abs(o.along_km) <= cfg.parkedMaxAlongKm; }
    if (isParked(last) && isParked(prev)) {
      out.level = 2; out.reasons.push('PARKED: same orbit (altitude offset ' + last.da_km.toFixed(2) + ' km) holding ' + Math.round(Math.abs(last.along_km)) + ' km away on two consecutive element sets');
    }

    // closing rate and projected arrival from the last two observations
    if (prev && num(last.range_km) && num(prev.range_km) && te(last) > te(prev)) {
      out.closingKmDay = (prev.range_km - last.range_km) / ((te(last) - te(prev)) / (24 * H));
      if (out.closingKmDay > 0) out.etaH = last.range_km / out.closingKmDay * 24;
    }
    var near = num(last.range_km) && last.range_km <= cfg.colocRadiusKm;
    var arriving = num(last.range_km) && last.range_km <= cfg.approachMaxRangeKm &&
      num(last.da_km) && Math.abs(last.da_km) <= cfg.approachMaxDaKm &&
      out.closingKmDay !== null && out.closingKmDay >= cfg.approachMinClosingKmDay &&
      out.etaH !== null && out.etaH <= cfg.approachHorizonH;
    if (arriving) { out.level = 3; out.reasons.push('APPROACH: closing at ' + Math.round(out.closingKmDay) + ' km/day from ' + Math.round(last.range_km) + ' km, projected arrival in ' + out.etaH.toFixed(0) + ' h'); }
    else if (near) { out.level = 3; out.reasons.push('APPROACH: inside the ' + cfg.colocRadiusKm + ' km radius, persistence not yet established'); }

    // CO-LOCATED: an unbroken run of observations inside the radius, long enough
    var i = obs.length - 1, first = null, count = 0;
    while (i >= 0 && num(obs[i].range_km) && obs[i].range_km <= cfg.colocRadiusKm) { first = obs[i]; count++; i--; }
    if (first && count >= cfg.colocMinObs && (te(last) - te(first)) >= cfg.colocMinSpanH * H) {
      out.level = 4; out.reasons.push('CO-LOCATED: inside ' + cfg.colocRadiusKm + ' km on ' + count + ' consecutive element sets spanning ' + ((te(last) - te(first)) / H).toFixed(0) + ' h');
    }

    // CLOSE: under the resolution floor, or silence while near
    if (num(last.range_km) && last.range_km <= cfg.floorKm) {
      out.level = 5; out.reasons.push('CLOSE: separation ' + last.range_km.toFixed(2) + ' km is at or under the ' + cfg.floorKm + ' km floor of public element sets');
    }
    var silentH = (now - last.t) / H;
    if (silentH > cfg.darkH && out.level >= 2) {
      out.dark = true;
      if (near) { out.level = 5; out.reasons.push('CLOSE: no new element set for ' + silentH.toFixed(0) + ' h while inside ' + cfg.colocRadiusKm + ' km. Silence escalates.'); }
      else { out.level = Math.min(5, out.level + 1); out.reasons.push('DARK: no new element set for ' + silentH.toFixed(0) + ' h. Raised one level.'); }
    }
    return out;
  }

  /* Run the ladder over a period. opts: {start, end, stepMin}. */
  function run(observations, overrides, opts) {
    var cfg = cfgWith(overrides);
    var obs = observations.slice().sort(function (a, b) { return a.t - b.t; });
    opts = opts || {};
    var start = opts.start != null ? opts.start : (obs.length ? obs[0].t : 0);
    var end = opts.end != null ? opts.end : (obs.length ? obs[obs.length - 1].t : 0);
    var step = (opts.stepMin || 60) * 60e3;
    var ticks = [], transitions = [], seen = [], k = 0, watch = false, watchSince = null, level = 0;

    function advance(now) {
      while (k < obs.length && obs[k].t <= now) {
        var o = obs[k++]; seen.push(o);
        if (num(o.plane_deg)) {
          if (!watch && o.plane_deg <= cfg.watchEnterDeg) { watch = true; watchSince = o.t; }
          else if (watch && o.plane_deg > cfg.watchExitDeg) { watch = false; watchSince = null; }
        }
      }
    }
    // observations before `start` still count as history
    advance(start - 1);
    var pre = assess(seen, start - 1, cfg, watch); level = pre.level;
    var firstReach = {};
    for (var L = 1; L <= level; L++) firstReach[L] = { t: (L === 1 && watchSince) ? watchSince : start, beforeWindow: true };

    for (var now = start; now <= end; now += step) {
      advance(now);
      var a = assess(seen, now, cfg, watch);
      ticks.push({ t: now, level: a.level, dark: a.dark, range_km: a.last ? a.last.range_km : null, closingKmDay: a.closingKmDay, etaH: a.etaH, reasons: a.reasons, obsT: a.last ? a.last.t : null });
      if (a.level !== level) {
        transitions.push({ t: now, from: level, to: a.level, reason: a.reasons[a.reasons.length - 1] || 'Conditions cleared', range_km: a.last ? a.last.range_km : null, obsT: a.last ? a.last.t : null });
        for (var u = level + 1; u <= a.level; u++) if (!firstReach[u]) firstReach[u] = { t: (u === 1 && watchSince) ? watchSince : now, beforeWindow: false };
        level = a.level;
      }
    }
    return { config: cfg, ticks: ticks, transitions: transitions, firstReach: firstReach, watchSince: watchSince, levels: LEVELS };
  }

  /* Hours of warning each level gave before a reference closest-approach time. */
  function leadTimes(result, tcaMs) {
    var out = {};
    for (var L = 1; L <= 5; L++) {
      var f = result.firstReach[L];
      out[LEVELS[L]] = f ? { t: f.t, leadH: (tcaMs - f.t) / H, beforeWindow: !!f.beforeWindow } : null;
    }
    return out;
  }
  return { LEVELS: LEVELS, DEFAULTS: DEFAULTS, run: run, assess: assess, leadTimes: leadTimes, cfgWith: cfgWith };
});
