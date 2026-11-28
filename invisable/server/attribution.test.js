import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attribute } from './attribution.js'
import { cellOf } from './cells.js'

const at = { device: 'TRUCK', lat: 54.9, lon: 23.9 }
const rep = (d, state, dLat = 0) => ({ device: d, cell: cellOf(54.9 + dLat, 23.9), state, simulated: false })

test('attribution: many nearby devices affected = regional; nearby devices fine = local; too few = unknown', () => {
  assert.equal(attribute(at, ['a', 'b', 'c'].map(d => rep(d, 'jammed'))).verdict, 'regional')
  assert.equal(attribute(at, ['a', 'b', 'c', 'd'].map(d => rep(d, 'trusted'))).verdict, 'local')
  assert.equal(attribute(at, [rep('a', 'trusted')]).verdict, 'unknown')
  assert.equal(attribute(at, [rep('a', 'jammed', 0.5), rep('b', 'jammed', 0.5)]).verdict, 'unknown') // 55 km away does not count
})
test('attribution: a clean station alone never blames the vehicle (no witnesses = unknown); a dirty one with others affected makes it regional', () => {
  assert.equal(attribute(at, [], [{ code: 'SAKI', lat: 54.95, lon: 23.6, state: 'clean' }]).verdict, 'unknown')
  assert.equal(attribute(at, [rep('a', 'jammed')], [{ code: 'SAKI', lat: 54.95, lon: 23.6, state: 'jammed' }]).verdict, 'regional')
})

test('attribution: phones on one network count once, and the vehicle\'s own network not at all', () => {
  const net = (d, n) => ({ ...rep(d, 'jammed'), net: n })
  assert.equal(attribute({ ...at, net: 'cab' }, [net('a', 'cab'), net('b', 'cab')]).verdict, 'unknown') // accomplices in the cab
  assert.equal(attribute(at, [net('a', 'x'), net('b', 'x'), net('c', 'x')]).verdict, 'unknown') // one other network = one vote
  assert.equal(attribute({ ...at, net: 'cab' }, [net('a', 'x'), net('b', 'y')]).verdict, 'regional')
})
