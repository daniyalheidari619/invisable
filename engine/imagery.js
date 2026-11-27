// Imagery detections (e.g. exported from FlyPix AI as GeoJSON): what is on the ground where a vehicle went dark.
import { haversine } from './checks.js'

const centroid = g => {
  if (g.type === 'Point') return g.coordinates
  const ring = g.type === 'Polygon' ? g.coordinates[0] : g.type === 'MultiPolygon' ? g.coordinates[0][0] : null
  if (!ring) return null
  return [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length]
}
// label: the first class-like property; FlyPix and other tools name it differently
export function parseDetections(geojson) {
  return (geojson.features ?? []).map(f => {
    const c = f.geometry && centroid(f.geometry), p = f.properties ?? {}
    const label = String(p.class ?? p.label ?? p.category ?? p.name ?? p.object ?? 'object').toLowerCase()
    return c && { lon: c[0], lat: c[1], label, score: p.score ?? p.confidence ?? null }
  }).filter(Boolean)
}
// "3 trucks, 1 waste pile within 2 km"
export function nearby(detections, point, radiusM = 2000) {
  const counts = {}
  for (const d of detections) if (haversine(d, point) <= radiusM) counts[d.label] = (counts[d.label] ?? 0) + 1
  return counts
}
