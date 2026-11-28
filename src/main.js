import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'

// Cesium ion token from .env (VITE_CESIUM_ION_TOKEN). Left empty in the cloud, where a proxy adds it.
Cesium.Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_ION_TOKEN || undefined

const KAUNAS = { lon: 23.9120, lat: 54.8972 }
setInterval(() => { document.getElementById('clock').textContent = new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC' }, 1000)
const COLORS = { trusted: '#22b8dd', uncertain: '#ffd24a', jammed: '#ff4d55', spoofed: '#c03cff' }
const NAMES = { cn0_collapse: 'signal collapse', cn0_uniform: 'identical signal strength', doppler_range: 'Doppler vs distance', clock_jump: 'clock jump', fix_lost: 'position lost', impossible_jump: 'impossible jump', motion_mismatch: 'moved while still', time_offset: 'satellite time off', band_jam: 'L1 jammed, L5/E5 clean' }
// RRT Challenge C ladder wording shown on each alert
const LABEL = { uncertain: 'Degraded — switch to clean band', jammed: 'Jammed — stop or hand to a human', spoofed: 'Spoofed — stop or hand to a human' }

const viewer = new Cesium.Viewer('globe', {
  baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false,
  navigationHelpButton: false, animation: false, timeline: false, fullscreenButton: false,
  // plain OpenStreetMap first, so the map works even without a valid Cesium token; Sentinel-2 + 3D are added on top below
  baseLayer: new Cesium.ImageryLayer(new Cesium.OpenStreetMapImageryProvider({ url: 'https://tile.openstreetmap.org/' }), { brightness: 0.45, saturation: 0.2 }),
})
try {
  // Copernicus Sentinel-2 imagery (Cesium ion asset 3954), world terrain and 3D buildings need the Cesium ion token
  viewer.imageryLayers.add(Cesium.ImageryLayer.fromProviderAsync(Cesium.IonImageryProvider.fromAssetId(3954), { brightness: 0.55, saturation: 0.35, contrast: 1.15 })) // dimmed so detections stand out
  viewer.scene.setTerrain(Cesium.Terrain.fromWorldTerrain())
  viewer.scene.primitives.add(await Cesium.createOsmBuildingsAsync({ style: new Cesium.Cesium3DTileStyle({ color: "color('#8fa3b8', 0.55)" }) }))
} catch (e) {
  console.warn('Cesium ion unavailable', e)
  document.getElementById('status').insertAdjacentHTML('afterend', ' <span style="color:#f0c04a">· Cesium token missing or invalid: plain map only (check .env)</span>')
}
viewer.camera.setView({
  destination: Cesium.Cartesian3.fromDegrees(KAUNAS.lon, KAUNAS.lat - 0.04, 4200),
  orientation: { heading: 0, pitch: Cesium.Math.toRadians(-45), roll: 0 },
})

// Live areas from the report server
const shown = new Map()
function drawCells(cells) {
  const keys = new Set(cells.map(c => c.key))
  for (const [k, e] of shown) if (!keys.has(k)) { viewer.entities.remove(e); shown.delete(k) }
  for (const c of cells) {
    const color = Cesium.Color.fromCssColorString(COLORS[c.state])
    let e = shown.get(c.key)
    if (!e) {
      e = viewer.entities.add({ rectangle: { coordinates: Cesium.Rectangle.fromDegrees(c.west, c.south, c.east, c.north),
        classificationType: Cesium.ClassificationType.BOTH } })
      shown.set(c.key, e)
    }
    e.rectangle.material = color.withAlpha(c.state === 'trusted' ? 0.18 : 0.45)
  }
  const bad = cells.filter(c => c.state !== 'trusted')
  document.getElementById('status').textContent = `${mode === 'sim' ? 'SIMULATION' : 'Real phones'} · ${cells.reduce((s, c) => s + c.devices, 0)} devices in ${cells.length} areas`
  document.getElementById('alerts').innerHTML = bad.length ? bad.map(c =>
    `<div class="alert ${c.state}"><b>${LABEL[c.state]}</b> · ${c.affected} of ${c.devices} devices<br><span class="muted">${c.checks.map(id => NAMES[id] ?? id).join(', ')}</span></div>`).join('')
    : '<p class="muted">No attacks detected.</p>'
}
const stream = new EventSource('/api/stream')
// Real data is the default view; the simulation is a separate layer you switch to
let mode = 'real', last = null
const render = () => { if (!last) return; const l = last[mode]; drawCells(l.cells); drawIntel(l.campaigns, l.alarms); drawSource(l.source) }
function setMode(m) {
  mode = m; document.body.classList.toggle('sim', m === 'sim')
  document.getElementById('mode-real').classList.toggle('on', m === 'real'); document.getElementById('mode-sim').classList.toggle('on', m === 'sim')
  document.getElementById('sim-tools').hidden = m !== 'sim'
  if (track) track.show = m === 'real'
  if (truthE) truthE.show = m === 'sim'
  document.getElementById('aircraft-tools').hidden = m !== 'real'; if (m === 'sim' && aircraftE.length) hideAircraft()
  render()
}
stream.onmessage = m => { last = JSON.parse(m.data); render() }
stream.onerror = () => { document.getElementById('status').textContent = 'Kaunas · report server offline (npm run server)' }

// Module 7 + 9 panels: campaigns and theft alarms
function drawIntel(campaigns, alarms) {
  document.getElementById('campaigns').innerHTML = campaigns.map(c => `<div class="campaign"><b>${c.name}</b> · ${c.incidents} areas, ${c.devices} devices<br>
    <span class="muted">${c.fakePosition ? `All pushed to the same fake position ${c.fakePosition.lat.toFixed(3)}, ${c.fakePosition.lon.toFixed(3)}` : 'Simultaneous jamming'}<br>
    ${c.checks.map(id => NAMES[id] ?? id).join(', ')}</span></div>`).join('')
  document.getElementById('alarms').innerHTML = alarms.map(a => `<div class="theft"><b>Possible theft</b> · vehicle ${a.device}<br>
    <span class="muted">${a.reason}. Last trusted area ${a.lastTrustedArea ?? 'unknown'} · ${new Date(a.at).toLocaleTimeString()}. A person confirms before calling police.</span></div>`).join('')
}

// Demo: simulated devices. Every simulated report is marked so it is never mistaken for real data.
document.getElementById('mode-real').onclick = () => setMode('real')
document.getElementById('mode-sim').onclick = () => setMode('sim')
const post = r => fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...r, simulated: true }) })
async function simulateArea(centre, prefix, state, fired, fake) {
  for (let i = 0; i < 4; i++) await post({ device: `SIMULATED-${prefix}${i}`, lat: centre.lat + (Math.random() - .5) * 0.004, lon: centre.lon + (Math.random() - .5) * 0.006, state, fired, fake })
}
const AREAS = [{ lat: 54.8985, lon: 23.917 }, { lat: 54.9105, lon: 23.94 }, { lat: 54.889, lon: 23.885 }]
document.getElementById('sim-jam').onclick = async () => {
  // a hidden jammer; phones spread over Kaunas are affected if they are within ~900 m of it
  const jammer = { lat: 54.894 + Math.random() * 0.012, lon: 23.895 + Math.random() * 0.04 }
  showTruth(jammer); let n = 0; const sends = []
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    const lat = 54.899 + i * 0.006, lon = 23.915 + j * 0.011
    const d = Math.hypot((lat - jammer.lat) * 111320, (lon - jammer.lon) * 64000)
    for (let k = 0; k < 3; k++) sends.push(post({ device: `SIMULATED-J${n++}`, lat: lat + (Math.random() - .5) * 0.002, lon: lon + (Math.random() - .5) * 0.003,
      state: d < 900 ? 'jammed' : 'trusted', fired: d < 900 ? ['cn0_collapse'] : [] }))
  }
  await Promise.all(sends) // all at once, so the map updates in about a second
}
document.getElementById('sim-spoof').onclick = async () => { // same fake point at sea in two areas = one campaign
  const sea = { lat: 55.25, lon: 20.4 }
  await simulateArea(AREAS[1], 'S', 'spoofed', ['cn0_uniform', 'doppler_range'], sea)
  await simulateArea(AREAS[2], 'T', 'spoofed', ['cn0_uniform', 'clock_jump'], { lat: 55.2505, lon: 20.4008 })
}
document.getElementById('sim-theft').onclick = async () => {
  const at = { lat: 54.8930, lon: 23.9250 }
  await post({ device: 'SIMULATED-TRUCK-LT482', ...at, state: 'trusted', fired: [], vehicle: true, moving: false })
  await post({ device: 'SIMULATED-TRUCK-LT482', lat: at.lat + .0005, lon: at.lon + .0008, state: 'jammed', fired: ['fix_lost'], vehicle: true, moving: true })
}

// Module 8: demo certificate for a simulated trip with one jammed segment
document.getElementById('make-cert').onclick = async () => {
  document.getElementById('cert-out').innerHTML = '<p class="muted">Signing…</p>'
  const cert = await (await fetch('/api/certificate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
    vehicle: 'SIMULATED LT-482', trip: 'Kaunas depot to Garliava', segments: [
      { from: '22:05', to: '02:13', verdict: 'verified' },
      { from: '02:14', to: '02:31', verdict: 'broken', reasons: ['jamming signature', 'GNSS lost while moving'] },
      { from: '02:31', to: '02:40', verdict: 'verified' }] }) })).json()
  const blob = new Blob([JSON.stringify(cert, null, 2)], { type: 'application/json' })
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'trip-certificate.json' }); a.click()
  const seg = cert.trip?.segments ?? cert.segments ?? []
  document.getElementById('cert-out').innerHTML = `<div class="campaign" style="border-left-color:#3ddc97"><b>Signed trip certificate</b> · SIMULATED LT-482<br>
    ${seg.map(x => `<span style="color:${x.verdict === 'verified' ? '#3ddc97' : '#ff4d55'}">■</span> ${x.from}–${x.to} ${x.verdict}${x.reasons?.length ? ` <span class="muted">(${x.reasons.join(', ')})</span>` : ''}`).join('<br>')}
    <br><span class="muted">Saved as trip-certificate.json (Ed25519 signature). Open <a href="/verify.html" target="_blank">Verify</a> and drop the file in: valid. Change one character: invalid.</span></div>`
}

// Guided 5-step pitch demo: drives the existing controls, captions each step, ends on the optical backbone.
const cap = document.getElementById('demo-caption')
const wait = ms => new Promise(r => setTimeout(r, ms))
const click = id => document.getElementById(id)?.click()
async function guidedDemo() {
  const btn = document.getElementById('guided'); btn.disabled = true
  const steps = [
    { t: '1 / 5 · Real sky — every position is trusted (green)', run: () => setMode('real') },
    { t: '2 / 5 · A hidden jammer appears — inVisable locates the region', run: () => { setMode('sim'); click('sim-jam') } },
    { t: '3 / 5 · A spoofing campaign — many phones pushed to one fake point', run: () => click('sim-spoof') },
    { t: '4 / 5 · Sign tamper-proof evidence — trip certificate + STIX 2.1 bundle', run: () => click('make-cert') },
    { t: '5 / 5 · Deliver the proof over light — opening the optical backbone', run: () => window.open('/optical.html?jam=1', '_blank') },
  ]
  cap.hidden = false
  for (const s of steps) { cap.textContent = s.t; try { s.run() } catch (e) { console.warn(e) } await wait(s === steps.at(-1) ? 1200 : 3800) }
  cap.textContent = 'Demo complete — a position and time you can prove, even while the sky is lying.'
  await wait(4000); cap.hidden = true; btn.disabled = false
}
document.getElementById('guided').onclick = guidedDemo
// Deep link for the backup recording: /?autodemo=1 runs the guided demo on load.
if (new URLSearchParams(location.search).get('autodemo')) setTimeout(guidedDemo, 1500)

// Module 6: check an Android GnssLogger recording second by second
import { parseGnssLogger } from '../engine/gnsslogger.js'
import { analyse } from '../engine/analyse.js'
import { simulate } from '../engine/simulate.js'

let track = null
function showAnalysis(epochs, label, fixes = []) {
  if (!epochs.length) { document.getElementById('analysis').innerHTML = '<p class="muted">No satellite measurements found in this file.</p>'; return }
  const { timeline, summary } = analyse(epochs)
  drawTrack(fixes, timeline)
  const W = 270, H = 60, maxC = Math.max(50, ...timeline.map(x => x.medianCn0))
  const pts = timeline.map((x, i) => `${(i / Math.max(1, timeline.length - 1)) * W},${H - (x.medianCn0 / maxC) * (H - 12)}`).join(' ')
  const bars = timeline.map((x, i) => `<rect x="${(i / timeline.length) * W}" y="${H - 8}" width="${W / timeline.length + 0.5}" height="8" fill="${COLORS[x.state]}"/>`).join('')
  const fired = [...new Set(timeline.flatMap(x => x.fired))].map(id => NAMES[id] ?? id)
  const advice = [...new Set(timeline.map(x => x.advice).filter(Boolean))]
  document.getElementById('analysis').innerHTML = `<p><b>${label}</b> · ${summary.total} s</p>
    <svg width="${W}" height="${H}" style="background:#0b1220;border-radius:4px"><polyline points="${pts}" fill="none" stroke="#e8eef7" stroke-width="1.5"/>${bars}</svg>
    <p class="muted small">line: median signal strength · bar: verdict per second</p>
    <p>${summary.trusted} s trusted · ${summary.uncertain} s uncertain · ${summary.jammed} s jammed · ${summary.spoofed} s spoofed</p>
    ${fired.length ? `<p class="muted">Checks that fired: ${fired.join(', ')}</p>` : ''}
    ${advice.length ? `<p><b>Advice:</b> ${advice.join(' · ')}</p>` : ''}
    <p class="muted small">green = trusted · amber = degraded but usable · red = stop relying on it, a human decides</p>`
}
document.getElementById('log').onchange = async e => {
  const f = e.target.files[0]; if (!f) return
  const text = await f.text(), { epochs, fixes } = parseGnssLogger(text); setMode('real'); showAnalysis(epochs, f.name, fixes)
  checkOsnma(text)
}
document.getElementById('demo-log').onclick = () => { setMode('sim'); showAnalysis(simulate({ scenario: 'spoofing', seconds: 90, attackAt: 45 }), 'SIMULATED spoofing recording') }

// The recording's own GPS positions, each coloured by the verdict of the nearest second
function drawTrack(fixes, timeline) {
  if (track) { viewer.entities.remove(track); track = null }
  const pts = fixes.filter(f => Number.isFinite(f.lat) && Number.isFinite(f.lon) && f.provider !== 'NLP')
  if (pts.length < 2 || !timeline.length) return
  const stateAt = t => timeline.reduce((best, x) => Math.abs(x.t - t) < Math.abs(best.t - t) ? x : best).state
  track = new Cesium.Entity()
  viewer.entities.add(track)
  for (let i = 1; i < pts.length; i++) viewer.entities.add({ parent: track, polyline: {
    positions: Cesium.Cartesian3.fromDegreesArray([pts[i - 1].lon, pts[i - 1].lat, pts[i].lon, pts[i].lat]),
    width: 6, clampToGround: true, material: Cesium.Color.fromCssColorString(COLORS[stateAt(pts[i].t)]) } })
  viewer.flyTo(track, { duration: 1.5 })
}

// Galileo OSNMA: are this recording's Galileo navigation messages cryptographically signed and verified?
async function checkOsnma(text) {
  const el = document.createElement('p'); el.className = 'muted'; el.textContent = 'Galileo OSNMA: checking signatures… (a few minutes of recording needed)'
  document.getElementById('analysis').append(el)
  if (!/^Nav,/m.test(text)) { el.textContent = 'Galileo OSNMA: no navigation messages in this recording (this phone does not provide them).'; return }
  try {
    const r = await (await fetch('/api/osnma', { method: 'POST', body: text })).json()
    el.className = r.ephemeris_authenticated?.length ? '' : 'muted'
    el.innerHTML = r.error ? `Galileo OSNMA: ${r.error}` : r.ephemeris_authenticated?.length
      ? `<b style="color:#3ddc97">✓ Galileo OSNMA</b>: navigation data of satellites E${r.ephemeris_authenticated.join(', E')} cryptographically verified`
      : r.osnma_present ? 'Galileo OSNMA: signatures received but not yet verified (record longer, at least 5–10 minutes)' : 'Galileo OSNMA: no OSNMA data found'
  } catch { el.textContent = 'Galileo OSNMA: server unavailable' }
}

// Source estimate: best guess + the circle that holds 68 % of the probability
let sourceE = null, truthE = null
function drawSource(src) {
  if (sourceE) { viewer.entities.remove(sourceE); sourceE = null }
  const panel = document.getElementById('source')
  if (!src) { panel.innerHTML = ''; return }
  sourceE = viewer.entities.add({ position: Cesium.Cartesian3.fromDegrees(src.lon, src.lat),
    ellipse: { semiMajorAxis: src.within68M, semiMinorAxis: src.within68M, material: Cesium.Color.fromCssColorString('#ffc94a').withAlpha(0.25),
      outline: true, outlineColor: Cesium.Color.fromCssColorString('#ffc94a'), height: 0 },
    point: { pixelSize: 12, color: Cesium.Color.fromCssColorString('#ffc94a'), outlineColor: Cesium.Color.BLACK, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY },
    label: { text: `Likely source (68 % within ${src.within68M} m)`, font: '600 14px system-ui', fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK,
      outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new Cesium.Cartesian2(0, -22), disableDepthTestDistance: Number.POSITIVE_INFINITY } })
  panel.innerHTML = `<div class="campaign" style="border-color:#ffc94a;background:rgba(255,201,74,.08)"><b>Likely jammer location</b><br>
    <span class="muted">${src.lat.toFixed(4)}, ${src.lon.toFixed(4)} · 68 % within ${src.within68M} m · affects about ${src.rangeM} m around it.
    Next step: RF direction finding or a camera check by the authority.</span></div>`
}
// Real aircraft: the same checks on ADS-B data (OpenSky), plus a jammer estimate from which aircraft are affected
let aircraftE = [], liveTimer = null
const AIR_BTN = { 'show-aircraft': 'Recorded aircraft (10 Nov)', 'live-aircraft': 'Live aircraft' }
async function showAircraft(url, btn) {
  const panel = document.getElementById('aircraft'), r = await (await fetch(url)).json()
  if (r.error) { panel.innerHTML = `<p class="muted">${r.error}</p>`; return false }
  aircraftE.forEach(e => viewer.entities.remove(e)); aircraftE = []
  for (const a of r.aircraft) aircraftE.push(viewer.entities.add({ position: Cesium.Cartesian3.fromDegrees(a.lon, a.lat, 10000),
    point: { pixelSize: a.state === 'trusted' ? 5 : 9, color: Cesium.Color.fromCssColorString(COLORS[a.state]), outlineColor: Cesium.Color.BLACK, outlineWidth: 1 },
    description: `${a.callsign}: ${a.state}${a.why.length ? ' · ' + a.why.join(', ') : ''}`,
    label: a.state === 'trusted' ? undefined : { text: a.callsign, font: '11px system-ui', fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK, outlineWidth: 3,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new Cesium.Cartesian2(0, -12), scaleByDistance: new Cesium.NearFarScalar(2e5, 1, 2e6, 0.4) } }))
  // one circle per interference zone; few aircraft or a wide circle = weak evidence
  const strong = e => e.affectedAircraft >= 10 && e.within68M <= 100e3
  r.estimates.forEach((e, i) => aircraftE.push(viewer.entities.add({ position: Cesium.Cartesian3.fromDegrees(e.lon, e.lat),
    ellipse: { semiMajorAxis: e.within68M, semiMinorAxis: e.within68M, material: Cesium.Color.fromCssColorString('#ffc94a').withAlpha(strong(e) ? 0.25 : 0.08), outline: true, outlineColor: Cesium.Color.fromCssColorString('#ffc94a'), height: 0 },
    label: { text: `Zone ${i + 1}${strong(e) ? '' : ' (weak)'}: source 68 % within ${Math.round(e.within68M / 1000)} km`, font: '600 13px system-ui', fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK, outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE } })))
  const n = s => r.aircraft.filter(a => a.state === s).length
  panel.innerHTML = `<div class="campaign"><b>Real aircraft · ${r.file}</b><br><span class="muted">${r.aircraft.length} aircraft: ${n('spoofed')} spoofed, ${n('jammed')} jammed, ${n('uncertain')} uncertain.
    Checks: impossible speed, GNSS vs barometric altitude, frozen position.</span>
    ${r.estimates.map((e, i) => `<br><b>Zone ${i + 1}</b>${strong(e) ? '' : ' <span class="muted">(weak)</span>'}: ${e.lat.toFixed(2)}, ${e.lon.toFixed(2)} · 68 % within ${Math.round(e.within68M / 1000)} km · ${e.affectedAircraft} aircraft affected`).join('')}</div>`
  Object.keys(AIR_BTN).forEach(id => { document.getElementById(id).textContent = id === btn ? 'Hide aircraft' : AIR_BTN[id] })
  return true
}
function hideAircraft() {
  aircraftE.forEach(e => viewer.entities.remove(e)); aircraftE = []; clearInterval(liveTimer); liveTimer = null
  document.getElementById('aircraft').innerHTML = ''; Object.entries(AIR_BTN).forEach(([id, t]) => { document.getElementById(id).textContent = t })
}
const flyBaltic = () => viewer.camera.flyTo({ destination: Cesium.Cartesian3.fromDegrees(22.5, 56, 1600000) }) // top-down over Lithuania, Kaliningrad and the Gulf of Finland
document.getElementById('show-aircraft').onclick = async e => {
  if (e.target.textContent === 'Hide aircraft') return hideAircraft()
  hideAircraft(); if (await showAircraft('/api/aircraft', 'show-aircraft')) flyBaltic()
}
document.getElementById('live-aircraft').onclick = async e => {
  if (e.target.textContent === 'Hide aircraft') return hideAircraft()
  hideAircraft(); document.getElementById('aircraft').innerHTML = '<p class="muted">Asking OpenSky…</p>'
  if (await showAircraft('/api/aircraft/live', 'live-aircraft')) { flyBaltic(); liveTimer = setInterval(() => showAircraft('/api/aircraft/live', 'live-aircraft'), 300000) }
}

function showTruth(p) { // simulation only: where the hidden jammer really was, to compare with the estimate
  if (truthE) viewer.entities.remove(truthE)
  truthE = viewer.entities.add({ position: Cesium.Cartesian3.fromDegrees(p.lon, p.lat), point: { pixelSize: 9, color: Cesium.Color.WHITE, disableDepthTestDistance: Number.POSITIVE_INFINITY },
    label: { text: 'SIMULATED jammer (truth)', font: '12px system-ui', fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK, outlineWidth: 3,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new Cesium.Cartesian2(0, 18), disableDepthTestDistance: Number.POSITIVE_INFINITY } })
}
