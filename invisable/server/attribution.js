// "Kaliningrad, a jammer next to you, or you?": was a vehicle's signal loss regional interference, a jammer near the
// vehicle, or local to that vehicle alone?
// Evidence, strongest first (team research): other devices at the same place and time, then a reference station nearby.
// Each network counts once, and the vehicle's own network not at all: phones run from one place cannot give it an alibi.
//
// Why there are three answers and not two (fix/attribution-nearby-jammer, see docs/attribution-fix.md):
// a cheap in-car jammer reaches several hundred metres (Septentrio: "several hundred metres"; Chronos measured
// 250-300 m in car parks). At a truck stop it also silences the phones parked next to it, so "the neighbours are hit
// too" does not mean "regional". Affected devices only close to the vehicle, while devices further away or the
// reference station are clean, point to a jammer near the vehicle. Device positions are cell centres (cells are about
// 1 km), so "close" means within nearM = 1.5 km.
//
// Time (build spec B1): with the alarm time t, only reports measured within windowMs (2 min) of it count, and a station
// counts as jammed only if one of its interference periods overlaps that window. A station jammed at another time is
// ignored, so an old RINEX result cannot make today's alarm "regional". Without t, nothing is filtered by time.
import { haversine } from '../engine/checks.js'
import { cellBounds } from './cells.js'

const centre = key => { const b = cellBounds(key); return { lat: (b.south + b.north) / 2, lon: (b.west + b.east) / 2 } }
const km = m => `${(m / 1000).toFixed(1)} km`

export const ATTRIBUTION_WINDOW_MS = 120000
export function attribute({ device, lat, lon, net = null, simulated = false, t = null }, reports, stations = [],
  { radiusM = 3000, stationM = 30000, minOthers = 3, nearM = 1500, windowMs = ATTRIBUTION_WINDOW_MS } = {}) {
  const inWindow = time => t == null || (Number.isFinite(time) && Math.abs(time - t) <= windowMs)
  const latest = new Map()
  for (const r of reports) if (r.device !== device && r.simulated === simulated && inWindow(r.t)) latest.set(r.device, r)
  // one vote per network (its most recent nearby report); the simulation has no networks, so each device is its own
  const byNet = new Map()
  for (const r of latest.values()) {
    const n = simulated ? r.device : (r.net ?? r.device)
    if (net != null && n === net && !simulated) continue
    const d = haversine(centre(r.cell), { lat, lon })
    if (d > radiusM) continue
    if (!byNet.has(n) || byNet.get(n).t < r.t) byNet.set(n, { ...r, d })
  }
  const near = [...byNet.values()]
  const hit = near.filter(r => r.state !== 'trusted'), fine = near.filter(r => r.state === 'trusted')
  const hitFar = hit.filter(r => r.d > nearM), fineFar = fine.filter(r => r.d > nearM)
  const st = stations.filter(s => s.state !== 'no data' && haversine(s, { lat, lon }) <= stationM)
  const jammedNow = s => s.state === 'jammed' && (t == null || (s.periods ?? []).some(p => p.from <= t + windowMs && p.to >= t - windowMs))
  const dirty = st.filter(jammedNow), clean = st.filter(s => s.state === 'clean')
  const stState = s => s.state === 'jammed' && !jammedNow(s) ? 'jammed at another time (ignored)' : s.state
  const stText = st.length ? ` Station ${st.map(s => `${s.code} ${stState(s)}`).join(', ')}.` : ''
  const what = `independent device${near.length === 1 ? '' : 's'} within ${radiusM / 1000} km`
  const many = hit.length >= 2 && hit.length * 2 >= near.length

  // 1. a jammed reference station plus affected devices: regional
  if (dirty.length && hit.length * 2 >= near.length)
    return { verdict: 'regional', text: `Regional interference: ${hit.length} of ${near.length} other ${what} also affected.${stText}` }
  if (many) {
    const reach = Math.max(...hit.map(r => r.d))
    // 2. a clean station means no regional interference here: the source is near the vehicle, not the region
    if (clean.length)
      return { verdict: 'nearby', text: `Jammer near this vehicle, not regional: ${hit.length} of ${near.length} other ${what} affected, up to ${km(reach)} away, while the reference station is clean.${stText}` }
    // 3. affected devices only close to the vehicle while devices further away are fine: a jammer's bubble
    if (!hitFar.length && fineFar.length)
      return { verdict: 'nearby', text: `Jammer near this vehicle, not regional: ${hit.length} affected device(s) all within ${km(nearM)}, while ${fineFar.length} device(s) further away were fine.${stText}` }
    // 4. affected devices also further away, and no clean station: interference wider than a jammer's bubble
    if (hitFar.length)
      return { verdict: 'regional', text: `Regional interference: ${hit.length} of ${near.length} other ${what} also affected, up to ${km(reach)} away.${stText}` }
    // 5. everything affected is close and nothing further away reports: a nearby jammer and regional look the same
    return { verdict: 'unknown', text: `Cannot tell a nearby jammer from regional interference: the ${hit.length} affected device(s) are all within ${km(nearM)} and no device further away or station reports.${stText}` }
  }
  // "this vehicle" needs witnesses: a clean station up to 30 km away cannot rule out a source between stations (team research, V3)
  if (near.length >= minOthers)
    return { verdict: 'local', text: `Local to this vehicle: ${near.length - hit.length} of ${near.length} other ${what} were fine.${stText}` }
  return { verdict: 'unknown', text: `Not enough witnesses to tell: ${near.length} other independent device(s) within ${radiusM / 1000} km, ${minOthers} needed.${stText}` }
}
