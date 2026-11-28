import { impossibleJump, motionMismatch, bridge } from '../engine/checks.js'
import { verdict } from '../engine/verdict.js'
import { newDeviceKey, signReport } from '../engine/sign.js'

const vehicle = new URLSearchParams(location.search).has('vehicle') // phone.html?vehicle = mounted in a vehicle: enables the theft alarm
let key = null, seq = 0 // new key every session: reports cannot be linked over days
const fixes = [], accel = []
let lastFixAt = 0, goodAccuracy = null, lastTrusted = null, failures = 0
const $ = id => document.getElementById(id)
const TEXT = { trusted: 'GPS trusted', uncertain: 'uncertain', jammed: 'GPS jammed', spoofed: 'GPS faked' }
const outbox = [], showCamAlways = new URLSearchParams(location.search).has('camera')
let seen = [], stopCam = null // signed reports waiting for the network (RRT: "assume the network is down")

let sent = '', geoError = null
async function flush() {
  while (outbox.length) {
    const res = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(outbox[0]) })
    if (res.status >= 500) throw new Error('server down') // keep it for later
    sent = res.ok ? `Report sent ${new Date().toLocaleTimeString()}` : `Server refused the report: ${(await res.json().catch(() => ({}))).error ?? res.status}`
    outbox.shift() // sent, or rejected for good (4xx): never retry a rejected report forever
  }
}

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
  // Satellite fixes carry an altitude; Wi-Fi / cell-tower fixes do not. Altitude gone on the last 3 fixes = satellites lost,
  // the phone is only guessing from the network (this is what happens in a metal box near a Wi-Fi router).
  const networkOnly = fixes.length >= 6 && fixes.slice(-3).every(f => f.alt == null) && fixes.slice(0, -3).some(f => f.alt != null)
  const results = [
    { id: 'fix_lost', fired: lost || !!accuracyBad || networkOnly, detail: lost ? `no position for ${Math.round(lostFor)} s` : accuracyBad ? `accuracy fell to ${Math.round(last.accuracyM)} m` : networkOnly ? 'satellite fix lost, network position only' : '' },
    impossibleJump(fixes), motionMismatch(fixes, stillSeconds()),
  ]
  return verdict(results)
}

async function tick() {
  if (!fixes.length) { // never say "trusted" before the first real position
    $('dot').className = ''; $('dot').textContent = 'no position'
    $('why').textContent = !isSecureContext ? 'Location only works over https: open the https:// address.'
      : geoError?.code === 1 ? 'Location is blocked. Allow location for this site (browser site settings, and Location Services for the browser), then reload.'
      : 'Waiting for the first position… stand outdoors or at a window.'
    return
  }
  const v = evaluate(), where = v.state === 'trusted' ? fixes.at(-1) : lastTrusted // report from the last trusted position during an attack
  const moving = stillSeconds() === 0 && accel.length > 20
  $('dot').className = v.state; $('dot').textContent = TEXT[v.state]
  $('light').className = v.light; $('light').textContent = v.text + (v.cause ? ` · ${v.cause}. ${v.action}.` : '')
  const b = v.state === 'trusted' ? null : bridge(lastTrusted, Date.now(), moving)
  $('bridge').textContent = b ? `Estimated position: last trusted fix ${b.ageS} s ago, within about ${b.radiusM} m` : ''
  $('why').textContent = v.results.filter(r => r.fired).map(r => r.detail).join(' · ') || 'All checks pass.'
  if (v.state === 'trusted' && fixes.at(-1)) lastTrusted = fixes.at(-1)
  if (!where) return
  $('cam-btn').hidden = !(showCamAlways || v.state !== 'trusted' || stopCam)
  outbox.push(await signReport({ lat: where.lat, lon: where.lon, state: v.state, fired: v.fired, vehicle, moving, seen,
    fake: v.fired.includes('impossible_jump') ? { lat: fixes.at(-1).lat, lon: fixes.at(-1).lon } : null, t: Date.now(), seq: ++seq }, key))
  if (outbox.length > 600) outbox.shift() // ≈30 min of reports; the server drops older ones anyway
  try { await flush(); $('queue').textContent = sent } catch { $('queue').textContent = `Offline: ${outbox.length} reports saved, sent when the network returns` }
}

$('start').onclick = async () => {
  $('start').remove()
  key = await newDeviceKey()
  // keep the screen on: a locked phone stops the page, and the test (phone shut in a box) would silently end
  const keepAwake = () => navigator.wakeLock?.request('screen').catch(() => {})
  keepAwake(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake() })
  if (typeof DeviceMotionEvent?.requestPermission === 'function') await DeviceMotionEvent.requestPermission().catch(() => {}) // iPhone
  addEventListener('devicemotion', e => {
    const a = e.accelerationIncludingGravity; if (!a) return
    accel.push({ t: Date.now(), g: Math.hypot(a.x, a.y, a.z) }); if (accel.length > 600) accel.shift()
  })
  // Ask for a fresh position every few seconds. (watchPosition goes quiet when a phone lies still,
  // which would look like a lost fix.) Repeated timeouts = signal really lost, e.g. phone in a metal tin.
  const onFix = p => {
    lastFixAt = Date.now(); failures = 0; geoError = null
    const f = { t: p.timestamp, lat: p.coords.latitude, lon: p.coords.longitude, accuracyM: p.coords.accuracy, alt: p.coords.altitude }
    if (!fixes.length || f.t !== fixes.at(-1).t) { fixes.push(f); if (fixes.length > 120) fixes.shift() }
    if (f.accuracyM < 50) goodAccuracy = goodAccuracy ? Math.min(goodAccuracy, f.accuracyM) : f.accuracyM
  }
  const poll = () => navigator.geolocation.getCurrentPosition(onFix, e => { failures++; geoError = e }, { enableHighAccuracy: true, maximumAge: 0, timeout: 8000 })
  poll(); setInterval(poll, 3000)
  setInterval(tick, 3000)
}

// Camera assist: only when the user taps it; detection runs on the phone, only equipment names are sent
$('cam-btn').onclick = async () => {
  if (stopCam) { stopCam(); stopCam = null; seen = []; $('cam').hidden = true; $('cam-btn').textContent = 'Camera assist'; return }
  $('cam').hidden = false; $('cam-info').textContent = 'Loading detector…'
  try {
    const { startCamera } = await import('./camera.js')
    stopCam = await startCamera($('cam-video'), $('cam-canvas'), i => { seen = i.seen; $('cam-info').textContent = `${i.ms} ms per frame · seen: ${i.seen.join(', ') || 'no equipment'} · people are blacked out` })
    $('cam-btn').textContent = 'Stop camera'
  } catch (e) { $('cam-info').textContent = `Camera unavailable: ${e.message}` }
}
