// What happened to each real phone: "jammed 21:04:10–21:05:40". Built from the times the reports were measured,
// so a phone that was cut off (metal box, no network) still shows its outage when its saved reports arrive.
import { cellOf } from './cells.js'
export class DeviceEvents {
  constructor(keep = 10) { this.keep = keep; this.state = new Map(); this.events = [] }
  add(r, t, now = Date.now()) {
    const prev = this.state.get(r.device)
    if (prev?.state === r.state) return
    if (prev && prev.state !== 'trusted') {
      this.events.push({ device: r.device.slice(0, 6), state: prev.state, from: prev.since, to: t, late: now - prev.since > 60000, ...(prev.cell && { cell: prev.cell }) })
      if (this.events.length > this.keep) this.events.shift()
    }
    this.state.set(r.device, { state: r.state, since: t, cell: Number.isFinite(r.lat) ? cellOf(r.lat, r.lon) : undefined }) // the ≈1 km area where it started, so the map can show a past outage
    if (this.state.size > 100000) this.state.clear() // shortcut: bounded memory, same as the report verifier
  }
}
