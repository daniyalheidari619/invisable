// Shared helpers for the inVisable attack tests.
// Starts a fresh copy of the report server for each test, so tests don't affect each other.
import { spawn } from 'node:child_process'
import http from 'node:http'
import { resolve } from 'node:path'

export const REPO = resolve(process.env.REPO || new URL('../invisable/', import.meta.url).pathname) // the app lives in invisable/ next to this folder
const { newDeviceKey, signReport } = await import(`${REPO}/engine/sign.js`)
export { newDeviceKey, signReport }

export const KAUNAS = { lat: 54.8985, lon: 23.9036 }

// Servers this test started: always stopped when the test ends, even after a crash or Ctrl+C,
// so no orphan keeps a port busy for the next run.
const running = new Set()
process.on('exit', () => { for (const p of running) p.kill() })
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130))

let nextPort = 8800
export async function startServer() {
  const port = nextPort++
  const proc = spawn(process.execPath, ['server/index.js'], { cwd: REPO, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] })
  running.add(proc); proc.on('exit', () => running.delete(proc))
  let stderr = ''; proc.stderr.on('data', d => { stderr += d })
  await new Promise((ok, fail) => {
    proc.stdout.on('data', d => { if (String(d).includes('server on')) ok() })
    proc.on('exit', c => fail(new Error(/EADDRINUSE/.test(stderr)
      ? `port ${port} is already in use (an old test server still running? find it with: ss -ltnp | grep ${port})`
      : `server exited ${c}\n${stderr.trim()}`)))
    setTimeout(() => fail(new Error('server did not start')), 10000)
  })
  return { port, stop: () => proc.kill() }
}

// Plain HTTP request. Returns { status, body }.
export function request(port, method, path, body, headers = {}) {
  return new Promise((ok, fail) => {
    const data = body == null ? null : JSON.stringify(body)
    const req = http.request({ host: '127.0.0.1', port, method, path, headers: { 'content-type': 'application/json', ...headers } }, res => {
      let s = ''; res.on('data', c => s += c); res.on('end', () => { let j; try { j = JSON.parse(s) } catch { j = s } ok({ status: res.statusCode, body: j, headers: res.headers }) })
    })
    req.on('error', fail); if (data) req.write(data); req.end()
  })
}

// A fake phone: its own key, and a counter so each report has a new sequence number.
export async function phone() {
  const key = await newDeviceKey(); let seq = 0
  return {
    key, device: key.device,
    report: (fields = {}) => signReport({ ...KAUNAS, state: 'jammed', fired: ['fix_lost'], vehicle: false, moving: false, seen: [], fake: null, t: Date.now(), seq: ++seq, ...fields }, key),
  }
}

// The real (non-simulated) map layer, as the dashboard sees it.
export const realCells = async port => (await request(port, 'GET', '/api/cells')).body.real.cells

let failures = 0
export function check(name, pass, detail = '') {
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
  if (!pass) failures++
}
export const done = () => { console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed'); return failures }
