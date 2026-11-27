// Reference-station (LitPOS / EPN) RINEX observation files → median L1 signal strength per epoch → interference periods.
// Reads plain RINEX 2.11 and 3.x. Hatanaka-compressed files (.crx/.d) must first go through crx2rnx.
const MS = 1000

// shortcut: S1* (L1/E1 strength) only, median over all satellites; per-band and per-constellation split later
export function parseRinexSnr(text) {
  const lines = text.split(/\r?\n/)
  let i = 0, version = 2, marker = null, xyz = null
  const types2 = [], types3 = {}
  for (; i < lines.length; i++) {
    const l = lines[i], label = l.slice(60).trim()
    if (label === 'RINEX VERSION / TYPE') version = parseFloat(l.slice(0, 9))
    else if (label === 'MARKER NAME') marker = l.slice(0, 60).trim()
    else if (label === 'APPROX POSITION XYZ') xyz = l.slice(0, 42).trim().split(/\s+/).map(Number)
    else if (label === '# / TYPES OF OBSERV') { for (let k = 0; k < 9; k++) { const t = l.slice(10 + k * 6, 16 + k * 6).trim(); if (t) types2.push(t) } }
    else if (label === 'SYS / # / OBS TYPES') {
      let sys = l[0] === ' ' ? lastSys : l[0]; lastSys = sys; types3[sys] ??= []
      for (let k = 0; k < 13; k++) { const t = l.slice(7 + k * 4, 10 + k * 4).trim(); if (t) types3[sys].push(t) }
    } else if (label === 'END OF HEADER') { i++; break }
  }
  const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
  const field = (l, k) => parseFloat(l.slice(k * 16, k * 16 + 14))
  const epochs = []
  if (version >= 3) {
    const s1 = Object.fromEntries(Object.entries(types3).map(([s, t]) => [s, t.findIndex(x => x.startsWith('S1'))]))
    while (i < lines.length) {
      const l = lines[i++]; if (!l.startsWith('>')) continue
      const [y, mo, d, h, mi, s] = l.slice(2, 29).trim().split(/\s+/).map(Number), n = parseInt(l.slice(32, 35))
      const snr = []
      for (let k = 0; k < n && i < lines.length; k++, i++) {
        const sl = lines[i], idx = s1[sl[0]]
        if (idx >= 0) { const v = field(sl.slice(3), idx); if (Number.isFinite(v)) snr.push(v) }
      }
      if (snr.length) epochs.push({ t: Date.UTC(y, mo - 1, d, h, mi) + s * MS, snr: median(snr), sats: snr.length })
    }
  } else {
    const idx = types2.findIndex(x => x.startsWith('S1')), perSat = Math.ceil(types2.length / 5)
    while (i < lines.length) {
      const l = lines[i++]; if (!/^ \d\d [ \d]\d [ \d]\d [ \d]\d [ \d]\d/.test(l)) continue
      const [y, mo, d, h, mi] = l.slice(1, 15).trim().split(/\s+/).map(Number), s = parseFloat(l.slice(15, 26)), n = parseInt(l.slice(29, 32))
      i += Math.ceil(n / 12) - 1 // continuation lines of the satellite list
      const snr = []
      for (let k = 0; k < n; k++) {
        const block = lines.slice(i, i + perSat).map(x => x.padEnd(80)).join(''); i += perSat
        if (idx >= 0) { const v = field(block, idx); if (Number.isFinite(v)) snr.push(v) }
      }
      if (snr.length) epochs.push({ t: Date.UTC(2000 + (y < 80 ? y : y - 100), mo - 1, d, h, mi) + s * MS, snr: median(snr), sats: snr.length })
    }
  }
  return { marker, position: xyz && ecefToLatLon(xyz), epochs }
}
let lastSys = 'G'

export function ecefToLatLon([x, y, z]) {
  const a = 6378137, e2 = 6.69437999014e-3, b = a * Math.sqrt(1 - e2), ep2 = (a * a - b * b) / (b * b), p = Math.hypot(x, y), th = Math.atan2(z * a, p * b)
  const lat = Math.atan2(z + ep2 * b * Math.sin(th) ** 3, p - e2 * a * Math.cos(th) ** 3)
  return { lat: lat * 180 / Math.PI, lon: Math.atan2(y, x) * 180 / Math.PI }
}

// Interference = median strength at least dropDb below the station's own quiet baseline (its median of the first part)
export function stationInterference(epochs, { dropDb = 8, minSec = 30 } = {}) {
  if (epochs.length < 60) return { state: 'unknown', periods: [], baseline: null }
  const sorted = epochs.map(e => e.snr).sort((a, b) => a - b), baseline = sorted[Math.floor(sorted.length * 0.75)] // quiet level, robust to long attacks
  const periods = []; let cur = null
  for (const e of epochs) {
    if (baseline - e.snr >= dropDb) { if (!cur) cur = { from: e.t, to: e.t, maxDrop: 0 }; cur.to = e.t; cur.maxDrop = Math.max(cur.maxDrop, baseline - e.snr) }
    else if (cur) { if ((cur.to - cur.from) / MS >= minSec) periods.push(cur); cur = null }
  }
  if (cur && (cur.to - cur.from) / MS >= minSec) periods.push(cur)
  return { state: periods.length ? 'jammed' : 'clean', periods: periods.map(p => ({ ...p, maxDrop: +p.maxDrop.toFixed(1) })), baseline: +baseline.toFixed(1) }
}
