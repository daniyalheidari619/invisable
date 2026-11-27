// inVisable report server: POST /api/report, GET /api/cells, GET /api/stream (live updates). No exact positions are stored.
import http from 'node:http'
import { CellStore, validReport } from './cells.js'

const PORT = +process.env.PORT || 8787
const store = new CellStore({ minDevices: +process.env.MIN_DEVICES || 1 })
const clients = new Set()
const broadcast = () => { const msg = `data: ${JSON.stringify(store.cells())}\n\n`; for (const c of clients) c.write(msg) }

export const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Headers', 'content-type'); return res.end() }
  if (req.method === 'POST' && req.url === '/api/report') {
    let body = ''
    req.on('data', c => { body += c; if (body.length > 10000) req.destroy() })
    req.on('end', () => {
      let r; try { r = JSON.parse(body) } catch { r = null }
      if (!validReport(r)) { res.statusCode = 400; return res.end('{"error":"invalid report"}') }
      store.add(r); broadcast(); res.end('{"ok":true}')
    })
    return
  }
  if (req.url === '/api/cells') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(store.cells())) }
  if (req.url === '/api/stream') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' })
    res.write(`data: ${JSON.stringify(store.cells())}\n\n`); clients.add(res); req.on('close', () => clients.delete(res)); return
  }
  res.statusCode = 404; res.end()
})
setInterval(broadcast, 5000) // expire old reports on the map even when nobody reports

if (import.meta.url === `file://${process.argv[1]}`) server.listen(PORT, () => console.log(`inVisable server on :${PORT}`))
