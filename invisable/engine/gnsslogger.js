// Parse Google GnssLogger text logs (Android raw GNSS) into per-second epochs.
// Lines: "# Raw,col,col…" headers, then "Raw,…" / "Fix,…" data lines. Columns are read by name.

export function parseGnssLogger(text) {
  const headers = {}, raws = [], fixes = []
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('# ')) {
      const cols = line.slice(2).split(',')
      if (cols.length > 3) headers[cols[0].trim()] = cols.slice(1).map(c => c.trim())
      continue
    }
    const parts = line.split(','), kind = parts[0]
    const h = headers[kind]
    if (!h || (kind !== 'Raw' && kind !== 'Fix')) continue
    const row = {}
    h.forEach((name, i) => { const v = parts[i + 1]; row[name] = v === '' || v === undefined ? null : isNaN(+v) ? v : +v })
    ;(kind === 'Raw' ? raws : fixes).push(row)
  }
  return { epochs: groupEpochs(raws), fixes: fixes.map(toFix) }
}

const CONSTELLATIONS = { 1: 'GPS', 2: 'SBAS', 3: 'GLONASS', 4: 'QZSS', 5: 'BeiDou', 6: 'Galileo' }
// EGNOS geostationary satellites (SBAS PRNs); other SBAS PRNs are WAAS, GAGAN, etc.
const EGNOS_PRN = new Set([120, 121, 123, 124, 126, 128, 136])
const C = 299792458, WEEK_NS = 604800e9, GPS_EPOCH_MS = 315964800000, LEAP_S = 18

function groupEpochs(raws) {
  const byTime = new Map()
  for (const r of raws) {
    if (!byTime.has(r.TimeNanos)) byTime.set(r.TimeNanos, [])
    byTime.get(r.TimeNanos).push(r)
  }
  return [...byTime.values()].map(rows => {
    const r0 = rows[0]
    const biasNs = (r0.FullBiasNanos ?? 0) + (r0.BiasNanos ?? 0)
    const tRxNs = r0.TimeNanos - biasNs
    return {
      t: r0.utcTimeMillis ?? Math.round(tRxNs / 1e6),
      // time from the satellites (GPS time → UTC) vs the phone's network-synced clock: a spoofer shifting time shows here
      gnssUtcMs: r0.FullBiasNanos != null ? tRxNs / 1e6 + GPS_EPOCH_MS - LEAP_S * 1000 : null,
      systemUtcMs: r0.utcTimeMillis ?? null,
      clockBiasNs: biasNs,
      clockDriftNsPerS: r0.DriftNanosPerSecond,
      clockResets: r0.HardwareClockDiscontinuityCount,
      sats: rows.map(r => {
        const tRx = ((tRxNs + (r.TimeOffsetNanos ?? 0)) % WEEK_NS + WEEK_NS) % WEEK_NS
        let dt = tRx - r.ReceivedSvTimeNanos
        if (dt > WEEK_NS / 2) dt -= WEEK_NS // week rollover
        return {
          id: `${CONSTELLATIONS[r.ConstellationType] ?? r.ConstellationType}-${r.Svid}`,
          system: r.ConstellationType === 2 && EGNOS_PRN.has(r.Svid) ? 'EGNOS' : CONSTELLATIONS[r.ConstellationType] ?? String(r.ConstellationType),
          cn0: r.Cn0DbHz,
          agcDb: r.AgcDb ?? null,
          pseudorangeM: dt * 1e-9 * C,
          rangeRateMps: r.PseudorangeRateMetersPerSecond,
          band: bandOf(r.CarrierFrequencyHz),
        }
      }),
    }
  }).sort((a, b) => a.t - b.t)
}

function toFix(f) {
  return { t: f.UnixTimeMillis ?? f.utcTimeMillis, provider: f.Provider, lat: f.LatitudeDegrees, lon: f.LongitudeDegrees,
    accuracyM: f.AccuracyMeters, speedMps: f.SpeedMps }
}

// L1/E1 (≈1575 MHz) is where most jamming and spoofing happens; L5/E5a (≈1176 MHz) and E5b (≈1207 MHz) are the escape bands
export const bandOf = hz => !hz ? 'L1' : hz > 1.5e9 ? 'L1' : hz > 1.19e9 ? 'E5b' : 'L5'
