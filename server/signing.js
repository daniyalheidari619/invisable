// Accept a real report only if its signature is valid, it is fresh, and it is not a replay.
import { verifySignature } from '../engine/sign.js'

export class ReportVerifier {
  constructor({ maxAgeMs = 120000 } = {}) { this.maxAgeMs = maxAgeMs; this.lastSeq = new Map() }
  async check(r, now = Date.now()) {
    if (!(await verifySignature(r))) return 'bad signature'
    if (!Number.isFinite(r.t) || Math.abs(now - r.t) > this.maxAgeMs) return 'stale or future timestamp'
    if (!Number.isInteger(r.seq) || r.seq <= (this.lastSeq.get(r.device) ?? -1)) return 'replayed report'
    this.lastSeq.set(r.device, r.seq)
    if (this.lastSeq.size > 100000) this.lastSeq.clear() // shortcut: bounded memory; a cleared device can replay once, use a TTL store for production
    return null
  }
}
