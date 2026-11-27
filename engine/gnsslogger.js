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

const CONSTELLATIONS = { 1: 'GPS', 3: 'GLONASS', 4: 'QZSS', 5: 'BeiDou', 6: 'Galileo' }
const C = 299792458, WEEK_NS = 604800e9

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
      clockBiasNs: biasNs,
      clockDriftNsPerS: r0.DriftNanosPerSecond,
      clockResets: r0.HardwareClockDiscontinuityCount,
      sats: rows.map(r => {
        const tRx = ((tRxNs + (r.TimeOffsetNanos ?? 0)) % WEEK_NS + WEEK_NS) % WEEK_NS
        let dt = tRx - r.ReceivedSvTimeNanos
        if (dt > WEEK_NS / 2) dt -= WEEK_NS // week rollover
        return {
          id: `${CONSTELLATIONS[r.ConstellationType] ?? r.ConstellationType}-${r.Svid}`,
          system: CONSTELLATIONS[r.ConstellationType] ?? String(r.ConstellationType),
          cn0: r.Cn0DbHz,
          agcDb: r.AgcDb ?? null,
          pseudorangeM: dt * 1e-9 * C,
          rangeRateMps: r.PseudorangeRateMetersPerSecond,
        }
      }),
    }
  }).sort((a, b) => a.t - b.t)
}

function toFix(f) {
  return { t: f.UnixTimeMillis ?? f.utcTimeMillis, provider: f.Provider, lat: f.LatitudeDegrees, lon: f.LongitudeDegrees,
    accuracyM: f.AccuracyMeters, speedMps: f.SpeedMps }
}
