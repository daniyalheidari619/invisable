// The Trust Engine checks. Each takes the recent history (oldest first, newest last) and returns
// { id, fired, value, detail }. Thresholds are starting values, to be tuned on recordings.

const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN }
const mean = a => a.reduce((s, x) => s + x, 0) / a.length
const std = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))) }

// Jamming: signal strength collapses on every satellite at once, or most satellites vanish.
export function cn0Collapse(hist, { baselineS = 30, dropDb = 10, minSats = 4 } = {}) {
  const now = hist.at(-1), past = hist.slice(-baselineS - 1, -1)
  const strong = e => e.sats.filter(s => s.cn0 >= 20)
  const base = past.length ? median(past.map(e => median(e.sats.map(s => s.cn0)))) : NaN
  const cur = now.sats.length ? median(now.sats.map(s => s.cn0)) : 0
  const baseCount = past.length ? median(past.map(e => strong(e).length)) : NaN
  const fired = past.length >= 5 && (base - cur >= dropDb || (baseCount >= minSats && strong(now).length < minSats))
  return { id: 'cn0_collapse', fired, value: +(base - cur).toFixed(1), detail: `median C/N0 ${cur.toFixed(1)} dB-Hz vs ${base.toFixed(1)} before; ${strong(now).length} strong satellites` }
}

// Spoofing: a single transmitter gives every satellite almost the same strength. Real skies vary by elevation.
// Only meaningful for strong signals: under jamming every signal is weak and can look equally flat.
export function cn0Uniform(hist, { maxStdDb = 1.5, minSats = 6, minMedianDb = 30 } = {}) {
  const sats = hist.at(-1).sats.filter(s => s.cn0 > 0)
  const s = sats.length ? std(sats.map(x => x.cn0)) : NaN, med = sats.length ? median(sats.map(x => x.cn0)) : 0
  return { id: 'cn0_uniform', fired: sats.length >= minSats && med >= minMedianDb && s < maxStdDb, value: +s.toFixed(2), detail: `C/N0 spread ${s.toFixed(2)} dB across ${sats.length} satellites` }
}

// Spoofing by delayed replay: Doppler (range rate) and the change in measured range stop agreeing.
// The receiver clock moves every range equally, so it is removed by subtracting the median.
export function dopplerRangeMismatch(hist, { maxMps = 30, minShare = 0.4, minSats = 4 } = {}) {
  if (hist.length < 2) return { id: 'doppler_range', fired: false, value: 0, detail: 'need two epochs' }
  const a = hist.at(-2), b = hist.at(-1), dt = (b.t - a.t) / 1000
  if (!(dt > 0 && dt < 5)) return { id: 'doppler_range', fired: false, value: 0, detail: 'gap in data' }
  const prev = new Map(a.sats.map(s => [s.id, s]))
  const res = b.sats.filter(s => prev.has(s.id) && s.rangeRateMps != null).map(s => {
    const p = prev.get(s.id)
    return (s.pseudorangeM - p.pseudorangeM) / dt - (s.rangeRateMps + p.rangeRateMps) / 2
  })
  if (res.length < minSats) return { id: 'doppler_range', fired: false, value: 0, detail: `${res.length} satellites tracked` }
  const m = median(res), off = res.map(r => Math.abs(r - m))
  const share = off.filter(x => x > maxMps).length / off.length
  return { id: 'doppler_range', fired: share >= minShare, value: +share.toFixed(2), detail: `${Math.round(share * 100)} % of satellites disagree by > ${maxMps} m/s` }
}

// Spoofing or replay: the receiver clock jumps in a way a real oscillator does not.
export function clockJump(hist, { maxNs = 1000 } = {}) {
  if (hist.length < 2) return { id: 'clock_jump', fired: false, value: 0, detail: 'need two epochs' }
  const a = hist.at(-2), b = hist.at(-1)
  if (a.clockBiasNs == null || b.clockBiasNs == null || a.clockResets !== b.clockResets) return { id: 'clock_jump', fired: false, value: 0, detail: 'no clock data or clock reset' }
  const dt = (b.t - a.t) / 1000, expected = (b.clockDriftNsPerS ?? 0) * dt
  const jump = Math.abs(b.clockBiasNs - a.clockBiasNs - expected)
  return { id: 'clock_jump', fired: jump > maxNs, value: Math.round(jump), detail: `clock moved ${Math.round(jump)} ns more than its drift predicts` }
}

// Position checks (work with any phone, incl. the browser): impossible speed, or moving while the motion sensors say still.
// Speed between the last two *measurements*, by the time each fix was measured (stamp), not when the browser handed it
// over (t). In a tunnel or with the screen locked the browser keeps handing back the same old fix; counting from those
// hand-over times made a normal tunnel exit look like 1.2 km in 2 s = 599 m/s. A repeated fix is not a new measurement,
// so it is skipped. Fixes without a stamp (recordings, tests) fall back to t.
const measuredAt = f => f.stamp ?? f.t
export function impossibleJump(fixes, { maxMps = 70 } = {}) {
  if (fixes.length < 2) return { id: 'impossible_jump', fired: false, value: 0, detail: 'need two fixes' }
  const b = fixes.at(-1)
  if (b.stamp != null && b.stamp === fixes.at(-2).stamp) return { id: 'impossible_jump', fired: false, value: 0, detail: 'same fix repeated, no new measurement' }
  const a = fixes.at(-2), dt = (measuredAt(b) - measuredAt(a)) / 1000 // copies of a repeated fix share its stamp
  const v = dt > 0 ? haversine(a, b) / dt : 0
  return { id: 'impossible_jump', fired: v > maxMps, value: Math.round(v), detail: `implied speed ${Math.round(v)} m/s` }
}

export function motionMismatch(fixes, stillSeconds, { maxM = 200 } = {}) {
  if (fixes.length < 2 || !(stillSeconds > 5)) return { id: 'motion_mismatch', fired: false, value: 0, detail: 'not enough data' }
  const a = fixes.at(-2), b = fixes.at(-1), d = haversine(a, b)
  return { id: 'motion_mismatch', fired: d > maxM, value: Math.round(d), detail: `position moved ${Math.round(d)} m while the phone was still for ${Math.round(stillSeconds)} s` }
}

export function haversine(a, b) {
  const R = 6371e3, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

// Time spoofing: the clock from the satellites disagrees with the phone's network time (RRT sees ~5 minute shifts).
export function timeOffset(hist, { maxMs = 2000 } = {}) {
  const e = hist.at(-1)
  if (e.gnssUtcMs == null || e.systemUtcMs == null) return { id: 'time_offset', fired: false, value: 0, detail: 'no time data' }
  const off = e.gnssUtcMs - e.systemUtcMs
  return { id: 'time_offset', fired: Math.abs(off) > maxMs, value: Math.round(off), detail: `satellite time is ${(off / 1000).toFixed(1)} s off network time` }
}

// Band-specific jamming: L1/E1 collapses while L5/E5 stays clean → keep navigating on L5/E5 ("detect → switch").
export function bandJam(hist, { dropDb = 10, keepDb = 4 } = {}) {
  const med = (e, band) => { const v = e.sats.filter(s => s.band === band).map(s => s.cn0); return v.length ? median(v) : NaN }
  const past = hist.slice(0, -1), now = hist.at(-1)
  const base = b => median(past.map(e => med(e, b)).filter(Number.isFinite))
  const l1Drop = base('L1') - med(now, 'L1')
  const clean = ['L5', 'E5b'].filter(b => Number.isFinite(med(now, b)) && base(b) - med(now, b) < keepDb)
  const fired = past.length >= 5 && l1Drop >= dropDb && clean.length > 0
  return { id: 'band_jam', fired, value: Number.isFinite(l1Drop) ? +l1Drop.toFixed(1) : 0, clean,
    detail: fired ? `L1/E1 down ${l1Drop.toFixed(0)} dB, ${clean.join('/')} clean: switch to ${clean.join('/')}` : 'no band-specific jamming' }
}

// Bridge: while satellites can't be trusted, estimate from the last trusted fix; the error grows with time.
// shortcut: dead reckoning with assumed speed only (15 m/s moving, 1 m/s still); add step counting / map matching later
export function bridge(lastTrusted, now, moving) {
  if (!lastTrusted) return null
  const s = (now - lastTrusted.t) / 1000
  return { lat: lastTrusted.lat, lon: lastTrusted.lon, radiusM: Math.round(lastTrusted.accuracyM + s * (moving ? 15 : 1)), ageS: Math.round(s) }
}


const medianOf = (e, sys) => { const v = e.sats.filter(s => s.system === sys).map(s => s.cn0); return v.length ? median(v) : NaN }
const shift = (hist, sys) => median(hist.slice(0, -1).map(e => medianOf(e, sys)).filter(Number.isFinite)) - medianOf(hist.at(-1), sys)

// Galileo vs GPS: cheap spoofers fake GPS only. GPS signals jump (strength or Doppler vs range) while Galileo stays consistent.
export function gpsGalileoSplit(hist, pair, { cn0Db = 6, keepDb = 3 } = {}) {
  const only = sys => pair.map(e => ({ ...e, sats: e.sats.filter(s => s.system === sys) }))
  const gpsD = dopplerRangeMismatch(only('GPS')), galD = dopplerRangeMismatch(only('Galileo'))
  const gpsShift = shift(hist, 'GPS'), galShift = shift(hist, 'Galileo')
  const galOk = hist.at(-1).sats.filter(s => s.system === 'Galileo').length >= 4 && !galD.fired && Math.abs(galShift) < keepDb
  const fired = hist.length >= 6 && galOk && (gpsD.fired || Math.abs(gpsShift) >= cn0Db)
  return { id: 'gps_galileo_split', fired, value: Number.isFinite(gpsShift) ? +gpsShift.toFixed(1) : 0,
    detail: fired ? 'GPS signals changed while Galileo stayed consistent: GPS likely spoofed, use Galileo' : 'GPS and Galileo agree' }
}

// EGNOS: the European augmentation satellites are independent geostationary transmitters. Losing them together with GPS
// is extra evidence of jamming (supporting evidence only: a building can also block a low geostationary satellite).
export function egnosLost(hist, { dropDb = 10 } = {}) {
  const past = hist.slice(0, -1).filter(e => e.sats.some(s => s.system === 'EGNOS'))
  if (past.length < 5) return { id: 'egnos_lost', fired: false, value: 0, detail: 'no EGNOS signal in this recording' }
  const now = medianOf(hist.at(-1), 'EGNOS'), drop = median(past.map(e => medianOf(e, 'EGNOS'))) - (Number.isFinite(now) ? now : 0)
  return { id: 'egnos_lost', fired: drop >= dropDb, value: +drop.toFixed(1), detail: drop >= dropDb ? `EGNOS signal down ${drop.toFixed(0)} dB too` : 'EGNOS received normally' }
}

// A browser never sees satellites, only a fused position. After a good satellite fix, three fixes in a row with much worse
// accuracy, or without altitude (Wi-Fi / cell positions have none), mean the satellites are gone and the phone is guessing.
// shortcut: browser-level signs only; a native app with raw GNSS measurements (signal strength, AGC) is the reliable sensor
export function satellitesLost(fixes, goodAccuracyM) {
  const last = fixes.slice(-3), before = fixes.slice(0, -3)
  if (last.length < 3 || !before.length) return { fired: false, detail: '' }
  const acc = goodAccuracyM != null && last.every(f => f.accuracyM > Math.max(30, goodAccuracyM * 3))
  const alt = last.every(f => f.alt == null) && before.some(f => f.alt != null)
  // the fix time used to advance and now stands still: the phone is repeating its last known position
  const stale = last.every(f => f.stamp === last[0].stamp) && new Set(before.map(f => f.stamp)).size > 1 && last.at(-1).t - last[0].stamp > 12000
  return { fired: acc || alt || stale, detail: [acc && `accuracy fell to ${Math.round(last.at(-1).accuracyM)} m`, alt && 'satellite altitude gone, network position only',
    stale && `no new fix for ${Math.round((last.at(-1).t - last[0].stamp) / 1000)} s`].filter(Boolean).join(', ') }
}
