# OrbitWitness

Make the satellite not worth attacking: see a deliberate approach coming, lock down and record, keep the service running.

CASSINI Hackathon #12 · Challenge 1: cybersecurity for space-based strategic enablers.

## Start here

- **The app:** open `dist/orbitwitness-offline.html` in a browser. Nothing to install.
- **What it is and what has been tested:** `docs/TECHNICAL_BRIEF.md` (also as PDF).
- **Every real-data result with method and sources:** `docs/REAL_DATA_FINDINGS.md`.
- **One-page pitch:** `docs/OrbitWitness_One_Pager.pdf`.

**Data rule.** Raw Space-Track element sets may not be redistributed, so none are in this repository and `*.tle` files are git-ignored here. Only derived numbers are committed.

## Open the app

- `dist/orbitwitness-offline.html` — double-click. Everything is inline; no network needed.
- `dist/index.html` — the same page for hosting; it loads the SGP4 library from a CDN.

The **Tonight** tab opens on a 3D globe with the flagged pair in their shared orbit; **Replay October 2026** plays the approach from the real series (separation, alert level and date update as it runs). Orbit inclination, altitude, separation and alert level come from tracking data; Earth's rotation and the pair's position along the orbit are illustrative. Coastlines are Natural Earth 110m (public domain), inlined at build time.

Seven sections: **Tonight** (a run on the whole public catalogue, frozen at the time shown), **Warn** (the alert ladder on real tracking data for the October 2026 approach, with what standard collision screening predicted alongside), **Harden**, **Recover**, **Prove**, **Evidence** (four real approaches, false-alarm count, Copernicus comparison), **Limits and data**.

## What is real and what is not

| Part | Status |
|---|---|
| Alert ladder | Working code, 22 tests, run on four real approaches (2010, 2013, 2024, 2026) |
| October 2026 replay | Real Space-Track data, alerts timed to publication. `data/real_cosmos2612.js` holds derived separations only, not element sets. A reconstruction from dossier milestones is kept for comparison |
| Tonight | A real catalogue-wide run on 28 Nov 2026, stored in `data/findings.js`. Not yet a scheduled job |
| Element-set path (SGP4) | Working code, run on real history |
| Recovery model | Simplified geometry and an example six-satellite fleet |
| Sentinel-1 bridge | Nominal orbit geometry in the app. `cli.js sentinel` run against the live Copernicus catalogue on 28 Nov: 11 real passes over Klaipėda in 14 days, the same count the model adds (`data/sentinel1_klaipeda.json`) |
| Evidence record | Hash chain only. No signature; replay clock, not Galileo time. The Cosmos 2613 watchlist forecast is sealed with an RFC 3161 timestamp (`docs/sealed/`) |
| EU SST | Not connected. Public element sets stand in |

## Run it on real data

Get the element-set history for both objects (for the October 2026 case: NORAD 68762 and 59103, September to October 2026) from Space-Track's `gp_history` class, saved as two-line element sets, one file per object. Then either load both files on the Warn tab, or:

```
npm install
node cli.js replay --chaser cosmos2612.tle --target iceye-x36.tle --record record.json
node cli.js verify record.json
```

Other commands:

```
node cli.js replay                                    # the reconstruction
node cli.js screen --target mine.tle --catalogue catalogue.tle   # who shares my orbit plane
node cli.js recover --lost A2 --lat 55.7 --lon 21.1   # coverage loss and recovery plan
node cli.js fetch --catnr 59103 --out mine.tle        # current element set from CelesTrak
node cli.js sentinel --lat 55.7 --lon 21.1 --days 14  # Sentinel-1 passes from the Copernicus catalogue
node cli.js playbook
node test/run.js                                      # 22 tests
node tools/export_real.js other.tle mine.tle > data/real_cosmos2612.js   # rebuild the plotted series from element sets
node build.js                                         # rebuild dist/ after changing engine/ or app/
```

**Independent cross-check:** `replay.py` (Python, `pip install sgp4`) recomputes the October 2026 approach from the same two element-set files with separate code: `python replay.py cosmos2612.tle iceye-x36.tle`. It agrees on the coasting forecast (about 390 km a day before arrival), the arrival on 16 Oct and a smallest separation under 1 km.

## The ladder

| Level | Trigger | Default |
|---|---|---|
| WATCH | Other object's orbit plane is within this angle of yours | joins at 0.16 deg, leaves at 0.32 deg |
| PARKED | Same orbit, holding station, on two consecutive element sets | altitude offset ≤ 1 km, within 1,000 km |
| APPROACH | Closing and projected to arrive soon, or already inside the co-location radius | ≥ 50 km/day, arrival ≤ 72 h, altitude offset ≤ 5 km |
| CO-LOCATED | Inside the radius on consecutive element sets for long enough | 20 km, ≥ 3 sets, ≥ 24 h |
| CLOSE | At or under the tracking floor, or silence while near | 1 km; 24 h without a new element set |

On real data, timed to when each element set was published, PARKED fired on 13 Oct 10:59 UTC (exact publication stamps; `cli.js replay` on plain element-set files estimates publication as epoch + 3.5 h and prints 10:51), 3.1 days before the first element set inside 5 km, and APPROACH 18 hours before. Standard collision screening, a day before that arrival, predicted 386 km. See `REAL_DATA_FINDINGS.md` in the parent folder.

## Layout

```
engine/orbit.js      drift, plane angle, re-phasing
engine/ladder.js     the alert ladder
engine/tle.js        element sets -> observations (SGP4), co-planar screen
engine/recover.js    coverage model and recovery plan
engine/evidence.js   hash chain
engine/playbook.js   actions per level
data/scenario_cosmos2612.js   the reconstruction and its sources
app/template.html    the page; build.js inlines the engine into dist/
cli.js, test/run.js
```

## Known limits

- It warns and records. It does not stop an approach.
- Under about 1 km, public element sets cannot separate two objects or say which is which.
- The watchlist is not an alarm: satellites launched together share a plane for years.
- Escalating on silence will raise false alarms when the catalogue is late for ordinary reasons.
- Thresholds were set on the 2026 encounter, then run unchanged on three earlier ones. One of the four gave only hours of warning.
- It cannot tell a deliberate approach from a satellite sharing an orbit for ordinary reasons.
- Hardening steps are procedures; a compromised ground segment can bypass them.
- In the example fleet, re-phasing survivors does not shorten the longest gap over a fixed target. The app reports that instead of assuming it helps.
- The V1 dossier quotes 10.9 m/s for re-phasing at a 20 km offset; this code computes 21.9 m/s for the round trip (10.9 m/s is one way). Worth checking which the pitch should quote.
