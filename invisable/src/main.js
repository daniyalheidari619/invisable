import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import qrcode from 'qrcode-generator'

// Cesium ion token from .env (VITE_CESIUM_ION_TOKEN). Left empty in the cloud, where a proxy adds it.
Cesium.Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_ION_TOKEN || undefined

const KAUNAS = { lon: 23.9120, lat: 54.8972 }
setInterval(() => { document.getElementById('clock').textContent = new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC' }, 1000)
const COLORS = { trusted: '#22b8dd', uncertain: '#ffd24a', jammed: '#ff4d55', spoofed: '#c03cff' }
const NAMES = { cn0_collapse: 'signal collapse', cn0_uniform: 'identical signal strength', doppler_range: 'Doppler vs distance', clock_jump: 'clock jump', fix_lost: 'position lost', impossible_jump: 'impossible jump', motion_mismatch: 'moved while still', time_offset: 'satellite time off', band_jam: 'L1 jammed, L5/E5 clean', gps_galileo_split: 'GPS spoofed, Galileo consistent', egnos_lost: 'EGNOS signal lost' }
const LABEL = { uncertain: 'Uncertain', jammed: 'GPS jamming', spoofed: 'GPS spoofing' }
// One card shape for every finding: the headline stays visible, the detail slides down on click
const card = (color, title, meta, body, open) => `<details class="card"${open ? ' open' : ''}><summary><i style="background:${COLORS[color] ?? color}"></i><b>${title}</b>${meta ? `<span>${meta}</span>` : ''}</summary><div class="body">${body}</div></details>`
// The live stream redraws these lists every few seconds: skip unchanged HTML and keep whatever the user opened or closed
const drawn = {}
function put(id, html) {
  if (drawn[id] === html) return
  const el = document.getElementById(id), was = [...el.querySelectorAll('details')].map(d => d.open)
  drawn[id] = el.innerHTML = html
  el.querySelectorAll('details').forEach((d, i) => { if (i < was.length) d.open = was[i] })
}

const viewer = new Cesium.Viewer('globe', {
  baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false,
  navigationHelpButton: false, animation: false, timeline: false, fullscreenButton: false,
  // plain OpenStreetMap first, so the map works even without a valid Cesium token; Sentinel-2 + 3D are added on top below
  // bundled Natural Earth imagery works with no internet (offline demo); online layers are added on top
  baseLayer: Cesium.ImageryLayer.fromProviderAsync(Cesium.TileMapServiceImageryProvider.fromUrl(Cesium.buildModuleUrl('Assets/Textures/NaturalEarthII')), { brightness: 0.6 }),
})
viewer.imageryLayers.add(new Cesium.ImageryLayer(new Cesium.OpenStreetMapImageryProvider({ url: 'https://tile.openstreetmap.org/' }), { brightness: 0.45, saturation: 0.2 }))
// Online layers load in the background: a slow or blocked map service must never hold up the buttons below (venue Wi-Fi)
;(async () => {
  try {
    // Copernicus Sentinel-2 imagery (Cesium ion asset 3954), world terrain and 3D buildings need the Cesium ion token
    // ion first: if it is unreachable (offline, bad token) this throws and the globe stays on the bundled imagery
    const sentinel2 = await Cesium.IonImageryProvider.fromAssetId(3954)
    viewer.imageryLayers.add(new Cesium.ImageryLayer(sentinel2, { brightness: 0.55, saturation: 0.35, contrast: 1.15 })) // dimmed so detections stand out
    viewer.scene.setTerrain(Cesium.Terrain.fromWorldTerrain())
    viewer.scene.primitives.add(await Cesium.createOsmBuildingsAsync({ style: new Cesium.Cesium3DTileStyle({ color: "color('#8fa3b8', 0.55)" }) }))
  } catch (e) {
    console.warn('Cesium ion unavailable', e)
    document.getElementById('status').insertAdjacentHTML('afterend', ' <span style="color:#f0c04a">· online map unavailable (offline or Cesium token): bundled map only</span>')
  }
})()
viewer.camera.setView({
  destination: Cesium.Cartesian3.fromDegrees(KAUNAS.lon, KAUNAS.lat - 0.04, 4200),
  orientation: { heading: 0, pitch: Cesium.Math.toRadians(-45), roll: 0 },
})

// Live areas from the report server
const shown = new Map()
// Neighbouring affected areas with the same verdict are one incident: one alert card, not one per ~1 km area
function incidents(bad) {
  const ij = c => c.key.split(':').map(Number), groups = [], seen = new Set()
  for (const c of bad) {
    if (seen.has(c.key)) continue
    const g = [c], stack = [c]; seen.add(c.key)
    while (stack.length) {
      const [i, j] = ij(stack.pop())
      for (const d of bad) { const [a, b] = ij(d); if (!seen.has(d.key) && d.state === c.state && Math.abs(a - i) <= 1 && Math.abs(b - j) <= 1) { seen.add(d.key); g.push(d); stack.push(d) } }
    }
    groups.push(g)
  }
  return groups.sort((x, y) => y.length - x.length)
}
// The server works on a grid of ~1 km squares; on the map each group of neighbouring squares with the same verdict is one circle that covers them
const circleOf = g => {
  const w = Math.min(...g.map(c => c.west)), e = Math.max(...g.map(c => c.east)), s = Math.min(...g.map(c => c.south)), n = Math.max(...g.map(c => c.north)), lat = (s + n) / 2
  return { lon: (w + e) / 2, lat, r: Math.hypot((e - w) * 111320 * Math.cos(lat * Math.PI / 180), (n - s) * 111320) / 2 }
}
const disc = (g, material, zIndex) => { const c = circleOf(g); return { position: Cesium.Cartesian3.fromDegrees(c.lon, c.lat),
  ellipse: { semiMajorAxis: c.r, semiMinorAxis: c.r, material, zIndex, classificationType: Cesium.ClassificationType.BOTH } } }
function drawCells(cells) {
  const groups = incidents(cells).map(g => [g[0].state + g.map(c => c.key).sort().join(), g]), keys = new Set(groups.map(x => x[0]))
  for (const [k, e] of shown) if (!keys.has(k)) { viewer.entities.remove(e); shown.delete(k) }
  for (const [k, g] of groups) if (!shown.has(k)) { const st = g[0].state // affected areas are drawn over the trusted ones
    shown.set(k, viewer.entities.add(disc(g, Cesium.Color.fromCssColorString(COLORS[st]).withAlpha(st === 'trusted' ? 0.18 : 0.45), st === 'trusted' ? 0 : 1))) }
  const bad = cells.filter(c => c.state !== 'trusted')
  document.getElementById('status').textContent = `${mode === 'sim' ? 'SIMULATION' : 'Real phones'} · ${cells.reduce((s, c) => s + c.devices, 0)} devices in ${cells.length} areas`
  put('alerts', bad.length ? incidents(bad).map(g => {
    const aff = g.reduce((s, c) => s + c.affected, 0), dev = g.reduce((s, c) => s + c.devices, 0), st = g[0].state
    const checks = [...new Set(g.flatMap(c => c.checks))], seen = [...new Set(g.flatMap(c => c.seen ?? []))], note = g.find(c => c.note)?.note
    return card(st, LABEL[st], `${aff} of ${dev} devices`, `${g.length > 1 ? `${g.length} areas · ` : ''}${checks.map(id => NAMES[id] ?? id).join(', ')}${seen.length ? `<br>Camera assist: ${seen.join(', ')} seen` : ''}${note ? `<br>${note}` : ''}`) }).join('')
    : '<p class="muted">No attacks detected.</p>')
}
// A phone that was cut off reports late, so its outage is already over when it reaches the map: draw the area striped for 30 minutes
const past = new Map()
function drawPast(events) {
  const recent = events.filter(e => e.cell && Date.now() - e.to < 1800000), keys = new Set(recent.map(e => e.cell))
  for (const [k, e] of past) if (!keys.has(k)) { viewer.entities.remove(e); past.delete(k) }
  for (const e of recent) if (!past.has(e.cell)) past.set(e.cell, viewer.entities.add({
    position: Cesium.Cartesian3.fromDegrees((e.west + e.east) / 2, (e.south + e.north) / 2),
    label: { text: `${e.state === 'jammed' ? 'Signal lost' : LABEL[e.state] ?? e.state} ${new Date(e.from).toLocaleTimeString()}–${new Date(e.to).toLocaleTimeString()}`, font: '13px sans-serif', showBackground: true,
      heightReference: Cesium.HeightReference.CLAMP_TO_GROUND, disableDepthTestDistance: Number.POSITIVE_INFINITY },
    ellipse: disc([e], new Cesium.StripeMaterialProperty({ evenColor: Cesium.Color.fromCssColorString(COLORS[e.state] ?? COLORS.jammed).withAlpha(0.55), oddColor: Cesium.Color.TRANSPARENT, repeat: 8 }), 2).ellipse }))
}
const stream = new EventSource('/api/stream')
// Real data is the default view; the simulation is a separate layer you switch to
let mode = 'real', last = null
const render = () => { if (!last) return; const l = last[mode]; drawCells(l.cells); drawIntel(l.campaigns, l.alarms); drawSource(l.source); drawStations(l.stations ?? []); drawPast(l.events ?? []) }
function setMode(m) {
  mode = m; document.body.classList.toggle('sim', m === 'sim')
  document.getElementById('mode-real').classList.toggle('on', m === 'real'); document.getElementById('mode-sim').classList.toggle('on', m === 'sim')
  document.getElementById('sim-tools').hidden = m !== 'sim'
  if (track) track.show = m === 'real'
  if (truthE) truthE.show = m === 'sim'
  if (m === 'real') clearTruck()
  detectionE.forEach(e => { e.show = !simDetections || m === 'sim' }) // simulated imagery never shows on the real map
  document.getElementById('aircraft-tools').hidden = m !== 'real'; if (m === 'sim' && aircraftE.length) hideAircraft()
  render()
}
stream.onmessage = m => { last = JSON.parse(m.data); render() }
stream.onerror = () => { document.getElementById('status').textContent = 'Kaunas · report server offline (npm run server)' }

// Module 7 + 9 panels: campaigns and theft alarms
function drawIntel(campaigns, alarms) {
  put('campaigns', campaigns.map(c => card('spoofed', c.name, `${c.incidents} areas, ${c.devices} devices`,
    `${c.fakePosition ? `All pushed to the same fake position ${c.fakePosition.lat.toFixed(3)}, ${c.fakePosition.lon.toFixed(3)}` : 'Simultaneous jamming'}<br>${c.checks.map(id => NAMES[id] ?? id).join(', ')}`)).join(''))
  lastAlarms = alarms
  const ev = last?.[mode]?.events ?? [], hms = t => new Date(t).toLocaleTimeString()
  put('events', ev.length ? `<details class="fold"><summary><b>Recent phone events</b><small>${ev.length}</small></summary>` + [...ev].reverse().map(e =>
    `<div class="row"><i style="background:${COLORS[e.state] ?? COLORS.jammed}"></i><span><b>Phone ${e.device}…</b> ${e.state === 'jammed' ? 'signal lost (jamming or blocked sky)' : LABEL[e.state] ?? e.state} · ${hms(e.from)}–${hms(e.to)} (${Math.round((e.to - e.from) / 1000)} s)${e.late ? '<br><span class="muted">reports were saved on the phone and arrived after it reconnected</span>' : ''}</span></div>`).join('') + '</details>' : '')
  put('alarms', alarms.map(a => {
    const seen = a.lat != null && detections.length && (!simDetections || mode === 'sim') ? Object.entries(nearby(detections, a)).map(([k, n]) => `${n} ${k}`).join(', ') : ''
    // alarms are the one thing an operator must not miss: their detail starts open
    return card('jammed', a.cargo ? `Vehicle went dark · ${a.cargo}` : 'Possible theft', a.device, `${a.reason}. Last trusted area ${a.lastTrustedArea ?? 'unknown'} · ${new Date(a.at).toLocaleTimeString()}.
    ${a.attribution ? `<br><b>${a.attribution.verdict === 'regional' ? 'Regional interference' : a.attribution.verdict === 'nearby' ? 'Jammer near this vehicle (not regional)' : a.attribution.verdict === 'local' ? 'Local: this vehicle only' : 'Cause unclear'}</b> · ${a.attribution.text}` : ''}
    ${seen ? `<br>Imagery within 2 km: ${seen}` : ''}<br>Automatic: ${a.attribution?.verdict === 'regional' ? 'logged as regional interference, no action against the vehicle' : a.attribution?.verdict === 'nearby' ? 'operator alerted, a jammer is operating near this vehicle (not regional), trip segment marked broken' : a.attribution?.verdict === 'local' ? 'operator alerted, trip segment marked broken (local cause)' : 'operator alerted, cause still unclear'}.`, true) }).join(''))
}

// Imagery detections (FlyPix AI export, GeoJSON): what is on the ground near an alarm
import { parseDetections, nearby } from '../engine/imagery.js'
let detections = [], detectionE = [], lastAlarms = [], simDetections = false
function showDetections(list, label) {
  detectionE.forEach(e => viewer.entities.remove(e)); detections = list; simDetections = label.startsWith('SIMULATED')
  detectionE = list.map(d => viewer.entities.add({ position: Cesium.Cartesian3.fromDegrees(d.lon, d.lat),
    point: { pixelSize: 7, color: Cesium.Color.fromCssColorString('#3ddc97'), outlineColor: Cesium.Color.BLACK, outlineWidth: 1, heightReference: Cesium.HeightReference.CLAMP_TO_GROUND, disableDepthTestDistance: Number.POSITIVE_INFINITY },
    label: { text: d.label, font: '11px system-ui', fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK, outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      pixelOffset: new Cesium.Cartesian2(0, -12), heightReference: Cesium.HeightReference.CLAMP_TO_GROUND, disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(2e3, 1, 2e4, 0) } }))
  const by = {}; list.forEach(d => { by[d.label] = (by[d.label] ?? 0) + 1 })
  document.getElementById('imagery-out').innerHTML = list.length ? `<p class="muted">${label}: ${Object.entries(by).map(([k, n]) => `${n} ${k}`).join(', ')}</p>` : ''
  drawIntel([], lastAlarms); render()
}
document.getElementById('imagery-file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return
  try { showDetections(parseDetections(JSON.parse(await f.text())), f.name) } catch { document.getElementById('imagery-out').innerHTML = '<p class="muted">Not a GeoJSON file.</p>' }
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
// a tracked vehicle goes dark while vehicles around it keep a clean signal
const DUMP = { lat: 54.9585, lon: 23.8010 }
// SIMULATED truck drawn on the map: it drives in with a full signal, the driver's jammer comes on, the signal fades and the truck disappears
let truckE = [], truckTimer = null
function clearTruck() { clearInterval(truckTimer); truckE.forEach(e => viewer.entities.remove(e)); truckE = [] }
// The road it drives: 1.3 km of a real road north-west of Kaunas, [lon, lat] from OpenStreetMap (via OSRM), so the truck never cuts across fields or the river
const ROAD = [[23.79897, 54.94792], [23.79915, 54.94846], [23.79925, 54.94871], [23.79938, 54.94893], [23.79999, 54.94995], [23.8003, 54.95045], [23.80117, 54.95222], [23.80206, 54.954], [23.80311, 54.95521], [23.80353, 54.95585], [23.80403, 54.95687], [23.80477, 54.95844], [23.80505, 54.95927], [23.80452, 54.95934]]
// position [lon, lat] at fraction k (0 = start, 1 = end) of a road given as [lon, lat] points
function along(road, k) {
  const m = road.slice(1).map((p, i) => Math.hypot((p[0] - road[i][0]) * 64000, (p[1] - road[i][1]) * 111320))
  let d = k * m.reduce((a, b) => a + b), i = 0; while (i < m.length - 1 && d > m[i]) d -= m[i++]
  const f = Math.min(1, d / m[i]), a = road[i], b = road[i + 1]
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
}
const onRoad = k => Cesium.Cartesian3.fromDegrees(...along(ROAD, k))
function driveTruck(onDark) {
  clearTruck()
  const C = Cesium.Color, far = Number.POSITIVE_INFINITY, at = onRoad
  const label = (text, dy) => ({ text, font: '600 13px system-ui', fillColor: C.WHITE, outlineColor: C.BLACK, outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new Cesium.Cartesian2(0, dy), disableDepthTestDistance: far })
  // the jammed area travels with the truck; a screen-size disc, since the camera does not move during this step
  const jam = viewer.entities.add({ position: at(0), show: false, point: { pixelSize: 90, color: C.fromCssColorString(COLORS.jammed).withAlpha(0.3), outlineColor: C.fromCssColorString(COLORS.jammed), outlineWidth: 1, disableDepthTestDistance: far } })
  const truck = viewer.entities.add({ position: at(0), point: { pixelSize: 13, outlineColor: C.BLACK, outlineWidth: 2, disableDepthTestDistance: far }, label: label('', -20) })
  truckE = [jam, truck]
  const t0 = Date.now(), DRIVE = 3500, FADE = 3000 // done inside the 7 s per step of the self-playing demo
  truckTimer = setInterval(() => {
    const t = Date.now() - t0, f = Math.max(0, (t - DRIVE) / FADE), bars = Math.round(4 * (1 - Math.min(1, f))) // f: 0 = full signal, 1 = gone
    truck.position = jam.position = at(Math.min(1, t / (DRIVE + FADE))); jam.show = f > 0
    truck.label.text = `SIMULATED LT-219 · ${f > 0 ? 'jammer on · ' : ''}signal ${'▮'.repeat(bars)}${'▯'.repeat(4 - bars)}`
    truck.point.color = C.fromCssColorString(f === 0 ? COLORS.trusted : f < 0.6 ? COLORS.uncertain : COLORS.jammed).withAlpha(1 - Math.min(1, f) * 0.85)
    if (f < 1) return
    clearTruck() // gone dark: only the last known position is left
    truckE = [viewer.entities.add({ position: at(1), point: { pixelSize: 13, color: C.TRANSPARENT, outlineColor: C.fromCssColorString(COLORS.jammed), outlineWidth: 2, disableDepthTestDistance: far }, label: label('SIMULATED LT-219 went dark here', -20) })]
    onDark()
  }, 50)
}
document.getElementById('sim-waste').onclick = async () => {
  const ll = p => ({ lat: p[1], lon: p[0] }), from = ll(ROAD[0]), to = ll(ROAD.at(-1))
  // seen from the east, so the road runs left to right above the tour card
  viewer.camera.flyTo({ duration: 1.5, destination: Cesium.Cartesian3.fromDegrees(23.8347, 54.9537, 1500), orientation: { heading: Cesium.Math.toRadians(270), pitch: Cesium.Math.toRadians(-40) } })
  // other fleet vehicles passing nearby keep a clean signal: evidence that the loss is this truck, not regional interference
  await Promise.all([0, 1, 2, 3].map(i => post({ device: `SIMULATED-FLEET-${i}`, lat: DUMP.lat + (i - 1.5) * 0.004, lon: DUMP.lon + (i % 2 ? 0.006 : -0.006), state: 'trusted', fired: [] })))
  await post({ device: 'SIMULATED-TRUCK-LT219', ...from, state: 'trusted', fired: [], vehicle: true, moving: true })
  // the alarm is raised at the moment the truck goes dark on the map, not before
  driveTruck(() => post({ device: 'SIMULATED-TRUCK-LT219', ...to, state: 'jammed', fired: ['fix_lost'], vehicle: true, moving: true }))
}
document.getElementById('sim-theft').onclick = async () => {
  const at = { lat: 54.8930, lon: 23.9250 }
  await post({ device: 'SIMULATED-TRUCK-LT482', ...at, state: 'trusted', fired: [], vehicle: true, moving: false })
  await post({ device: 'SIMULATED-TRUCK-LT482', lat: at.lat + .0005, lon: at.lon + .0008, state: 'jammed', fired: ['fix_lost'], vehicle: true, moving: true })
}

// Module 8: demo certificate for a simulated trip with one jammed segment
document.getElementById('make-cert').onclick = async () => {
  document.getElementById('cert-out').innerHTML = '<p class="muted">Signing…</p>'
  // the server only signs trips it built itself: this one is its fixed, marked SIMULATED demo trip
  const cert = await (await fetch('/api/certificate/demo', { method: 'POST' })).json()
  const blob = new Blob([JSON.stringify(cert, null, 2)], { type: 'application/json' })
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'trip-certificate.json' }); a.click()
  const seg = cert.trip?.segments ?? cert.segments ?? []
  document.getElementById('cert-out').innerHTML = card('#3ddc97', 'Signed trip certificate', 'SIMULATED LT-482', `
    ${seg.map(x => `<span style="color:${x.verdict === 'verified' ? '#3ddc97' : '#ff4d55'}">■</span> ${x.from}–${x.to} ${x.verdict}${x.reasons?.length ? ` <span class="muted">(${x.reasons.join(', ')})</span>` : ''}`).join('<br>')}
    <br><span class="muted">Saved as trip-certificate.json (Ed25519 signature). Open <a href="/verify.html" target="_blank">Verify</a> and drop the file in: valid. Change one character: invalid.</span>`, true)
}

// Module 6: check an Android GnssLogger recording second by second
import { parseGnssLogger } from '../engine/gnsslogger.js'
import { analyse } from '../engine/analyse.js'
import { simulate } from '../engine/simulate.js'

let track = null
function showAnalysis(epochs, label, fixes = [], fake = []) {
  if (!epochs.length) { document.getElementById('analysis').innerHTML = '<p class="muted">No satellite measurements found in this file.</p>'; return }
  const { timeline, summary } = analyse(epochs)
  drawTrack(fixes, timeline, fake)
  const W = 270, H = 60, maxC = Math.max(50, ...timeline.map(x => x.medianCn0))
  const pts = timeline.map((x, i) => `${(i / Math.max(1, timeline.length - 1)) * W},${H - (x.medianCn0 / maxC) * (H - 12)}`).join(' ')
  const bars = timeline.map((x, i) => `<rect x="${(i / timeline.length) * W}" y="${H - 8}" width="${W / timeline.length + 0.5}" height="8" fill="${COLORS[x.state]}"/>`).join('')
  const fired = [...new Set(timeline.flatMap(x => x.fired))].map(id => NAMES[id] ?? id)
  const advice = [...new Set(timeline.map(x => x.advice).filter(Boolean))]
  const signals = [...new Set(epochs.flatMap(e => e.sats.map(s => s.system)))]
  const diag = [...new Set(timeline.filter(x => x.cause).map(x => `${x.cause} → ${x.action}`))]
  document.getElementById('analysis').innerHTML = `<p><b>${label}</b> · ${summary.total} s</p>
    ${advice.length ? `<p><b>Advice:</b> ${advice.join(' · ')}</p>` : ''}
    <svg width="${W}" height="${H}" style="background:#0b1220;border-radius:4px"><polyline points="${pts}" fill="none" stroke="#e8eef7" stroke-width="1.5"/>${bars}</svg>
    <p>${summary.trusted} s trusted · ${summary.uncertain} s uncertain · ${summary.jammed} s jammed · ${summary.spoofed} s spoofed</p>
    ${diag.length ? `<p><b>Automatic diagnosis:</b> ${diag.join(' · ')}</p>` : ''}
    <details class="fold"><summary><b>Details</b></summary>
    ${fired.length ? `<p class="muted">Checks that fired: ${fired.join(', ')}</p>` : ''}
    <p class="muted small">Signals in this recording: ${signals.join(', ')}</p>
    <p class="muted small">Chart: the line is the median signal strength, the bar is the verdict per second. Green = trusted · amber = degraded but usable · red = not usable; cause and response are worked out automatically.</p></details>`
}
document.getElementById('log').onchange = async e => {
  const f = e.target.files[0]; if (!f) return
  const text = await f.text(), { epochs, fixes } = parseGnssLogger(text); setMode('real'); showAnalysis(epochs, f.name, fixes)
  checkOsnma(text)
}
// SIMULATED drive along a street in central Kaunas, [lon, lat] from OpenStreetMap (via OSRM): one fix per second, about 10 m/s
const STREET = [[23.90986, 54.89919], [23.91194, 54.89911], [23.91521, 54.89898], [23.91744, 54.89888], [23.91866, 54.89882], [23.92097, 54.89872], [23.92169, 54.8987], [23.92324, 54.89864], [23.92368, 54.89862]]
document.getElementById('demo-log').onclick = () => {
  setMode('sim')
  const ep = simulate({ scenario: 'gps-spoofing', seconds: 90, attackAt: 45 }), n = ep.length - 1
  const fixes = ep.map((e, k) => { const [lon, lat] = along(STREET, k / n); return { t: e.t, lat, lon } })
  // where the faked GPS claims the phone is: it peels away from the street once the spoofer is on
  const fake = fixes.slice(45).map((f, k) => ({ lat: f.lat + k * k * 0.0000012, lon: f.lon - k * 0.00004 }))
  showAnalysis(ep, 'SIMULATED GPS-only spoofing recording', fixes, fake)
}

// The recording's own GPS positions, each coloured by the verdict of the nearest second
// What each stretch of the track means, in words on the map
const TRACK = { trusted: 'Signal trusted', uncertain: 'Degraded but usable', jammed: 'Jammed: no position', spoofed: 'Spoofed: position faked' }
let trackTimer = null
function drawTrack(fixes, timeline, fake = []) {
  clearInterval(trackTimer)
  if (track) { viewer.entities.values.filter(e => e.parent === track).forEach(e => viewer.entities.remove(e)); viewer.entities.remove(track); track = null }
  const pts = fixes.filter(f => Number.isFinite(f.lat) && Number.isFinite(f.lon) && f.provider !== 'NLP')
  if (pts.length < 2 || !timeline.length) return
  const C = Cesium.Color, far = Number.POSITIVE_INFINITY, pos = p => Cesium.Cartesian3.fromDegrees(p.lon, p.lat)
  const at = t => timeline.reduce((best, x) => Math.abs(x.t - t) < Math.abs(best.t - t) ? x : best)
  const text = (t, dy) => ({ text: t, font: '600 13px system-ui', fillColor: C.WHITE, outlineColor: C.BLACK, outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new Cesium.Cartesian2(0, dy), disableDepthTestDistance: far })
  const dot = (p, color, size, label, dy = 18) => viewer.entities.add({ parent: track, position: pos(p), point: { pixelSize: size, color, outlineColor: C.BLACK, outlineWidth: 2, disableDepthTestDistance: far }, label: text(label, dy) })
  track = new Cesium.Entity()
  viewer.entities.add(track)
  for (let i = 1; i < pts.length; i++) viewer.entities.add({ parent: track, polyline: {
    positions: Cesium.Cartesian3.fromDegreesArray([pts[i - 1].lon, pts[i - 1].lat, pts[i].lon, pts[i].lat]),
    width: 7, clampToGround: true, material: C.fromCssColorString(COLORS[at(pts[i].t).state]) } })
  // a label where the verdict changes and stays changed (3 s or more), so the colours explain themselves; the first six only
  dot(pts[0], C.WHITE, 8, 'Start')
  let n = 0
  for (let i = 1; i < pts.length - 2 && n < 6; i++) { const x = at(pts[i].t)
    if (x.state !== at(pts[i - 1].t).state && at(pts[i + 2].t).state === x.state) { n++; dot(pts[i], C.fromCssColorString(COLORS[x.state]), 10, `${TRACK[x.state]}${x.advice ? ` · ${x.advice}` : ''}`) } }
  if (fake.length > 1) { // simulation only
    viewer.entities.add({ parent: track, polyline: { positions: fake.map(pos), width: 4, clampToGround: true, material: new Cesium.PolylineDashMaterialProperty({ color: C.fromCssColorString(COLORS.spoofed), dashLength: 14 }) } })
    dot(fake.at(-1), C.fromCssColorString(COLORS.spoofed), 8, 'Where the faked GPS says it is', -18)
  }
  // the phone itself replays the recording along the track in about 8 s
  const phone = dot(pts[0], C.WHITE, 14, '', -22), t0 = Date.now()
  trackTimer = setInterval(() => {
    const i = Math.min(pts.length - 1, Math.floor((Date.now() - t0) / 8000 * pts.length)), st = at(pts[i].t).state
    phone.position = pos(pts[i]); phone.point.color = C.fromCssColorString(COLORS[st]); phone.label.text = `Phone · ${st}`
    if (i === pts.length - 1) clearInterval(trackTimer)
  }, 80)
  // frame the whole track from the south, tilted 45°
  const lats = pts.map(p => p.lat), lons = pts.map(p => p.lon), lat = (Math.min(...lats) + Math.max(...lats)) / 2, lon = (Math.min(...lons) + Math.max(...lons)) / 2
  const h = Math.max(600, 1.3 * Math.hypot((Math.max(...lons) - Math.min(...lons)) * 64000, (Math.max(...lats) - Math.min(...lats)) * 111320))
  viewer.camera.flyTo({ duration: 1.5, destination: Cesium.Cartesian3.fromDegrees(lon, lat - h / 111320, h), orientation: { pitch: Cesium.Math.toRadians(-45) } })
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
  if (!src) return put('source', '')
  sourceE = viewer.entities.add({ position: Cesium.Cartesian3.fromDegrees(src.lon, src.lat),
    ellipse: { semiMajorAxis: src.within68M, semiMinorAxis: src.within68M, material: Cesium.Color.fromCssColorString('#ffc94a').withAlpha(0.25),
      outline: true, outlineColor: Cesium.Color.fromCssColorString('#ffc94a'), height: 0 },
    point: { pixelSize: 12, color: Cesium.Color.fromCssColorString('#ffc94a'), outlineColor: Cesium.Color.BLACK, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY },
    label: { text: `Likely source (68 % within ${src.within68M} m)`, font: '600 14px system-ui', fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK,
      outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new Cesium.Cartesian2(0, -22), disableDepthTestDistance: Number.POSITIVE_INFINITY } })
  put('source', card('#ffc94a', 'Likely jammer location', `within ${src.within68M} m`, `${src.lat.toFixed(4)}, ${src.lon.toFixed(4)} · 68 % within ${src.within68M} m · affects about ${src.rangeM} m around it.
    Next step: RF direction finding or a camera check by the authority.`, true))
}
// Real aircraft: the same checks on ADS-B data (OpenSky), plus a jammer estimate from which aircraft are affected
let aircraftE = [], liveTimer = null
import { parseCsv, analyseAircraft, locateSourcesFromAircraft, fromStateVectors } from '../engine/aircraft.js'
const AIR_BTN = { 'show-aircraft': 'Recorded aircraft (10 Nov)', 'live-aircraft': 'Live aircraft' }
async function showAircraft(url, btn) {
  const panel = document.getElementById('aircraft'), r = typeof url === 'string' ? await (await fetch(url)).json() : url
  if (r.error) { panel.innerHTML = `<p class="muted">${r.error}</p>`; return false }
  aircraftE.forEach(e => viewer.entities.remove(e)); aircraftE = []
  for (const a of r.aircraft) aircraftE.push(viewer.entities.add({ position: Cesium.Cartesian3.fromDegrees(a.lon, a.lat, 10000),
    point: { pixelSize: a.state === 'trusted' ? 5 : 9, color: Cesium.Color.fromCssColorString(COLORS[a.state]), outlineColor: Cesium.Color.BLACK, outlineWidth: 1 },
    description: `${a.callsign}: ${a.state}${a.why.length ? ' · ' + a.why.join(', ') : ''}`,
    label: a.state !== 'spoofed' ? undefined : { text: a.callsign, font: '11px system-ui', fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK, outlineWidth: 3,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new Cesium.Cartesian2(0, -12), scaleByDistance: new Cesium.NearFarScalar(2e5, 1, 2e6, 0.4) } }))
  // one circle per interference zone; few aircraft or a wide circle = weak evidence
  const strong = e => e.affectedAircraft >= 10 && e.within68M <= 100e3
  r.estimates.forEach((e, i) => aircraftE.push(viewer.entities.add({ position: Cesium.Cartesian3.fromDegrees(e.lon, e.lat),
    ellipse: { semiMajorAxis: e.within68M, semiMinorAxis: e.within68M, material: Cesium.Color.fromCssColorString('#ffc94a').withAlpha(strong(e) ? 0.25 : 0.08), outline: true, outlineColor: Cesium.Color.fromCssColorString('#ffc94a'), height: 0 },
    label: { text: `Zone ${i + 1}${strong(e) ? '' : ' (weak)'}`, font: '600 13px system-ui', pixelOffset: new Cesium.Cartesian2(0, -14), fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK, outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE } })))
  const n = s => r.aircraft.filter(a => a.state === s).length
  panel.innerHTML = card('spoofed', 'Real aircraft', `${r.aircraft.length} aircraft`, `${r.file}<br>${n('spoofed')} spoofed, ${n('jammed')} jammed, ${n('uncertain')} uncertain.
    Checks: impossible speed, GNSS vs barometric altitude, frozen position.
    ${r.estimates.map((e, i) => `<br><b>Zone ${i + 1}</b>${strong(e) ? '' : ' (weak)'}: ${e.lat.toFixed(2)}, ${e.lon.toFixed(2)} · 68 % within ${Math.round(e.within68M / 1000)} km · ${e.affectedAircraft} aircraft affected`).join('')}`, true)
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
// the recorded CSV can also be opened in the browser (online, where the server has no data file)
document.getElementById('air-csv').onchange = async e => {
  const f = e.target.files[0]; if (!f) return
  const a = analyseAircraft(parseCsv(await f.text()))
  hideAircraft(); if (await showAircraft({ file: f.name, aircraft: a, estimates: locateSourcesFromAircraft(a) }, 'show-aircraft')) flyBaltic()
}
document.getElementById('live-aircraft').onclick = async e => {
  if (e.target.textContent === 'Hide aircraft') return hideAircraft()
  hideAircraft(); document.getElementById('aircraft').innerHTML = '<p class="muted">Asking OpenSky…</p>'
  if (await showAircraft(await liveAircraft(), 'live-aircraft')) { flyBaltic(); liveTimer = setInterval(async () => showAircraft(await liveAircraft(), 'live-aircraft'), 300000) }
}
// OpenSky blocks most cloud servers, so when the server cannot reach it this browser asks OpenSky itself and runs the same checks here
let liveRows = []
async function liveAircraft() {
  const viaServer = await fetch('/api/aircraft/live').then(r => r.json(), () => ({ error: 'server unreachable' }))
  if (!viaServer.error) return viaServer
  try {
    const r = await fetch('https://opensky-network.org/api/states/all?lamin=52&lomin=14&lamax=61&lomax=31', { signal: AbortSignal.timeout(20000) })
    if (!r.ok) throw new Error(`OpenSky answered ${r.status}`)
    const now = Date.now() / 1000
    /* keep 30 min of snapshots, as the server does */
    liveRows = [...liveRows.filter(x => now - x.snapshot_time < 1800), ...fromStateVectors(await r.json())]
    const a = analyseAircraft(liveRows)
    return { file: `live OpenSky, ${new Date().toISOString().slice(11, 16)} UTC (fetched by this browser)`, aircraft: a, estimates: locateSourcesFromAircraft(a) }
  } catch (err) { return { error: `Live feed unavailable (${err.message}). OpenSky may be busy or over its daily limit; the recorded aircraft still work.` } }
}

function showTruth(p) { // simulation only: where the hidden jammer really was, to compare with the estimate
  if (truthE) viewer.entities.remove(truthE)
  truthE = viewer.entities.add({ position: Cesium.Cartesian3.fromDegrees(p.lon, p.lat), point: { pixelSize: 9, color: Cesium.Color.WHITE, disableDepthTestDistance: Number.POSITIVE_INFINITY },
    label: { text: 'SIMULATED jammer (truth)', font: '12px system-ui', fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK, outlineWidth: 3,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new Cesium.Cartesian2(0, 18), disableDepthTestDistance: Number.POSITIVE_INFINITY } })
}

// zoom buttons (trackpads and some mice do not zoom the globe reliably)
const zoom = f => { const h = viewer.camera.positionCartographic.height; viewer.camera.zoomIn(h * f) }
document.getElementById('zoom-in').onclick = () => zoom(0.5)
document.getElementById('zoom-out').onclick = () => zoom(-1)
document.getElementById('zoom-home').onclick = () => viewer.camera.flyTo({ destination: Cesium.Cartesian3.fromDegrees(KAUNAS.lon, KAUNAS.lat - 0.04, 4200), orientation: { pitch: Cesium.Math.toRadians(-45) } })
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.key === '+' || e.key === '=') zoom(0.5); if (e.key === '-') zoom(-1) })

// Join by phone: scan the code, no address to type
{ const q = qrcode(0, 'M'); q.addData(`${location.origin}/phone.html`); q.make(); document.getElementById('join-qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }) }

// Tabs: one job at a time in the side panel
const showTab = t => {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t))
  document.querySelectorAll('section[data-tab]').forEach(sec => { sec.hidden = sec.dataset.tab !== t })
}
document.querySelectorAll('#tabs button').forEach(b => { b.onclick = () => showTab(b.dataset.tab) })
showTab('alerts')

// Guided demo: the pitch story in four clicks
let serverHasAircraft = false
fetch('/api/aircraft', { method: 'HEAD' }).then(r => { serverHasAircraft = r.ok }).catch(() => {})
const click = id => document.getElementById(id).click()
const STEPS = [
  ['Aircraft flag a real attack', 'real', 'Real attack, 10 Nov 2026. Aircraft over south Lithuania report impossible speeds and GPS altitudes kilometres off. inVisable flags them and places the interference source in the Kaliningrad region.',
    () => { setMode('real'); showTab('investigate'); serverHasAircraft ? click('show-aircraft') : click('air-csv') }, 'aircraft'],
  ['Phones find the jammer', 'sim', 'Aircraft only see interference from high up. On the ground, phones do: a hidden jammer in Kaunas. The network finds it to within a few hundred metres.',
    () => { if (aircraftE.length) hideAircraft(); setMode('sim'); showTab('alerts'); click('zoom-home'); click('sim-jam') }, 'source'],
  ['Inside one phone', 'sim', 'Follow the phone along the street: halfway, a cheap spoofer starts pulling its GPS position away (dashed line), but Galileo stays consistent. inVisable turns amber and advises "use Galileo only". The L5/E5 band gives an extra independent check.',
    () => { fetch('/api/sim/reset', { method: 'POST' }).catch(() => {}); if (truthE) { viewer.entities.remove(truthE); truthE = null } // the jammer of step 2 leaves the map
      showTab('investigate'); click('demo-log') }, 'analysis'],
  ['A vehicle goes dark', 'sim', 'Watch the truck: it drives with a full signal, then the driver switches a jammer on, the signal fades and it goes dark while moving. Four vehicles nearby still report normally, so this is not the regional interference the aircraft showed in step 1: the verdict is "this vehicle only" and an alarm is raised.',
    () => { showTab('alerts'); click('sim-waste') }, 'alarms'],
  ['Proof, not just alerts', 'sim', 'A signed certificate shows exactly when tracking broke, backed by Galileo authentication (OSNMA) on phones that support it. Police and insurers get evidence; CERTs get threat intel.',
    () => { showTab('evidence'); click('make-cert') }, 'cert-out'],
  ['When the network is jammed too', 'concept', 'If the thief also jams the mobile network, a short alert still leaves by satellite: the common theft jammers do not cover the band the Kinéis kit uses. We transmitted one this weekend. The model that just opened shows the fixed-network version: fibre and laser links between stations and satellites, not from trucks.',
    () => window.open('/optical.html?jam=1', '_blank'), 'cert-out'],
]
const KIND = { real: 'Real data', sim: 'Simulated', concept: 'Concept model' }
// bring the card the caption talks about into view once the step has drawn it
const focusCard = id => { const el = document.getElementById(id), menu = el?.closest('details'); if (menu) menu.open = true // its slide-down menu opens first
  setTimeout(() => el?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 1500) }
let step = -1
const runStep = () => {
  step++
  if (step >= STEPS.length) return endDemo()
  const [title, kind, text, run, focus] = STEPS[step]
  document.getElementById('demo-progress').innerHTML = STEPS.map((_, i) => `<i${i <= step ? ' class="on"' : ''}></i>`).join('')
  document.getElementById('demo-step').textContent = `${step + 1} of ${STEPS.length}`
  document.getElementById('demo-kind').textContent = KIND[kind]; document.getElementById('demo-kind').className = `chip ${kind}`
  document.getElementById('demo-title').textContent = title
  document.getElementById('demo-text').textContent = text + (step === 0 && !serverHasAircraft ? ' Pick opensky_baltic_20x60s_2026-11-10.csv (Gajus’s data folder).' : '')
  document.getElementById('demo-next').textContent = step === STEPS.length - 1 ? 'Finish' : 'Next'
  run(); focusCard(focus)
}
const endDemo = () => { step = -1; document.getElementById('demo-bar').hidden = true; document.body.classList.remove('demo-open') }
document.getElementById('demo-start').onclick = async () => {
  // a clean simulation each time, so later runs are as readable as the first (real data is untouched)
  await fetch('/api/sim/reset', { method: 'POST' }).catch(() => {})
  if (truthE) { viewer.entities.remove(truthE); truthE = null }
  if (simDetections) showDetections([], 'SIMULATED')
  clearTruck()
  document.getElementById('cert-out').innerHTML = ''
  document.body.classList.add('demo-open'); document.getElementById('demo-bar').hidden = false; step = -1; runStep()
}
document.getElementById('demo-next').onclick = runStep
// /?autodemo=1 plays the tour by itself (used by scripts/record-demo.sh for the backup video); the last step is left to a click, since browsers block pop-ups without one
if (new URLSearchParams(location.search).has('autodemo')) setTimeout(() => { click('demo-start'); const t = setInterval(() => step >= STEPS.length - 2 ? clearInterval(t) : runStep(), 7000) }, 3000)
document.getElementById('demo-exit').onclick = endDemo

// Trackpad pinch: Chrome/Firefox send ctrl+wheel, Safari sends gesture events; without this the page zooms instead of the map
const ctl = viewer.scene.screenSpaceCameraController, E = Cesium.CameraEventType
ctl.zoomEventTypes = [E.RIGHT_DRAG, E.WHEEL, E.PINCH, { eventType: E.WHEEL, modifier: Cesium.KeyboardEventModifier.CTRL }]
viewer.canvas.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault() }, { passive: false })
let pinch = 1
viewer.canvas.addEventListener('gesturestart', e => { e.preventDefault(); pinch = 1 })
viewer.canvas.addEventListener('gesturechange', e => { e.preventDefault(); zoom((e.scale - pinch) * 1.5); pinch = e.scale })

// LitPOS reference stations: trusted fixed sensors. Their RINEX files are analysed here in the browser, the verdict sent to the server.
import { parseRinexSnr, stationInterference } from '../engine/rinex.js'
let stationE = []
const ST_COLOR = { clean: '#22b8dd', jammed: '#ff4d55', unknown: '#7d8896', 'no data': '#7d8896' }
function drawStations(list) {
  stationE.forEach(e => viewer.entities.remove(e))
  stationE = list.map(s => viewer.entities.add({ position: Cesium.Cartesian3.fromDegrees(s.lon, s.lat),
    billboard: { image: stationIcon(ST_COLOR[s.state] ?? '#7d8896'), verticalOrigin: Cesium.VerticalOrigin.CENTER, disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(5e4, 1, 2e6, 0.6) },
    label: { text: `${s.code} · ${s.state}`, font: '11px system-ui', fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK, outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      pixelOffset: new Cesium.Cartesian2(0, 16), disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(5e4, 1, 2e6, 0.5) } }))
  const el = document.getElementById('stations-out')
  if (el) el.innerHTML = list.map(s => `<div class="small">${s.code} (${s.name}${s.approximate ? ', approx. position' : ''}): <b style="color:${ST_COLOR[s.state]}">${s.state}</b>${s.periods?.length ? ` · ${s.periods.map(p => `${new Date(p.from).toISOString().slice(11, 16)}–${new Date(p.to).toISOString().slice(11, 16)} UTC, L1 −${p.maxDrop} dB`).join('; ')}` : ''}</div>`).join('')
}
const iconCache = {}
function stationIcon(color) { // a small square: fixed reference station
  if (iconCache[color]) return iconCache[color]
  const c = document.createElement('canvas'); c.width = c.height = 14; const g = c.getContext('2d')
  g.fillStyle = color; g.fillRect(2, 2, 10, 10); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.strokeRect(2, 2, 10, 10)
  return (iconCache[color] = c.toDataURL())
}
document.getElementById('rinex-file').onchange = async e => {
  const out = document.getElementById('rinex-out')
  for (const f of e.target.files) {
    const r = parseRinexSnr(await f.text()), s = stationInterference(r.epochs)
    const code = (r.marker || f.name).slice(0, 4).toUpperCase()
    if (!r.epochs.length) { out.innerHTML += `<p class="muted">${f.name}: no L1 signal-strength (S1) values found. Hatanaka files need crx2rnx first.</p>`; continue }
    // station results need the operator token (STATION_TOKEN on the server); asked once per browser tab
    const send = token => fetch('/api/station', { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ code, state: s.state, periods: s.periods, baseline: s.baseline, ...(r.position ?? {}) }) })
    let token = null; try { token = sessionStorage.getItem('stationToken') } catch {}
    let resp = await send(token)
    if (resp.status === 401 && (token = prompt('Station operator token:'))) { try { sessionStorage.setItem('stationToken', token) } catch {} resp = await send(token) }
    const res = await resp.json()
    out.innerHTML += `<p class="small">${code}: ${r.epochs.length} epochs, quiet level ${s.baseline} dB-Hz → <b>${s.state}</b>${res.error ? ` (server: ${res.error})` : ''}</p>`
  }
}
