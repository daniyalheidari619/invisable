// "Kaliningrad or you?": was a vehicle's signal loss regional interference or local to that vehicle?
// Evidence, strongest first (team research): other devices at the same place and time, then a reference station nearby.
import { haversine } from '../engine/checks.js'
import { cellBounds } from './cells.js'

const centre = key => { const b = cellBounds(key); return { lat: (b.south + b.north) / 2, lon: (b.west + b.east) / 2 } }

export function attribute({ device, lat, lon, simulated = false }, reports, stations = [], { radiusM = 3000, stationM = 30000, minOthers = 3 } = {}) {
  const latest = new Map()
  for (const r of reports) if (r.device !== device && r.simulated === simulated) latest.set(r.device, r)
  const near = [...latest.values()].filter(r => haversine(centre(r.cell), { lat, lon }) <= radiusM)
  const hit = near.filter(r => r.state !== 'trusted').length
  const st = stations.filter(s => s.state !== 'no data' && haversine(s, { lat, lon }) <= stationM)
  const dirty = st.filter(s => s.state === 'jammed'), clean = st.filter(s => s.state === 'clean')
  const stText = st.length ? ` Station ${st.map(s => `${s.code} ${s.state}`).join(', ')}.` : ''
  if (hit * 2 >= near.length && hit >= 2 || dirty.length && hit * 2 >= near.length)
    return { verdict: 'regional', text: `Regional interference: ${hit} of ${near.length} other devices within ${radiusM / 1000} km also affected.${stText}` }
  // "this vehicle" needs witnesses: a clean station up to 30 km away cannot rule out a source between stations (team research, V3)
  if (near.length >= minOthers)
    return { verdict: 'local', text: `Local to this vehicle: ${near.length - hit} of ${near.length} other devices within ${radiusM / 1000} km were fine.${stText}` }
  return { verdict: 'unknown', text: `Not enough witnesses to tell: ${near.length} other device(s) within ${radiusM / 1000} km, ${minOthers} needed.${stText}` }
}
