// Test 3: change one field of a signed report or a certificate. Expected: rejected or invalid.
import { startServer, request, phone, check, done, signReport } from './lib.mjs'

const srv = await startServer()
const p = await phone()
for (const [field, value] of [['state', 'trusted'], ['lat', 54.6872], ['t', Date.now() - 5000], ['seq', 999], ['vehicle', true]]) {
  const r = { ...(await p.report()), [field]: value }
  const res = await request(srv.port, 'POST', '/api/report', r)
  check(`report with changed ${field} rejected`, res.status !== 200, `${res.status} ${res.body.error ?? ''}`)
}

// Certificates: get one the normal way (a phone that reported asks with a request signed by its key), then change it
await request(srv.port, 'POST', '/api/report', await p.report({ seq: 1000, t: Date.now() }))
const cert = (await request(srv.port, 'POST', '/api/certificate', await signReport({ kind: 'certificate', t: Date.now() }, p.key))).body
const verify = async c => (await request(srv.port, 'POST', '/api/verify', c)).body.valid
check('untouched certificate is valid', await verify(cert) === true)
check('certificate with verdict changed is invalid', await verify({ ...cert, segments: [{ ...cert.segments[0], verdict: 'verified' }] }) === false)
check('certificate with vehicle changed is invalid', await verify({ ...cert, vehicle: 'LT-999' }) === false)
check('certificate with an added field is invalid', await verify({ ...cert, note: 'x' }) === false)

// Forgery without tampering: ask the server to sign a trip we made up. No report, key or login is needed.
const lie = { vehicle: 'LT-482', trip: 'Kaunas to border', segments: [{ from: '10:00', to: '10:30', verdict: 'verified', reasons: ['all checks passed'] }] }
const forged = (await request(srv.port, 'POST', '/api/certificate', lie)).body
const forgedValid = await verify(forged)
console.log(`made-up trip sent to /api/certificate → signed, verify says valid=${forgedValid}`)
check('server refuses to sign a trip it has no reports for', forgedValid !== true)
// A real phone's signed request with its own made-up segments: the segments must be ignored
const mine = (await request(srv.port, 'POST', '/api/certificate', await signReport({ kind: 'certificate', t: Date.now(), segments: lie.segments }, p.key))).body
check('a signed request cannot choose the certificate segments', !JSON.stringify(mine.segments ?? []).includes('all checks passed'))

srv.stop(); process.exitCode = done()
