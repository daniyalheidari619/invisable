// Simulated receiver data for demos and tests: 'clean', 'jamming' or 'spoofing' after `attackAt` seconds.
// Labelled as simulated wherever it is shown.
export function simulate({ seconds = 60, attackAt = 30, scenario = 'clean', seed = 1 } = {}) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const sats = Array.from({ length: 10 }, (_, i) => ({ id: `${i < 5 ? 'GPS' : 'Galileo'}-${i + 3}`, system: i < 5 ? 'GPS' : 'Galileo',
    cn0Base: 30 + i * 1.7, range: 2.0e7 + i * 1.3e6, rate: -600 + i * 140 }))
  const epochs = []
  let bias = -1.2e18, drift = 50
  for (let k = 0; k < seconds; k++) {
    const attack = scenario !== 'clean' && k >= attackAt
    bias += drift + (attack && scenario === 'spoofing' && k === attackAt ? 40000 : 0)
    epochs.push({ t: 1764240000000 + k * 1000, clockBiasNs: bias, clockDriftNsPerS: drift, clockResets: 0,
      sats: sats.map((v, i) => {
        // a spoofer faking another position delays each satellite differently; ranges drift, Doppler does not
        const delay = attack && scenario === 'spoofing' ? (k - attackAt) * 150 * (i % 5 - 2) : 0
        const range = v.range + v.rate * k + delay + (rnd() - .5) * 3
        const cn0 = attack && scenario === 'jamming' ? 12 + rnd() * 4 : attack && scenario === 'spoofing' ? 44 + rnd() * 0.8 : v.cn0Base + (rnd() - .5) * 2
        return { id: v.id, system: v.system, cn0, agcDb: null, pseudorangeM: range, rangeRateMps: v.rate + (rnd() - .5) * 0.5 }
      }) })
  }
  return epochs
}
