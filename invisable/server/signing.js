// Accept a real report only if its signature is valid, it is fresh, and it is not a replay.
// Reports queued while the network was down (RRT: "assume the network is down") may arrive up to 30 min late.
import { verifySignature } from '../engine/sign.js'

export class ReportVerifier {
  constructor({ maxAgeMs = 1800000, maxFutureMs = 120000, maxNewPerHour = 30, minIntervalMs = 1000, maxDevices = 100000 } = {}) {
    Object.assign(this, { maxAgeMs, maxFutureMs, maxNewPerHour, minIntervalMs, maxDevices })
    this.lastSeq = new Map(); this.lastT = new Map(); this.newByNet = new Map(); this.prunedAt = -Infinity
  }
  // net = a coarse network id (hashed address prefix): limits how many fake phones one connection can create
  async check(r, now = Date.now(), net = 'unknown') {
    if (!(await verifySignature(r))) return 'bad signature'
    if (!Number.isFinite(r.t) || now - r.t > this.maxAgeMs || r.t - now > this.maxFutureMs) return 'stale or future timestamp'
    if (!Number.isInteger(r.seq) || r.seq <= (this.lastSeq.get(r.device) ?? -1)) return 'replayed report'
    // by report time, so a flushed queue is not "too frequent"
    if (r.t - (this.lastT.get(r.device) ?? -Infinity) < this.minIntervalMs) return 'too frequent'
    if (!this.lastSeq.has(r.device)) {
      if (this.lastSeq.size >= this.maxDevices) {
        this.prune(now)
        // never forget a device that can still send fresh reports: refuse new devices instead
        if (this.lastSeq.size >= this.maxDevices) return 'too many active devices, try again later'
      }
      const recent = (this.newByNet.get(net) ?? []).filter(t => now - t < 3600000)
      if (recent.length >= this.maxNewPerHour) return 'too many new devices from this network'
      this.newByNet.set(net, [...recent, now])
    }
    this.lastSeq.set(r.device, r.seq); this.lastT.set(r.device, r.t)
    return null
  }
  // A device is forgotten only once its newest report is older than maxAgeMs: lastT only grows, so every
  // report it ever sent is then refused as stale and none can be replayed. At most one sweep a minute.
  prune(now = Date.now()) {
    if (now - this.prunedAt < 60000) return
    this.prunedAt = now
    for (const [d, t] of this.lastT) if (now - t > this.maxAgeMs) { this.lastT.delete(d); this.lastSeq.delete(d) }
    for (const [n, ts] of this.newByNet) if (!ts.some(t => now - t < 3600000)) this.newByNet.delete(n)
  }
}
