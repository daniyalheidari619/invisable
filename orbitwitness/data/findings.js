/* Results of runs on Space-Track data, 28 Nov 2026. Numbers only; sources and method are in REAL_DATA_FINDINGS.md. */
(function (root) {
  var d = {
    asOf: '27 Nov 2026, 23:17 UTC',
    tonight: {
      payloads: 17814, comparisons: 12587419, docked: 24,
      flagged: [
        { target: 'ICEYE-X36', targetOwner: 'ICEYE, Finland (US-registered)', other: 'Cosmos 2612', otherOwner: 'Russia', level: 2,
          plane: 0.004, da: -0.18, along: 623, side: 'behind',
          note: 'The satellite that came within 1 km in October. It returned to the same orbit on 21 October and has held there since.' },
        { target: 'Sentinel-2A', targetOwner: 'EU Copernicus programme', other: 'Object B of launch 2026-178', otherOwner: 'launched from China, 5 Aug 2026; country not yet assigned in the catalogue', level: 2,
          plane: 0.039, da: 0.69, along: 191, side: 'behind',
          note: 'One of two large imaging satellites placed in Sentinel-2\'s orbit, 0.7 km higher, drifting slowly through the constellation. It passed 13 km from Sentinel-2A on 25 November; its twin passed 16 km from Sentinel-2C on 8 October. Nothing indicates hostile intent: imaging missions often choose this orbit so their data lines up with Sentinel-2. The rule flags it because it cannot tell the difference, and an operator would want to know either way.' }
      ],
      watch: [
        { target: 'ICEYE-X37', other: 'Cosmos 2613', plane: 0.194, da: 3.41, along: 6567, rate: 476, note: 'Drawing level around 11 December if nothing changes, 3.4 km higher.' },
        { target: 'ICEYE-X37', other: 'Cosmos 2611', plane: 0.053, da: 1.32, along: 9943, rate: 181, note: 'Drawing level in late January if nothing changes.' }
      ]
    },
    events: [
      { name: 'SJ-12 approaches SJ-6F', who: 'China', year: 2010, alert: '8 Aug 2010', arrive: '19 Aug 2010', lead: 11.3, clock: 'epoch' },
      { name: 'Payload C approaches SJ-7', who: 'China', year: 2013, alert: '17 Aug 2013', arrive: '17 Aug 2013', lead: 0.3, clock: 'epoch' },
      { name: 'ADRAS-J approaches a spent H-2A stage', who: 'Japan', year: 2024, alert: '21 Mar 2024', arrive: '13 Apr 2024', lead: 23.2, clock: 'publication' },
      { name: 'Cosmos 2612 approaches ICEYE-X36', who: 'Russia', year: 2026, alert: '13 Oct 2026', arrive: '16 Oct 2026', lead: 3.1, clock: 'publication' }
    ],
    quiet: { neighbours: 57, sets: 32000, months: 6, alerts: 0, siblings: 6 },
    publicWarnings: [
      { t: Date.UTC(2026, 9, 13, 10, 59), who: 'This ladder, Parked alert', ours: true },
      { t: Date.UTC(2026, 9, 15, 12), who: 'CSIS analysis, first public warning' },
      { t: Date.UTC(2026, 9, 17, 12), who: 'Independent trackers post on social media' },
      { t: Date.UTC(2026, 9, 18, 19, 6), who: 'LeoLabs statement' }
    ],
    ruler: { sat: 'Sentinel-1C', month: 'September 2026', n: 70, median: 442, p95: 1592, max: 3272, radial: 99, along: 809, cross: 158 },
    pubLag: { median: 3.5, p90: 5.9 }
  };
  if (typeof module === 'object' && module.exports) module.exports = d; else (root.OW = root.OW || {}).findings = d;
})(typeof self !== 'undefined' ? self : this);
