// Generate a SYNTHETIC RINEX 3 observation file for a LitPOS state station (RRT Challenge B).
// Clearly labelled synthetic: nothing here is real station data. Two interference windows:
//   60–119 s  L1/E1 jammed, L5/E5 stays clean  -> "detect -> switch to L5"
//   150–179 s all bands jammed                 -> red: a human decides
// Usage: node scripts/make-litpos-sample.js  (writes samples/litpos-sample.rnx)
import { writeFileSync, mkdirSync } from 'node:fs'

const CODES = ['C1C', 'S1C', 'C5Q', 'S5Q']            // pseudorange + SNR on L1 and L5
const SATS = [...Array(5)].map((_, i) => `G0${i + 1}`).concat([...Array(5)].map((_, i) => `E0${i + 1}`))
const base = SATS.map((_, i) => 42 + (i % 5) * 1.4)    // per-sat clean C/N0, varies by "elevation"
const pr = SATS.map((_, i) => 2.1e7 + i * 1.3e5)
const pad14 = v => v == null ? ' '.repeat(16) : v.toFixed(3).padStart(14) + '  '
const H = (l, label) => l.padEnd(60) + label

const lines = [
  H('     3.04           OBSERVATION DATA    M (MIXED)', 'RINEX VERSION / TYPE'),
  H('inVisable           SYNTHETIC - NOT REAL  20261110 000000 UTC', 'PGM / RUN BY / DATE'),
  H('NIDA (SIMULATED LITPOS STATION)', 'MARKER NAME'),
  H('G  ' + String(CODES.length).padStart(3) + ' ' + CODES.join(' '), 'SYS / # / OBS TYPES'),
  H('E  ' + String(CODES.length).padStart(3) + ' ' + CODES.join(' '), 'SYS / # / OBS TYPES'),
  H('', 'END OF HEADER'),
]

for (let k = 0; k < 180; k++) {
  const l1Jam = k >= 60 && k < 120, allJam = k >= 150 && k < 180
  lines.push(`> 2026 11 10 14 00  ${k.toFixed(1).padStart(5)}  0 ${String(SATS.length).padStart(2)}`)
  SATS.forEach((prn, i) => {
    const jitter = (Math.sin(k * 0.7 + i) * 0.6)
    const s1 = allJam ? 13 + jitter : l1Jam ? 16 + jitter : base[i] + jitter        // L1 SNR
    const s5 = allJam ? 14 + jitter : base[i] - 1.5 + jitter                        // L5 SNR (clean during L1-only jam)
    lines.push(prn + pad14(pr[i] + k * 1.1) + pad14(s1) + pad14(pr[i] + 0.9e5 + k * 1.1) + pad14(s5))
  })
}

mkdirSync('samples', { recursive: true })
writeFileSync('samples/litpos-sample.rnx', lines.join('\n') + '\n')
console.log('Wrote samples/litpos-sample.rnx  (SYNTHETIC LitPOS station, 180 s, two interference windows)')
