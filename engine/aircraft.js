// Real-world check: the same Trust Engine rules applied to aircraft (OpenSky state vectors, ADS-B).
// Aircraft report GNSS position and altitude, plus barometric altitude that satellites cannot touch.
import { verdict } from './verdict.js'
import { cellOf, cellBounds } from '../server/cells.js'
import { locateSource } from './source.js'

const num = v => v === '' || v == null ? null : +v
// small CSV reader: handles quoted fields such as "Korea, Republic of"
export function parseCsv(text) {
  const [head, ...lines] = text.trim().split(/\r?\n/), cols = head.split(',')
  return lines.map(l => {
    const vals = [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map(m => m[2] ?? m[1]).slice(0, cols.length)
    return Object.fromEntries(cols.map((c, i) => [c, vals[i]]))
  })
}

// One snapshot row → check results. Thresholds: airliners cruise at ~250 m/s; GNSS minus barometric altitude is
// normally −100 to −270 m (standard atmosphere vs real); a position older than 5 min while the transponder talks = lost fix.
export function checkAircraft(r, { maxSpeed = 350, minAltDiff = -500, maxStaleS = 300 } = {}) {
  const v = num(r.velocity_ms), alt = num(r.geo_minus_baro_m), stale = num(r.last_contact) - (num(r.time_position) ?? num(r.last_contact))
  return verdict([
    { id: 'impossible_jump', fired: v != null && v > maxSpeed, detail: `${Math.round(v)} m/s` },
    { id: 'alt_mismatch', fired: alt != null && alt < minAltDiff, detail: `GNSS altitude ${Math.round(alt)} m off barometric` },
    { id: 'position_frozen', fired: stale > maxStaleS, detail: `position frozen ${Math.round(stale / 60)} min` },
  ])
}

const RANK = { trusted: 0, uncertain: 1, jammed: 2, spoofed: 3 }
// Latest position per aircraft with its worst verdict over all snapshots.
export function analyseAircraft(rows) {
  const by = new Map()
  for (const r of rows) {
    if (r.on_ground === '1' || num(r.lat) == null) continue
    const v = checkAircraft(r), prev = by.get(r.icao24)
    const worst = !prev || RANK[v.state] >= RANK[prev.state] ? { state: v.state, fired: v.fired, why: v.results.filter(x => x.fired).map(x => x.detail) } : prev
    by.set(r.icao24, { icao24: r.icao24, callsign: (r.callsign || r.icao24).trim(), lat: +r.lat, lon: +r.lon, t: +r.snapshot_time, ...worst })
  }
  return [...by.values()]
}

// Where is the jammer? Aircraft binned into ≈1° areas, then the same Bayesian locator as for phones, scaled up:
// at cruise altitude a jammer reaches hundreds of km; ranges are capped at 300 km (larger zones are not seen in GPSJam maps,
// and without a cap sparse data lets the estimate drift off the map). One source is assumed, so one region only:
// Lithuania, Kaliningrad and neighbours, west of Belarus (a separate interference area).
export function locateFromAircraft(aircraft, box = { s: 52.5, n: 57.5, w: 17, e: 26 }) {
  const areas = new Map()
  for (const a of aircraft.filter(a => a.lat >= box.s && a.lat <= box.n && a.lon >= box.w && a.lon <= box.e)) {
    const k = `${Math.floor(a.lat * 2)}:${Math.floor(a.lon)}` // 0.5° × 1° ≈ 55 × 64 km
    const c = areas.get(k) ?? { lat: Math.floor(a.lat * 2) / 2 + 0.25, lon: Math.floor(a.lon) + 0.5, devices: 0, affected: 0 }
    c.devices++; if (a.state !== 'trusted') c.affected++; areas.set(k, c)
  }
  return locateSource([...areas.values()], { stepM: 10000, radiiM: [50e3, 100e3, 150e3, 200e3, 300e3], softM: 40e3, marginM: 150e3 })
}
