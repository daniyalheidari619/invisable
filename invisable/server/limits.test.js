import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RateLimit } from './limits.js'

test('rate limit: max hits per window per key, then free again', () => {
  const l = new RateLimit(2, 1000)
  assert.ok(l.hit('a', 0)); assert.ok(l.hit('a', 10)); assert.ok(!l.hit('a', 20)); assert.ok(l.hit('b', 20))
  assert.ok(l.hit('a', 1015))
})
