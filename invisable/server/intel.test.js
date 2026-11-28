import { test } from 'node:test'
import assert from 'node:assert/strict'
import { IncidentLog } from './intel.js'
import { makeCertificate, verifyCertificate } from './certs.js'
import { theftAlarm } from './theft.js'

const cell = (key, state, lat) => ({ key, state, south: lat, north: lat + .009, west: 23.9, east: 23.916, affected: 3, checks: ['cn0_uniform', 'doppler_range'] })
const sea = { lat: 55.25, lon: 20.4 }

test('spoofing in two areas pushing phones to the same fake point = one campaign, exported as STIX 2.1', () => {
  const log = new IncidentLog()
  log.update([cell('1:1', 'spoofed', 54.9), cell('5:5', 'spoofed', 55.7)], [{ cell: '1:1', fake: sea }, { cell: '5:5', fake: { lat: 55.251, lon: 20.401 } }], 0)
  const [c] = log.campaigns()
  assert.equal(c.incidents, 2); assert.equal(c.type, 'spoofed')
  const b = log.stix()
  assert.equal(b.type, 'bundle')
  assert.ok(b.objects.every(o => o.type === 'bundle' || o.spec_version === '2.1'))
  assert.ok(b.objects.some(o => o.type === 'campaign') && b.objects.some(o => o.type === 'sighting'))
})
test('a single incident is not a campaign; different fake points are different campaigns', () => {
  const log = new IncidentLog()
  log.update([cell('1:1', 'spoofed', 54.9)], [{ cell: '1:1', fake: sea }], 0)
  assert.equal(log.campaigns().length, 0)
  log.update([cell('2:2', 'spoofed', 55.1)], [{ cell: '2:2', fake: { lat: 57, lon: 24 } }], 0)
  assert.equal(log.campaigns().length, 0)
})
test('certificates verify, and changing one character breaks the signature', () => {
  const cert = makeCertificate({ vehicle: 'LT-482', trip: 'T1', segments: [{ from: '22:05', to: '02:13', verdict: 'verified' }, { from: '02:14', to: '02:31', verdict: 'broken', reasons: ['jamming signature'] }] })
  assert.ok(verifyCertificate(cert))
  assert.ok(!verifyCertificate({ ...cert, segments: [{ ...cert.segments[0] }, { ...cert.segments[1], verdict: 'verified' }] }))
  assert.ok(!verifyCertificate({ ...cert, vehicle: 'LT-483' }))
})
test('theft alarm only when jammed AND moving AND a vehicle', () => {
  assert.ok(theftAlarm({ device: 'v', vehicle: true, moving: true, state: 'jammed' }, '1:1'))
  assert.equal(theftAlarm({ device: 'v', vehicle: true, moving: false, state: 'jammed' }), null)
  assert.equal(theftAlarm({ device: 'v', vehicle: true, moving: true, state: 'trusted' }), null)
  assert.equal(theftAlarm({ device: 'p', moving: true, state: 'jammed' }), null)
})
