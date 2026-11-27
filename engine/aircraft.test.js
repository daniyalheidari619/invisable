import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCsv, checkAircraft, analyseAircraft, locateFromAircraft } from './aircraft.js'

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
test('jammer estimate lands near a hidden source affecting aircraft within 150 km', async () => {
  const { haversine } = await import('./checks.js'), src = { lat: 54.6, lon: 21.5 }, ac = []
  for (let lat = 52.75; lat < 57.5; lat += 0.5) for (let lon = 17.5; lon < 26; lon += 1)
    ac.push({ lat, lon, state: haversine(src, { lat, lon }) < 150e3 ? 'jammed' : 'trusted' })
  const e = locateFromAircraft(ac)
  assert.ok(haversine(e, src) < 60e3, `estimate ${Math.round(haversine(e, src) / 1000)} km off`)
})
