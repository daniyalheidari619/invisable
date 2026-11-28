// Append-only record on disk. Each entry carries the hash of the one before it, so a changed, removed or reordered
// entry breaks the chain and `intact` turns false. Holds certificates and outage summaries only: no positions.
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync, existsSync } from 'node:fs'
import { canonical } from '../engine/canonical.js'

const hashOf = body => createHash('sha256').update(canonical(body)).digest('hex')
const ok = (e, prev) => { const { hash, ...body } = e; return body.prev === prev && hashOf(body) === hash }

export class Ledger {
  constructor(file) {
    this.file = file; this.entries = []; this.intact = true
    if (!file || !existsSync(file)) return
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line) continue
      let e; try { e = JSON.parse(line) } catch { e = null }
      // shortcut: after a broken line the rest of the file is ignored and stays flagged; restore from a backup to clear it
      if (!e || !ok(e, this.head)) { this.intact = false; break }
      this.entries.push(e)
    }
  }
  get head() { return this.entries.at(-1)?.hash ?? null }
  append(type, data, t = Date.now()) {
    const body = { seq: this.entries.length, t, type, data, prev: this.head }, e = { ...body, hash: hashOf(body) }
    this.entries.push(e)
    if (this.file) try { appendFileSync(this.file, JSON.stringify(e) + '\n') } catch (err) { console.warn('ledger not saved:', err.message) }
    return e
  }
  verify() { let prev = null; for (const e of this.entries) { if (!ok(e, prev)) return false; prev = e.hash } return this.intact }
  ofType(type, last) { return this.entries.filter(e => e.type === type).slice(-last).map(e => e.data) }
}
