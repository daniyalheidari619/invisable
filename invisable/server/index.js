// inVisable report server. No exact positions are stored: reports are reduced to ≈1 km areas.
//   POST /api/report      phone verdicts            GET /api/stream   live areas, campaigns, alarms
//   GET  /api/cells       areas                     GET /api/stix     campaigns as a STIX 2.1 bundle
//   POST /api/certificate sign a trip               POST /api/verify  check a certificate
import http from 'node:http'
import { execFile } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { createHash, timingSafeEqual } from 'node:crypto'
import { CellStore, validReport, cellOf, cellBounds } from './cells.js'
import { IncidentLog } from './intel.js'
import { makeCertificate, verifyCertificate, publicKeyPem, MAX_SEGMENTS } from './certs.js'
import { theftAlarm } from './theft.js'
import { ReportVerifier } from './signing.js'
import { locateSource } from '../engine/source.js'
import { parseCsv, analyseAircraft, locateSourcesFromAircraft, fromStateVectors } from '../engine/aircraft.js'
import { readdirSync } from 'node:fs'
import { STATIONS } from './stations.js'
import { attribute, ATTRIBUTION_WINDOW_MS } from './attribution.js'
import { DeviceEvents, DeviceHistory } from './events.js'
import { RateLimit } from './limits.js'
import { verifySignature } from '../engine/sign.js'
import { Ledger } from './ledger.js'

// Last resort: an unexpected error is logged and the server keeps running. Each request also answers 500 itself (handle()).
process.on('uncaughtException', e => console.error('uncaught', e))
process.on('unhandledRejection', e => console.error('unhandled', e))

const PORT = +process.env.PORT || 8787
// MIN_DEVICES: a real area is shown only once this many devices reported there (privacy). Set MIN_DEVICES=1 for a demo with one phone.
// Limits can be raised for an event through the environment (default in brackets):
//   MAX_PER_NETWORK (5) devices one network counts for per area · SIM_REPORTS_PER_10MIN (3000) simulated reports per network
const envInt = (name, fallback) => { const v = parseInt(process.env[name], 10); return Number.isFinite(v) && v > 0 ? v : fallback }
const store = new CellStore({ minDevices: process.env.MIN_DEVICES ? Math.max(1, +process.env.MIN_DEVICES || 1) : 3, maxPerNetwork: envInt('MAX_PER_NETWORK', 5) })
const intel = { real: new IncidentLog(), sim: new IncidentLog() }, alarms = [], verifier = new ReportVerifier(process.env.MAX_NEW_PER_HOUR ? { maxNewPerHour: Math.max(1, +process.env.MAX_NEW_PER_HOUR || 30) } : {}) // MAX_NEW_PER_HOUR: new phones per network per hour (default 30); raise it for an event where everyone shares one Wi-Fi
// real and simulated theft-alarm state never mix: a simulated report cannot change a real vehicle's alarm
const lastTrustedCell = { real: new Map(), sim: new Map() }
const clients = new Set(), phoneEvents = new DeviceEvents(), history = new DeviceHistory(), issued = new Map()
const limits = { sim: new RateLimit(envInt('SIM_REPORTS_PER_10MIN', 3000), 600000), cert: new RateLimit(20, 3600000), osnma: new RateLimit(5, 3600000) }
let osnmaBusy = false
const remember = (map, k, v, max = 100000) => { map.delete(k); map.set(k, v); if (map.size > max) map.delete(map.keys().next().value) }
// Permanent record next to the signing key (the persistent disk): certificates and real outages come back after a restart
const ledger = new Ledger(process.env.LEDGER_FILE || (process.env.CERT_KEY_FILE && join(dirname(process.env.CERT_KEY_FILE), 'ledger.jsonl')))
for (const c of ledger.ofType('certificate', 500)) issued.set(c.id, c.cert)
phoneEvents.events.push(...ledger.ofType('outage', phoneEvents.keep))
console.log(`ledger: ${ledger.entries.length} entries, ${ledger.intact ? 'intact' : 'BROKEN CHAIN'}${ledger.file ? '' : ' (memory only)'}`)
// Real aircraft (OpenSky state vectors, CSV kept out of git in data/raw/). Analysed once at start.
const aircraftFile = process.env.OPENSKY_CSV || (existsSync('data/raw') && readdirSync('data/raw').filter(f => /^opensky.*\.csv$/.test(f)).map(f => join('data/raw', f))[0])
const withEstimates = (file, rows) => { const a = analyseAircraft(rows); return { file, aircraft: a, estimates: locateSourcesFromAircraft(a) } }
// Without the recording, serve the committed summary of it (verdict and last position per aircraft, made by the same code; the raw file stays out of git)
const AIRCRAFT_SUMMARY = new URL('./aircraft-2026-11-10.json', import.meta.url)
const aircraft = aircraftFile ? withEstimates(aircraftFile.split('/').pop(), parseCsv(readFileSync(aircraftFile, 'utf8')))
  : existsSync(AIRCRAFT_SUMMARY) ? JSON.parse(readFileSync(AIRCRAFT_SUMMARY, 'utf8')) : null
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
  // public output: no network id, and only a short device id for real phones
  const live = alarms.filter(a => a.simulated === simulated).slice(-5).map(a => {
    const attribution = attributionOf(a, simulated, st), { net, attribution: _, ...pub } = a
    return { ...pub, device: simulated ? a.device : a.device.slice(0, 6), attribution }
  })
  return { cells, source, campaigns: log.campaigns(), alarms: live, stations: st, events: simulated ? [] : phoneEvents.events.map(e => e.cell ? { ...e, ...cellBounds(e.cell) } : e) }
}
// An alarm's "regional or this vehicle?" answer is worked out from reports measured around the alarm time. While
// witnesses can still arrive (2 min) it is recomputed; after that the last answer is kept, because reports expire
// from the map after 60 s and later reports say nothing about that moment.
function attributionOf(a, simulated, stations) {
  if (a.lat == null) return null
  if (!a.attribution || a.t == null || Date.now() - a.t <= ATTRIBUTION_WINDOW_MS)
    a.attribution = attribute({ device: a.device, lat: a.lat, lon: a.lon, net: a.net, simulated, t: a.t }, store.reports, stations)
  return a.attribution
}
const snapshot = () => ({ real: layer(false), sim: layer(true) })
const broadcast = () => { const msg = `data: ${JSON.stringify(snapshot())}\n\n`; for (const c of clients) c.write(msg) }

const readJson = (req, cb) => {
  let body = ''
  req.on('data', c => { body += c; if (body.length > 20000) req.destroy() })
  req.on('end', () => {
    let v; try { v = JSON.parse(body) } catch { v = null }
    Promise.resolve().then(() => cb(v)).catch(e => fail(req.res, e))
  })
}
// An error inside a request: log it, answer 500 if nothing was sent yet, keep serving everyone else
function fail(res, e) {
  console.error('request failed', e)
  if (res && !res.headersSent) { res.statusCode = 500; res.setHeader('content-type', 'application/json'); res.end('{"error":"internal error"}') }
  else if (res && !res.writableEnded) res.end()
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

// The client's address. Each proxy APPENDS the address it saw to X-Forwarded-For, so only the last entries are
// trustworthy; the first ones are written by the client. TRUST_PROXY_HOPS = how many proxies sit in front of this
// server (Railway: 1). Unset: 1 for connections from this machine (the Vite dev proxy), 0 for everything else.
const TRUST_HOPS = process.env.TRUST_PROXY_HOPS
function clientIp(req) {
  const remote = req.socket.remoteAddress ?? ''
  const hops = TRUST_HOPS ? Math.max(0, parseInt(TRUST_HOPS, 10) || 0) : /^(::1|127\.|::ffff:127\.)/.test(remote) ? 1 : 0
  if (!hops) return remote
  const chain = [...String(req.headers['x-forwarded-for'] ?? '').split(',').map(x => x.trim()).filter(Boolean), remote]
  return chain[chain.length - 1 - hops] ?? chain[0]
}
// Coarse, hashed network id (IPv4 /24, IPv6 /48).
function networkOf(req) {
  const ip = clientIp(req)
  const v4 = ip.replace(/^::ffff:/, '').match(/^(\d+\.\d+\.\d+)\./)
  const prefix = v4 ? v4[1] : ip.split(':').slice(0, 3).join(':')
  return createHash('sha256').update(prefix).digest('hex').slice(0, 12)
}

const STATION_TOKEN = process.env.STATION_TOKEN || ''
const digest = v => createHash('sha256').update(String(v)).digest()
const tokenOk = header => !!STATION_TOKEN && timingSafeEqual(digest(header ?? ''), digest(`Bearer ${STATION_TOKEN}`))
// links for the last 500 in memory; every real certificate stays in the ledger (the SIMULATED demo one does not)
function issue(res, cert) {
  const id = createHash('sha256').update(cert.signature).digest('hex').slice(0, 10)
  issued.set(id, cert); if (issued.size > 500) issued.delete(issued.keys().next().value)
  if (!cert.simulated) ledger.append('certificate', { id, cert })
  res.setHeader('x-cert-id', id); json(res, cert)
}
const json = (res, v, code = 200) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(v)) }

export const TLE_IDS = ['68762', '59103'], tleCache = new Map()
async function tle(id) { const c = tleCache.get(id); if (c && Date.now() - c.at < 2 * 3600e3) return c.text
  const r = await fetch(`https://celestrak.org/NORAD/elements/gp.php?CATNR=${id}&FORMAT=TLE`, { signal: AbortSignal.timeout(15000) }); const text = await r.text()
  if (!r.ok || !/^1 /m.test(text)) { if (c) return c.text; throw new Error('status ' + r.status) }   // keep serving the last good set if a refresh fails
  tleCache.set(id, { at: Date.now(), text }); return text }
Promise.all(TLE_IDS.map(tle)).then(() => console.log('celestrak: live element sets ok'), e => console.log('celestrak: unavailable from this server:', e.message))
const server = http.createServer((req, res) => { req.res = res; try { handle(req, res) } catch (e) { fail(res, e) } })
function handle(req, res) {
  // Other websites may read the public data (GET), but not send anything: no CORS headers on POST or its preflight,
  // so a browser refuses a cross-site POST. Our own pages are on the same origin and need none.
  if (req.method === 'GET' || req.method === 'HEAD') res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end() }
  if (req.method === 'POST' && req.url === '/api/report') return readJson(req, async r => {
    if (!validReport(r)) return json(res, { error: 'invalid report' }, 400)
    // simulated demo reports go only to the simulation layer, under SIMULATED-… ids that no real phone can have
    // (real ids are derived from the signing key); real reports must be signed, fresh and not replayed
    const net = networkOf(req), sim = r.simulated === true
    if (sim) {
      if (!/^SIMULATED-/.test(r.device)) return json(res, { error: 'simulated reports need a SIMULATED- device id' }, 400)
      if (!limits.sim.hit(net)) return json(res, { error: 'too many simulated reports from this network' }, 429)
    } else { const why = await verifier.check(r, Date.now(), net); if (why) return json(res, { error: why }, why.startsWith('too') ? 429 : 401) }
    const t = sim ? Date.now() : Math.min(r.t, Date.now()) // queued reports keep the time they were measured
    store.add(r, t, net)
    const trusted = lastTrustedCell[sim ? 'sim' : 'real']
    if (r.state === 'trusted') remember(trusted, r.device, cellOf(r.lat, r.lon))
    const alarm = theftAlarm(r, trusted.get(r.device))
    if (alarm && !alarms.some(a => a.device === alarm.device && a.simulated === sim)) {
      alarms.push({ ...alarm, simulated: sim, net: sim ? null : net, t }) // t: when the report was measured
      if (alarms.length > 1000) alarms.splice(alarms.findIndex(a => a.simulated === sim), 1)
    }
    const attribution = r.state !== 'trusted' && !sim ? attribute({ device: r.device, lat: r.lat, lon: r.lon, net, t }, store.reports, STATIONS) : null
    if (!sim) { // a finished outage also goes into the permanent record
      const before = phoneEvents.events.at(-1); phoneEvents.add(r, t); history.add(r, t, attribution?.text)
      const ev = phoneEvents.events.at(-1); if (ev && ev !== before) ledger.append('outage', ev) }
    broadcast()
    json(res, { ok: true, attribution })
  })
  // Start the guided demo from a clean simulation; real reports, alarms and incidents are untouched
  if (req.method === 'POST' && req.url === '/api/sim/reset') {
    store.reports = store.reports.filter(r => !r.simulated)
    for (let i = alarms.length - 1; i >= 0; i--) if (alarms[i].simulated) alarms.splice(i, 1)
    lastTrustedCell.sim.clear()
    intel.sim = new IncidentLog()
    broadcast(); return json(res, { ok: true })
  }
  // A reference station's verdict, worked out in the browser from its RINEX file (engine/rinex.js)
  // Station results change the "regional or you?" answer for real vehicles, so only an operator holding
  // STATION_TOKEN may post them (Authorization: Bearer <token>). Without STATION_TOKEN the endpoint is off.
  if (req.method === 'POST' && req.url === '/api/station') return readJson(req, s => {
    if (!STATION_TOKEN) return json(res, { error: 'station uploads are disabled on this server (no STATION_TOKEN set)' }, 403)
    if (!tokenOk(req.headers.authorization)) return json(res, { error: 'station token required' }, 401)
    const ok = s && typeof s.code === 'string' && s.code.length <= 9 && ['clean', 'jammed', 'unknown'].includes(s.state) && Array.isArray(s.periods)
    if (!ok) return json(res, { error: 'invalid station result' }, 400)
    let st = STATIONS.find(x => x.code === s.code.toUpperCase())
    if (!st) return json(res, { error: `unknown station ${s.code}: only the built-in reference stations can be updated` }, 400) // no new stations from requests
    // periods as engine/rinex.js makes them ({ from, to, maxDrop }, numbers only): stored rebuilt, never as sent
    const num = Number.isFinite
    if (!s.periods.every(p => p && num(p.from) && num(p.to) && p.to >= p.from && num(p.maxDrop)) || (s.baseline != null && !num(s.baseline)))
      return json(res, { error: 'invalid station periods: expected [{ from, to, maxDrop }] with numbers' }, 400)
    Object.assign(st, { state: s.state, periods: s.periods.slice(0, 50).map(p => ({ from: p.from, to: p.to, maxDrop: p.maxDrop })), baseline: s.baseline ?? null },
      Number.isFinite(s.lat) && Number.isFinite(s.lon) ? { lat: s.lat, lon: s.lon, approximate: false } : {})
    broadcast(); json(res, { ok: true, station: st })
  })
  // A phone's signal record. The request only proves which phone is asking (signed with its session key, fresh);
  // every segment comes from the signed reports this server accepted from that phone. Nothing in the body is signed.
  if (req.method === 'POST' && req.url === '/api/certificate') return readJson(req, async q => {
    if (!limits.cert.hit(networkOf(req))) return json(res, { error: 'too many certificates from this network' }, 429)
    if (!q || typeof q !== 'object' || Array.isArray(q) || q.kind !== 'certificate' || typeof q.device !== 'string' || typeof q.sig !== 'string')
      return json(res, { error: 'invalid certificate request: send { kind: "certificate", t } signed with the phone key' }, 400)
    if (!Number.isFinite(q.t) || Math.abs(Date.now() - q.t) > 120000 || !(await verifySignature(q)))
      return json(res, { error: 'send a fresh certificate request signed with the phone key' }, 401)
    const periods = history.periods(q.device).slice(-MAX_SEGMENTS) // the most recent periods
    if (!periods.length) return json(res, { error: 'no reports from this phone yet' }, 404)
    const hms = t => new Date(t).toISOString().slice(11, 19)
    issue(res, makeCertificate({ vehicle: `Phone ${q.device.slice(0, 6)}`, trip: `Signal record ${new Date(periods[0].from).toISOString().slice(0, 10)} (times UTC)`,
      segments: periods.map(p => ({ from: hms(p.from), to: hms(p.to), verdict: p.state === 'trusted' ? 'verified' : 'broken',
        reasons: p.state === 'trusted' ? [] : [p.state, ...p.fired, ...(p.attribution ? [p.attribution] : [])] })) }))
  })
  // The dashboard demo: a fixed, clearly marked SIMULATED trip. The client chooses nothing in it.
  if (req.method === 'POST' && req.url === '/api/certificate/demo') {
    if (!limits.cert.hit(networkOf(req))) return json(res, { error: 'too many certificates from this network' }, 429)
    const attr = alarms.filter(a => a.simulated && a.lat != null).map(a => attributionOf(a, true, [])).at(-1)
    return issue(res, makeCertificate({ simulated: true, vehicle: 'SIMULATED LT-482', trip: 'Kaunas depot to Garliava (SIMULATED demo, not evidence)', segments: [
      { from: '22:05', to: '02:13', verdict: 'verified' },
      { from: '02:14', to: '02:31', verdict: 'broken', reasons: ['jamming signature', 'GNSS lost while moving', ...(attr ? [attr.text] : [])] },
      { from: '02:31', to: '02:40', verdict: 'verified' }] }))
  }
  if (req.method === 'GET' && req.url.startsWith('/api/certificate/')) { const c = issued.get(req.url.split('/').pop()); return c ? json(res, c) : json(res, { error: 'unknown or expired certificate link' }, 404) }
  if (req.method === 'POST' && req.url === '/api/verify') return readJson(req, c => json(res, { valid: !!c && verifyCertificate(c) }))
  // OSNMA runs a Python process for minutes: one job at a time, a few per network per hour, OSNMA_MAX_MB per upload
  if (req.method === 'POST' && req.url.startsWith('/api/osnma')) {
    if (osnmaBusy) return json(res, { error: 'another OSNMA check is running, try again in a few minutes' }, 503)
    if (!limits.osnma.hit(networkOf(req))) return json(res, { error: 'too many OSNMA checks from this network' }, 429)
    const max = (+process.env.OSNMA_MAX_MB || 50) * 1e6
    if (+req.headers['content-length'] > max) return json(res, { error: `file larger than ${max / 1e6} MB` }, 413)
    osnmaBusy = true
    let body = '', tooBig = false, started = false
    req.on('data', c => { if (tooBig) return; body += c; if (body.length > max) { tooBig = true; body = ''; json(res, { error: `file larger than ${max / 1e6} MB` }, 413); req.destroy() } })
    req.on('close', () => { if (!started) osnmaBusy = false }) // upload aborted or refused: no job was started
    return req.on('end', () => { if (tooBig) return; started = true; osnmaCheck(body, new URL(req.url, 'http://x').searchParams.get('chipset'), (v, code) => { osnmaBusy = false; json(res, v, code) }) })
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
  let path; try { path = decodeURIComponent(req.url.split('?')[0]) } catch { res.statusCode = 400; return res.end() }
  const file = join('dist', path === '/' ? 'index.html' : path)
  if (req.method === 'GET' && !path.includes('..') && existsSync(file) && !file.endsWith('/')) {
    try { const body = readFileSync(file); res.setHeader('content-type', MIME[file.slice(file.lastIndexOf('.'))] ?? 'application/octet-stream'); return res.end(body) } catch { /* a directory: fall through */ }
  }
  res.statusCode = 404; res.end()
}
setInterval(broadcast, 5000) // expire old reports on the map even when nobody reports

// A server that cannot start (port taken, no permission) must exit, so the host restarts it; the guards above are only for
// errors while serving requests. Without this, the uncaughtException guard kept a server running that listened nowhere.
server.on('error', e => { console.error('server cannot start:', e.message); process.exit(1) })
if (import.meta.url === `file://${process.argv[1]}`) server.listen(PORT, () => console.log(`inVisable server on :${PORT}`))
