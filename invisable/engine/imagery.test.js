import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDetections, nearby } from './imagery.js'

test('imagery: points and polygons become labelled detections, counted near an alarm', () => {
  const d = parseDetections({ features: [
    { geometry: { type: 'Point', coordinates: [23.80, 54.95] }, properties: { class: 'Truck' } },
    { geometry: { type: 'Polygon', coordinates: [[[23.801, 54.951], [23.803, 54.951], [23.803, 54.952], [23.801, 54.951]]] }, properties: { label: 'waste pile' } },
    { geometry: { type: 'Point', coordinates: [24.5, 55.5] }, properties: { class: 'truck' } }] })
  assert.equal(d.length, 3); assert.equal(d[0].label, 'truck')
  assert.deepEqual(nearby(d, { lat: 54.95, lon: 23.80 }), { truck: 1, 'waste pile': 1 })
})
