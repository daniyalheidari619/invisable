import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DeviceEvents, DeviceHistory } from './events.js'

test('a phone cut off for 90 s shows one "jammed" event with the measured times when its saved reports arrive', () => {
  const e = new DeviceEvents(), now = 1_000_000_000
  e.add({ device: 'abcdef123', state: 'trusted' }, now - 200000, now)
  e.add({ device: 'abcdef123', state: 'jammed' }, now - 150000, now)
  e.add({ device: 'abcdef123', state: 'jammed' }, now - 100000, now)
  assert.equal(e.events.length, 0) // still ongoing
  e.add({ device: 'abcdef123', state: 'trusted' }, now - 60000, now)
  assert.deepEqual(e.events, [{ device: 'abcdef', state: 'jammed', from: now - 150000, to: now - 60000, late: true }])
})

test('a phone\'s history is built from the reports the server accepted, one period per state', () => {
  const h = new DeviceHistory()
  h.add({ device: 'p', state: 'trusted', fired: [] }, 1000)
  h.add({ device: 'p', state: 'jammed', fired: ['fix_lost'] }, 5000, 'Regional interference')
  h.add({ device: 'p', state: 'jammed', fired: ['cn0_collapse'] }, 6000)
  h.add({ device: 'p', state: 'trusted', fired: [] }, 9000)
  assert.deepEqual(h.periods('p').map(p => [p.state, p.from, p.to]), [['trusted', 1000, 5000], ['jammed', 5000, 9000], ['trusted', 9000, 9000]])
  assert.deepEqual(h.periods('p')[1].fired, ['fix_lost', 'cn0_collapse']); assert.equal(h.periods('p')[1].attribution, 'Regional interference')
  assert.deepEqual(h.periods('nobody'), [])
})

test('an outage remembers the area where it started', () => {
  const e = new DeviceEvents(), now = 1_000_000_000
  e.add({ device: 'abcdef123', state: 'jammed', lat: 54.9, lon: 23.9 }, now - 30000, now)
  e.add({ device: 'abcdef123', state: 'trusted', lat: 54.9, lon: 23.9 }, now - 5000, now)
  assert.match(e.events[0].cell, /^\d+:\d+$/)
})
