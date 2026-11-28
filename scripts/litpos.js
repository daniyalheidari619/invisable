// LitPOS 2.0 (RRT Challenge B): run the Trust Engine on a state GNSS reference station's RINEX file.
// A fixed, known station is a ready-made interference sensor: it cannot move, so any C/N0 collapse or
// band-specific drop is interference, not the receiver. Output: an interference report a regulator can act on.
//
// Usage: node scripts/litpos.js [station.rnx]   (defaults to the synthetic sample)
import { readFileSync, existsSync } from 'node:fs'
import { parseRinexObs } from '../engine/rinex.js'
import { analyse } from '../engine/analyse.js'

const file = process.argv[2] || 'samples/litpos-sample.rnx'
if (!existsSync(file)) { console.error(`No such file: ${file}\nRun: node scripts/make-litpos-sample.js`); process.exit(1) }

const epochs = parseRinexObs(readFileSync(file, 'utf8'))
if (!epochs.length) { console.error('No observation epochs found. Is this a RINEX 3 OBS file?'); process.exit(1) }
const { timeline, summary } = analyse(epochs)
const iso = t => new Date(t).toISOString().slice(11, 19)
const NAME = { cn0_collapse: 'signal collapse', cn0_uniform: 'identical strength', doppler_range: 'Doppler vs range', band_jam: 'L1 down, L5 clean' }

// contiguous windows where the station did not see a trusted sky
const windows = []
for (const row of timeline) {
  if (row.state === 'trusted') { windows.length && (windows.at(-1).open = false); continue }
  const open = windows.at(-1)?.open
  if (open) { windows.at(-1).to = row.t; row.fired.forEach(f => windows.at(-1).signs.add(f)) }
  else windows.push({ from: row.t, to: row.t, open: true, signs: new Set(row.fired), worst: row.state })
  if (row.state === 'spoofed' || (row.state === 'jammed' && windows.at(-1).worst !== 'spoofed')) windows.at(-1).worst = row.state
}

const station = (readFileSync(file, 'utf8').match(/^(.+?)\s+MARKER NAME/m) || [, 'unknown'])[1].trim()
console.log(`\nLitPOS interference report — station ${station}`)
console.log(`File ${file} · ${epochs.length} epochs · ${iso(epochs[0].t)}–${iso(epochs.at(-1).t)} UTC`)
console.log(`Sky: ${summary.trusted}s trusted · ${summary.uncertain}s degraded · ${summary.jammed}s jammed · ${summary.spoofed}s spoofed`)
if (!windows.length) console.log('\nNo interference detected — clean sky throughout.')
else {
  console.log(`\n${windows.length} interference window(s):`)
  for (const w of windows) {
    const secs = Math.round((w.to - w.from) / 1000) + 1
    const advice = w.worst === 'uncertain' ? 'switch users to clean band (L5/E5)' : 'warn users: position/time not trustworthy, a human decides'
    console.log(`  ${iso(w.from)}–${iso(w.to)} (${secs}s) · ${w.worst.toUpperCase()} · ${[...w.signs].map(s => NAME[s] ?? s).join(', ')}`)
    console.log(`      -> ${advice}`)
  }
  console.log('\nOne station detects and warns. Locate the source by feeding several stations to engine/source.js.')
}
console.log('\nNote: SYNTHETIC sample unless you passed a real LitPOS RINEX file. Label real vs simulated in the demo.\n')
