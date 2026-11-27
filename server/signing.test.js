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
  assert.equal(await v.check(await signReport(base(6, Date.now() - 600000), k)), 'stale or future timestamp')
})
test('an unsigned report is rejected', async () => {
  assert.equal(await new ReportVerifier().check({ ...base(1), device: 'abc' }), 'bad signature')
})
