import { test } from 'node:test'
import assert from 'node:assert/strict'
import { equipmentSeen } from './camera.js'

test('camera assist reports equipment only, never people, and forgets after 10 s', () => {
  const m = new Map()
  const seen = equipmentSeen([{ class: 'truck', score: 0.8 }, { class: 'person', score: 0.99 }, { class: 'dog', score: 0.9 }, { class: 'car', score: 0.3 }], m, 0)
  assert.deepEqual(seen, ['truck'])
  assert.deepEqual(equipmentSeen([], m, 11000), [])
})
