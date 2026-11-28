// Parse RINEX 3 observation files (LitPOS / EUPOS state GNSS reference stations) into the engine's
// epoch format, so the same Trust Engine runs on a fixed state station exactly as on a phone.
//
// RRT Challenge B ("LitPOS 2.0"): the 35 fixed, known points already watch the sky 24/7. Their SNR
// (S##) observables are a ready-made interference sensor; multi-band obs (L1 vs L5/E5) let us tell
// band-specific jamming apart. We read SNR (cn0), pseudorange (C##) and, when present, Doppler (D##),
// and tag the band from the observation code. Clock checks are skipped (a station clock is not in OBS).

const SYS = { G: 'GPS', E: 'Galileo', R: 'GLONASS', C: 'BeiDou', J: 'QZSS', S: 'SBAS', I: 'NavIC' }
// RINEX obs code = type + band digit + attribute, e.g. S1C, C5Q. Second char is the frequency band.
const BAND = { '1': 'L1', '2': 'L2', '5': 'L5', '6': 'E6', '7': 'E5b', '8': 'E5' }
// carrier frequencies (Hz) to turn Doppler (Hz) into range rate (m/s); GLONASS FDMA is approximated
const FREQ = { L1: 1575.42e6, L2: 1227.6e6, L5: 1176.45e6, E6: 1278.75e6, E5b: 1207.14e6, E5: 1191.795e6 }
const C = 299792458
const bandOf = code => BAND[code[1]] ?? 'L1'

export function parseRinexObs(text) {
  const lines = text.split(/\r?\n/)
  const obsTypes = {} // system letter -> [obs codes]
  let i = 0
  for (; i < lines.length; i++) {
    const label = (lines[i].slice(60) || '').trim()
    if (label === 'SYS / # / OBS TYPES') {
      const line = lines[i], sys = line[0], n = parseInt(line.slice(3, 6))
      const codes = (line.slice(6, 60).match(/[A-Z]\d[A-Z]/g) || []).slice()
      while (codes.length < n && i + 1 < lines.length) {
        i++; codes.push(...(lines[i].slice(6, 60).match(/[A-Z]\d[A-Z]/g) || []))
      }
      obsTypes[sys] = codes
    } else if (label === 'END OF HEADER') { i++; break }
  }
  const epochs = []
  for (; i < lines.length; i++) {
    const line = lines[i]
    if (!line.startsWith('>')) continue
    const p = line.slice(1).trim().split(/\s+/).map(Number)
    const [Y, M, D, h, m, s] = p, nsat = p[7]
    const t = Date.UTC(Y, M - 1, D, h, m, Math.floor(s), Math.round((s % 1) * 1000))
    const sats = []
    for (let k = 0; k < nsat && i + 1 < lines.length; k++) {
      const l = lines[++i], sysL = l[0], codes = obsTypes[sysL]
      if (!codes) continue
      const vals = {}
      codes.forEach((code, c) => { const f = l.slice(3 + c * 16, 3 + c * 16 + 14).trim(); vals[code] = f === '' ? null : parseFloat(f) })
      const id = `${SYS[sysL] ?? sysL}-${l.slice(1, 3).trim().padStart(2, '0')}`
      // One entry per satellite per band that reports SNR, so band-specific jamming (L1 down, L5 clean) is visible.
      const inBand = (letter, band) => { const key = codes.find(cd => cd[0] === letter && bandOf(cd) === band && vals[cd] != null); return key ? vals[key] : null }
      const bands = [...new Set(codes.filter(cd => cd[0] === 'S' && vals[cd] != null).map(bandOf))]
      for (const band of bands) {
        const dop = inBand('D', band)
        sats.push({
          id, system: SYS[sysL] ?? sysL, band,
          cn0: inBand('S', band),
          pseudorangeM: inBand('C', band),
          // RINEX Doppler is positive when approaching; range rate is negative then
          rangeRateMps: dop != null ? -dop * (C / (FREQ[band] ?? FREQ.L1)) : null,
        })
      }
      continue
    }
    epochs.push({ t, clockBiasNs: null, clockDriftNsPerS: null, clockResets: 0, sats })
  }
  return epochs.sort((a, b) => a.t - b.t)
}
