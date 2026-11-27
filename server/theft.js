// Module 9: theft alarm. A vehicle that loses GPS under a jamming signature while it is moving = possible theft.
// It is an alarm for a human to check, never an automatic police report.
import { cellBounds } from './cells.js'

export function theftAlarm(report, lastTrusted) {
  if (!report.vehicle || !report.moving || report.state !== 'jammed') return null
  const b = lastTrusted ? cellBounds(lastTrusted) : null
  return { device: report.device, lastTrustedArea: b ? `${((b.south + b.north) / 2).toFixed(3)}, ${((b.west + b.east) / 2).toFixed(3)} (±1 km)` : null, at: new Date().toISOString(),
    reason: 'GNSS jammed while the vehicle is moving' }
}
