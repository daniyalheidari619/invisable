/* Tests. Run: node test/run.js */
const assert = require('assert');
const orbit = require('../engine/orbit.js'), ladder = require('../engine/ladder.js'), ev = require('../engine/evidence.js');
const rec = require('../engine/recover.js'), tle = require('../engine/tle.js'), S = require('../data/scenario_cosmos2612.js');
const crypto = require('crypto');
let n = 0; function t(name, fn) { fn(); n++; console.log('ok  ' + name); }
const near = (a, b, tol) => assert(Math.abs(a - b) <= tol, a + ' vs ' + b);
const H = 3600e3;

t('drift is 9.425 km per orbit per km of altitude offset', () => near(orbit.driftKmPerOrbit(1), 9.425, 0.001));
t('closing rate at 2.35 km offset is in the 327-350 km/day band', () => { const d = orbit.driftKmPerDay(6920, 2.35); assert(d > 327 && d < 350, d); });
t('0.16 deg of plane angle is about 19 km cross-track', () => near(orbit.crossTrackKm(6920, 0.16), 19.3, 0.2));
t('re-phasing 180 deg at 550 km: 3.1 d at 50 km offset, 7.7 d at 20 km', () => { near(orbit.phasing(6928, 180, 50).days, 3.1, 0.1); near(orbit.phasing(6928, 180, 20).days, 7.7, 0.1); });
t('re-phasing fuel: n*da round trip', () => near(orbit.phasing(6928, 180, 50).dvMs, 54.8, 0.3));
t('plane angle from elements', () => { near(orbit.planeAngleDeg(97.854, 10, 96.968, 10), 0.886, 1e-6); near(orbit.planeAngleDeg(97.5, 10, 97.5, 10.24), 0.24 * Math.sin(97.5 * Math.PI / 180), 1e-3); });

t('sha256 matches the platform implementation', () => { for (const s of ['', 'abc', 'orbit ✓ ą', 'x'.repeat(777)]) assert.strictEqual(ev.sha256(s), crypto.createHash('sha256').update(s, 'utf8').digest('hex')); });
t('evidence chain verifies, and any edit, deletion or reorder is caught', () => {
  const c = []; for (let i = 0; i < 5; i++) ev.append(c, { t: i, type: 'LEVEL', payload: { i } });
  assert(ev.verify(c).ok);
  const a = JSON.parse(JSON.stringify(c)); a[2].payload.i = 99; assert.strictEqual(ev.verify(a).at, 3);
  const b = JSON.parse(JSON.stringify(c)); b.splice(1, 1); assert(!ev.verify(b).ok);
  const d = JSON.parse(JSON.stringify(c)); [d[3], d[4]] = [d[4], d[3]]; assert(!ev.verify(d).ok);
});

function mk(t0, rows) { return rows.map((r, i) => ({ t: t0 + r[0] * H, range_km: r[1], along_km: r[1], da_km: r[2], plane_deg: r[3] })); }
t('an object in another plane never leaves CLEAR, however close it passes', () => {
  const r = ladder.run(mk(0, [[0, 500, 0, 5], [6, 10, 0, 5], [12, 5, 0, 5], [36, 5, 0, 5]]), {}, { stepMin: 60 });
  assert(r.ticks.every(x => x.level === 0));
});
t('a fast fly-by at a large altitude offset is not APPROACH', () => {
  const r = ladder.run(mk(0, [[0, 3000, 46, 0.05], [6, 1500, 46, 0.05], [12, 60, 46, 0.05], [18, 1500, 46, 0.05]]), {}, { stepMin: 60 });
  assert(Math.max(...r.ticks.map(x => x.level)) === 1);
});
t('CO-LOCATED needs persistence: 18 h inside the radius is not enough, 24 h is', () => {
  const a = ladder.run(mk(0, [[0, 15, 0, 0], [6, 15, 0, 0], [12, 15, 0, 0], [18, 15, 0, 0]]), {}, { stepMin: 60 });
  assert(Math.max(...a.ticks.map(x => x.level)) === 3);
  const b = ladder.run(mk(0, [[0, 15, 0, 0], [8, 15, 0, 0], [16, 15, 0, 0], [24, 15, 0, 0]]), {}, { stepMin: 60 });
  assert(Math.max(...b.ticks.map(x => x.level)) === 4);
});
t('silence while near escalates to CLOSE; silence while far raises one level', () => {
  const a = ladder.run(mk(0, [[0, 15, 0, 0], [6, 12, 0, 0]]), {}, { end: 36 * H, stepMin: 60 });
  assert.strictEqual(a.ticks[a.ticks.length - 1].level, 5);
  const b = ladder.run(mk(0, [[0, 400, 0, 0], [6, 400, 0, 0]]), {}, { end: 36 * H, stepMin: 60 });
  assert.strictEqual(b.ticks[b.ticks.length - 1].level, 3);
});
t('watchlist hysteresis: joins at 0.16 deg, stays until 0.32 deg', () => {
  const r = ladder.run(mk(0, [[0, null, 0.5, 0.10], [24, null, 0.5, 0.25], [48, null, 0.5, 0.40]].map(x => x)), {}, { stepMin: 60 });
  assert.strictEqual(r.ticks[30].level, 1); assert.strictEqual(r.ticks[r.ticks.length - 1].level, 0);
});

t('reconstruction honours the dossier milestones', () => {
  near(S.stateAt(S.U(10, 5, 12, 28)).range_km, 54.9, 0.01); near(S.stateAt(S.U(10, 13)).range_km, 454, 0.01);
  near(S.stateAt(S.U(10, 18, 7, 38)).range_km, 5.1, 0.01); near(S.stateAt(S.U(10, 19, 15, 44)).range_km, 408.9, 0.01);
  const c = S.curve(10), under = k => c.filter(p => p.t >= S.U(10, 16) && p.t <= S.gapChaser[1] && p.range_km < k).length / 6;
  near(under(5), 41.4, 1.0); near(under(2), 24, 1.0); near(under(1), 14.6, 1.5);
  assert(!S.observations(6).some(o => o.t > S.gapChaser[0] && o.t < S.gapChaser[1]));
});
t('replay: order and timing of alerts on the reconstruction', () => {
  const obs = S.observations(6), r = ladder.run(obs, {}, { start: obs[0].t, end: S.window[1], stepMin: 60 });
  const lt = ladder.leadTimes(r, S.closestApproach[0].t);
  assert(lt.PARKED.leadH > 96 && lt.PARKED.leadH < 132, lt.PARKED.leadH);
  assert(lt.APPROACH.leadH > 48 && lt.APPROACH.leadH < 78, lt.APPROACH.leadH);
  assert(lt.CLOSE.leadH > 0 && lt.CLOSE.leadH < 24, lt.CLOSE.leadH);
  assert(lt.WATCH.leadH > 24 * 150);
});

t('element sets: 1 km lower orbit drifts ahead by ~9.4 km per orbit; plane angle and range recovered', () => {
  const ep = Date.UTC(2026, 9, 1), a = 6920;
  const g = tle.parse(tle.makeTle({ norad: 59103, epoch: ep, a_km: a, inc_deg: 97.85, raan_deg: 20, ma_deg: 100 }).join('\n'))[0];
  const c = tle.parse(tle.makeTle({ norad: 68762, epoch: ep, a_km: a - 1, inc_deg: 97.85, raan_deg: 20, ma_deg: 100 }).join('\n'))[0];
  const P = orbit.period(a) * 1000, r1 = tle.relative(c, g, ep + P), r11 = tle.relative(c, g, ep + 11 * P);
  near((r11.along_km - r1.along_km) / 10, 9.425, 0.25); near(r1.da_km, -1, 0.01); assert(r1.plane_deg < 0.01);
  const c2 = tle.parse(tle.makeTle({ norad: 68762, epoch: ep, a_km: a, inc_deg: 97.85, raan_deg: 20.2, ma_deg: 100 }).join('\n'))[0];
  near(tle.relative(c2, g, ep).plane_deg, 0.2 * Math.sin(97.85 * Math.PI / 180), 0.01);
  const c3 = tle.parse(tle.makeTle({ norad: 68762, epoch: ep, a_km: a, inc_deg: 97.85, raan_deg: 20, ma_deg: 99 }).join('\n'))[0];
  near(tle.relative(c3, g, ep).range_km, a * Math.PI / 180, 3); near(tle.relative(c3, g, ep).along_km, -a * Math.PI / 180, 3);
});
t('element sets end to end: a synthetic stalker walks up the ladder in order', () => {
  const ep = Date.UTC(2026, 9, 1), a = 6920, tgt = [], ch = [];
  // target: one set every 8 h. chaser: parked 400 km behind for 2 days, lowers 2 km and closes, then holds 5 km behind for 2 days
  let lag = 400, da = 0;
  for (let h = 0; h <= 168; h += 8) {
    const te = ep + h * H, n = orbit.meanMotion(a), ma = 100 + (n * h * 3600) * 180 / Math.PI;
    tgt.push(tle.makeTle({ norad: 59103, epoch: te, a_km: a, inc_deg: 97.85, raan_deg: 20 + orbit.nodalRate(a, 97.85) * h * 3600 * 180 / Math.PI, ma_deg: ma }));
    if (h > 48 && lag > 5) { da = -2; lag = Math.max(5, lag - orbit.driftKmPerDay(a, 2) / 3); } else da = 0;
    ch.push(tle.makeTle({ norad: 68762, epoch: te, a_km: a + da, inc_deg: 97.85, raan_deg: 20 + orbit.nodalRate(a, 97.85) * h * 3600 * 180 / Math.PI, ma_deg: ma - lag / a * 180 / Math.PI }));
  }
  const obs = tle.observations(tle.parse(ch.map(x => x.join('\n')).join('\n')), tle.parse(tgt.map(x => x.join('\n')).join('\n')));
  assert.strictEqual(obs.length, 22);
  const r = ladder.run(obs, {}, { stepMin: 60 }), seq = r.transitions.map(x => x.to);
  assert.deepStrictEqual(seq.filter((v, i) => i === 0 || v > Math.max(...seq.slice(0, i))), [1, 2, 3, 4], JSON.stringify(seq));
});
t('co-planar screen keeps same-plane objects and drops the rest', () => {
  const ep = Date.UTC(2026, 9, 1), mkS = (id, raan) => tle.parse(tle.makeTle({ norad: id, epoch: ep, a_km: 6920, inc_deg: 97.85, raan_deg: raan, ma_deg: 10 * id % 360 }).join('\n'))[0];
  const hits = tle.coplanarScreen(mkS(59103, 20), [mkS(11111, 20.05), mkS(22222, 25), mkS(33333, 200)], ep);
  assert.deepStrictEqual(hits.map(h => h.norad), ['11111']);
});

t('availability time is separate from epoch: sets published 4 h late delay the alert by 4 h but not the measured closing rate', () => {
  const rows = [[0, 400, 0, 0], [8, 400, 0, 0], [16, 300, -2, 0], [24, 200, -2, 0]];
  const a = ladder.run(mk(0, rows), {}, { stepMin: 60 });
  const late = mk(0, rows).map(o => Object.assign({}, o, { te: o.t, t: o.t + 4 * H }));
  const b = ladder.run(late, {}, { stepMin: 60 });
  assert.strictEqual(b.firstReach[3].t - a.firstReach[3].t, 4 * H);
  near(b.ticks[b.ticks.length - 1].closingKmDay, a.ticks[a.ticks.length - 1].closingKmDay, 1e-9);
});
t('coverage: losing a satellite never improves the gap; a bridge never worsens it; plan is deterministic', () => {
  const cfg = { fleet: rec.exampleFleet(350), bridge: rec.sentinel1(), target: { lat: 55.7, lon: 21.1 }, lostId: 'A2', days: 14, phasingDaKm: 20 };
  const p = rec.plan(cfg), q = rec.plan(cfg);
  assert(p.degraded.passes < p.baseline.passes); assert(p.degraded.maxGapH >= p.baseline.maxGapH - 1e-9);
  assert(p.bridged.maxGapH <= p.degraded.maxGapH + 1e-9); assert(p.bridged.passes > p.degraded.passes);
  assert.strictEqual(p.planHash, q.planHash);
  const p2 = rec.plan(Object.assign({}, cfg, { lostId: 'B1' })); assert.notStrictEqual(p.planHash, p2.planHash);
});
t('re-phasing two survivors of a three-satellite plane: 30 deg each, opposite ways', () => {
  const m = rec.rephase([{ id: 'x', u0_deg: 0 }, { id: 'y', u0_deg: 120 }]);
  near(Math.abs(m[0].shiftDeg), 30, 1e-9); near(m[0].shiftDeg + m[1].shiftDeg, 0, 1e-9);
});
t('ground track: a polar-ish satellite passes over a high-latitude target every day', () => {
  const ev1 = rec.accesses([{ id: 's', a_km: 6918, inc_deg: 97.5, raan_deg: 0, u0_deg: 0, halfWidthKm: 350 }], { lat: 78.2, lon: 15.6 }, 3, 10);
  assert(ev1.length >= 3 * 4, ev1.length);
});
console.log('\n' + n + ' tests passed');
