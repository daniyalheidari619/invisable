import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Ledger } from './ledger.js'

test('ledger survives a restart and detects a changed entry', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'ledger-')), 'l.jsonl'), a = new Ledger(file)
  a.append('certificate', { id: 'x1' }); a.append('outage', { device: 'abc123', state: 'jammed' }); a.append('certificate', { id: 'x2' })
  assert.equal(a.verify(), true)
  const b = new Ledger(file) // "restart"
  assert.equal(b.entries.length, 3); assert.equal(b.head, a.head); assert.deepEqual(b.ofType('certificate', 5), [{ id: 'x1' }, { id: 'x2' }])
  writeFileSync(file, readFileSync(file, 'utf8').replace('jammed', 'trusted')) // someone edits the record
  const c = new Ledger(file)
  assert.equal(c.intact, false); assert.equal(c.verify(), false); assert.equal(c.entries.length, 1) // only the part before the change is trusted
})

test('ledger without a file still chains in memory', () => {
  const l = new Ledger(); l.append('certificate', { id: 'a' }); l.append('certificate', { id: 'b' })
  assert.equal(l.verify(), true); l.entries[0].data.id = 'z'; assert.equal(l.verify(), false)
})
