// Starts a real copy of the server and sends it requests that used to stop it.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import http from 'node:http'

const PORT = 20000 + Math.floor(Math.random() * 20000)
let proc
const send = (method, path, body, headers = {}) => new Promise((ok, fail) => {
  const req = http.request({ host: '127.0.0.1', port: PORT, method, path, headers: { 'content-type': 'application/json', ...headers } }, res => {
    let text = ''; res.on('data', c => text += c); res.on('end', () => ok(Object.assign(new Number(res.statusCode), { headers: res.headers, text })))
  })
  req.on('error', fail); req.end(body)
})
const TOKEN = 'test-station-token', auth = { authorization: `Bearer ${TOKEN}` }
before(async () => {
  proc = spawn(process.execPath, ['server/index.js'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, PORT: String(PORT), STATION_TOKEN: TOKEN }, stdio: ['ignore', 'pipe', 'pipe'] })
  await new Promise((ok, fail) => { proc.stdout.on('data', d => String(d).includes('server on') && ok()); proc.on('exit', c => fail(new Error(`server exited ${c}`))) })
})
after(() => proc?.kill())

test('a malformed URL gets 400 and the server keeps running', async () => {
  assert.equal(+await send('GET', '/%E0%A4%A'), 400)
  assert.equal(+await send('GET', '/%'), 400)
  assert.equal(+await send('GET', '/api/cells'), 200)
})
test('a certificate request with null segments gets 400 and the server keeps running', async () => {
  assert.equal(+await send('POST', '/api/certificate', '{"segments":[null]}'), 400)
  assert.equal(+await send('POST', '/api/certificate', '[1,2]'), 400)
  assert.equal(+await send('POST', '/api/certificate', 'not json'), 400)
  assert.equal(+await send('POST', '/api/verify', '{"segments":[null],"signature":null}'), 200)
  assert.equal(+await send('GET', '/api/cells'), 200)
})

test('other websites may read public data but get no CORS permission to POST', async () => {
  const get = await send('GET', '/api/cells', null, { origin: 'https://evil.example' })
  assert.equal(get.headers['access-control-allow-origin'], '*')
  const pre = await send('OPTIONS', '/api/report', null, { origin: 'https://evil.example', 'access-control-request-method': 'POST' })
  assert.equal(pre.headers['access-control-allow-origin'], undefined)
  const post = await send('POST', '/api/report', '{}', { origin: 'https://evil.example' })
  assert.equal(post.headers['access-control-allow-origin'], undefined)
})
test('station uploads: only built-in stations, only numeric periods', async () => {
  const station = s => send('POST', '/api/station', JSON.stringify(s), auth)
  assert.equal(+await station({ code: 'FAKE', state: 'jammed', periods: [], lat: 54.9, lon: 23.9 }), 400) // cannot invent a station
  assert.equal(+await station({ code: 'SAKI', state: 'jammed', periods: [{ from: 1, to: 2, maxDrop: '<b>x</b>' }] }), 400)
  assert.equal(+await station({ code: 'SAKI', state: 'jammed', periods: ['<img src=x>'] }), 400)
  const ok = await station({ code: 'SAKI', state: 'jammed', periods: [{ from: 1, to: 2, maxDrop: 12.5, extra: '<script>' }], baseline: 44 })
  assert.equal(+ok, 200); assert.deepEqual(JSON.parse(ok.text).station.periods, [{ from: 1, to: 2, maxDrop: 12.5 }])
  assert.equal(+await send('POST', '/api/station', JSON.stringify({ code: 'SAKI', state: 'clean', periods: [] })), 401) // no token
})
test('a report with an unknown check id or state is refused', async () => {
  const base = { device: 'SIMULATED-T1', lat: 54.9, lon: 23.9, state: 'jammed', fired: ['fix_lost'], simulated: true }
  assert.equal(+await send('POST', '/api/report', JSON.stringify(base)), 200)
  assert.equal(+await send('POST', '/api/report', JSON.stringify({ ...base, fired: ['made_up'] })), 400)
  assert.equal(+await send('POST', '/api/report', JSON.stringify({ ...base, state: 'constructor' })), 400)
})

test('a server that cannot get its port exits instead of running without listening', async () => {
  const second = spawn(process.execPath, ['server/index.js'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] })
  const code = await new Promise((ok, fail) => { second.on('exit', ok); setTimeout(() => { second.kill(); fail(new Error('still running after 10 s')) }, 10000) })
  assert.equal(code, 1)
  assert.equal(+await send('GET', '/api/cells'), 200) // the first server is unaffected
})
