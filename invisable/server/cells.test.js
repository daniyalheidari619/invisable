import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CellStore, cellOf, validReport } from './cells.js'

const at = (device, state, lat = 54.8972, lon = 23.912) => ({ device, state, lat, lon, fired: state === 'trusted' ? [] : ['cn0_collapse'] })

test('reports in the same area are combined; the area turns red when half the phones see an attack', () => {
  const s = new CellStore()
  s.add(at('a', 'trusted'), 0); s.add(at('b', 'jammed'), 0)
  const [c] = s.cells(0)
  assert.equal(c.state, 'jammed'); assert.equal(c.devices, 2); assert.equal(c.affected, 1)
})
test('one phone among many does not flip the area', () => {
  const s = new CellStore()
  ;['a', 'b', 'c'].forEach(d => s.add(at(d, 'trusted'), 0)); s.add(at('d', 'spoofed'), 0)
  assert.equal(s.cells(0)[0].state, 'trusted')
})
test('areas with fewer devices than the minimum stay hidden (privacy)', () => {
  const s = new CellStore({ minDevices: 3 }); s.add(at('a', 'jammed'), 0)
  assert.equal(s.cells(0).length, 0)
})
test('old reports expire', () => {
  const s = new CellStore({ windowMs: 1000 }); s.add(at('a', 'jammed'), 0)
  assert.equal(s.cells(5000).length, 0)
})
test('exact positions are not kept, and bad input is rejected', () => {
  const s = new CellStore(); s.add(at('a', 'trusted'), 0)
  assert.equal(s.reports[0].lat, undefined); assert.equal(s.reports[0].cell, cellOf(54.8972, 23.912))
  assert.ok(!validReport({ device: 'x', lat: 200, lon: 0, state: 'trusted' }))
  assert.ok(!validReport({ device: 'x', lat: 1, lon: 1, state: 'hacked' }))
})

test('one network counts as at most a few devices, so it cannot flip an area alone', () => {
  const s = new CellStore({ maxPerNetwork: 2 })
  ;['a', 'b', 'c'].forEach(d => s.add(at(d, 'trusted'), 0, 'home'))
  ;['x1', 'x2', 'x3', 'x4', 'x5'].forEach(d => s.add(at(d, 'jammed'), 1, 'attacker'))
  const [c] = s.cells(1)
  assert.equal(c.devices, 4); assert.equal(c.state, 'jammed') // 2 + 2: attacker capped at 2, but still half → shows
  ;['d', 'e'].forEach(d => s.add(at(d, 'trusted'), 2, 'other'))
  assert.equal(s.cells(2)[0].state, 'trusted') // with more independent phones the attacker is outvoted
})

test('Copernicus built-up rule: one phone losing its fix in Kaunas old town is amber; two phones agreeing is red', () => {
  const s = new CellStore(), now = Date.now(), lost = d => ({ device: d, lat: 54.8972, lon: 23.912, state: 'jammed', fired: ['fix_lost'] })
  s.add(lost('A'), now)
  const one = s.cells(now)[0]
  assert.equal(one.state, 'uncertain'); assert.ok(one.builtUp >= 0.5); assert.match(one.note, /built-up/)
  s.add(lost('B'), now)
  assert.equal(s.cells(now)[0].state, 'jammed')
  s.add({ device: 'C', lat: 54.8972, lon: 23.912, state: 'jammed', fired: ['cn0_collapse'] }, now) // signal collapse is not explained by buildings
})
