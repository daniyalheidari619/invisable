import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeCertificate, verifyCertificate, keyId, BASIS } from './certs.js'

const trip = { vehicle: 'Phone abc123', trip: 'Signal record', segments: [{ from: '10:00:00', to: '10:05:00', verdict: 'broken', reasons: ['jammed'] }] }

test('a certificate states its key, its basis and whether it is simulated, inside the signed part', () => {
  const c = makeCertificate(trip)
  assert.equal(verifyCertificate(c), true)
  assert.equal(c.keyId, keyId); assert.match(c.keyId, /^[0-9a-f]{16}$/)
  assert.equal(c.basis, BASIS); assert.equal(c.simulated, false)
  assert.equal(makeCertificate({ ...trip, vehicle: 'SIMULATED LT-482' }).simulated, true)
  assert.equal(verifyCertificate({ ...c, basis: 'independently measured' }), false)
  assert.equal(verifyCertificate({ ...c, simulated: true }), false)
})
test('changing the vehicle, or editing the signature by one character, makes a certificate invalid', () => {
  const c = makeCertificate(trip)
  assert.equal(verifyCertificate({ ...c, vehicle: 'LT-999' }), false)
  assert.equal(verifyCertificate({ ...c, signature: c.signature + '*' }), false) // Node's decoder would skip the '*'
  assert.equal(verifyCertificate({ ...c, signature: c.signature.slice(0, -1) }), false) // one '=' deleted
  assert.equal(verifyCertificate({ ...c, signature: c.signature.slice(0, -2) }), false) // padding deleted
  assert.equal(verifyCertificate({ ...c, signature: 123 }), false)
  for (const bad of [null, 'text', [], 42]) assert.equal(verifyCertificate(bad), false)
})
test('only known verdicts, 1 to 50 segments and short texts can be signed', () => {
  assert.throws(() => makeCertificate({ ...trip, segments: [null] }))
  assert.throws(() => makeCertificate({ ...trip, segments: [{ from: 'a', to: 'b', verdict: 'fine' }] }))
  assert.throws(() => makeCertificate({ ...trip, segments: [] }))
  assert.throws(() => makeCertificate({ ...trip, segments: Array(51).fill(trip.segments[0]) }))
  assert.equal(makeCertificate({ ...trip, segments: [{ from: 'a', to: 'b', verdict: 'inconclusive' }] }).segments[0].verdict, 'inconclusive')
  const long = makeCertificate({ ...trip, vehicle: 'x'.repeat(500) })
  assert.equal(long.vehicle.length, 120); assert.equal(verifyCertificate(long), true)
})
test('a certificate field with HTML in it is still just data (the verify page shows it as text)', () => {
  const c = makeCertificate({ ...trip, vehicle: '<img src=x onerror=alert(1)>' })
  assert.equal(c.vehicle, '<img src=x onerror=alert(1)>'); assert.equal(verifyCertificate(c), true)
})
