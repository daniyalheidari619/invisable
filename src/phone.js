import { impossibleJump, motionMismatch } from '../engine/checks.js'
import { verdict } from '../engine/verdict.js'
import { newDeviceKey, signReport } from '../engine/sign.js'

const vehicle = new URLSearchParams(location.search).has('vehicle') // phone.html?vehicle = mounted in a vehicle: enables the theft alarm
let key = null, seq = 0 // new key every session: reports cannot be linked over days
const fixes = [], accel = []
let lastFixAt = 0, goodAccuracy = null, lastTrusted = null, failures = 0
const $ = id => document.getElementById(id)
const TEXT = { trusted: 'GPS trusted', uncertain: 'uncertain', jammed: 'GPS jammed', spoofed: 'GPS faked' }

function stillSeconds() {
  // phone counts as still if acceleration barely changed over the window
  const w = accel.filter(a => Date.now() - a.t < 30000)
  if (w.length < 20) return 0
  const m = w.reduce((s, a) => s + a.g, 0) / w.length, sd = Math.sqrt(w.reduce((s, a) => s + (a.g - m) ** 2, 0) / w.length)
  return sd < 0.25 ? (Date.now() - w[0].t) / 1000 : 0
}

function evaluate() {
  const now = Date.now(), last = fixes.at(-1)
  const lostFor = lastFixAt ? (now - lastFixAt) / 1000 : 0
  const lost = failures >= 2 && lostFor > 10
  const accuracyBad = last && goodAccuracy && last.accuracyM > Math.max(100, goodAccuracy * 5)
  const results = [
    { id: 'fix_lost', fired: lost || !!accuracyBad, detail: lost ? `no position for ${Math.round(lostFor)} s` : accuracyBad ? `accuracy fell to ${Math.round(last.accuracyM)} m` : '' },
    impossibleJump(fixes), motionMismatch(fixes, stillSeconds()),
  ]
  return verdict(results)
}

async function tick() {
  const v = evaluate(), where = v.state === 'trusted' ? fixes.at(-1) : lastTrusted // report from the last trusted position during an attack
  $('dot').className = v.state; $('dot').textContent = TEXT[v.state]
  $('why').textContent = v.results.filter(r => r.fired).map(r => r.detail).join(' · ') || 'All checks pass.'
  if (v.state === 'trusted' && fixes.at(-1)) lastTrusted = fixes.at(-1)
  if (!where) return
  try {
    const report = await signReport({ lat: where.lat, lon: where.lon, state: v.state, fired: v.fired, vehicle, moving: stillSeconds() === 0 && accel.length > 20,
      fake: v.fired.includes('impossible_jump') ? { lat: fixes.at(-1).lat, lon: fixes.at(-1).lon } : null, t: Date.now(), seq: ++seq }, key)
    await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report) })
  } catch { /* offline: next tick tries again */ }
}

$('start').onclick = async () => {
  $('start').remove()
  key = await newDeviceKey()
  if (typeof DeviceMotionEvent?.requestPermission === 'function') await DeviceMotionEvent.requestPermission().catch(() => {}) // iPhone
  addEventListener('devicemotion', e => {
    const a = e.accelerationIncludingGravity; if (!a) return
    accel.push({ t: Date.now(), g: Math.hypot(a.x, a.y, a.z) }); if (accel.length > 600) accel.shift()
  })
  // Ask for a fresh position every few seconds. (watchPosition goes quiet when a phone lies still,
  // which would look like a lost fix.) Repeated timeouts = signal really lost, e.g. phone in a metal tin.
  const onFix = p => {
    lastFixAt = Date.now(); failures = 0
    const f = { t: p.timestamp, lat: p.coords.latitude, lon: p.coords.longitude, accuracyM: p.coords.accuracy }
    if (!fixes.length || f.t !== fixes.at(-1).t) { fixes.push(f); if (fixes.length > 120) fixes.shift() }
    if (f.accuracyM < 50) goodAccuracy = goodAccuracy ? Math.min(goodAccuracy, f.accuracyM) : f.accuracyM
  }
  const poll = () => navigator.geolocation.getCurrentPosition(onFix, () => { failures++ }, { enableHighAccuracy: true, maximumAge: 0, timeout: 8000 })
  poll(); setInterval(poll, 3000)
  setInterval(tick, 3000)
}
