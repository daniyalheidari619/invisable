// inVisable optical-backbone demo. Shows the proof inVisable already produces (signed green/amber/red
// verdicts, spoof campaigns, trip certificates) being DELIVERED over two paths:
//   RF  (4G / UHF)            — jammable and spoofable, drops when the spectrum is jammed
//   Optical (fibre + laser)   — narrow beam, keeps flowing; store-and-forward recovers a cloud blip
// Real verdicts come from /api/stream; if the server is offline it runs a clearly-labelled SIMULATION.
// Nothing here is new hardware: fibre already links LitPOS stations, EDRS already relays Copernicus by laser.

const params = new URLSearchParams(location.search)
const canvas = document.getElementById('c'), ctx = canvas.getContext('2d')
const DPR = Math.min(2, window.devicePixelRatio || 1)
function fit() { canvas.width = canvas.clientWidth * DPR; canvas.height = canvas.clientHeight * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0) }
window.addEventListener('resize', fit); fit()
const W = () => canvas.clientWidth, H = () => canvas.clientHeight

const COL = { green: '#22d37a', amber: '#ffd24a', red: '#ff4d55', cyan: '#22b8dd', laser: '#ff5bd0', ink: '#cdd9e5', muted: '#6f8295', line: '#1d2a38' }
let jammed = false, clouded = false
const state = { rfSent: 0, rfLost: 0, opSent: 0, opRecovered: 0, delivered: 0, stix: 0 }
// STIX evidence: signed campaign bundles that prefer the optical (trusted) path and land at the console.
let stixObjects = null
async function refreshStix() { try { const b = await (await fetch('/api/stix')).json(); stixObjects = (b.objects || []).length } catch { stixObjects = null } }
refreshStix()
function evidenceLanded() { state.stix++; document.getElementById('stix-n').textContent = state.stix
  document.getElementById('stix-obj').textContent = stixObjects != null ? stixObjects : '—'; refreshStix() }
document.getElementById('jam').onclick = e => { jammed = !jammed; e.target.classList.toggle('on', jammed); scene() }
document.getElementById('cloud').onclick = e => { clouded = !clouded; e.target.classList.toggle('on', clouded); scene() }
function scene() {
  document.getElementById('scene').textContent = jammed
    ? 'RF spectrum JAMMED — radio packets are dropping. The optical backbone still carries every signed verdict to the regulator.'
    : clouded ? 'A cloud is over the ground station — optical packets buffer and re-send (store-and-forward), none are lost.'
    : 'RF and optical both delivering. Jam the radio and watch the optical backbone keep the proof flowing.'
}

// Verdict sources: real from /api/stream, else a labelled simulation.
let queue = [{ kind: 'green', label: 'trusted · Kaunas' }], live = false
function pushVerdict(v) { queue.push(v); if (queue.length > 24) queue.shift(); addFeed(v) }
const feed = document.getElementById('feed')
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
    { kind: 'green', label: 'trusted · navigate as normal' },
    { kind: 'amber', label: 'L1 jammed · switch to L5/E5' },
    { kind: 'red', label: 'spoof campaign · fake point at sea' },
    { kind: 'green', label: 'signed trip certificate' },
    { kind: 'red', label: 'vehicle went dark · regional?' },
  ]
  let i = 0; setInterval(() => pushVerdict(samples[i++ % samples.length]), 1800)
}

// Nodes: edge (phones + LitPOS) -> two relays -> operations console (RRT)
const packets = []
function spawn() {
  const v = queue[Math.floor(Math.random() * queue.length)]
  const optical = Math.random() < 0.5
  packets.push({ x: 0.1, y: optical ? 0.34 : 0.66, v, optical, held: 0, dead: false, prog: 0 })
}
setInterval(spawn, 520)
// signed STIX evidence bundles go on the optical path on a slower cadence
setInterval(() => packets.push({ y: 0.34, v: { kind: 'stix', label: 'STIX evidence' }, optical: true, stix: true, held: 0, dead: false, prog: 0 }), 4200)

function node(x, y, r, label, sub, color) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = '#0f1620'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = color; ctx.stroke()
  ctx.fillStyle = COL.ink; ctx.font = '600 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(label, x, y + r + 16)
  ctx.fillStyle = COL.muted; ctx.font = '11px system-ui'; ctx.fillText(sub, x, y + r + 31)
}
function lane(y, color, dashed, label) {
  ctx.strokeStyle = color; ctx.globalAlpha = dashed ? 0.5 : 0.8; ctx.lineWidth = 2
  ctx.setLineDash(dashed ? [6, 7] : []); ctx.beginPath(); ctx.moveTo(W() * 0.12, H() * y); ctx.lineTo(W() * 0.88, H() * y); ctx.stroke()
  ctx.setLineDash([]); ctx.globalAlpha = 1
  ctx.fillStyle = color; ctx.font = '600 11px system-ui'; ctx.textAlign = 'left'; ctx.fillText(label, W() * 0.13, H() * y - 10)
}

let last = performance.now()
function loop(now) {
  const dt = Math.min(50, now - last); last = now; const w = W(), h = H()
  ctx.clearRect(0, 0, w, h)
  // lanes
  lane(0.34, COL.laser, false, 'OPTICAL · fibre + laser ISL (EDRS / AstroLight)')
  lane(0.66, COL.cyan, true, 'RF · 4G / UHF broadcast')
  // jammer + cloud markers
  if (jammed) { const jx = w * 0.5; ctx.fillStyle = 'rgba(255,77,85,.12)'; ctx.fillRect(jx - 60, h * 0.66 - 40, 120, 80)
    ctx.fillStyle = COL.red; ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('⚡ JAMMER', jx, h * 0.66 - 46) }
  if (clouded) { const cx = w * 0.72; ctx.fillStyle = 'rgba(255,91,208,.12)'; ctx.fillRect(cx - 40, h * 0.34 - 36, 80, 72)
    ctx.fillStyle = COL.laser; ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('☁ CLOUD', cx, h * 0.34 - 42) }
  // nodes
  node(w * 0.1, h * 0.5, 26, 'inVisable edge', 'phones + LitPOS', COL.green)
  node(w * 0.5, h * 0.34, 16, 'laser relay', 'light', COL.laser)
  node(w * 0.5, h * 0.66, 16, 'cell / UHF', 'radio', COL.cyan)
  node(w * 0.9, h * 0.5, 26, 'Ops console · RRT', 'regulator + CERT', COL.cyan)

  for (const p of packets) {
    const speed = (p.optical ? 0.00026 : 0.00022) * dt
    // RF packet dies at the jammer; optical packet buffers under the cloud then continues
    if (!p.optical && jammed && p.prog < 0.5 && p.prog + speed >= 0.5) { p.dead = true; state.rfLost++ }
    if (p.optical && clouded && p.prog > 0.6 && p.prog < 0.72) { p.held += dt; if (p.held < 900) { draw(p, w, h, true); continue } else if (p.held < 950) state.opRecovered++ }
    if (!p.dead) p.prog += speed
    if (p.prog === speed) { p.optical ? state.opSent++ : state.rfSent++ }
    draw(p, w, h, false)
    if (p.prog >= 1 && !p.counted) { p.counted = true; state.delivered++; if (p.stix) evidenceLanded() }
  }
  // drop dead/finished
  for (let i = packets.length - 1; i >= 0; i--) { const p = packets[i]; if (p.dead && p.prog >= 0.5 || p.prog >= 1.05) packets.splice(i, 1) }

  hud()
  requestAnimationFrame(loop)
}
function draw(p, w, h, buffering) {
  const x = w * (0.12 + p.prog * 0.76), y = h * p.y
  const c = p.v.kind === 'green' ? COL.green : p.v.kind === 'amber' ? COL.amber : p.v.kind === 'stix' ? COL.laser : COL.red
  if (p.stix && !p.dead) { ctx.fillStyle = COL.laser; ctx.strokeStyle = COL.laser; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.rect(x - 5, y - 5, 10, 10); ctx.fill(); ctx.globalAlpha = 0.4; ctx.beginPath(); ctx.rect(x - 8, y - 8, 16, 16); ctx.stroke(); ctx.globalAlpha = 1; return }
  if (p.dead) { ctx.fillStyle = COL.red; ctx.globalAlpha = Math.max(0, 1 - (p.prog - 0.5) * 8); ctx.font = '14px system-ui'; ctx.textAlign = 'center'; ctx.fillText('✕', x, y); ctx.globalAlpha = 1; return }
  ctx.beginPath(); ctx.arc(x, y, buffering ? 4 : 5.5, 0, 7); ctx.fillStyle = c; ctx.fill()
  if (p.optical) { ctx.strokeStyle = COL.laser; ctx.globalAlpha = 0.35; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.stroke(); ctx.globalAlpha = 1 }
  if (buffering) { ctx.fillStyle = COL.laser; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.fillText('buffer', x, y - 10) }
}
function hud() {
  const rfTot = state.rfSent || 1, rfOk = state.rfSent - state.rfLost
  document.getElementById('rf').textContent = `${rfOk}/${state.rfSent} ok (${Math.round(100 * state.rfLost / rfTot)}% lost)`
  document.getElementById('op').textContent = `${state.opSent}/${state.opSent} ok (0% lost)`
  document.getElementById('ok').textContent = `${state.delivered} proofs`
  document.getElementById('saf').textContent = `${state.opRecovered} packets`
}
// Guided-demo deep link: /optical.html?jam=1 auto-jams the RF spectrum for the pitch finale.
if (params.get('jam')) { jammed = true; document.getElementById('jam').classList.add('on') }
scene(); requestAnimationFrame(loop)
