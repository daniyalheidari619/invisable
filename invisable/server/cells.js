// Combine anonymous phone reports into map areas (cells about 1 km across).
// A real cell is only shown once MIN_DEVICES different devices reported there, so no single phone can be singled out.
// A real cell only turns red when devices on at least two different networks agree, so one liar (or one laptop
// running many phones) can make it amber at most.
import { readFileSync, existsSync } from 'node:fs'
export const CELL_DEG_LAT = 0.009, CELL_DEG_LON = 0.0156 // ≈ 1 km at Lithuania's latitude
// built-up share per cell from Copernicus-based ESA WorldCover 2021 (tools/builtup.py, CC BY 4.0)
const BUILT_FILE = new URL('./builtup.json', import.meta.url)
export const BUILT_UP = existsSync(BUILT_FILE) ? JSON.parse(readFileSync(BUILT_FILE, 'utf8')) : {}
const RANK = { trusted: 0, uncertain: 1, jammed: 2, spoofed: 3 }
// Every check id the phone, the recording analysis and the demo can report (engine/checks.js, engine/verdict.js)
export const KNOWN_CHECKS = ['cn0_collapse', 'cn0_uniform', 'doppler_range', 'clock_jump', 'time_offset', 'band_jam', 'gps_galileo_split',
  'egnos_lost', 'alt_mismatch', 'fix_lost', 'position_frozen', 'impossible_jump', 'motion_mismatch']

export const cellOf = (lat, lon) => `${Math.floor(lat / CELL_DEG_LAT)}:${Math.floor(lon / CELL_DEG_LON)}`
export function cellBounds(key) {
  const [i, j] = key.split(':').map(Number)
  return { south: i * CELL_DEG_LAT, north: (i + 1) * CELL_DEG_LAT, west: j * CELL_DEG_LON, east: (j + 1) * CELL_DEG_LON }
}

export function validReport(r) {
  return r && typeof r.device === 'string' && r.device.length <= 64 && Number.isFinite(r.lat) && Math.abs(r.lat) <= 90 &&
    Number.isFinite(r.lon) && Math.abs(r.lon) <= 180 &&
    typeof r.state === 'string' && Object.hasOwn(RANK, r.state) && // not "in": "constructor" or "toString" would pass
    (r.fired == null || (Array.isArray(r.fired) && r.fired.length <= KNOWN_CHECKS.length && r.fired.every(f => KNOWN_CHECKS.includes(f)))) &&
    (r.fake == null || (Number.isFinite(r.fake.lat) && Number.isFinite(r.fake.lon))) &&
    (r.cargo == null || (typeof r.cargo === 'string' && r.cargo.length <= 40)) &&
    (r.seen == null || (Array.isArray(r.seen) && r.seen.length <= 5 && r.seen.every(x => typeof x === 'string' && x.length <= 20)))
}

export class CellStore {
  constructor({ windowMs = 60000, minDevices = 1, maxPerNetwork = 5 } = {}) { Object.assign(this, { windowMs, minDevices, maxPerNetwork }); this.reports = [] }
  add(r, now = Date.now(), net = null) {
    // keep only the cell, not the exact position
    // the fake position a spoofer pushed the phone to is attacker data, not the user's location
    this.reports.push({ device: r.device, cell: cellOf(r.lat, r.lon), state: r.state, fired: r.fired ?? [], fake: r.fake ?? null, seen: r.seen ?? [], simulated: r.simulated === true, net, t: now })
    this.prune(now)
  }
  prune(now = Date.now()) { this.reports = this.reports.filter(r => now - r.t <= this.windowMs) }
  // real and simulated reports never mix: each map layer only sees its own
  cells(now = Date.now(), { simulated = false } = {}) {
    this.prune(now)
    const by = new Map()
    for (const r of this.reports.filter(r => r.simulated === simulated)) {
      if (!by.has(r.cell)) by.set(r.cell, new Map())
      by.get(r.cell).set(r.device, r) // latest report per device
    }
    return [...by].map(([key, devs]) => {
      // one network counts as at most maxPerNetwork devices, so one attacker cannot flip an area alone
      const perNet = new Map(), latest = [...devs.values()].sort((a, b) => b.t - a.t).filter(r => {
        const n = (perNet.get(r.net ?? r.device) ?? 0) + 1; perNet.set(r.net ?? r.device, n); return simulated || n <= this.maxPerNetwork })
      return [key, latest]
    }).filter(([, latest]) => simulated || latest.length >= this.minDevices).map(([key, latest]) => { // simulated demo data is nobody's location
      const bad = latest.filter(r => r.state !== 'trusted')
      // area state = the most common non-trusted state if at least half the devices see a problem
      let state = 'trusted'
      if (bad.length * 2 >= latest.length && bad.length) state = bad.map(r => r.state).sort((a, b) => RANK[b] - RANK[a])[0]
      // Dense built-up area (Copernicus land cover): one device losing its fix may be buildings, not jamming → amber until a second device agrees
      const builtUp = BUILT_UP[key] ?? 0
      const onlyFixLost = bad.length && bad.every(r => r.fired.length && r.fired.every(f => f === 'fix_lost'))
      const urbanNote = state === 'jammed' && builtUp >= 0.5 && onlyFixLost && bad.length < 2
      if (urbanNote) state = 'uncertain'
      // independent confirmation: affected devices on at least two networks (a report without a network counts as its own)
      const nets = new Set(bad.map(r => r.net ?? r.device)).size
      const lone = !simulated && RANK[state] > RANK.uncertain && nets < 2
      if (lone) state = 'uncertain'
      const note = urbanNote ? `dense built-up area (${Math.round(builtUp * 100)} %, Copernicus land cover): could be buildings, waiting for a second device`
        : lone ? 'only one network reports a problem here: waiting for a device on another network to confirm' : null
      return { key, ...cellBounds(key), state, builtUp, note, devices: latest.length, affected: bad.length, checks: [...new Set(bad.flatMap(r => r.fired))], seen: [...new Set(latest.flatMap(r => r.seen ?? []))] }
    })
  }
}
