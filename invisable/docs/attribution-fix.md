# Attribution fix: telling a jammer next to the vehicle from regional interference

Branch `fix/attribution-nearby-jammer` (local, not pushed). Hackathon day, 29 November 2026.

## The problem

`server/attribution.js` answered "regional" whenever at least two other devices within 3 km were affected and they were
at least half of the devices there. It did this even when the reference station nearby was clean.

A cheap in-car jammer reaches several hundred metres. At a truck stop or in a traffic jam it also silences the phones
next to it. The old rule then said "regional interference", which is exactly the excuse ("it was Kaliningrad") that
inVisable is meant to check.

We ran the old `attribute()` on three truck-stop cases. The vehicle had a jammer in the cab, and the KAUN station
19 km away was clean. All three answers were "regional":

| Case | Old answer |
| --- | --- |
| Two neighbours ~150 m away hit, two phones ~2 km away fine | `regional` ("2 of 4 ... Station KAUN clean.") |
| Quiet night: only the two neighbours report | `regional` ("2 of 2 ... Station KAUN clean.") |
| The driver's own phone, on another network, in the same cab, plus one neighbour | `regional` ("2 of 2 ... Station KAUN clean.") |

## Evidence that a cab jammer reaches the neighbours

- Septentrio: one in-car jammer on a 12 V socket "is powerful enough to knock out GNSS signals in a radius of several
  hundred metres". https://www.septentrio.com/en/insights/chirp-jammer-gps-hit-and-run
- Chronos (jammer detector maker): in controlled trials jammer range was "easily 250/300 meters", which makes finding
  the vehicle hard in a multi-storey car park. https://www.gpsworld.com/?p=22980
- University of Texas, 18 civil jammers: actual ranges are "significantly greater" than the few metres advertised;
  calculated upper limits of 6–9 km for some units. https://www.gpsworld.com/gnss-systeminnovation-know-your-enemy-12475/
- ESA: jammers sold for "a few metres" can reach "dozens of metres or more".
  https://www.esa.int/ESA_Multimedia/Images/2020/07/Jamming_device
- Newark airport (USA): a truck driver's cheap jammer, used against his employer's tracker, disrupted the airport's
  GPS landing system from the nearby turnpike. https://www.volpe.dot.gov/news/small-jammers-present-big-problems-gps

## What changed

**`server/attribution.js`**: a new answer, `nearby` ("Jammer near this vehicle, not regional"). The rules, in order:

1. A jammed reference station plus affected devices: `regional` (unchanged).
2. Two or more affected devices, and a clean reference station within 30 km: `nearby`.
3. Affected devices only within 1.5 km of the vehicle, while devices further away are fine: `nearby`.
4. Affected devices also further than 1.5 km away, and no clean station: `regional`.
5. Affected devices only within 1.5 km, and nothing further away or no station reports: `unknown`
   ("cannot tell a nearby jammer from regional interference").
6. Enough witnesses and most of them fine: `local`, this vehicle only (unchanged).
7. Too few witnesses: `unknown` (unchanged).

Why 1.5 km: device positions are the centres of map cells of about 1 km, so a neighbour 150 m away can appear up to
about 0.8 km away. 1.5 km covers that plus a jammer's few hundred metres.

**`server/stations.js`**: added the LitPOS station KAUN (Kaunas). Its position is the town centre, like the other
entries, until a RINEX header gives the exact one. It stays "no data" until a station file is loaded. LitPOS data needs
a registered account.

**`src/main.js`, `src/phone.js`**: labels for the new answer ("Jammer near this vehicle (not regional)" on the
dashboard; "A jammer is close to you, not regional" on the phone).

**`server/attribution.test.js`**:
- Two old expectations changed on purpose. Three affected devices in the vehicle's own cell with nothing further
  away, and two affected phones right next to the vehicle, are now `unknown` instead of `regional`: from that alone a
  jammer next to the vehicle and regional interference look the same.
- Four new tests: the three truck-stop cases above (now `nearby`), and a check that Kaliningrad-style interference
  (devices 2 km away hit too, or the station hit) is still `regional`.

All engine and server tests pass (`npm test`).

## Before and after

| Case | Before | After |
| --- | --- | --- |
| Truck stop, two neighbours hit, two phones 2 km away fine | regional | **nearby** |
| Quiet night, two neighbours hit, station clean | regional | **nearby** |
| Driver's own phone in the cab + one neighbour, station clean | regional | **nearby** |
| Same, no station data | regional | **unknown** |
| Devices 2 km away hit too | regional | regional |
| Station hit too | regional | regional |
| Neighbours fine | local | local |

## Known limits and next steps

- A device that drives along with the vehicle (the driver's phone) is not yet detected as a companion. While parked it
  cannot be told from a neighbour anyway; with this fix it can no longer make the answer "regional" when the station
  is clean.
- 1.5 km is a starting value; tune it on recordings (Jammertest, our own drives).
- A strong jammer with a reach of several kilometres and no station data nearby can still read as regional (rule 4).
  Station data is the remedy, hence KAUN.
- Replace KAUN's approximate position with the one from its RINEX header.
- Rehearse demo step 4 ("A vehicle goes dark") after merging; the nearby vehicles in that step report a clean signal,
  so it should still say "this vehicle only".
