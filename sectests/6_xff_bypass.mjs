// Test 6: forged X-Forwarded-For header to dodge the per-network limits.
// server/index.js trusts the header when the connection comes from the same machine (127.0.0.1),
// which is the case behind the Vite dev proxy (`npm run dev`, used for phone tests). It takes the FIRST
// address in the header, and that one is written by the client.
import http from 'node:http'
import { startServer, request, phone, realCells, check, done } from './lib.mjs'

const randomIp = () => `${10 + Math.floor(Math.random() * 200)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.7`

async function fiftyPhones(port, headers) {
  let ok = 0
  for (let i = 0; i < 50; i++) {
    const p = await phone()
    if ((await request(port, 'POST', '/api/report', await p.report(), headers())).status === 200) ok++
  }
  return { ok, cell: (await realCells(srv.port))[0] }
}

// A proxy that behaves like Vite's (http-proxy with xfwd: true): it ADDS the client's address to the end of
// whatever X-Forwarded-For the client sent.
function viteLikeProxy(target) {
  const p = http.createServer((req, res) => {
    const xff = req.headers['x-forwarded-for']
    const headers = { ...req.headers, 'x-forwarded-for': (xff ? `${xff},` : '') + req.socket.remoteAddress }
    const up = http.request({ host: '127.0.0.1', port: target, method: req.method, path: req.url, headers }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res) })
    req.pipe(up)
  })
  return new Promise(ok => p.listen(0, '127.0.0.1', () => ok({ port: p.address().port, close: () => p.close() })))
}

let srv = await startServer()
const proxy = await viteLikeProxy(srv.port)
const viaProxy = await fiftyPhones(proxy.port, () => ({ 'x-forwarded-for': randomIp() }))
console.log(`through a Vite-like proxy, random X-Forwarded-For: ${viaProxy.ok}/50 accepted, Kaunas area counts ${viaProxy.cell?.devices} devices`)
check('forged header does not lift the 30-new-devices limit (via proxy)', viaProxy.ok <= 30)
check('forged header does not lift the 5-per-area limit (via proxy)', (viaProxy.cell?.devices ?? 0) <= 5)
proxy.close(); srv.stop()

// The opposite problem: a proxy that is NOT on the same machine (e.g. a cloud host's edge proxy).
// The server then ignores the header and sees the proxy's address for everyone: all users are one "network".
// Simulated by connecting from a non-loopback address of this machine, with a different real user each time.
import { networkInterfaces } from 'node:os'
const lanIp = Object.values(networkInterfaces()).flat().find(a => a.family === 'IPv4' && !a.internal)?.address
if (lanIp) {
  srv = await startServer()
  let ok = 0
  for (let i = 0; i < 40; i++) {
    const p = await phone(), body = JSON.stringify(await p.report({ lat: 54.9 + i * 0.01 })) // 40 different honest users, different areas
    const status = await new Promise(res => {
      const r = http.request({ host: lanIp, port: srv.port, method: 'POST', path: '/api/report', headers: { 'content-type': 'application/json', 'x-forwarded-for': randomIp() } }, x => { x.resume(); res(x.statusCode) })
      r.end(body)
    })
    if (status === 200) ok++
  }
  console.log(`40 different users behind one remote proxy: ${ok}/40 accepted`)
  check('honest users behind a shared remote proxy are not limited as one network', ok === 40)
  srv.stop()
}
process.exitCode = done()
