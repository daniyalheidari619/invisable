// inVisable report server. No exact positions are stored: reports are reduced to ≈1 km areas.
//   POST /api/report      phone verdicts            GET /api/stream   live areas, campaigns, alarms
//   GET  /api/cells       areas                     GET /api/stix     campaigns as a STIX 2.1 bundle
//   POST /api/certificate sign a trip               POST /api/verify  check a certificate
import http from 'node:http'
import { CellStore, validReport, cellOf } from './cells.js'
import { IncidentLog } from './intel.js'
import { makeCertificate, verifyCertificate, publicKeyPem } from './certs.js'
import { theftAlarm } from './theft.js'

const PORT = +process.env.PORT || 8787
const store = new CellStore({ minDevices: +process.env.MIN_DEVICES || 1 })
const intel = new IncidentLog(), alarms = [], lastTrustedCell = new Map()
const clients = new Set()
const snapshot = () => { const cells = store.cells(); intel.update(cells, store.reports); return { cells, campaigns: intel.campaigns(), alarms: alarms.slice(-5) } }
const broadcast = () => { const msg = `data: ${JSON.stringify(snapshot())}\n\n`; for (const c of clients) c.write(msg) }

const readJson = (req, cb) => {
  let body = ''
  req.on('data', c => { body += c; if (body.length > 20000) req.destroy() })
  req.on('end', () => { let v; try { v = JSON.parse(body) } catch { v = null } cb(v) })
}
const json = (res, v, code = 200) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(v)) }

export const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Headers', 'content-type'); return res.end() }
  if (req.method === 'POST' && req.url === '/api/report') return readJson(req, r => {
    if (!validReport(r)) return json(res, { error: 'invalid report' }, 400)
    store.add(r)
    if (r.state === 'trusted') lastTrustedCell.set(r.device, cellOf(r.lat, r.lon))
    const alarm = theftAlarm(r, lastTrustedCell.get(r.device))
    if (alarm && !alarms.some(a => a.device === alarm.device)) alarms.push(alarm)
    broadcast(); json(res, { ok: true })
  })
  if (req.method === 'POST' && req.url === '/api/certificate') return readJson(req, t => {
    if (!t || !Array.isArray(t.segments) || !t.segments.length) return json(res, { error: 'trip needs segments' }, 400)
    json(res, makeCertificate(t))
  })
  if (req.method === 'POST' && req.url === '/api/verify') return readJson(req, c => json(res, { valid: !!c && verifyCertificate(c) }))
  if (req.url === '/api/public-key') { res.setHeader('content-type', 'text/plain'); return res.end(publicKeyPem) }
  if (req.url === '/api/cells') return json(res, store.cells())
  if (req.url === '/api/stix') { res.setHeader('content-disposition', 'attachment; filename="invisable-stix.json"'); return json(res, intel.stix()) }
  if (req.url === '/api/stream') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' })
    res.write(`data: ${JSON.stringify(snapshot())}\n\n`); clients.add(res); req.on('close', () => clients.delete(res)); return
  }
  res.statusCode = 404; res.end()
})
setInterval(broadcast, 5000) // expire old reports on the map even when nobody reports

if (import.meta.url === `file://${process.argv[1]}`) server.listen(PORT, () => console.log(`inVisable server on :${PORT}`))
