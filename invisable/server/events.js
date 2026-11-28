// What happened to each real phone: "jammed 21:04:10–21:05:40". Built from the times the reports were measured,
// so a phone that was cut off (metal box, no network) still shows its outage when its saved reports arrive.
import { cellOf } from './cells.js'
export class DeviceEvents {
  constructor(keep = 10, { maxDevices = 100000, ttlMs = 1800000 } = {}) { Object.assign(this, { keep, maxDevices, ttlMs }); this.state = new Map(); this.events = [] }
  add(r, t, now = Date.now()) {
    const prev = this.state.get(r.device)
    if (prev?.state === r.state) { prev.at = now; return }
    if (prev && prev.state !== 'trusted') {
      this.events.push({ device: r.device.slice(0, 6), state: prev.state, from: prev.since, to: t, late: now - prev.since > 60000, ...(prev.cell && { cell: prev.cell }) })
      if (this.events.length > this.keep) this.events.shift()
    }
    this.state.delete(r.device)
    this.state.set(r.device, { state: r.state, since: t, at: now, cell: Number.isFinite(r.lat) ? cellOf(r.lat, r.lon) : undefined }) // the ≈1 km area where it started, so the map can show a past outage
    if (this.state.size > this.maxDevices) {
      // bounded memory: forget devices not heard from for ttlMs, then the least recently updated
      for (const [d, s] of this.state) if (now - s.at > this.ttlMs) this.state.delete(d)
      while (this.state.size > this.maxDevices) this.state.delete(this.state.keys().next().value)
    }
  }
}

// Per-device timeline of signed reports the server accepted, for trip certificates.
// The certificate is built from this, never from what the client claims.
export class DeviceHistory {
  constructor({ keepPeriods = 100, ttlMs = 6 * 3600000, maxDevices = 100000 } = {}) { Object.assign(this, { keepPeriods, ttlMs, maxDevices }); this.byDevice = new Map() }
  add(r, t, attribution = null, now = Date.now()) {
    let h = this.byDevice.get(r.device)
    if (!h) {
      if (this.byDevice.size >= this.maxDevices) this.prune(now)
      h = { periods: [] }
    }
    this.byDevice.delete(r.device); h.at = now; this.byDevice.set(r.device, h)
    let p = h.periods.at(-1)
    if (p?.state !== r.state) {
      p = { state: r.state, from: t, to: t, fired: [], attribution: null }
      h.periods.push(p); if (h.periods.length > this.keepPeriods) h.periods.shift()
    }
    p.to = Math.max(p.to, t)
    for (const f of r.fired ?? []) if (!p.fired.includes(f) && p.fired.length < 10) p.fired.push(f)
    if (attribution) p.attribution = attribution
  }
  prune(now = Date.now()) {
    for (const [d, h] of this.byDevice) if (now - h.at > this.ttlMs) this.byDevice.delete(d)
    while (this.byDevice.size >= this.maxDevices) this.byDevice.delete(this.byDevice.keys().next().value)
  }
  // [{ from, to, state, fired, attribution }]: each period runs until the next one starts
  periods(device) {
    const ps = this.byDevice.get(device)?.periods ?? []
    return ps.map((p, i) => ({ ...p, to: ps[i + 1]?.from ?? p.to }))
  }
}
