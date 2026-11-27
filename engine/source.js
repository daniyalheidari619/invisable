// Where is the jammer? Bayesian grid search over candidate positions and ranges.
// Model: a device at distance d from the source is affected with probability p(d) = 1 / (1 + e^((d - R) / w)).
// Each area contributes a binomial likelihood: k affected out of n devices. Output: best position, likely range,
// and the probability mass per candidate cell (normalised), so the map can show "source within ~X m, Y %".
import { haversine } from './checks.js'

export function locateSource(areas, { stepM = 150, radiiM = [300, 600, 1000, 1600, 2500], softM = 250, marginM = 1500 } = {}) {
  const hits = areas.filter(a => a.devices > 0)
  if (!hits.some(a => a.affected > 0)) return null
  const lat0 = Math.min(...hits.map(a => a.lat)), lat1 = Math.max(...hits.map(a => a.lat))
  const lon0 = Math.min(...hits.map(a => a.lon)), lon1 = Math.max(...hits.map(a => a.lon))
  const dLat = stepM / 111320, dLon = stepM / (111320 * Math.cos(((lat0 + lat1) / 2) * Math.PI / 180))
  const mLat = marginM / 111320, mLon = marginM * dLon / stepM
  const cand = []
  for (let lat = lat0 - mLat; lat <= lat1 + mLat; lat += dLat)
    for (let lon = lon0 - mLon; lon <= lon1 + mLon; lon += dLon) {
      let best = -Infinity, bestR = 0
      for (const R of radiiM) {
        let ll = 0
        for (const a of hits) {
          const p = Math.min(1 - 1e-6, Math.max(1e-6, 1 / (1 + Math.exp((haversine({ lat, lon }, a) - R) / softM))))
          ll += a.affected * Math.log(p) + (a.devices - a.affected) * Math.log(1 - p)
        }
        if (ll > best) { best = ll; bestR = R }
      }
      cand.push({ lat, lon, ll: best, R: bestR })
    }
  const top = Math.max(...cand.map(c => c.ll))
  cand.forEach(c => { c.w = Math.exp(c.ll - top) })
  const sum = cand.reduce((s, c) => s + c.w, 0)
  cand.forEach(c => { c.p = c.w / sum })
  cand.sort((a, b) => b.p - a.p)
  const best = cand[0]
  // radius around the best guess that holds 68 % of the probability
  let acc = 0, r68 = 0
  for (const c of [...cand].sort((a, b) => haversine(best, a) - haversine(best, b))) { acc += c.p; r68 = haversine(best, c); if (acc >= 0.68) break }
  return { lat: best.lat, lon: best.lon, rangeM: best.R, within68M: Math.max(stepM, Math.round(r68)), cells: cand.slice(0, 60).map(({ lat, lon, p }) => ({ lat, lon, p })) }
}
