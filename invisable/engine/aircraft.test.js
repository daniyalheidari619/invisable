import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCsv, checkAircraft, analyseAircraft, locateSourcesFromAircraft, fromStateVectors } from './aircraft.js'

const row = o => ({ icao24: 'abc', callsign: 'TEST1', lat: '54.5', lon: '23', on_ground: '0', velocity_ms: '240', geo_minus_baro_m: '-200',
  time_position: '1000', last_contact: '1001', snapshot_time: '1001', ...o })

test('CSV reader keeps quoted fields with commas together', () => {
  const [r] = parseCsv('a,country,b\n1,"Korea, Republic of",2')
  assert.equal(r.country, 'Korea, Republic of'); assert.equal(r.b, '2')
})
test('aircraft: normal = trusted, frozen position = jammed, impossible speed + altitude off = spoofed', () => {
  assert.equal(checkAircraft(row()).state, 'trusted')
  assert.equal(checkAircraft(row({ time_position: '0', last_contact: '1800' })).state, 'jammed')
  assert.equal(checkAircraft(row({ velocity_ms: '1670' })).state, 'uncertain') // one spoofing sign alone is not enough
  assert.equal(checkAircraft(row({ velocity_ms: '1670', geo_minus_baro_m: '-2600' })).state, 'spoofed')
})
test('aircraft keep their worst verdict across snapshots; aircraft on the ground are ignored', () => {
  const a = analyseAircraft([row({ velocity_ms: '1670', geo_minus_baro_m: '-2600' }), row({ snapshot_time: '1061' }), row({ icao24: 'gnd', on_ground: '1' })])
  assert.equal(a.length, 1); assert.equal(a[0].state, 'spoofed')
})
test('two hidden jammers far apart are found as two separate zones', async () => {
  const { haversine } = await import('./checks.js'), srcs = [{ lat: 54.6, lon: 21.5 }, { lat: 59.8, lon: 28.5 }], ac = []
  for (let lat = 52.25; lat < 61; lat += 0.5) for (let lon = 14.5; lon < 31; lon += 1)
    ac.push({ lat, lon, state: srcs.some(s => haversine(s, { lat, lon }) < 150e3) ? 'jammed' : 'trusted' })
  const e = locateSourcesFromAircraft(ac)
  assert.equal(e.length, 2)
  for (const s of srcs) assert.ok(e.some(x => haversine(x, s) < 60e3), `no estimate near ${s.lat}, ${s.lon}`)
})
test('live OpenSky state vectors become rows the checks understand', () => {
  const [r] = fromStateVectors({ time: 1000, states: [['abc', 'PJZ238 ', 'Lithuania', 900, 999, 23.3, 54.2, 11000, false, 1670, 90, 0, null, 8400]] })
  assert.equal(r.geo_minus_baro_m, -2600); assert.equal(checkAircraft(r).state, 'spoofed') // impossible speed + GNSS altitude 2.6 km off
})
