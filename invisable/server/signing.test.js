import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newDeviceKey, signReport } from '../engine/sign.js'
import { ReportVerifier } from './signing.js'

const base = (seq, t = Date.now()) => ({ lat: 54.8972, lon: 23.912, state: 'trusted', fired: [], t, seq })

test('a signed fresh report is accepted', async () => {
  const k = await newDeviceKey(), v = new ReportVerifier()
  assert.equal(await v.check(await signReport(base(1), k)), null)
})
test('changing any field after signing is rejected', async () => {
  const k = await newDeviceKey(), r = await signReport(base(1), k)
  assert.equal(await new ReportVerifier().check({ ...r, state: 'jammed' }), 'bad signature')
})
test('reporting under another phone\'s id is rejected', async () => {
  const k = await newDeviceKey(), other = await newDeviceKey(), r = await signReport(base(1), k)
  assert.equal(await new ReportVerifier().check({ ...r, device: other.device }), 'bad signature')
})
test('replayed and stale reports are rejected', async () => {
  const k = await newDeviceKey(), v = new ReportVerifier()
  const r = await signReport(base(5), k)
  assert.equal(await v.check(r), null)
  assert.equal(await v.check(r), 'replayed report')
  assert.equal(await v.check(await signReport(base(6, Date.now() - 2400000), k)), 'stale or future timestamp')
})
test('an unsigned report is rejected', async () => {
  assert.equal(await new ReportVerifier().check({ ...base(1), device: 'abc' }), 'bad signature')
})

test('one network cannot create endless new phones, and a phone cannot report faster than once a second', async () => {
  const v = new ReportVerifier({ maxNewPerHour: 3 }), now = Date.now()
  for (let i = 0; i < 3; i++) assert.equal(await v.check(await signReport(base(1, now), await newDeviceKey()), now, 'net-A'), null)
  assert.equal(await v.check(await signReport(base(1, now), await newDeviceKey()), now, 'net-A'), 'too many new devices from this network')
  assert.equal(await v.check(await signReport(base(1, now), await newDeviceKey()), now, 'net-B'), null)
  const k = await newDeviceKey()
  assert.equal(await v.check(await signReport(base(1, now), k), now, 'net-C'), null)
  assert.equal(await v.check(await signReport(base(2, now), k), now + 200, 'net-C'), 'too frequent')
})

test('reports queued while offline are accepted when the network returns, in order, but not from the future', async () => {
  const k = await newDeviceKey(), v = new ReportVerifier(), now = Date.now()
  for (let i = 0; i < 5; i++) assert.equal(await v.check(await signReport(base(i + 1, now - 600000 + i * 3000), k), now), null)
  assert.equal(await v.check(await signReport(base(9, now + 600000), k), now), 'stale or future timestamp')
})

test('a full verifier refuses new devices instead of forgetting old ones, and forgets only devices whose reports are all stale', async () => {
  const v = new ReportVerifier({ maxDevices: 2, maxNewPerHour: Infinity }), now = Date.now()
  const a = await newDeviceKey(), old = await signReport(base(1, now), a)
  assert.equal(await v.check(old, now), null)
  assert.equal(await v.check(await signReport(base(1, now), await newDeviceKey()), now), null)
  assert.equal(await v.check(await signReport(base(1, now), await newDeviceKey()), now), 'too many active devices, try again later')
  assert.equal(await v.check(old, now), 'replayed report') // still remembered
  const later = now + 1900000 // all reports above are now older than 30 min
  assert.equal(await v.check(await signReport(base(1, later), await newDeviceKey()), later), null)
  assert.equal(await v.check(old, later), 'stale or future timestamp')
})
