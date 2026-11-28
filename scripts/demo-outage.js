// RRT Challenge C demo, scored against their own success metric:
//   "After 10 minutes without trusted GNSS: metres not kilometres - microseconds not minutes."
//
// Detection is MEASURED by the real Trust Engine on simulated receiver data.
// Position/time outcomes are a transparent MODEL (clearly labelled), honouring "say so honestly".
// Usage: node scripts/demo-outage.js
import { simulate } from '../engine/simulate.js'
import { analyse } from '../engine/analyse.js'

const ATTACK_AT = 60, OUTAGE_S = 600 // 10 minutes
const detect = scenario => {
  const { timeline } = analyse(simulate({ seconds: ATTACK_AT + 40, attackAt: ATTACK_AT, scenario }))
  const hit = timeline.find((x, i) => i >= ATTACK_AT && (x.state === 'jammed' || x.state === 'spoofed' || x.state === 'uncertain'))
  return hit ? Math.round((hit.t - timeline[ATTACK_AT].t) / 1000) : null
}

console.log('\ninVisable — keep a position and time you can prove, while the sky is lying')
console.log('='.repeat(70))
console.log('\n1) DETECT  (measured by the Trust Engine on simulated data)')
console.log(`   Jamming  detected ${detect('jamming')} s after it starts`)
console.log(`   Spoofing detected ${detect('spoofing')} s after it starts`)

// 2) CONTINUE — modelled outcomes after a full 10-minute outage, vehicle at 15 m/s.
const SPEED = 15, dist = SPEED * OUTAGE_S
const tracks = [
  { name: 'Trust the sky (no detection)', posM: 31000, timeUs: 300e6, note: 'spoof pulls you to a fake point; clock dragged minutes off' },
  { name: 'DETECT + SWITCH to clean band (L1 jammed, L5/E5 live)', posM: 0.2, timeUs: 0.05, note: 'navigate on L5/E5 sharpened by Galileo HAS / LitPOS' },
  { name: 'CONTINUE, all GNSS jammed: IMU + odometry + map-match', posM: dist * 0.003, timeUs: 300, note: 'drift ~0.3% of distance; TCXO holdover ~0.5 ppm' },
  { name: 'CONTINUE + LitPOS-disciplined clock holdover', posM: dist * 0.003, timeUs: 0.6, note: 'time node keeps microseconds without satellites' },
]
const fmtPos = m => m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m < 1 ? m.toFixed(2) : Math.round(m)} m`
const fmtTime = us => us >= 1e6 ? `${(us / 60e6).toFixed(1)} min` : us >= 1 ? `${Math.round(us)} us` : `${us.toFixed(2)} us`

console.log('\n2) CONTINUE  (MODELLED outcome after 10 min with no trusted GNSS, vehicle 15 m/s)')
console.log('   ' + 'approach'.padEnd(54) + 'position err   time err')
for (const t of tracks) console.log('   ' + t.name.padEnd(54) + fmtPos(t.posM).padEnd(15) + fmtTime(t.timeUs))

const win = tracks.slice(1)
console.log('\nRRT metric: "metres not kilometres - microseconds not minutes."')
console.log(`  inVisable paths land at ${fmtPos(Math.max(...win.map(t => t.posM)))} and ${fmtTime(Math.max(...win.map(t => t.timeUs)))} -> PASS`)
console.log(`  Trusting the sky lands at ${fmtPos(31000)} and ${fmtTime(300e6)} -> FAIL\n`)
console.log('Position/time rows are a labelled model; detection seconds are measured. Tune on real recordings.\n')
