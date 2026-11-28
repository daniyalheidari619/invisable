// Simulated receiver data for demos and tests: 'clean', 'jamming', 'spoofing' or 'gps-spoofing' (GPS only) after `attackAt` seconds.
// Labelled as simulated wherever it is shown.
export function simulate({ seconds = 60, attackAt = 30, scenario = 'clean', seed = 1 } = {}) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const sats = Array.from({ length: 10 }, (_, i) => ({ id: `${i < 5 ? 'GPS' : 'Galileo'}-${i + 3}`, system: i < 5 ? 'GPS' : 'Galileo',
    cn0Base: 30 + i * 1.7, range: 2.0e7 + i * 1.3e6, rate: -600 + i * 140 }))
  sats.push({ id: 'EGNOS-136', system: 'EGNOS', cn0Base: 36, range: 3.8e7, rate: 2 }) // geostationary: almost no Doppler
  const epochs = []
  let bias = -1.2e18, drift = 50
  for (let k = 0; k < seconds; k++) {
    const attack = scenario !== 'clean' && k >= attackAt
    bias += drift + (attack && scenario.endsWith('spoofing') && k === attackAt ? 40000 : 0)
    epochs.push({ t: 1764240000000 + k * 1000, clockBiasNs: bias, clockDriftNsPerS: drift, clockResets: 0,
      sats: sats.map((v, i) => {
        // a spoofer faking another position delays each satellite differently; ranges drift, Doppler does not
        const spoofed = attack && (scenario === 'spoofing' || (scenario === 'gps-spoofing' && v.system === 'GPS'))
        const delay = spoofed ? (k - attackAt) * 150 * (i % 5 - 2) : 0
        const range = v.range + v.rate * k + delay + (rnd() - .5) * 3
        const cn0 = attack && scenario === 'jamming' ? 12 + rnd() * 4 : spoofed ? 44 + rnd() * 0.8 : v.cn0Base + (rnd() - .5) * 2
        return { id: v.id, system: v.system, cn0, agcDb: null, pseudorangeM: range, rangeRateMps: v.rate + (rnd() - .5) * 0.5 }
      }) })
  }
  return epochs
}
