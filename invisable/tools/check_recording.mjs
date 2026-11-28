// Check a GnssLogger recording from the command line: verdict per second, checks fired, signals present, and OSNMA if installed.
// Usage: npm run check -- path/to/gnss_log.txt
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { parseGnssLogger } from '../engine/gnsslogger.js'
import { analyse } from '../engine/analyse.js'

const file = process.argv[2]
if (!file) { console.error('usage: npm run check -- <gnsslogger file>'); process.exit(1) }
const { epochs, fixes } = parseGnssLogger(readFileSync(file, 'utf8'))
if (!epochs.length) { console.error('No raw satellite measurements in this file (GnssLogger: enable Raw).'); process.exit(1) }
const { timeline, summary } = analyse(epochs)
const count = {}; timeline.flatMap(x => x.fired).forEach(f => { count[f] = (count[f] ?? 0) + 1 })
const signals = {}; epochs.forEach(e => e.sats.forEach(s => { signals[s.system] = Math.max(signals[s.system] ?? 0, e.sats.filter(x => x.system === s.system).length) }))
const bands = [...new Set(epochs.flatMap(e => e.sats.map(s => s.band)))]
console.log(`${file}: ${summary.total} s, ${fixes.length} position fixes`)
console.log(`verdict: ${summary.trusted} s trusted · ${summary.uncertain} s uncertain · ${summary.jammed} s jammed · ${summary.spoofed} s spoofed`)
console.log(`checks fired (seconds): ${JSON.stringify(count)}`)
console.log(`advice: ${[...new Set(timeline.map(x => x.advice).filter(Boolean))].join(', ') || 'none'}`)
console.log(`signals (max satellites at once): ${JSON.stringify(signals)} · bands: ${bands.join(', ')}`)
console.log(`AGC present: ${epochs.some(e => e.sats.some(s => s.agcDb != null))} · Galileo nav messages: ${/^Nav,.*,6,/m.test(readFileSync(file, 'utf8'))}`)
const py = new URL('./.venv/bin/python', import.meta.url).pathname
if (existsSync(py)) {
  try { execFileSync(py, [new URL('./osnma_check.py', import.meta.url).pathname, file, '--out', '/tmp/osnma.json'], { stdio: 'ignore', timeout: 300000 }); console.log('OSNMA:', readFileSync('/tmp/osnma.json', 'utf8')) }
  catch (e) { console.log('OSNMA: could not run (' + e.message.split('\n')[0] + ')') }
} else console.log('OSNMA: OSNMAlib not installed (see README)')
