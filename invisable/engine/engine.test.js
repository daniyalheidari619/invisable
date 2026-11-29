import { test } from 'node:test'
import assert from 'node:assert/strict'
import { simulate } from './simulate.js'
import { cn0Collapse, cn0Uniform, dopplerRangeMismatch, clockJump, impossibleJump, motionMismatch, timeOffset, bandJam, bridge, gpsGalileoSplit, egnosLost } from './checks.js'
import { verdict } from './verdict.js'
import { parseGnssLogger } from './gnsslogger.js'

const run = (epochs, k) => { const h = epochs.slice(0, k + 1); return verdict([cn0Collapse(h), cn0Uniform(h), dopplerRangeMismatch(h), clockJump(h)]) }

test('clean sky stays trusted the whole time', () => {
  const e = simulate({ scenario: 'clean' })
  for (let k = 0; k < e.length; k++) assert.equal(run(e, k).state, 'trusted', `second ${k}`)
})
test('jamming is detected after the attack starts, not before', () => {
  const e = simulate({ scenario: 'jamming', attackAt: 30 })
  assert.equal(run(e, 29).state, 'trusted')
  assert.equal(run(e, 31).state, 'jammed')
})
test('spoofing is detected by 2+ independent checks', () => {
  const e = simulate({ scenario: 'spoofing', attackAt: 30 })
  assert.equal(run(e, 29).state, 'trusted')
  const v = run(e, 31)
  assert.equal(v.state, 'spoofed')
  assert.ok(v.fired.length >= 2, v.fired.join())
})
test('one spoofing check alone gives "uncertain", not "spoofed"', () => {
  assert.equal(verdict([{ id: 'cn0_uniform', fired: true }]).state, 'uncertain')
})
test('position checks: teleport and moving-while-still', () => {
  const kaunas = { t: 0, lat: 54.8972, lon: 23.912 }, paris = { t: 5000, lat: 48.8566, lon: 2.3522 }
  assert.ok(impossibleJump([kaunas, paris]).fired)
  assert.ok(impossibleJump([{ ...kaunas, stamp: 0 }, { ...paris, stamp: 5000 }]).fired) // a real teleport is still caught
  assert.ok(motionMismatch([kaunas, { ...kaunas, t: 5000, lat: 54.91 }], 30).fired)
  assert.ok(!motionMismatch([kaunas, { ...kaunas, t: 5000 }], 30).fired)
})
test('GnssLogger parser reads Raw and Fix lines by header name', () => {
  const txt = ['# Raw,utcTimeMillis,TimeNanos,FullBiasNanos,BiasNanos,DriftNanosPerSecond,HardwareClockDiscontinuityCount,Svid,TimeOffsetNanos,ReceivedSvTimeNanos,Cn0DbHz,PseudorangeRateMetersPerSecond,ConstellationType',
    'Raw,1764240000000,1000000000,-1300000000000000000,0.5,10,0,11,0,330000000000000,41.5,-120.2,6',
    '# Fix,Provider,LatitudeDegrees,LongitudeDegrees,AccuracyMeters,SpeedMps,UnixTimeMillis',
    'Fix,GPS,54.8972,23.912,4.1,0,1764240000000'].join('\n')
  const { epochs, fixes } = parseGnssLogger(txt)
  assert.equal(epochs.length, 1); assert.equal(epochs[0].sats[0].id, 'Galileo-11'); assert.equal(epochs[0].sats[0].cn0, 41.5)
  assert.equal(fixes[0].lat, 54.8972)
})

test('weak, equally flat signals under jamming are not flagged as spoofing', () => {
  const flatWeak = { t: 0, sats: Array.from({ length: 8 }, (_, i) => ({ id: `G${i}`, cn0: 13 + (i % 2) * 0.5 })) }
  assert.ok(!cn0Uniform([flatWeak]).fired)
})

test('time spoofing: satellite time 5 minutes off network time is flagged', () => {
  assert.ok(timeOffset([{ gnssUtcMs: 1764240300000, systemUtcMs: 1764240000000 }]).fired)
  assert.ok(!timeOffset([{ gnssUtcMs: 1764240000400, systemUtcMs: 1764240000000 }]).fired)
})
test('L1 jammed but L5 clean = amber, saying L5 still tracks (nothing is switched by itself), not red', () => {
  const ep = (l1, l5) => ({ sats: [...[0, 1, 2, 3].map(i => ({ id: `G${i}`, band: 'L1', cn0: l1 + i })), ...[0, 1, 2].map(i => ({ id: `E${i}`, band: 'L5', cn0: l5 + i }))] })
  const hist = [...Array(10).fill(ep(38, 36)), ep(15, 35)]
  const b = bandJam(hist)
  assert.ok(b.fired); assert.deepEqual(b.clean, ['L5'])
  const v = verdict([b, cn0Collapse(hist)])
  assert.equal(v.light, 'amber'); assert.equal(v.advice, 'L1/E1 jammed; L5 still tracking')
  assert.equal(v.cause, 'L1/E1 jammed; L5/E5 still tracking'); assert.doesNotMatch(`${v.advice} ${v.cause} ${v.action}`, /switch/i)
})
test('Galileo is only recommended when its E1 signal is not jammed too (a cab jammer hits GPS L1 and Galileo E1 alike)', () => {
  const f = id => ({ id, fired: true })
  const split = verdict([f('gps_galileo_split')])
  assert.equal(split.advice, 'Use Galileo only'); assert.equal(split.cause, 'GPS flagged untrusted; Galileo consistent')
  for (const jam of ['cn0_collapse', 'band_jam']) {
    const v = verdict([f('gps_galileo_split'), { ...f(jam), clean: ['L5'] }])
    assert.notEqual(v.advice, 'Use Galileo only', jam); assert.doesNotMatch(v.cause, /Galileo consistent/, jam)
  }
})
test('GnssLogger parser: band from carrier frequency, satellite time vs phone time', async () => {
  const { bandOf } = await import('./gnsslogger.js')
  assert.equal(bandOf(1575.42e6), 'L1'); assert.equal(bandOf(1176.45e6), 'L5'); assert.equal(bandOf(1207.14e6), 'E5b')
})

test('bridge: the estimated position gets less certain the longer satellites are untrusted', () => {
  const last = { t: 0, lat: 54.9, lon: 23.9, accuracyM: 5 }
  assert.equal(bridge(last, 60000, true).radiusM, 905)
  assert.equal(bridge(last, 60000, false).radiusM, 65)
  assert.equal(bridge(null, 60000, true), null)
})

test('Galileo vs GPS: a GPS-only spoofer is caught and the advice is to use Galileo', async () => {
  const { analyse } = await import('./analyse.js'), { simulate } = await import('./simulate.js')
  const { timeline } = analyse(simulate({ scenario: 'gps-spoofing', seconds: 60, attackAt: 30 }))
  const after = timeline.slice(32)
  assert.ok(after.some(x => x.fired.includes('gps_galileo_split')), 'split not detected')
  assert.ok(after.every(x => x.state !== 'trusted'), 'some attack seconds still trusted')
  assert.ok(after.some(x => x.advice === 'Use Galileo only'))
  assert.ok(!analyse(simulate({ scenario: 'clean' })).timeline.some(x => x.fired.includes('gps_galileo_split')), 'false alarm on clean data')
})
test('EGNOS: losing the EGNOS signal during jamming is reported as extra evidence', async () => {
  const { analyse } = await import('./analyse.js'), { simulate } = await import('./simulate.js')
  const { timeline } = analyse(simulate({ scenario: 'jamming', seconds: 60, attackAt: 30 }))
  assert.ok(timeline.slice(31).some(x => x.fired.includes('egnos_lost')))
  assert.ok(!analyse(simulate({ scenario: 'clean' })).timeline.some(x => x.fired.includes('egnos_lost')))
})

test('automatic diagnosis: every non-trusted verdict names its cause and what the device does', async () => {
  const { analyse } = await import('./analyse.js'), { simulate } = await import('./simulate.js')
  for (const [scenario, re] of [['jamming', /Jamming/], ['spoofing', /faked|Replayed/i], ['gps-spoofing', /Galileo/]]) {
    const bad = analyse(simulate({ scenario, seconds: 60, attackAt: 30 })).timeline.filter(x => x.state !== 'trusted')
    assert.ok(bad.length && bad.every(x => x.cause && x.action), scenario)
    assert.ok(bad.some(x => re.test(x.cause)), `${scenario}: ${bad.at(-1).cause}`)
  }
  assert.ok(analyse(simulate({ scenario: 'clean' })).timeline.every(x => x.cause == null))
})

test('phone in a metal pot: accuracy 6 m -> 45 m, or altitude disappearing, counts as satellites lost; a steady fix does not', async () => {
  const { satellitesLost } = await import('./checks.js')
  const good = { accuracyM: 6, alt: 80 }, six = Array(6).fill(good)
  assert.ok(!satellitesLost(six, 6).fired)
  assert.ok(satellitesLost([...six, ...Array(3).fill({ accuracyM: 45, alt: 80 })], 6).fired)
  assert.ok(satellitesLost([...six, ...Array(3).fill({ accuracyM: 8, alt: null })], 6).fired)
  assert.ok(!satellitesLost([...six, { accuracyM: 45, alt: 80 }], 6).fired) // one bad fix is not enough
  const live = [1, 2, 3, 4].map(k => ({ ...good, stamp: k * 3000, t: k * 3000 })), frozen = [5, 6, 7, 8, 9].map(k => ({ ...good, stamp: 12000, t: k * 3000 }))
  assert.ok(satellitesLost([...live, ...frozen], 6).fired) // same old fix handed back for 15 s
  assert.ok(!satellitesLost(live, 6).fired)
})

test('leaving a tunnel is not an impossible jump: speed is counted by when fixes were measured, not delivered', () => {
  // in the tunnel the browser hands back the same old fix every 2 s; on exit a new fix 1.2 km further on arrives
  const old = { lat: 54.9000, lon: 23.9000, stamp: 0 }, exit = { lat: 54.9108, lon: 23.9000, stamp: 62000 } // 1.2 km in 62 s ≈ 19 m/s
  const fixes = [{ ...old, t: 0 }, ...[2, 4, 6].map(s => ({ ...old, t: 60000 + s * 1000 - 2000 })), { ...exit, t: 66000 }]
  const r = impossibleJump(fixes)
  assert.equal(r.fired, false); assert.ok(r.value > 15 && r.value < 25, `${r.value} m/s`)
  assert.equal(impossibleJump(fixes.slice(0, -1)).detail, 'same fix repeated, no new measurement')
  // the old way (delivery times 2 s apart) would have said 1.2 km / 2 s = 599 m/s
  assert.ok(impossibleJump(fixes.map(({ stamp, ...f }) => f)).fired)
})
