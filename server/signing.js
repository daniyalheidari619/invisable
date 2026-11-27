// Accept a real report only if its signature is valid, it is fresh, and it is not a replay.
import { verifySignature } from '../engine/sign.js'

export class ReportVerifier {
  constructor({ maxAgeMs = 120000, maxNewPerHour = 30, minIntervalMs = 1000 } = {}) {
    Object.assign(this, { maxAgeMs, maxNewPerHour, minIntervalMs }); this.lastSeq = new Map(); this.lastT = new Map(); this.newByNet = new Map()
  }
  // net = a coarse network id (hashed address prefix): limits how many fake phones one connection can create
  async check(r, now = Date.now(), net = 'unknown') {
    if (!(await verifySignature(r))) return 'bad signature'
    if (!Number.isFinite(r.t) || Math.abs(now - r.t) > this.maxAgeMs) return 'stale or future timestamp'
    if (!Number.isInteger(r.seq) || r.seq <= (this.lastSeq.get(r.device) ?? -1)) return 'replayed report'
    if (now - (this.lastT.get(r.device) ?? -Infinity) < this.minIntervalMs) return 'too frequent'
    if (!this.lastSeq.has(r.device)) {
      const recent = (this.newByNet.get(net) ?? []).filter(t => now - t < 3600000)
      if (recent.length >= this.maxNewPerHour) return 'too many new devices from this network'
      this.newByNet.set(net, [...recent, now])
    }
    this.lastSeq.set(r.device, r.seq); this.lastT.set(r.device, now)
    if (this.lastSeq.size > 100000) { this.lastSeq.clear(); this.lastT.clear() } // shortcut: bounded memory; a cleared device can replay once, use a TTL store for production
    return null
  }
}
