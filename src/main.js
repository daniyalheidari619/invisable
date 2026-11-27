import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'

// Cesium ion token from .env (VITE_CESIUM_ION_TOKEN). Left empty in the cloud, where a proxy adds it.
Cesium.Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_ION_TOKEN || undefined

const KAUNAS = { lon: 23.9120, lat: 54.8972 }
const COLORS = { trusted: '#22b8dd', uncertain: '#ffd24a', jammed: '#ff4d55', spoofed: '#c03cff' }
const LABEL = { uncertain: 'Uncertain', jammed: 'GPS jamming', spoofed: 'GPS spoofing' }

const viewer = new Cesium.Viewer('globe', {
  baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false,
  navigationHelpButton: false, animation: false, timeline: false, fullscreenButton: false,
  terrain: Cesium.Terrain.fromWorldTerrain(),
  // Copernicus Sentinel-2 imagery (Cesium ion asset 3954) as the base map
  baseLayer: Cesium.ImageryLayer.fromProviderAsync(Cesium.IonImageryProvider.fromAssetId(3954)),
})
viewer.scene.primitives.add(await Cesium.createOsmBuildingsAsync())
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
  document.getElementById('status').textContent = `Kaunas · ${cells.reduce((s, c) => s + c.devices, 0)} devices in ${cells.length} areas`
  document.getElementById('alerts').innerHTML = bad.length ? bad.map(c =>
    `<div class="alert ${c.state}"><b>${LABEL[c.state]}</b> · ${c.affected} of ${c.devices} devices<br><span class="muted">${c.checks.map(id => NAMES[id] ?? id).join(', ')}</span></div>`).join('')
    : '<p class="muted">No attacks detected.</p>'
}
const stream = new EventSource('/api/stream')
stream.onmessage = m => drawCells(JSON.parse(m.data))
stream.onerror = () => { document.getElementById('status').textContent = 'Kaunas · report server offline (npm run server)' }

// Demo: simulated devices around Kaunas. Every simulated report is marked so it is never mistaken for real data.
async function simulateAttack(state, fired) {
  const centre = { lat: KAUNAS.lat + 0.001, lon: KAUNAS.lon + 0.004 }
  for (let i = 0; i < 8; i++) {
    const near = i < 6, lat = centre.lat + (near ? 0 : 0.012) + (Math.random() - .5) * 0.006, lon = centre.lon + (near ? 0 : 0.02) + (Math.random() - .5) * 0.01
    await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ device: `SIMULATED-${i}`, lat, lon, state: near ? state : 'trusted', fired: near ? fired : [], simulated: true }) })
  }
}
document.getElementById('sim-jam').onclick = () => simulateAttack('jammed', ['cn0_collapse'])
document.getElementById('sim-spoof').onclick = () => simulateAttack('spoofed', ['cn0_uniform', 'doppler_range'])

// Module 6: check an Android GnssLogger recording second by second
import { parseGnssLogger } from '../engine/gnsslogger.js'
import { analyse } from '../engine/analyse.js'
import { simulate } from '../engine/simulate.js'

const NAMES = { cn0_collapse: 'signal collapse', cn0_uniform: 'identical signal strength', doppler_range: 'Doppler vs distance', clock_jump: 'clock jump', fix_lost: 'position lost', impossible_jump: 'impossible jump', motion_mismatch: 'moved while still' }
function showAnalysis(epochs, label) {
  if (!epochs.length) { document.getElementById('analysis').innerHTML = '<p class="muted">No satellite measurements found in this file.</p>'; return }
  const { timeline, summary } = analyse(epochs)
  const W = 270, H = 60, maxC = Math.max(50, ...timeline.map(x => x.medianCn0))
  const pts = timeline.map((x, i) => `${(i / Math.max(1, timeline.length - 1)) * W},${H - (x.medianCn0 / maxC) * (H - 12)}`).join(' ')
  const bars = timeline.map((x, i) => `<rect x="${(i / timeline.length) * W}" y="${H - 8}" width="${W / timeline.length + 0.5}" height="8" fill="${COLORS[x.state]}"/>`).join('')
  const fired = [...new Set(timeline.flatMap(x => x.fired))].map(id => NAMES[id] ?? id)
  document.getElementById('analysis').innerHTML = `<p><b>${label}</b> · ${summary.total} s</p>
    <svg width="${W}" height="${H}" style="background:#0b1220;border-radius:4px"><polyline points="${pts}" fill="none" stroke="#e8eef7" stroke-width="1.5"/>${bars}</svg>
    <p class="muted small">line: median signal strength · bar: verdict per second</p>
    <p>${summary.trusted} s trusted · ${summary.uncertain} s uncertain · ${summary.jammed} s jammed · ${summary.spoofed} s spoofed</p>
    ${fired.length ? `<p class="muted">Checks that fired: ${fired.join(', ')}</p>` : ''}`
}
document.getElementById('log').onchange = async e => {
  const f = e.target.files[0]; if (f) showAnalysis(parseGnssLogger(await f.text()).epochs, f.name)
}
document.getElementById('demo-log').onclick = () => showAnalysis(simulate({ scenario: 'spoofing', seconds: 90, attackAt: 45 }), 'SIMULATED spoofing recording')
