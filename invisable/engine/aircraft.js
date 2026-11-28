// Real-world check: the same Trust Engine rules applied to aircraft (OpenSky state vectors, ADS-B).
// Aircraft report GNSS position and altitude, plus barometric altitude that satellites cannot touch.
import { verdict } from './verdict.js'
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

// OpenSky /api/states/all JSON → the same row format as the CSV export
export function fromStateVectors(json) {
  return (json.states ?? []).map(v => ({ snapshot_time: json.time, icao24: v[0], callsign: v[1], time_position: v[3], last_contact: v[4],
    lon: v[5], lat: v[6], on_ground: v[8] ? '1' : '0', velocity_ms: v[9],
    geo_minus_baro_m: v[13] != null && v[7] != null ? v[13] - v[7] : null })).filter(r => r.lat != null)
}

// Where are the jammers? Aircraft binned into 0.5° × 1° areas (≈55 × 64 km). Neighbouring affected areas form one
// interference zone; each zone gets its own source estimate with the Bayesian locator, scaled up (at cruise altitude a
// jammer reaches hundreds of km). Ranges capped at 300 km: larger zones are not seen in GPSJam maps, and without a cap
// sparse data lets the estimate drift off the map.
const binOf = a => [Math.floor(a.lat * 2), Math.floor(a.lon)]
export function locateSourcesFromAircraft(aircraft, { minAffected = 3, gap = 2 } = {}) {
  const bins = new Map()
  for (const a of aircraft) {
    const [i, j] = binOf(a), k = `${i}:${j}`
    const b = bins.get(k) ?? { i, j, lat: i / 2 + 0.25, lon: j + 0.5, devices: 0, affected: 0 }
    b.devices++; if (a.state !== 'trusted') b.affected++; bins.set(k, b)
  }
  // connected affected areas (gaps of up to `gap` bins still join), then one estimate per zone
  const hot = [...bins.values()].filter(b => b.affected), zone = new Map(); let n = 0
  for (const b of hot) {
    if (zone.has(b)) continue
    const stack = [b]; zone.set(b, n)
    while (stack.length) { const c = stack.pop(); for (const d of hot) if (!zone.has(d) && Math.abs(d.i - c.i) <= gap && Math.abs(d.j - c.j) <= gap) { zone.set(d, n); stack.push(d) } }
    n++
  }
  const out = []
  for (let z = 0; z < n; z++) {
    const mine = hot.filter(b => zone.get(b) === z)
    if (mine.reduce((s, b) => s + b.affected, 0) < minAffected) continue
    const i0 = Math.min(...mine.map(b => b.i)) - gap, i1 = Math.max(...mine.map(b => b.i)) + gap
    const j0 = Math.min(...mine.map(b => b.j)) - gap, j1 = Math.max(...mine.map(b => b.j)) + gap
    // this zone's areas plus the clean areas around it; other zones' aircraft are left out
    const areas = [...bins.values()].filter(b => b.i >= i0 && b.i <= i1 && b.j >= j0 && b.j <= j1 && (!b.affected || zone.get(b) === z))
    const e = locateSource(areas, { stepM: 10000, radiiM: [50e3, 100e3, 150e3, 200e3, 300e3], softM: 40e3, marginM: 150e3 })
    if (e) out.push({ ...e, affectedAircraft: mine.reduce((s, b) => s + b.affected, 0) })
  }
  return out.sort((a, b) => b.affectedAircraft - a.affectedAircraft)
}
