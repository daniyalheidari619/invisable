import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CellStore, cellOf, validReport } from './cells.js'

const at = (device, state, lat = 54.8972, lon = 23.912) => ({ device, state, lat, lon, fired: state === 'trusted' ? [] : ['cn0_collapse'] })

test('reports in the same area are combined; the area turns red when half the phones see an attack', () => {
  const s = new CellStore()
  s.add(at('a', 'trusted'), 0, 'n1'); s.add(at('b', 'jammed'), 0, 'n2'); s.add(at('c', 'jammed'), 0, 'n3')
  const [c] = s.cells(0)
  assert.equal(c.state, 'jammed'); assert.equal(c.devices, 3); assert.equal(c.affected, 2)
})
test('one affected device, or several from one network, makes an area amber, not red', () => {
  const s = new CellStore()
  s.add(at('a', 'jammed', 55.12, 24.40), 0, 'n1') // countryside: no built-up rule
  assert.equal(s.cells(0)[0].state, 'uncertain'); assert.match(s.cells(0)[0].note, /another network/)
  s.add(at('b', 'jammed', 55.12, 24.40), 0, 'n1')
  assert.equal(s.cells(0)[0].state, 'uncertain')
  s.add(at('c', 'jammed', 55.12, 24.40), 0, 'n2')
  assert.equal(s.cells(0)[0].state, 'jammed')
})
test('the simulated demo layer is not held to the real-layer rules', () => {
  const s = new CellStore({ minDevices: 3 })
  s.add({ ...at('SIMULATED-1', 'jammed', 55.12, 24.40), simulated: true }, 0, 'n1')
  assert.equal(s.cells(0, { simulated: true })[0].state, 'jammed')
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
  assert.equal(c.devices, 4); assert.equal(c.state, 'uncertain') // 2 + 2: attacker capped at 2, and one network alone can only make it amber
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

test('report validation: only real states (not "constructor") and only known check ids', () => {
  const ok = { device: 'x', lat: 54.9, lon: 23.9, state: 'jammed', fired: ['fix_lost', 'cn0_collapse'] }
  assert.ok(validReport(ok)); assert.ok(validReport({ ...ok, fired: undefined })); assert.ok(validReport({ ...ok, fired: [] }))
  for (const state of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) assert.ok(!validReport({ ...ok, state }), state)
  assert.ok(!validReport({ ...ok, fired: ['<img src=x onerror=alert(1)>'] }))
  assert.ok(!validReport({ ...ok, fired: ['fix_lost', 42] }))
  assert.ok(!validReport({ ...ok, fired: 'fix_lost' }))
  assert.ok(!validReport({ ...ok, fired: Array(20).fill('fix_lost') }))
})
