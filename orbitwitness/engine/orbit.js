/* OrbitWitness engine — orbital helpers. Plain script: works in Node (module.exports) and in a browser (window.OW.orbit). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.OW = root.OW || {}).orbit = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var MU = 398600.4418;          // km^3/s^2
  var RE = 6378.137;             // km
  var J2 = 1.08262668e-3;
  var OMEGA_E = 7.2921159e-5;    // rad/s
  var D2R = Math.PI / 180, R2D = 180 / Math.PI;

  function meanMotion(a) { return Math.sqrt(MU / (a * a * a)); }             // rad/s
  function period(a) { return 2 * Math.PI / meanMotion(a); }                 // s
  function smaFromMeanMotion(nRadPerSec) { return Math.cbrt(MU / (nRadPerSec * nRadPerSec)); }
  /* Along-track drift for a small semi-major-axis offset: 3*pi*da per orbit (9.425 km per orbit per km). */
  function driftKmPerOrbit(daKm) { return 3 * Math.PI * daKm; }
  function driftKmPerDay(a, daKm) { return driftKmPerOrbit(daKm) * 86400 / period(a); }
  /* Angle between two orbit planes from inclination and node (degrees). */
  function planeAngleDeg(i1, raan1, i2, raan2) {
    var a = i1 * D2R, b = i2 * D2R, d = (raan1 - raan2) * D2R;
    var c = Math.cos(a) * Math.cos(b) + Math.sin(a) * Math.sin(b) * Math.cos(d);
    return Math.acos(Math.max(-1, Math.min(1, c))) * R2D;
  }
  function crossTrackKm(a, planeDeg) { return a * Math.sin(planeDeg * D2R); }
  function nodalRate(a, incDeg) {                                             // rad/s, J2 secular
    return -1.5 * meanMotion(a) * J2 * (RE / a) * (RE / a) * Math.cos(incDeg * D2R);
  }
  /* In-plane re-phasing by a temporary altitude offset.
     time = arc / drift rate; dv = n*|da| for the round trip (two Hohmann-like transfers of n*|da|/2 each). */
  function phasing(a, angleDeg, daKm) {
    var arcKm = Math.abs(angleDeg) * D2R * a;
    var orbits = arcKm / Math.abs(driftKmPerOrbit(daKm));
    return {
      arcKm: arcKm,
      days: orbits * period(a) / 86400,
      dvMs: meanMotion(a) * Math.abs(daKm) * 1000,
      orbits: orbits
    };
  }
  return { MU: MU, RE: RE, J2: J2, OMEGA_E: OMEGA_E, D2R: D2R, R2D: R2D,
    meanMotion: meanMotion, period: period, smaFromMeanMotion: smaFromMeanMotion,
    driftKmPerOrbit: driftKmPerOrbit, driftKmPerDay: driftKmPerDay,
    planeAngleDeg: planeAngleDeg, crossTrackKm: crossTrackKm, nodalRate: nodalRate, phasing: phasing };
});
