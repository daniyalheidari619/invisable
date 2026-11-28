import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DeviceEvents } from './events.js'

test('a phone cut off for 90 s shows one "jammed" event with the measured times when its saved reports arrive', () => {
  const e = new DeviceEvents(), now = 1_000_000_000
  e.add({ device: 'abcdef123', state: 'trusted' }, now - 200000, now)
  e.add({ device: 'abcdef123', state: 'jammed' }, now - 150000, now)
  e.add({ device: 'abcdef123', state: 'jammed' }, now - 100000, now)
  assert.equal(e.events.length, 0) // still ongoing
  e.add({ device: 'abcdef123', state: 'trusted' }, now - 60000, now)
  assert.deepEqual(e.events, [{ device: 'abcdef', state: 'jammed', from: now - 150000, to: now - 60000, late: true }])
})

test('an outage remembers the area where it started', () => {
  const e = new DeviceEvents(), now = 1_000_000_000
  e.add({ device: 'abcdef123', state: 'jammed', lat: 54.9, lon: 23.9 }, now - 30000, now)
  e.add({ device: 'abcdef123', state: 'trusted', lat: 54.9, lon: 23.9 }, now - 5000, now)
  assert.match(e.events[0].cell, /^\d+:\d+$/)
})
