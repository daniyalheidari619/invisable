import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyse } from './analyse.js'
import { simulate } from './simulate.js'

test('a jamming recording: attack found at the right second, clean part stays trusted', () => {
  const e = simulate({ scenario: 'jamming', seconds: 60, attackAt: 30 })
  const { summary } = analyse(e)
  assert.equal(summary.firstAttackAt, e[30].t)
  assert.equal(summary.trusted, 30)
  assert.ok(summary.jammed >= 25)
})
