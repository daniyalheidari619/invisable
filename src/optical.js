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
  edge: { x: 0.08, y: 0.84 }, tower: { x: 0.50, y: 0.84 }, ops: { x: 0.92, y: 0.84 },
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
function satellite(n, label) {
  const x = n.x * W(), y = n.y * H()
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = COL.laser; ctx.globalAlpha = 0.18
  ctx.beginPath(); ctx.arc(x, y, 22, 0, 7); ctx.fill(); ctx.restore()
  ctx.fillStyle = '#17202b'; ctx.strokeStyle = COL.laser; ctx.lineWidth = 1.5
  ctx.fillRect(x - 7, y - 6, 14, 12); ctx.strokeRect(x - 7, y - 6, 14, 12)
  ctx.fillStyle = '#203350'; for (const s of [-26, 11]) { ctx.fillRect(x + s, y - 5, 15, 10); ctx.strokeRect(x + s, y - 5, 15, 10) }
  ctx.fillStyle = COL.muted; ctx.font = '11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(label, x, y - 18)
}
function ground(n, r, label, sub, color) {
  const x = n.x * W(), y = n.y * H()
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = '#0f1620'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = color; ctx.stroke()
  ctx.fillStyle = COL.ink; ctx.font = '600 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(label, x, y + r + 15)
  ctx.fillStyle = COL.muted; ctx.font = '11px system-ui'; ctx.fillText(sub, x, y + r + 30)
}
function packetDot(p) {
  const pt = pointAt(p.path, p.t), c = p.v.kind === 'green' ? COL.green : p.v.kind === 'amber' ? COL.amber : p.v.kind === 'stix' ? COL.laser : COL.red
  if (p.dead) { ctx.fillStyle = COL.red; ctx.globalAlpha = Math.max(0, 1 - (p.t - SATB_FRAC) * 0); ctx.font = '14px system-ui'; ctx.textAlign = 'center'; ctx.fillText('✕', pt.x, pt.y); ctx.globalAlpha = 1; return }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = c; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(pt.x, pt.y, 8, 0, 7); ctx.fill(); ctx.restore()
  if (p.stix) { ctx.fillStyle = c; ctx.beginPath(); ctx.rect(pt.x - 4.5, pt.y - 4.5, 9, 9); ctx.fill() }
  else { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(pt.x, pt.y, 4.5, 0, 7); ctx.fill() }
  if (p.held > 0 && !p.recovered) { ctx.fillStyle = COL.laser; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.fillText('buffer ↻', pt.x, pt.y - 12) }
}

let last = performance.now()
function loop(now) {
  const dt = Math.min(50, now - last); last = now; const w = W(), h = H()
  ctx.clearRect(0, 0, w, h)
  // horizon
  ctx.strokeStyle = '#13202e'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, h * 0.84); ctx.lineTo(w, h * 0.84); ctx.stroke()
  ctx.fillStyle = COL.muted; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.fillText('SPACE · laser inter-satellite links', 14, 24); ctx.fillText('GROUND', 14, h * 0.84 + 16)

  // optical beams (always lit; brighter when a packet is on them)
  beam(N.edge, N.satA, COL.laser); beam(N.satA, N.satB, COL.laser); beam(N.satB, N.ops, clouded ? COL.laser : COL.laser, clouded ? 0.4 : 1)
  satellite(N.satA, 'relay sat'); satellite(N.satB, 'EDRS / AstroLight')

  // RF ground link (dashed, dies at jammer)
  ctx.setLineDash([6, 7]); ctx.strokeStyle = COL.cyan; ctx.globalAlpha = 0.6; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(N.edge.x * w, N.edge.y * h); ctx.lineTo(N.ops.x * w, N.ops.y * h); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1

  // markers
  if (jammed) { const jx = N.tower.x * w, jy = N.tower.y * h; ctx.fillStyle = 'rgba(255,77,85,.14)'; ctx.beginPath(); ctx.arc(jx, jy, 30, 0, 7); ctx.fill()
    ctx.fillStyle = COL.red; ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('⚡ JAMMER', jx, jy - 34) }
  if (clouded) { const cp = pointAt(OPT, (SATB_FRAC + 1) / 2); ctx.fillStyle = 'rgba(255,91,208,.14)'; ctx.beginPath(); ctx.arc(cp.x, cp.y, 26, 0, 7); ctx.fill()
    ctx.fillStyle = COL.laser; ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('☁ CLOUD', cp.x, cp.y - 30) }

  ground(N.edge, 24, 'inVisable edge', 'phones + LitPOS', COL.green)
  ground(N.tower, 13, 'cell tower', 'RF', COL.cyan)
  ground(N.ops, 24, 'Ops console · RRT', 'regulator + CERT', COL.cyan)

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
