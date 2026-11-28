// Sliding-window rate limit per key (usually a hashed network id). Bounded memory.
export class RateLimit {
  constructor(max, windowMs, maxKeys = 100000) { Object.assign(this, { max, windowMs, maxKeys }); this.hits = new Map() }
  // true = allowed (and counted), false = over the limit
  hit(key, now = Date.now()) {
    const recent = (this.hits.get(key) ?? []).filter(t => now - t < this.windowMs)
    if (recent.length >= this.max) { this.hits.set(key, recent); return false }
    recent.push(now); this.hits.delete(key); this.hits.set(key, recent) // re-insert: Map order = least recently used first
    if (this.hits.size > this.maxKeys) this.hits.delete(this.hits.keys().next().value)
    return true
  }
}
