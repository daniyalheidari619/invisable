// inVisable optical-backbone demo. The proof inVisable already produces (signed green/amber/red verdicts,
// spoof campaigns, STIX evidence) is DELIVERED two ways and you can SEE the difference:
//   RF  (ground radio, cyan dashed)  — jammable; packets die at the jammer.
//   OPTICAL (laser beams, magenta)   — ground->satellite uplink, inter-satellite laser links (EDRS / AstroLight),
//                                       satellite->ground downlink. Narrow beams keep flowing; a cloud makes them
//                                       buffer and re-send (store-and-forward). No new hardware.
// Real verdicts arrive from /api/stream; offline it runs a clearly-labelled SIMULATION.

const params = new URLSearchParams(location.search)
const canvas = document.getElementById('c'), ctx = canvas.getContext('2d')
const DPR = Math.min(2, window.devicePixelRatio || 1)
function fit() { canvas.width = canvas.clientWidth * DPR; canvas.height = canvas.clientHeight * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0) }
window.addEventListener('resize', fit); fit()
const W = () => canvas.clientWidth, H = () => canvas.clientHeight

const COL = { green: '#22d37a', amber: '#ffd24a', red: '#ff4d55', cyan: '#22b8dd', laser: '#ff5bd0', ink: '#cdd9e5', muted: '#6f8295' }

// Scene geometry in fractions of the canvas.
const N = {
  edge: { x: 0.08, y: 0.78 }, tower: { x: 0.50, y: 0.78 }, ops: { x: 0.92, y: 0.78 },
  satA: { x: 0.31, y: 0.17 }, satB: { x: 0.69, y: 0.17 },
}
const RF = [N.edge, N.tower, N.ops]
const OPT = [N.edge, N.satA, N.satB, N.ops]
// cumulative normalised length along a path, for placing packets and the cloud buffer point
function frac(path) {
  const px = p => ({ x: p.x * W(), y: p.y * H() })
  const segs = path.slice(1).map((p, i) => Math.hypot(px(p).x - px(path[i]).x, px(p).y - px(path[i]).y))
  const total = segs.reduce((a, b) => a + b, 0), cum = [0]; let s = 0
  for (const d of segs) { s += d; cum.push(s / total) }
  return { cum, totalPx: total }
}
function pointAt(path, t) {
  const { cum } = frac(path)
  let i = 1; while (i < cum.length - 1 && t > cum[i]) i++
  const a = path[i - 1], b = path[i], span = cum[i] - cum[i - 1] || 1, k = (t - cum[i - 1]) / span
  return { x: (a.x + (b.x - a.x) * k) * W(), y: (a.y + (b.y - a.y) * k) * H() }
}
const SATB_FRAC = frac(OPT).cum[2] // where the downlink to the ops ground station begins

let jammed = false, clouded = false
const state = { rfSent: 0, rfLost: 0, opSent: 0, opRecovered: 0, delivered: 0, stix: 0 }
document.getElementById('jam').onclick = e => { jammed = !jammed; e.target.classList.toggle('on', jammed); scene() }
document.getElementById('cloud').onclick = e => { clouded = !clouded; e.target.classList.toggle('on', clouded); scene() }
function scene() {
  document.getElementById('scene').textContent = jammed
    ? 'RF spectrum JAMMED — ground radio packets die at the jammer. The laser links still carry every signed verdict to the regulator.'
    : clouded ? 'A cloud is over the downlink — laser packets buffer at the satellite and re-send (store-and-forward). None are lost.'
    : 'Both paths delivering. Jam the radio, or cloud the ground station, and watch the laser backbone hold.'
}

// STIX evidence bundles (signed campaign evidence) prefer the optical path and land at the console.
let stixObjects = null
async function refreshStix() { try { const b = await (await fetch('/api/stix')).json(); stixObjects = (b.objects || []).length } catch { stixObjects = null } }
refreshStix()
function evidenceLanded() { state.stix++; document.getElementById('stix-n').textContent = state.stix
  document.getElementById('stix-obj').textContent = stixObjects != null ? stixObjects : '—'; refreshStix() }

// Verdict queue: real from /api/stream, else a labelled simulation.
let queue = [{ kind: 'green', label: 'trusted · Kaunas' }], live = false
const feed = document.getElementById('feed')
function pushVerdict(v) { queue.push(v); if (queue.length > 24) queue.shift(); addFeed(v) }
function addFeed(v) {
  const c = v.kind === 'green' ? COL.green : v.kind === 'amber' ? COL.amber : COL.red
  const row = document.createElement('div')
  row.innerHTML = `<span class="dot" style="background:${c}"></span>${v.label} <span class="muted">· ${live ? 'live' : 'SIM'}</span>`
  feed.prepend(row); while (feed.children.length > 9) feed.lastChild.remove()
}
try {
  const es = new EventSource('/api/stream')
  es.onmessage = m => {
    live = true; document.getElementById('src').textContent = 'Live from the report server (real + simulated layers).'
    const d = JSON.parse(m.data), all = [...(d.real?.cells || []), ...(d.sim?.cells || [])]
    for (const c of all.filter(c => c.state && c.state !== 'trusted').slice(0, 2))
      pushVerdict({ kind: c.state === 'spoofed' || c.state === 'jammed' ? 'red' : 'amber', label: `${c.state} · ${c.affected}/${c.devices} devices` })
    for (const cm of (d.real?.campaigns || []).concat(d.sim?.campaigns || []).slice(0, 1))
      pushVerdict({ kind: 'red', label: `campaign: ${cm.name} · ${cm.incidents} areas` })
    if (!all.some(c => c.state && c.state !== 'trusted')) pushVerdict({ kind: 'green', label: 'all areas trusted' })
  }
  es.onerror = () => { if (!live) startSim() }
} catch { startSim() }
function startSim() {
  document.getElementById('src').textContent = 'Report server offline — running a labelled SIMULATION.'
  const samples = [
    { kind: 'green', label: 'trusted · navigate as normal' }, { kind: 'amber', label: 'L1 jammed · switch to L5/E5' },
    { kind: 'red', label: 'spoof campaign · fake point at sea' }, { kind: 'green', label: 'signed trip certificate' },
    { kind: 'red', label: 'vehicle went dark · regional?' },
  ]
  let i = 0; setInterval(() => pushVerdict(samples[i++ % samples.length]), 1800)
}

// Packets
const packets = []
function spawn() {
  const v = queue[Math.floor(Math.random() * queue.length)]
  const optical = Math.random() < 0.5
  packets.push({ path: optical ? OPT : RF, optical, v, t: 0, held: 0, dead: false, recovered: false, counted: false })
}
setInterval(spawn, 520)
setInterval(() => packets.push({ path: OPT, optical: true, stix: true, v: { kind: 'stix', label: 'STIX evidence' }, t: 0, held: 0, dead: false, recovered: false, counted: false }), 4200)

// --- drawing ---
function beam(a, b, color, pulse) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'
  for (const [w, al] of [[9, 0.07], [4, 0.18], [1.6, 0.9 * (pulse ?? 1)]]) {
    ctx.strokeStyle = color; ctx.globalAlpha = al; ctx.lineWidth = w
    ctx.beginPath(); ctx.moveTo(a.x * W(), a.y * H()); ctx.lineTo(b.x * W(), b.y * H()); ctx.stroke()
  }
  ctx.restore()
}
// The icons stand on the ground line; links attach at the node points above it
const GY = () => H() * 0.84 + 26
const STARS = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random() * 0.7, r: 0.4 + Math.random() * 0.9, ph: Math.random() * 6.3 }))
function backdrop(now) {
  const w = W(), h = H(), gy = GY()
  for (const s of STARS) { ctx.globalAlpha = 0.35 + 0.3 * Math.sin(now / 900 + s.ph); ctx.fillStyle = '#dbe7ff'; ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, 7); ctx.fill() }
  ctx.globalAlpha = 1
  const air = ctx.createLinearGradient(0, gy - 90, 0, gy); air.addColorStop(0, 'rgba(34,184,221,0)'); air.addColorStop(1, 'rgba(34,184,221,.13)') // thin atmosphere over the horizon
  ctx.fillStyle = air; ctx.fillRect(0, gy - 90, w, 90)
  const land = ctx.createLinearGradient(0, gy, 0, h); land.addColorStop(0, '#13202c'); land.addColorStop(1, '#0a1017')
  ctx.fillStyle = land; ctx.fillRect(0, gy, w, h - gy); ctx.fillStyle = '#2b4257'; ctx.fillRect(0, gy, w, 1)
}
const names = (x, label, sub) => { ctx.textAlign = 'center'; ctx.fillStyle = COL.ink; ctx.font = '600 12px system-ui'; ctx.fillText(label, x, GY() + 17); ctx.fillStyle = COL.muted; ctx.font = '11px system-ui'; ctx.fillText(sub, x, GY() + 32) }
function satellite(n, label) {
  const x = n.x * W(), y = n.y * H()
  ctx.save(); ctx.translate(x, y); ctx.scale(1.3, 1.3)
  for (const s of [-1, 1]) { // solar wings on a yoke, with cell grid
    const px = s > 0 ? 16 : -52
    ctx.strokeStyle = '#8fa3b8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(s * 9, 0); ctx.lineTo(s * 16, 0); ctx.stroke()
    const g = ctx.createLinearGradient(0, -9, 0, 9); g.addColorStop(0, '#3163bd'); g.addColorStop(1, '#152c58')
    ctx.fillStyle = g; ctx.fillRect(px, -9, 36, 18)
    ctx.strokeStyle = 'rgba(170,200,255,.5)'; ctx.lineWidth = 0.6; ctx.beginPath()
    for (let i = 1; i < 4; i++) { ctx.moveTo(px + i * 9, -9); ctx.lineTo(px + i * 9, 9) }
    ctx.moveTo(px, 0); ctx.lineTo(px + 36, 0); ctx.stroke(); ctx.strokeRect(px, -9, 36, 18)
  }
  ctx.strokeStyle = '#cfd8e3'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, -18, 7, 0.15 * Math.PI, 0.85 * Math.PI); ctx.moveTo(0, -11); ctx.lineTo(0, -15); ctx.stroke() // radio dish
  const foil = ctx.createLinearGradient(-9, -11, 9, 11); foil.addColorStop(0, '#f0d27c'); foil.addColorStop(1, '#8a6922') // gold insulation foil
  ctx.fillStyle = foil; ctx.beginPath(); ctx.roundRect(-9, -11, 18, 22, 3); ctx.fill(); ctx.strokeStyle = 'rgba(255,240,190,.7)'; ctx.lineWidth = 0.8; ctx.stroke()
  ctx.fillStyle = '#10161e'; ctx.beginPath(); ctx.arc(0, 2, 5.5, 0, 7); ctx.fill() // laser terminal
  ctx.fillStyle = COL.laser; ctx.shadowColor = COL.laser; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, 2, 2.4, 0, 7); ctx.fill()
  ctx.restore()
  ctx.fillStyle = COL.muted; ctx.font = '11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(label, x, y - 40)
}
// optical ground station: a telescope dome on a small building, its aperture at the node point
function station(n, label, sub, color, extra) {
  const x = n.x * W(), y = n.y * H(), gy = GY()
  ctx.fillStyle = '#1b2735'; ctx.strokeStyle = '#3d5168'; ctx.lineWidth = 1; ctx.fillRect(x - 22, y + 8, 44, gy - y - 8); ctx.strokeRect(x - 22, y + 8, 44, gy - y - 8)
  ctx.fillStyle = 'rgba(255,210,74,.75)'; for (const dx of [-15, -7, 9]) ctx.fillRect(x + dx, y + 14, 5, 5) // lit windows
  const dome = ctx.createLinearGradient(x - 15, y - 8, x + 15, y + 8); dome.addColorStop(0, '#eef2f6'); dome.addColorStop(1, '#7c8a9a')
  ctx.fillStyle = dome; ctx.beginPath(); ctx.arc(x, y + 8, 15, Math.PI, 0); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#0b1118'; ctx.fillRect(x - 3, y - 7, 6, 15) // dome slit
  ctx.save(); ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill(); ctx.restore()
  extra(x, gy); names(x, label, sub)
}
const gnssMast = (x, gy) => { // LitPOS reference antenna and a phone
  ctx.strokeStyle = '#9aa9ba'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x + 36, gy); ctx.lineTo(x + 36, gy - 24); ctx.moveTo(x + 31, gy); ctx.lineTo(x + 36, gy - 9); ctx.lineTo(x + 41, gy); ctx.stroke()
  ctx.fillStyle = '#dfe6ee'; ctx.beginPath(); ctx.ellipse(x + 36, gy - 25, 8, 3, 0, 0, 7); ctx.fill()
  ctx.fillStyle = '#0b1118'; ctx.strokeStyle = '#9aa9ba'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(x - 40, gy - 17, 9, 16, 2); ctx.fill(); ctx.stroke()
  ctx.fillStyle = COL.green; ctx.fillRect(x - 38, gy - 14, 5, 9)
}
const dish = (x, gy) => { // radio dish beside the operations building
  ctx.strokeStyle = '#9aa9ba'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x - 36, gy); ctx.lineTo(x - 36, gy - 12); ctx.stroke()
  ctx.save(); ctx.translate(x - 36, gy - 16); ctx.rotate(0.6); ctx.fillStyle = '#dfe6ee'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -7); ctx.stroke(); ctx.restore()
}
function tower(n, label, sub) { // lattice mast with panel antennas; the radio link attaches at its top
  const x = n.x * W(), y = n.y * H(), gy = GY(), top = y - 6, half = k => 2 + 8 * k
  ctx.strokeStyle = '#9aa9ba'; ctx.lineWidth = 1.3; ctx.beginPath()
  ctx.moveTo(x - half(1), gy); ctx.lineTo(x - half(0), top); ctx.moveTo(x + half(1), gy); ctx.lineTo(x + half(0), top)
  for (let i = 0; i < 4; i++) { const a = i / 4, b = (i + 1) / 4, ya = top + (gy - top) * a, yb = top + (gy - top) * b
    ctx.moveTo(x - half(a), ya); ctx.lineTo(x + half(b), yb); ctx.moveTo(x + half(a), ya); ctx.lineTo(x - half(b), yb) }
  ctx.stroke()
  ctx.fillStyle = '#e6ecf2'; ctx.fillRect(x - 7, top - 2, 3, 11); ctx.fillRect(x + 4, top - 2, 3, 11)
  if (!jammed) { ctx.strokeStyle = COL.cyan; ctx.lineWidth = 1.2; for (const r of [9, 15]) for (const s of [0, Math.PI]) { ctx.globalAlpha = 0.6 - r / 40; ctx.beginPath(); ctx.arc(x, y, r, s - 0.6, s + 0.6); ctx.stroke() } ctx.globalAlpha = 1 }
  names(x, label, sub)
}
function jammer(now) { // a jammer box at the foot of the mast, flooding the radio link
  const x = N.tower.x * W() + 30, gy = GY()
  ctx.fillStyle = '#3a1518'; ctx.strokeStyle = COL.red; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(x - 9, gy - 11, 18, 11, 2); ctx.fill(); ctx.stroke()
  ctx.beginPath(); for (const dx of [-5, 0, 5]) { ctx.moveTo(x + dx, gy - 11); ctx.lineTo(x + dx, gy - 22) } ctx.stroke()
  for (let i = 0; i < 3; i++) { const r = 14 + ((now / 28 + i * 16) % 48); ctx.globalAlpha = Math.max(0, 0.7 - r / 70); ctx.beginPath(); ctx.arc(x, gy - 22, r, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke() }
  ctx.globalAlpha = 1; ctx.fillStyle = COL.red; ctx.font = '600 11px system-ui'; ctx.textAlign = 'left'; ctx.fillText('Jammer', x + 14, gy - 6)
}
function cloud() {
  const c = pointAt(OPT, (SATB_FRAC + 1) / 2)
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 12; ctx.fillStyle = 'rgba(205,214,226,.92)'; ctx.beginPath()
  for (const [dx, dy, r] of [[-22, 6, 13], [-8, -4, 17], [10, -1, 15], [25, 7, 11]]) { ctx.moveTo(c.x + dx + r, c.y + dy); ctx.arc(c.x + dx, c.y + dy, r, 0, 7) }
  ctx.rect(c.x - 22, c.y + 6, 47, 13); ctx.fill(); ctx.restore()
  ctx.fillStyle = COL.ink; ctx.font = '600 11px system-ui'; ctx.textAlign = 'left'; ctx.fillText('Cloud', c.x + 42, c.y + 6)
}
function packetDot(p) {
  const pt = pointAt(p.path, p.t), c = p.v.kind === 'green' ? COL.green : p.v.kind === 'amber' ? COL.amber : p.v.kind === 'stix' ? COL.laser : COL.red
  if (p.dead) { ctx.fillStyle = COL.red; ctx.globalAlpha = Math.max(0, 1 - (p.t - SATB_FRAC) * 0); ctx.font = '14px system-ui'; ctx.textAlign = 'center'; ctx.fillText('✕', pt.x, pt.y); ctx.globalAlpha = 1; return }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = c; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(pt.x, pt.y, 8, 0, 7); ctx.fill(); ctx.restore()
  if (p.stix) { ctx.fillStyle = c; ctx.beginPath(); ctx.rect(pt.x - 4.5, pt.y - 4.5, 9, 9); ctx.fill() }
  else { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(pt.x, pt.y, 4.5, 0, 7); ctx.fill() }
  if (p.held > 0 && !p.recovered) { ctx.fillStyle = COL.laser; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.fillText('buffering', pt.x, pt.y - 12) }
}

let last = performance.now()
function loop(now) {
  const dt = Math.min(50, now - last); last = now; const w = W(), h = H()
  ctx.clearRect(0, 0, w, h)
  backdrop(now)
  ctx.fillStyle = COL.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.fillText('SPACE', 14, 24); ctx.fillText('GROUND', 14, H() - 10)

  // optical beams (always lit; brighter when a packet is on them)
  beam(N.edge, N.satA, COL.laser); beam(N.satA, N.satB, COL.laser); beam(N.satB, N.ops, clouded ? COL.laser : COL.laser, clouded ? 0.4 : 1)
  satellite(N.satA, 'relay sat'); satellite(N.satB, 'EDRS / AstroLight')

  // RF ground link (dashed, dies at jammer)
  ctx.setLineDash([6, 7]); ctx.strokeStyle = COL.cyan; ctx.globalAlpha = 0.6; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(N.edge.x * w, N.edge.y * h); ctx.lineTo(N.ops.x * w, N.ops.y * h); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1

  station(N.edge, 'inVisable edge', 'phones + LitPOS', COL.green, gnssMast)
  tower(N.tower, 'Cell tower', 'radio')
  station(N.ops, 'Operations console', 'regulator + CERT', COL.cyan, dish)
  if (jammed) jammer(now)
  if (clouded) cloud()

  for (const p of packets) {
    const speed = (p.optical ? 0.00024 : 0.00022) * dt
    if (p.t === 0) { p.optical ? state.opSent++ : state.rfSent++ }
    // RF dies at the jammer
    if (!p.optical && jammed && p.t < 0.5 && p.t + speed >= 0.5) { p.dead = true; p.t = 0.5; state.rfLost++ }
    // optical buffers at the satellite before the clouded downlink, then re-sends
    if (p.optical && clouded && !p.recovered && p.t + speed >= SATB_FRAC && p.t <= SATB_FRAC) {
      p.t = SATB_FRAC; p.held += dt; if (p.held > 850) { p.recovered = true; state.opRecovered++ }
      packetDot(p); continue
    }
    if (!p.dead) p.t += speed
    packetDot(p)
    if (p.t >= 1 && !p.counted) { p.counted = true; state.delivered++; if (p.stix) evidenceLanded() }
  }
  for (let i = packets.length - 1; i >= 0; i--) { const p = packets[i]; if ((p.dead && p.held > 400) || p.t >= 1.02) packets.splice(i, 1); if (p.dead) p.held += dt }

  // HUD
  const rfTot = state.rfSent || 1
  document.getElementById('rf').textContent = `${state.rfSent - state.rfLost}/${state.rfSent} ok (${Math.round(100 * state.rfLost / rfTot)}% lost)`
  document.getElementById('op').textContent = `${state.opSent}/${state.opSent} ok (0% lost)`
  document.getElementById('ok').textContent = `${state.delivered} proofs`
  document.getElementById('saf').textContent = `${state.opRecovered} packets`
  requestAnimationFrame(loop)
}
if (params.get('jam')) { jammed = true; document.getElementById('jam').classList.add('on') }
scene(); requestAnimationFrame(loop)
