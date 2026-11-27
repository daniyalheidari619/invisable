import { test } from 'node:test'
import assert from 'node:assert/strict'
import { simulate } from './simulate.js'
import { cn0Collapse, cn0Uniform, dopplerRangeMismatch, clockJump, impossibleJump, motionMismatch } from './checks.js'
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
