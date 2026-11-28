/* Reconstruction of the October 2026 Cosmos 2612 / ICEYE-X36 encounter.
   THIS IS NOT TRACKING DATA. Every number below is a milestone quoted in the team's V1 dossier
   (section 2.1, 2.2), joined by straight-line interpolation. It exists so the ladder can be exercised
   until real element-set history for NORAD 68762 and 59103 is loaded. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.OW = root.OW || {}).scenario = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function U(mo, d, h, mi) { return Date.UTC(2026, mo - 1, d, h || 0, mi || 0); }
  var A = 6920;   // km, ~542 km mean altitude (dossier: ~537 x 547 km)
  var DAY = 86400e3, H = 3600e3;

  // phasing drift: fly-bys at 54.9 km (5 Oct 12:28) and 53.9 km (12 Oct 00:30), one lap between them
  var FLY1 = U(10, 5, 12, 28), FLY2 = U(10, 12, 0, 30), RAISE = U(9, 30, 5, 9);

  // separation milestones after the second fly-by: [time, km]
  var RANGE = [
    [FLY2, 53.9], [U(10, 13), 454], [U(10, 14, 23, 59), 478], [U(10, 15, 1, 37), 478], [U(10, 15, 8), 428],
    [U(10, 16, 11, 40), 35], [U(10, 16, 14, 15), 3.0], [U(10, 17, 7, 38), 2.0], [U(10, 17, 16, 15), 1.0],
    [U(10, 17, 17, 18), 0.9], [U(10, 18, 6, 33), 0.7], [U(10, 18, 6, 50), 1.0], [U(10, 18, 7, 38), 5.1], [U(10, 18, 12, 26), 9.0],
    [U(10, 19, 7, 32), 292], [U(10, 19, 15, 44), 408.9], [U(10, 20, 7, 27), 478], [U(10, 25), 480], [U(10, 27), 494]
  ];
  // semi-major-axis difference, chaser minus target: [time, km]
  var DA = [
    [U(5, 16), 0.14], [U(6, 1), 0.6], [RAISE - 1, 0.6], [RAISE, 46.54], [FLY2, 46.54], [U(10, 12, 22, 39), -0.2],
    [U(10, 15, 1, 37), -0.2], [U(10, 15, 15, 56), -2.35], [U(10, 16, 4, 40), -2.35], [U(10, 16, 14, 14), 0.0],
    [U(10, 18, 7, 38), 0.15], [U(10, 18, 12, 26), 0.15], [U(10, 18, 13, 30), 2.4], [U(10, 19, 20, 18), 2.4],
    [U(10, 20, 7, 27), 0.02], [U(10, 27), 0.02]
  ];
  // angle between the two orbit planes: [time, deg]
  var PLANE = [
    [U(5, 16), 0.03], [U(9, 30), 0.24], [U(10, 7), 0.08], [U(10, 11), 0.05], [U(10, 12), 0.002], [U(10, 27), 0.002]
  ];
  function interp(tab, t) {
    if (t <= tab[0][0]) return tab[0][1];
    for (var i = 1; i < tab.length; i++) if (t <= tab[i][0]) {
      var a = tab[i - 1], b = tab[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]);
    }
    return tab[tab.length - 1][1];
  }
  function rangeAt(t) {
    if (t >= FLY2) return interp(RANGE, t);
    // before the raise the chaser sits at the phase it had at the raise (its summer drift is ~85 km/day; direction not in the dossier)
    var tt = Math.max(t, RAISE);
    var theta = 2 * Math.PI * (tt - FLY1) / (FLY2 - FLY1);
    var chord = 2 * A * Math.abs(Math.sin(theta / 2));
    var miss = 54.9 + (53.9 - 54.9) * Math.min(1, Math.max(0, (tt - FLY1) / (FLY2 - FLY1)));
    return Math.sqrt(chord * chord + miss * miss);
  }
  function stateAt(t) {
    var r = rangeAt(t), da = interp(DA, t), pl = interp(PLANE, t);
    return { t: t, range_km: r, along_km: r, da_km: da, plane_deg: pl };
  }

  var GAP_CHASER = [U(10, 17, 17, 18), U(10, 18, 7, 38)];   // no element set for Cosmos 2612: 14 h 20 min
  var GAP_TARGET = [U(10, 17, 23, 40), U(10, 18, 7, 38)];   // no element set for ICEYE-X36: 7 h 58 min
  var WINDOW = [U(9, 28), U(10, 27)];

  /* Observations = moments a new element set for the chaser is published.
     Sparse monthly points before the window (plane angle only), then every `cadenceH` hours, none inside the gap. */
  function observations(cadenceH) {
    cadenceH = cadenceH || 6;
    var obs = [], t;
    [U(5, 16), U(6, 15), U(7, 15), U(8, 15), U(9, 15)].forEach(function (tt) {
      obs.push({ t: tt, range_km: null, along_km: null, da_km: interp(DA, tt), plane_deg: interp(PLANE, tt), src: 'reconstruction (plane angle interpolated between May and 30 Sep)' });
    });
    for (t = WINDOW[0]; t <= WINDOW[1]; t += cadenceH * H) {
      if (t > GAP_CHASER[0] && t < GAP_CHASER[1]) continue;
      var s = stateAt(t); s.src = 'reconstruction'; obs.push(s);
    }
    [GAP_CHASER[0], GAP_CHASER[1]].forEach(function (tt) { var s = stateAt(tt); s.src = 'reconstruction (dossier epoch)'; obs.push(s); });
    obs.sort(function (a, b) { return a.t - b.t; });
    return obs;
  }
  function curve(stepMin) {
    var pts = [], step = (stepMin || 30) * 60e3;
    for (var t = WINDOW[0]; t <= WINDOW[1]; t += step) pts.push({ t: t, range_km: rangeAt(t), da_km: interp(DA, t), plane_deg: interp(PLANE, t) });
    return pts;
  }
  return {
    name: 'Cosmos 2612 (NORAD 68762) approaching ICEYE-X36 (NORAD 59103), October 2026',
    provenance: 'Reconstructed from milestones in the V1 dossier, sections 2.1 and 2.2. Not tracking data.',
    a_km: A, window: WINDOW, gapChaser: GAP_CHASER, gapTarget: GAP_TARGET,
    closestApproach: [
      { id: 'gp', label: 'Public element sets, interpolated', t: Date.UTC(2026, 9, 18, 6, 33, 14), note: 'under 0.79 km' },
      { id: 'audit', label: 'Catalogue audits, inside the gap', t: U(10, 18, 1, 20), note: 'about 0.65 km' },
      { id: 'radar', label: 'Commercial radar solution', t: U(10, 17, 14, 18), note: 'about 60 m, plus or minus 950 m' }
    ],
    events: [
      { t: U(5, 15, 17, 11), text: 'Plane-match burn, 117.4 m/s: inclination raised 0.886 deg to match the target' },
      { t: RAISE, text: 'Raises 46.5 km to drift around the orbit' },
      { t: FLY1, text: 'First fly-by at 54.9 km' },
      { t: FLY2, text: 'Second fly-by at 53.9 km, then descends' },
      { t: U(10, 13), text: 'Parks 454 km behind in the same orbit' },
      { t: U(10, 15, 1, 37), text: 'Drops 2.3 km and starts closing at about 340 km/day' },
      { t: U(10, 16, 14, 15), text: 'Arrests about 3 km behind' },
      { t: GAP_CHASER[0], text: 'Catalogue goes dark for 14 h 20 min' },
      { t: GAP_CHASER[1], text: 'Element sets resume at 5.1 km' },
      { t: U(10, 18, 12, 26), text: 'Raises 2.4 km and retreats' },
      { t: U(10, 20, 7, 27), text: 'Parks again about 478 km away' }
    ],
    observations: observations, curve: curve, stateAt: stateAt, U: U
  };
});
