// inVisable report server. No exact positions are stored: reports are reduced to ≈1 km areas.
//   POST /api/report      phone verdicts            GET /api/stream   live areas, campaigns, alarms
//   GET  /api/cells       areas                     GET /api/stix     campaigns as a STIX 2.1 bundle
//   POST /api/certificate sign a trip               POST /api/verify  check a certificate
import http from 'node:http'
import { execFile } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { CellStore, validReport, cellOf, cellBounds } from './cells.js'
import { IncidentLog } from './intel.js'
import { makeCertificate, verifyCertificate, publicKeyPem } from './certs.js'
import { theftAlarm } from './theft.js'
import { ReportVerifier } from './signing.js'
import { locateSource } from '../engine/source.js'
import { parseCsv, analyseAircraft, locateSourcesFromAircraft, fromStateVectors } from '../engine/aircraft.js'
import { readdirSync } from 'node:fs'
import { STATIONS } from './stations.js'
import { attribute } from './attribution.js'
import { DeviceEvents } from './events.js'
import { Ledger } from './ledger.js'

const PORT = +process.env.PORT || 8787
const store = new CellStore({ minDevices: +process.env.MIN_DEVICES || 1 })
const intel = { real: new IncidentLog(), sim: new IncidentLog() }, alarms = [], lastTrustedCell = new Map(), verifier = new ReportVerifier()
const clients = new Set(), phoneEvents = new DeviceEvents(), issued = new Map()
// Permanent record next to the signing key (the persistent disk): certificates and real outages come back after a restart
const ledger = new Ledger(process.env.LEDGER_FILE || (process.env.CERT_KEY_FILE && join(dirname(process.env.CERT_KEY_FILE), 'ledger.jsonl')))
for (const c of ledger.ofType('certificate', 500)) issued.set(c.id, c.cert)
phoneEvents.events.push(...ledger.ofType('outage', phoneEvents.keep))
console.log(`ledger: ${ledger.entries.length} entries, ${ledger.intact ? 'intact' : 'BROKEN CHAIN'}${ledger.file ? '' : ' (memory only)'}`)
// Real aircraft (OpenSky state vectors, CSV kept out of git in data/raw/). Analysed once at start.
const aircraftFile = process.env.OPENSKY_CSV || (existsSync('data/raw') && readdirSync('data/raw').filter(f => /^opensky.*\.csv$/.test(f)).map(f => join('data/raw', f))[0])
const withEstimates = (file, rows) => { const a = analyseAircraft(rows); return { file, aircraft: a, estimates: locateSourcesFromAircraft(a) } }
const aircraft = aircraftFile ? withEstimates(aircraftFile.split('/').pop(), parseCsv(readFileSync(aircraftFile, 'utf8'))) : null
// Live OpenSky feed over the Baltic. Anonymous access = 400 credits/day and this box costs 3, so fetch at most every 5 min.
// OpenSky blocks most cloud servers: run the server on a laptop for the live feed.
// shortcut: anonymous only; add an OpenSky account (OAuth client) for 1-minute updates
const BALTIC = 'lamin=52&lomin=14&lamax=61&lomax=31'
let live = { at: 0, rows: [], result: null }
async function liveAircraft() {
  if (Date.now() - live.at < 300000 && live.result) return live.result
  const r = await fetch(`https://opensky-network.org/api/states/all?${BALTIC}`, { signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`OpenSky answered ${r.status}`)
  const now = Date.now() / 1000
  live.rows = [...live.rows.filter(x => now - x.snapshot_time < 1800), ...fromStateVectors(await r.json())] // keep 30 min of snapshots
  live.at = Date.now(); live.result = withEstimates(`live OpenSky, ${new Date().toISOString().slice(11, 16)} UTC`, live.rows)
  return live.result
}
const layer = simulated => {
  const cells = store.cells(Date.now(), { simulated }), log = intel[simulated ? 'sim' : 'real']
  log.update(cells, store.reports.filter(r => r.simulated === simulated))
  // source estimate from jammed areas (cell centres; trusted areas count as unaffected)
  const source = cells.some(c => c.state === 'jammed') ? locateSource(cells.map(c => ({ lat: (c.south + c.north) / 2, lon: (c.west + c.east) / 2,
    devices: c.devices, affected: c.state === 'jammed' ? c.affected : 0 }))) : null
  const st = simulated ? [] : STATIONS // station data is real; never mixed into the simulation
  const live = alarms.filter(a => a.simulated === simulated).slice(-5).map(a => ({ ...a,
    attribution: a.lat != null ? attribute({ device: a.device, lat: a.lat, lon: a.lon, simulated }, store.reports, st) : null }))
  return { cells, source, campaigns: log.campaigns(), alarms: live, stations: st, events: simulated ? [] : phoneEvents.events.map(e => e.cell ? { ...e, ...cellBounds(e.cell) } : e) }
}
const snapshot = () => ({ real: layer(false), sim: layer(true) })
const broadcast = () => { const msg = `data: ${JSON.stringify(snapshot())}\n\n`; for (const c of clients) c.write(msg) }

const readJson = (req, cb) => {
  let body = ''
  req.on('data', c => { body += c; if (body.length > 20000) req.destroy() })
  req.on('end', () => { let v; try { v = JSON.parse(body) } catch { v = null } cb(v) })
}
// Galileo OSNMA: run OSNMAlib (tools/osnma_check.py) on an uploaded Android GnssLogger file
const TOOLS = new URL('../tools/', import.meta.url).pathname
const PY = process.env.OSNMA_PYTHON || join(TOOLS, '.venv/bin/python')
function osnmaCheck(text, chipset, cb) {
  if (!existsSync(PY) || !existsSync(join(TOOLS, 'osnmalib'))) return cb({ error: 'OSNMA tool not installed (see README)' }, 503)
  const dir = mkdtempSync(join(tmpdir(), 'osnma-')), log = join(dir, 'log.txt'), out = join(dir, 'out.json')
  writeFileSync(log, text)
  const args = [join(TOOLS, 'osnma_check.py'), log, '--out', out, '--chipset', chipset === 'mediatek' ? 'mediatek' : 'broadcom']
  execFile(PY, args, { timeout: 300000, maxBuffer: 50e6 }, err => {
    let result = null; try { result = JSON.parse(readFileSync(out, 'utf8')) } catch {}
    rmSync(dir, { recursive: true, force: true })
    if (!result) return cb({ error: `OSNMA check failed${err ? `: ${err.message.split('\n')[0]}` : ''}` }, 500)
    cb(result)
  })
}

// Coarse, hashed network id (IPv4 /24, IPv6 /48). Behind the dev proxy the real address is in X-Forwarded-For.
function networkOf(req) {
  const local = /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress ?? '')
  const ip = (local && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress || ''
  const v4 = ip.replace(/^::ffff:/, '').match(/^(\d+\.\d+\.\d+)\./)
  const prefix = v4 ? v4[1] : ip.split(':').slice(0, 3).join(':')
  return createHash('sha256').update(prefix).digest('hex').slice(0, 12)
}

const json = (res, v, code = 200) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(v)) }

export const TLE_IDS = ['68762', '59103'], tleCache = new Map()
async function tle(id) { const c = tleCache.get(id); if (c && Date.now() - c.at < 2 * 3600e3) return c.text
  const r = await fetch(`https://celestrak.org/NORAD/elements/gp.php?CATNR=${id}&FORMAT=TLE`, { signal: AbortSignal.timeout(15000) }); const text = await r.text()
  if (!r.ok || !/^1 /m.test(text)) { if (c) return c.text; throw new Error('status ' + r.status) }   // keep serving the last good set if a refresh fails
  tleCache.set(id, { at: Date.now(), text }); return text }
Promise.all(TLE_IDS.map(tle)).then(() => console.log('celestrak: live element sets ok'), e => console.log('celestrak: unavailable from this server:', e.message))
const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Headers', 'content-type'); return res.end() }
  if (req.method === 'POST' && req.url === '/api/report') return readJson(req, async r => {
    if (!validReport(r)) return json(res, { error: 'invalid report' }, 400)
    // simulated demo reports go only to the simulation layer; real reports must be signed, fresh and not replayed
    const net = networkOf(req)
    if (r.simulated !== true) { const why = await verifier.check(r, Date.now(), net); if (why) return json(res, { error: why }, why.startsWith('too') ? 429 : 401) }
    store.add(r, r.simulated === true ? Date.now() : Math.min(r.t, Date.now()), net) // queued reports keep the time they were measured
    if (r.simulated !== true) { const before = phoneEvents.events.at(-1); phoneEvents.add(r, Math.min(r.t, Date.now()))
      const ev = phoneEvents.events.at(-1); if (ev && ev !== before) ledger.append('outage', ev) }
    if (r.state === 'trusted') lastTrustedCell.set(r.device, cellOf(r.lat, r.lon))
    const alarm = theftAlarm(r, lastTrustedCell.get(r.device))
    if (alarm && !alarms.some(a => a.device === alarm.device)) alarms.push({ ...alarm, simulated: r.simulated === true })
    broadcast()
    json(res, { ok: true, attribution: r.state !== 'trusted' && r.simulated !== true ? attribute({ device: r.device, lat: r.lat, lon: r.lon }, store.reports, STATIONS) : null })
  })
  // Start the guided demo from a clean simulation; real reports, alarms and incidents are untouched
  if (req.method === 'POST' && req.url === '/api/sim/reset') {
    store.reports = store.reports.filter(r => !r.simulated)
    for (let i = alarms.length - 1; i >= 0; i--) if (alarms[i].simulated) alarms.splice(i, 1)
    for (const d of lastTrustedCell.keys()) if (d.startsWith('SIMULATED')) lastTrustedCell.delete(d)
    intel.sim = new IncidentLog()
    broadcast(); return json(res, { ok: true })
  }
  // A reference station's verdict, worked out in the browser from its RINEX file (engine/rinex.js)
  if (req.method === 'POST' && req.url === '/api/station') return readJson(req, s => {
    const ok = s && typeof s.code === 'string' && s.code.length <= 9 && ['clean', 'jammed', 'unknown'].includes(s.state) && Array.isArray(s.periods)
    if (!ok) return json(res, { error: 'invalid station result' }, 400)
    let st = STATIONS.find(x => x.code === s.code.toUpperCase())
    if (!st) { if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon)) return json(res, { error: 'unknown station: needs lat/lon' }, 400); st = { code: s.code.toUpperCase(), name: s.code, approximate: false }; STATIONS.push(st) }
    Object.assign(st, { state: s.state, periods: s.periods.slice(0, 50), baseline: s.baseline ?? null },
      Number.isFinite(s.lat) && Number.isFinite(s.lon) ? { lat: s.lat, lon: s.lon, approximate: false } : {})
    broadcast(); json(res, { ok: true, station: st })
  })
  if (req.method === 'POST' && req.url === '/api/certificate') return readJson(req, t => {
    if (!t || !Array.isArray(t.segments) || !t.segments.length || t.segments.length > 100) return json(res, { error: 'trip needs 1 to 100 segments' }, 400)
    const cert = makeCertificate(t), id = createHash('sha256').update(cert.signature).digest('hex').slice(0, 10)
    issued.set(id, cert); if (issued.size > 500) issued.delete(issued.keys().next().value) // links for the last 500; every certificate stays in the ledger
    ledger.append('certificate', { id, cert })
    res.setHeader('x-cert-id', id); json(res, cert)
  })
  if (req.method === 'GET' && req.url.startsWith('/api/certificate/')) { const c = issued.get(req.url.split('/').pop()); return c ? json(res, c) : json(res, { error: 'unknown or expired certificate link' }, 404) }
  if (req.method === 'POST' && req.url === '/api/verify') return readJson(req, c => json(res, { valid: !!c && verifyCertificate(c) }))
  if (req.method === 'POST' && req.url.startsWith('/api/osnma')) {
    let body = ''
    req.on('data', c => { body += c; if (body.length > 100e6) req.destroy() })
    return req.on('end', () => osnmaCheck(body, new URL(req.url, 'http://x').searchParams.get('chipset'), (v, code) => json(res, v, code)))
  }
  // The record's state, without its contents: how long it is, its latest hash, and whether the chain still holds
  if (req.url === '/api/ledger') return json(res, { entries: ledger.entries.length, head: ledger.head, intact: ledger.verify(), persisted: !!ledger.file,
    recent: ledger.entries.slice(-10).map(e => ({ seq: e.seq, t: e.t, type: e.type, hash: e.hash })) })
  if (req.url === '/api/public-key') { res.setHeader('content-type', 'text/plain'); return res.end(publicKeyPem) }
  // relay of CelesTrak's public element sets for the OrbitWitness page; two fixed objects, cached 2 h as CelesTrak asks
  if (req.url.startsWith('/api/tle?catnr=')) { const id = req.url.split('=')[1]; if (!TLE_IDS.includes(id)) return json(res, { error: 'unknown object' }, 404)
    return tle(id).then(t => { res.setHeader('content-type', 'text/plain'); res.end(t) }, e => json(res, { error: `CelesTrak unavailable (${e.message})` }, 502)) }
  if (req.url === '/api/cells') return json(res, snapshot())
  if (req.url === '/api/aircraft/live') return liveAircraft().then(r => json(res, r), e => json(res, { error: `Live feed unavailable (${e.message}). OpenSky blocks most cloud servers: run on a laptop.` }, 502))
  if (req.url === '/api/aircraft') return aircraft ? json(res, aircraft) : json(res, { error: 'No recorded aircraft file on this server. Use "open an OpenSky CSV" above and pick opensky_baltic_20x60s_2026-11-10.csv from Gajus’s folder.' }, 404)
  if (req.url === '/api/stix') { res.setHeader('content-disposition', 'attachment; filename="invisable-stix.json"'); return json(res, intel.real.stix()) } // only real incidents go to CERTs
  if (req.url === '/api/stream') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' })
    res.write(`data: ${JSON.stringify(snapshot())}\n\n`); clients.add(res); req.on('close', () => clients.delete(res)); return
  }
  // built dashboard (npm run build) so one server can host everything online
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.xml': 'application/xml', '.woff2': 'font/woff2' }
  const path = decodeURIComponent(req.url.split('?')[0]), file = join('dist', path === '/' ? 'index.html' : path)
  if (req.method === 'GET' && !path.includes('..') && existsSync(file) && !file.endsWith('/')) {
    try { const body = readFileSync(file); res.setHeader('content-type', MIME[file.slice(file.lastIndexOf('.'))] ?? 'application/octet-stream'); return res.end(body) } catch { /* a directory: fall through */ }
  }
  res.statusCode = 404; res.end()
})
setInterval(broadcast, 5000) // expire old reports on the map even when nobody reports

if (import.meta.url === `file://${process.argv[1]}`) server.listen(PORT, () => console.log(`inVisable server on :${PORT}`))
