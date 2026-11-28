import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseRinexObs } from './rinex.js'

// Minimal RINEX 3 OBS: two systems, SNR + pseudorange on L1 and L5, two epochs (one clean, one L1-jammed).
const H = (l, label) => l.padEnd(60) + label
const pad = v => v == null ? ' '.repeat(16) : v.toFixed(3).padStart(14) + '  '
const sat = (prn, c1, s1, c5, s5) => prn + pad(c1) + pad(s1) + pad(c5) + pad(s5)
const rnx = [
  H('     3.04           OBSERVATION DATA    M', 'RINEX VERSION / TYPE'),
  H('G    4 C1C S1C C5Q S5Q', 'SYS / # / OBS TYPES'),
  H('E    4 C1C S1C C5Q S5Q', 'SYS / # / OBS TYPES'),
  H('', 'END OF HEADER'),
  '> 2026 11 10 14 00    0.0  0  2',
  sat('G01', 2.1e7, 45.0, 2.2e7, 43.0),
  sat('E11', 2.3e7, 46.0, 2.4e7, 44.0),
  '> 2026 11 10 14 00    1.0  0  2',
  sat('G01', 2.1e7, 17.0, 2.2e7, 43.0),   // L1 jammed, L5 clean
  sat('E11', 2.3e7, 16.0, 2.4e7, 44.0),
].join('\n')

test('RINEX: parses epochs, satellites, bands and C/N0', () => {
  const epochs = parseRinexObs(rnx)
  assert.equal(epochs.length, 2)
  // one entry per satellite per band (L1 + L5) = 4 entries for 2 satellites
  assert.equal(epochs[0].sats.length, 4)
  const l1 = epochs[0].sats.find(s => s.id === 'GPS-01' && s.band === 'L1')
  const l5 = epochs[0].sats.find(s => s.id === 'GPS-01' && s.band === 'L5')
  assert.ok(l1 && l5, 'GPS-01 present on L1 and L5')
  assert.equal(l1.system, 'GPS')
  assert.equal(l1.cn0, 45)
  assert.equal(l5.cn0, 43)
  assert.equal(epochs[0].sats.find(s => s.id === 'Galileo-11').system, 'Galileo')
  // second epoch: L1 jammed, L5 stays clean -> band-specific jamming is visible
  assert.equal(epochs[1].sats.find(s => s.id === 'GPS-01' && s.band === 'L1').cn0, 17)
  assert.equal(epochs[1].sats.find(s => s.id === 'GPS-01' && s.band === 'L5').cn0, 43)
})
