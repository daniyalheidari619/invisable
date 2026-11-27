import { test } from 'node:test'
import assert from 'node:assert/strict'
import { locateSource } from './source.js'
import { haversine } from './checks.js'

test('finds a hidden jammer from which areas are affected (within a few hundred metres)', () => {
  const jammer = { lat: 54.8990, lon: 23.9230 }, areas = []
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
    const a = { lat: 54.8960 + i * 0.0027, lon: 23.9150 + j * 0.0045, devices: 6 }
    a.affected = haversine(a, jammer) < 900 ? 6 : haversine(a, jammer) < 1200 ? 3 : 0
    areas.push(a)
  }
  const est = locateSource(areas)
  assert.ok(haversine(est, jammer) < 350, `off by ${Math.round(haversine(est, jammer))} m`)
  assert.ok(est.within68M < 800)
})
test('no affected devices = no source estimate', () => {
  assert.equal(locateSource([{ lat: 54.9, lon: 23.9, devices: 5, affected: 0 }]), null)
})
