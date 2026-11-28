// Test 2: capture a real signed report and send it again. Expected: rejected.
import { startServer, request, phone, check, done, REPO } from './lib.mjs'

const srv = await startServer()
const p = await phone()
const captured = await p.report()
const first = await request(srv.port, 'POST', '/api/report', captured)
const again = await request(srv.port, 'POST', '/api/report', captured)
console.log(`original: ${first.status}; same bytes again: ${again.status} ${JSON.stringify(again.body)}`)
check('original report accepted', first.status === 200)
check('replayed report rejected', again.status !== 200)

// A newer report, then the old one replayed: still rejected?
await new Promise(r => setTimeout(r, 1100))
await request(srv.port, 'POST', '/api/report', await p.report())
const late = await request(srv.port, 'POST', '/api/report', captured)
check('old report replayed after newer ones is rejected', late.status !== 200, `${late.status} ${late.body.error ?? ''}`)
srv.stop()

// Weak spot in signing.js: when more than 100,000 devices are remembered, the memory is wiped,
// and every old report can be replayed once. Tested on the verifier directly (100,001 devices over HTTP is slow).
// An attacker reaches this number with the X-Forwarded-For bypass (test 6), which removes the new-device limit.
if (process.argv.includes('--eviction')) {
  const { ReportVerifier } = await import(`${REPO}/server/signing.js`)
  const { newDeviceKey, signReport } = await import(`${REPO}/engine/sign.js`)
  const v = new ReportVerifier({ maxNewPerHour: Infinity }) // same effect as a different network per device
  const victim = await newDeviceKey()
  const old = await signReport({ lat: 54.9, lon: 23.9, state: 'jammed', fired: [], t: Date.now(), seq: 1 }, victim)
  check('victim report accepted first time', (await v.check(old)) === null)
  const filler = await newDeviceKey() // one key, many device ids would fail the id check, so make real keys
  console.log('filling the verifier with 100,001 devices (about a minute)…')
  for (let i = 0; i <= 100000; i++) {
    const k = i === 0 ? filler : await newDeviceKey()
    await v.check(await signReport({ lat: 54.9, lon: 23.9, state: 'trusted', fired: [], t: Date.now(), seq: 1 }, k), Date.now(), `net${i}`)
  }
  const replay = await v.check(old)
  check('replay still rejected after 100,001 devices', replay !== null, replay ?? 'accepted again')
}
process.exitCode = done()
