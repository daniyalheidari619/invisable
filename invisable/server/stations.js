// LitPOS reference stations (National Land Service). Positions are approximate (town centres) until a RINEX header gives the exact one.
export const STATIONS = [
  { code: 'NIDA', name: 'Nida', lat: 55.30, lon: 21.00 }, { code: 'KLAI', name: 'Klaipėda', lat: 55.71, lon: 21.13 },
  { code: 'SILT', name: 'Šilutė', lat: 55.35, lon: 21.48 }, { code: 'TAUR', name: 'Tauragė', lat: 55.25, lon: 22.29 },
  { code: 'SAKI', name: 'Šakiai', lat: 54.95, lon: 23.05 }, { code: 'KAUN', name: 'Kaunas', lat: 54.90, lon: 23.91 }, { code: 'MRJM', name: 'Marijampolė', lat: 54.56, lon: 23.35 },
  { code: 'VLNS', name: 'Vilnius (EPN)', lat: 54.65, lon: 25.30 },
].map(s => ({ ...s, approximate: true, state: 'no data', periods: [] }))
