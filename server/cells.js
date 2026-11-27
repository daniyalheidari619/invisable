// Combine anonymous phone reports into map areas (cells about 1 km across).
// A cell is only shown once MIN_DEVICES different devices reported there, so no single phone can be singled out.
export const CELL_DEG_LAT = 0.009, CELL_DEG_LON = 0.0156 // ≈ 1 km at Lithuania's latitude
const RANK = { trusted: 0, uncertain: 1, jammed: 2, spoofed: 3 }

export const cellOf = (lat, lon) => `${Math.floor(lat / CELL_DEG_LAT)}:${Math.floor(lon / CELL_DEG_LON)}`
export function cellBounds(key) {
  const [i, j] = key.split(':').map(Number)
  return { south: i * CELL_DEG_LAT, north: (i + 1) * CELL_DEG_LAT, west: j * CELL_DEG_LON, east: (j + 1) * CELL_DEG_LON }
}

export function validReport(r) {
  return r && typeof r.device === 'string' && r.device.length <= 64 && Number.isFinite(r.lat) && Math.abs(r.lat) <= 90 &&
    Number.isFinite(r.lon) && Math.abs(r.lon) <= 180 && r.state in RANK && Array.isArray(r.fired ?? []) &&
    (r.fake == null || (Number.isFinite(r.fake.lat) && Number.isFinite(r.fake.lon))) &&
    (r.cargo == null || (typeof r.cargo === 'string' && r.cargo.length <= 40)) &&
    (r.seen == null || (Array.isArray(r.seen) && r.seen.length <= 5 && r.seen.every(x => typeof x === 'string' && x.length <= 20)))
}

export class CellStore {
  constructor({ windowMs = 60000, minDevices = 1, maxPerNetwork = 5 } = {}) { Object.assign(this, { windowMs, minDevices, maxPerNetwork }); this.reports = [] }
  add(r, now = Date.now(), net = 'unknown') {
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
        const n = (perNet.get(r.net) ?? 0) + 1; perNet.set(r.net, n); return simulated || n <= this.maxPerNetwork })
      return [key, latest]
    }).filter(([, latest]) => latest.length >= this.minDevices).map(([key, latest]) => {
      const bad = latest.filter(r => r.state !== 'trusted')
      // area state = the most common non-trusted state if at least half the devices see a problem
      let state = 'trusted'
      if (bad.length * 2 >= latest.length && bad.length) state = bad.map(r => r.state).sort((a, b) => RANK[b] - RANK[a])[0]
      return { key, ...cellBounds(key), state, devices: latest.length, affected: bad.length, checks: [...new Set(bad.flatMap(r => r.fired))], seen: [...new Set(latest.flatMap(r => r.seen ?? []))] }
    })
  }
}
