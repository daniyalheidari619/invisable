import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attribute } from './attribution.js'
import { cellOf } from './cells.js'

const at = { device: 'TRUCK', lat: 54.9, lon: 23.9 }
const rep = (d, state, dLat = 0) => ({ device: d, cell: cellOf(54.9 + dLat, 23.9), state, simulated: false })

test('attribution: affected devices spread wider than a jammer reaches = regional; nearby devices fine = local; too few = unknown', () => {
  // affected about 0 km, 1.7 km and 1.7 km away: wider than a cheap jammer's bubble
  assert.equal(attribute(at, [rep('a', 'jammed'), rep('b', 'jammed', 0.015), rep('c', 'jammed', -0.015)]).verdict, 'regional')
  // all affected devices in the vehicle's own ~1 km cell and nothing further away: a nearby jammer and regional look alike
  assert.equal(attribute(at, ['a', 'b', 'c'].map(d => rep(d, 'jammed'))).verdict, 'unknown')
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
  assert.equal(attribute({ ...at, net: 'cab' }, [net('a', 'x'), net('b', 'y')]).verdict, 'unknown') // both next to the vehicle, nothing further away
  const far = (d, n) => ({ ...rep(d, 'jammed', 0.015), net: n })
  assert.equal(attribute({ ...at, net: 'cab' }, [net('a', 'x'), far('b', 'y')]).verdict, 'regional')
})

// fix/attribution-nearby-jammer: a cheap in-car jammer reaches several hundred metres, so at a truck stop the phones
// parked next to it go dark too. Before the fix all three cases below were reported as "regional".
const pos = (device, net, lat, lon, state) => ({ device, net, cell: cellOf(lat, lon), state, simulated: false, t: 1 })
const truck = { device: 'TRUCK', lat: 54.9, lon: 23.9, net: 'tracker-net' }
const cleanStation = [{ code: 'KAUN', lat: 54.9, lon: 24.2, state: 'clean' }] // about 19 km away
const parked = [pos('A', 'Telia', 54.901, 23.901, 'jammed'), pos('B', 'Bite', 54.899, 23.899, 'jammed')] // ~150 m away

test('attribution: jammer at a truck stop, two neighbours hit, two phones 2 km away fine = nearby jammer, not regional', () => {
  const reports = [...parked, pos('C', 'Tele2', 54.918, 23.9, 'trusted'), pos('D', 'Other', 54.882, 23.9, 'trusted')]
  assert.equal(attribute(truck, reports).verdict, 'nearby')
  assert.equal(attribute(truck, reports, cleanStation).verdict, 'nearby')
})
test('attribution: quiet night, only the two neighbours report, reference station clean = nearby jammer, not regional', () => {
  const a = attribute(truck, parked, cleanStation)
  assert.equal(a.verdict, 'nearby')
  assert.match(a.text, /Station KAUN clean/)
})
test('attribution: the driver\'s own phone on another network in the same cab cannot make it regional', () => {
  const own = pos('DRIVER-OWN', 'Tele2', 54.9, 23.9, 'jammed')
  assert.equal(attribute(truck, [own, parked[0]], cleanStation).verdict, 'nearby')
  assert.notEqual(attribute(truck, [own, parked[0]]).verdict, 'regional') // no station: unknown, never regional
})
test('attribution: Kaliningrad-style interference still reads as regional', () => {
  const wide = [...parked, pos('E', 'Tele2', 54.918, 23.9, 'jammed'), pos('F', 'Other', 54.882, 23.92, 'jammed')]
  assert.equal(attribute(truck, wide).verdict, 'regional') // affected 2 km away as well
  assert.equal(attribute(truck, parked, [{ ...cleanStation[0], state: 'jammed' }]).verdict, 'regional') // the station is hit too
})
