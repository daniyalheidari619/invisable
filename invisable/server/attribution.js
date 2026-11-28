// "Kaliningrad or you?": was a vehicle's signal loss regional interference or local to that vehicle?
// Evidence, strongest first (team research): other devices at the same place and time, then a reference station nearby.
// Each network counts once, and the vehicle's own network not at all: phones run from one place cannot give it an alibi.
import { haversine } from '../engine/checks.js'
import { cellBounds } from './cells.js'

const centre = key => { const b = cellBounds(key); return { lat: (b.south + b.north) / 2, lon: (b.west + b.east) / 2 } }

export function attribute({ device, lat, lon, net = null, simulated = false }, reports, stations = [], { radiusM = 3000, stationM = 30000, minOthers = 3 } = {}) {
  const latest = new Map()
  for (const r of reports) if (r.device !== device && r.simulated === simulated) latest.set(r.device, r)
  // one vote per network (its most recent nearby report); the simulation has no networks, so each device is its own
  const byNet = new Map()
  for (const r of latest.values()) {
    const n = simulated ? r.device : (r.net ?? r.device)
    if (net != null && n === net && !simulated) continue
    if (haversine(centre(r.cell), { lat, lon }) > radiusM) continue
    if (!byNet.has(n) || byNet.get(n).t < r.t) byNet.set(n, r)
  }
  const near = [...byNet.values()]
  const hit = near.filter(r => r.state !== 'trusted').length
  const st = stations.filter(s => s.state !== 'no data' && haversine(s, { lat, lon }) <= stationM)
  const dirty = st.filter(s => s.state === 'jammed'), clean = st.filter(s => s.state === 'clean')
  const stText = st.length ? ` Station ${st.map(s => `${s.code} ${s.state}`).join(', ')}.` : ''
  const what = `independent device${near.length === 1 ? '' : 's'} within ${radiusM / 1000} km`
  if (hit * 2 >= near.length && hit >= 2 || dirty.length && hit * 2 >= near.length)
    return { verdict: 'regional', text: `Regional interference: ${hit} of ${near.length} other ${what} also affected.${stText}` }
  // "this vehicle" needs witnesses: a clean station up to 30 km away cannot rule out a source between stations (team research, V3)
  if (near.length >= minOthers)
    return { verdict: 'local', text: `Local to this vehicle: ${near.length - hit} of ${near.length} other ${what} were fine.${stText}` }
  return { verdict: 'unknown', text: `Not enough witnesses to tell: ${near.length} other independent device(s) within ${radiusM / 1000} km, ${minOthers} needed.${stText}` }
}
