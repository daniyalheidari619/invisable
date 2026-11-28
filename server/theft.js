// Module 9: theft alarm. A vehicle that loses GPS under a jamming signature while it is moving = possible theft.
// The cause (regional or this vehicle) and the response are worked out automatically; only a police report stays a human step.
import { cellBounds } from './cells.js'

export function theftAlarm(report, lastTrusted) {
  if (!report.vehicle || !report.moving || report.state !== 'jammed') return null
  const b = lastTrusted ? cellBounds(lastTrusted) : null
  const lat = b ? (b.south + b.north) / 2 : null, lon = b ? (b.west + b.east) / 2 : null
  return { device: report.device, lat, lon, lastTrustedArea: b ? `${lat.toFixed(3)}, ${lon.toFixed(3)} (±1 km)` : null, at: new Date().toISOString(),
    cargo: report.cargo ?? null, reason: 'GNSS jammed while the vehicle is moving' }
}
