import { impossibleJump, motionMismatch, bridge, satellitesLost } from '../engine/checks.js'
import qrcode from 'qrcode-generator'
import { verdict } from '../engine/verdict.js'
import { newDeviceKey, signReport } from '../engine/sign.js'

const vehicle = new URLSearchParams(location.search).has('vehicle') // phone.html?vehicle = mounted in a vehicle: enables the theft alarm
let key = null, seq = 0 // new key every session: reports cannot be linked over days
const fixes = [], accel = []
let lastFixAt = 0, goodAccuracy = null, lastTrusted = null, failures = 0
const $ = id => document.getElementById(id)
const TEXT = { trusted: 'You’re trusted', uncertain: 'Check needed', jammed: 'Signal lost', spoofed: 'Position faked' }
const history = [] // what happened on this phone, for the proof: [{ state, from, cause, attr }]
let attribution = null
const outbox = [], showCamAlways = new URLSearchParams(location.search).has('camera')
// phone.html?demo adds a labelled stage fallback: pretend the signal is lost. Its reports go to the simulation layer only, never to real data.
const demo = new URLSearchParams(location.search).has('demo'); let simLoss = false
let seen = [], stopCam = null // signed reports waiting for the network (RRT: "assume the network is down")

let sent = '', geoError = null
async function flush() {
  while (outbox.length) {
    const res = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(outbox[0]) })
    if (res.status >= 500) throw new Error('server down') // keep it for later
    const body = await res.json().catch(() => ({}))
    if (res.ok) attribution = body.attribution
    sent = res.ok ? `Report sent ${new Date().toLocaleTimeString()}` : `Server refused the report: ${body.error ?? res.status}`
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
  const gone = satellitesLost(fixes, goodAccuracy)
  const results = [
    { id: 'fix_lost', fired: simLoss || lost || gone.fired, detail: simLoss ? 'SIMULATED signal loss (demo button)' : lost ? `no position for ${Math.round(lostFor)} s` : gone.detail },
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
  if (simLoss) v.cause = 'SIMULATED signal loss: demo button, not a real outage' // this text goes into the proof
  // one bad reading is not proof (an overpass does that too), but show it at once: amber "checking" until three in a row confirm it
  const lf = fixes.at(-1), early = v.state === 'trusted' && (failures >= 1 || (goodAccuracy != null && lf.accuracyM > Math.max(30, goodAccuracy * 3)) || (lf.alt == null && fixes.some(f => f.alt != null)))
  document.body.className = early ? 'uncertain' : v.state; $('dot').textContent = (simLoss ? 'SIMULATED · ' : '') + (early ? 'Checking signal…' : TEXT[v.state])
  if (v.state === 'trusted') attribution = null
  // the sentence that matters to the person holding the phone: is it me, or everyone here?
  $('light').textContent = early ? 'Signal got worse. Confirming before raising an alarm.' : v.state === 'trusted' ? 'Position and time check out.'
    : attribution?.verdict === 'regional' ? `It’s not you. ${attribution.text}`
    : attribution?.verdict === 'nearby' ? `A jammer is close to you, not regional. ${attribution.text}`
    : attribution?.verdict === 'local' ? `Only this device. ${attribution.text}`
    : `${v.cause}. Nobody else nearby to compare with yet.`
  $('action').textContent = v.action ? `${v.action}.` : ''
  const lastFix = fixes.at(-1)
  $('diag').textContent = `accuracy ${Math.round(lastFix.accuracyM)} m · altitude ${lastFix.alt == null ? 'no' : 'yes'} · last fix ${Math.round((Date.now() - lastFixAt) / 1000)} s ago`
  if (history.at(-1)?.state !== v.state) history.push({ state: v.state, from: Date.now(), cause: v.cause })
  if (attribution) history.at(-1).attr = attribution.text
  $('proof').hidden = false
  const b = v.state === 'trusted' ? null : bridge(lastTrusted, Date.now(), moving)
  $('bridge').textContent = b ? `Estimated position: last trusted fix ${b.ageS} s ago, within about ${b.radiusM} m` : ''
  $('why').textContent = v.results.filter(r => r.fired).map(r => r.detail).join(' · ') || 'All checks pass.'
  if (v.state === 'trusted' && fixes.at(-1)) lastTrusted = fixes.at(-1)
  $('cam-btn').hidden = !(showCamAlways || v.state !== 'trusted' || stopCam) // before the early exit: the camera matters most when there is no trusted position
  // the demo button may be pressed before the first trusted reading, so fall back to the latest position
  if (simLoss) { const where = lastTrusted ?? fixes.at(-1); fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ device: `SIMULATED-PHONE-${key.device.slice(0, 6)}`,
    lat: where.lat, lon: where.lon, state: v.state, fired: v.fired, simulated: true }) }).catch(() => {}); $('queue').textContent = 'SIMULATED report: simulation layer only'; return }
  if (!where) return
  outbox.push(await signReport({ lat: where.lat, lon: where.lon, state: v.state, fired: v.fired, vehicle, moving, seen,
    fake: v.fired.includes('impossible_jump') ? { lat: fixes.at(-1).lat, lon: fixes.at(-1).lon } : null, t: Date.now(), seq: ++seq }, key))
  if (outbox.length > 600) outbox.shift() // ≈30 min of reports; the server drops older ones anyway
  try { await flush(); $('queue').textContent = sent } catch { $('queue').textContent = `Offline: ${outbox.length} reports saved, sent when the network returns` }
}

$('start').onclick = async () => {
  $('start').remove()
  key = await newDeviceKey()
  if (demo) { $('sim-loss').hidden = false; $('sim-loss').onclick = () => { simLoss = !simLoss; $('sim-loss').textContent = simLoss ? 'End simulated signal loss' : 'Simulate signal loss'; tick() } }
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
    // every answer is kept, also a repeated one: a phone that keeps handing back the same old fix has lost its satellites
    const f = { t: Date.now(), stamp: p.timestamp, lat: p.coords.latitude, lon: p.coords.longitude, accuracyM: p.coords.accuracy, alt: p.coords.altitude }
    fixes.push(f); if (fixes.length > 120) fixes.shift()
    if (f.accuracyM < 50) goodAccuracy = goodAccuracy ? Math.min(goodAccuracy, f.accuracyM) : f.accuracyM
  }
  const poll = () => navigator.geolocation.getCurrentPosition(onFix, e => { failures++; geoError = e }, { enableHighAccuracy: true, maximumAge: 0, timeout: 8000 })
  poll(); setInterval(poll, 2000) // 2 s: a confirmed loss (three readings) shows in about 6 s, still longer than a motorway overpass
  setInterval(tick, 2000)
}

// Camera assist: only when the user taps it; detection runs on the phone, only equipment names are sent
$('cam-btn').onclick = async () => {
  if (stopCam) { stopCam(); stopCam = null; seen = []; $('cam').hidden = true; $('cam-btn').textContent = 'Camera assist'; return }
  $('cam').hidden = false; $('cam-info').textContent = 'Opening the camera… then loading the detector (a few seconds the first time)'
  try {
    const { startCamera } = await import('./camera.js')
    stopCam = await startCamera($('cam-video'), $('cam-canvas'), i => { seen = i.seen; $('cam-info').textContent = `${i.ms} ms per frame · seen: ${i.seen.join(', ') || 'no equipment'} · people are blacked out` })
    $('cam-btn').textContent = 'Stop camera'
  } catch (e) { $('cam-info').textContent = `Camera unavailable: ${e.message}` }
}

// Proof: a signed record of what this phone saw, with a QR code anyone can scan to check it
$('proof').onclick = async () => {
  // The server builds the record from the signed reports it received from this phone; we only prove which phone asks
  if (!key) { $('proof-out').textContent = 'Press Start first: the record is built from the reports this phone sends.'; return }
  $('proof-out').textContent = 'Signing…'
  try {
    const res = await fetch('/api/certificate', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(await signReport({ kind: 'certificate', t: Date.now() }, key)) })
    const cert = await res.json()
    if (!res.ok) { $('proof-out').textContent = `No record yet: ${cert.error ?? res.status}.`; return }
    const segments = cert.segments
    const url = `${location.origin}/verify.html?id=${res.headers.get('x-cert-id')}`, q = qrcode(0, 'M')
    q.addData(url); q.make()
    $('proof-out').innerHTML = `<div class="qr">${q.createSvgTag({ cellSize: 5, margin: 3 })}</div><p>Scan to check this record: ${segments.length} period(s), ${segments.filter(x => x.verdict === 'broken').length} with lost or faked signal.</p><a href="${url}" target="_blank">Open the check page</a>`
  } catch { $('proof-out').textContent = 'Could not reach the server. Try again when the network is back.' }
}
