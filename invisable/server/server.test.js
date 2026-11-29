// Starts a real copy of the server and sends it requests that used to stop it.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import http from 'node:http'

const PORT = 20000 + Math.floor(Math.random() * 20000)
let proc
const send = (method, path, body) => new Promise((ok, fail) => {
  const req = http.request({ host: '127.0.0.1', port: PORT, method, path, headers: { 'content-type': 'application/json' } }, res => { res.resume(); res.on('end', () => ok(res.statusCode)) })
  req.on('error', fail); req.end(body)
})
before(async () => {
  proc = spawn(process.execPath, ['server/index.js'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'pipe'] })
  await new Promise((ok, fail) => { proc.stdout.on('data', d => String(d).includes('server on') && ok()); proc.on('exit', c => fail(new Error(`server exited ${c}`))) })
})
after(() => proc?.kill())

test('a malformed URL gets 400 and the server keeps running', async () => {
  assert.equal(await send('GET', '/%E0%A4%A'), 400)
  assert.equal(await send('GET', '/%'), 400)
  assert.equal(await send('GET', '/api/cells'), 200)
})
test('a certificate request with null segments gets 400 and the server keeps running', async () => {
  assert.equal(await send('POST', '/api/certificate', '{"segments":[null]}'), 400)
  assert.equal(await send('POST', '/api/certificate', '[1,2]'), 400)
  assert.equal(await send('POST', '/api/certificate', 'not json'), 400)
  assert.equal(await send('POST', '/api/verify', '{"segments":[null],"signature":null}'), 200)
  assert.equal(await send('GET', '/api/cells'), 200)
})
