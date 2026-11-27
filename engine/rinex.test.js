import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseRinexSnr, stationInterference } from './rinex.js'

const h = (txt, label) => txt.padEnd(60) + label
const f = v => v.toFixed(3).padStart(14) + '  '
function rinex3(n, snrAt) {
  const head = [h('     3.04           OBSERVATION DATA    M', 'RINEX VERSION / TYPE'), h('SAKI', 'MARKER NAME'),
    h('  3410000.0000  1580000.0000  5200000.0000', 'APPROX POSITION XYZ'), h('G    3 C1C L1C S1C', 'SYS / # / OBS TYPES'), h('', 'END OF HEADER')]
  const body = []
  for (let k = 0; k < n; k++) {
    body.push(`> 2026 11 10 14 ${String(Math.floor(k / 60)).padStart(2, '0')} ${String(k % 60).padStart(2, ' ')}.0000000  0  3`)
    for (const s of ['G01', 'G05', 'G12']) body.push(s + f(2e7) + f(1e8) + f(snrAt(k)))
  }
  return [...head, ...body].join('\n')
}
function rinex2(n, snrAt) {
  const head = [h('     2.11           OBSERVATION DATA    G (GPS)', 'RINEX VERSION / TYPE'), h('NIDA', 'MARKER NAME'), h('     3    C1    L1    S1', '# / TYPES OF OBSERV'), h('', 'END OF HEADER')]
  const body = []
  for (let k = 0; k < n; k++) {
    body.push(` 26 11 10 14 ${String(Math.floor(k / 60)).padStart(2, ' ')} ${String(k % 60).padStart(2, ' ')}.0000000  0  2G01G05`)
    for (let s = 0; s < 2; s++) body.push(f(2e7) + f(1e8) + f(snrAt(k)))
  }
  return [...head, ...body].join('\n')
}

test('RINEX 3 and 2.11: L1 strength read per epoch; a 2-minute 15 dB drop is found as one interference period', () => {
  const snr = k => (k >= 300 && k < 420 ? 30 : 45)
  for (const txt of [rinex3(600, snr), rinex2(600, snr)]) {
    const r = parseRinexSnr(txt)
    assert.equal(r.epochs.length, 600); assert.equal(r.epochs[0].snr, 45)
    const s = stationInterference(r.epochs)
    assert.equal(s.state, 'jammed'); assert.equal(s.periods.length, 1); assert.equal(s.periods[0].maxDrop, 15)
  }
  assert.equal(stationInterference(parseRinexSnr(rinex3(600, () => 45)).epochs).state, 'clean')
  assert.ok(Math.abs(parseRinexSnr(rinex3(10, () => 45)).position.lat - 54.32) < 0.01) // ECEF header → lat/lon
})
