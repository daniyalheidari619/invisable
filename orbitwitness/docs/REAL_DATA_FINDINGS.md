# OrbitWitness — findings on real tracking data

**Project:** CASSINI Kongsberg
**Date:** 28 Nov 2026
**Supersedes:** `REAL_DATA_REPLAY_RESULTS.md` (same engine, fewer tests, alerts timed to epoch instead of publication)
**Data:** Space-Track public catalogue, queried through a logged-in browser session. About 80 requests. Raw element sets are not reproduced here.
**Engine:** the alert ladder in `orbitwitness/engine/ladder.js`, default thresholds, unchanged between events.

---

## 1. The claim

Collision screening assumes neither object manoeuvres. A satellite that is being steered toward another is invisible to it until it arrives. Orbital mechanics, however, forces any approach through a visible sequence: match the orbit plane, park in the same orbit, close. That sequence is rare enough to alert on.

## 2. What was run

| # | Test | Result |
|---|---|---|
| 1 | The ladder on four real approaches, 2010 to 2026 | Alerted before arrival in all four. Days of warning in three, hours in one |
| 2 | The ladder on every other object near the target's orbit plane | 57 objects, about 32,000 element sets, six months: no alert above Watch |
| 3 | Standard collision screening on the same October 2026 data | A day before the object arrived 3.4 km away it predicted 386 km. Later it predicted 9 m when the objects were 549 km apart |
| 4 | Timing against public reporting | Parked alert 13 Oct 10:59 UTC. First public warning found: 15 Oct |
| 5 | The Parked condition on the whole catalogue, tonight | 2 pairs in 17,814 payloads |
| 6 | Public catalogue against a Copernicus precise orbit | Median error 442 m, 95th percentile 1,592 m |

---

## 3. Four real approaches

Lead is from the first Parked or Approach alert to the first element set inside 5 km.

| Approach | By | Element sets | First alert | Inside 5 km | Warning | Clock |
|---|---|---|---|---|---|---|
| SJ-12 to SJ-6F | China, 2010 | 378 / 362 | 8 Aug | 19 Aug | 11.3 days | epoch |
| Payload C (2013-037C) to SJ-7 | China, 2013 | 427 / 361 | 17 Aug 09:46 | 17 Aug 17:12 | 7 hours | epoch |
| ADRAS-J to a spent H-2A stage | Japan, 2024 | 477 / 341 | 21 Mar | 13 Apr | 23.2 days | publication |
| Cosmos 2612 to ICEYE-X36 | Russia, 2026 | 567 / 650 | 13 Oct 10:59 | 16 Oct 14:14 | 3.1 days | publication |

- **"Publication" clock** means each element set counts only from the time the catalogue published it. In 2026 that was a median 3.5 h after its epoch (90th percentile 5.9 h). For 2010 and 2013 the catalogue's publication stamps are unreliable, so epoch is used and the real lead would be a few hours shorter.
- **The 2013 case is a miss.** The object came from a different altitude and arrived within hours of joining the plane. The ladder gave no useful warning.
- **The 2024 case is cooperative** (a debris-inspection mission). It tests the mechanics, not hostility.
- These are all the different-launch approaches in low orbit I could identify with public history on both objects. Approaches to classified satellites cannot be tested because their orbits are not published.

## 4. October 2026 in detail

| Alert | Fired (UTC, publication clock) | Before first set inside 5 km | Before smallest tracked separation |
|---|---|---|---|
| Watchlist | 16 May 19:59 | 153 days | 154 days |
| Parked | 13 Oct 10:59 | 3.1 days | 4.3 days |
| Approach | 15 Oct 18:59 | 19 hours | 1.9 days |
| Close | 18 Oct 02:59 | after | 10 hours after |

- Smallest tracked separation: 0.76 km on 17 Oct 17:18, which is inside the catalogue's own noise.
- Of the six satellites launched together on 16 Apr 2026, only Cosmos 2612 raised an alert. Two siblings reached Watch and stayed there.

### What collision screening said

Method: at each new element set, propagate both objects' newest orbits 72 h ahead and take the closest approach, as a conjunction service does.

| Forecast made | Predicted closest approach | What tracking later showed at that time |
|---|---|---|
| 13 Oct 06:37 | 394 km | 10.8 km |
| 14 Oct 16:03 | 360 km | 1.0 km |
| 15 Oct 01:37 | 350 km | 0.6 km |
| 16 Oct 14:14 | 0.28 km | 4.5 km |
| 17 Oct 07:45 | 12 m | 481 km |
| 17 Oct 17:18 | 9 m | 549 km |

It missed the arrival by two orders of magnitude, then predicted two near-collisions that could not happen because the object had already left.

### Who said what, and when

| Date | Source |
|---|---|
| 13 Oct 10:59 UTC | This ladder, Parked |
| 15 Oct | CSIS analysis: on a trajectory to very close proximity (date as given by TWZ) |
| 16–17 Oct | Independent trackers on social media: within 5 km, then 1–2 km |
| 18 Oct 19:06 UTC | LeoLabs statement: consistent with a deliberate approach |

No source was found that publicly flagged the parked phase of 13–14 October. In May, Integrity ISR had warned that the plane-matching made a later approach possible.

## 5. How often it cries wolf

- **57 other objects** near ICEYE-X36's plane (within 2° of node and 0.6° of inclination at the end of October, and including the five sibling satellites), about 32,000 element sets from May to October: **no alert above Watch**.
- The set includes 25 Starlink satellites, which manoeuvre constantly.
- **Limit:** the neighbour list was taken at the end of October, so an object that shared the plane earlier and drifted away would be missed.

## 6. Tonight (catalogue as of 27 Nov 2026, 23:17 UTC)

Every low-orbit payload against every other: different launch, different country, plane angle ≤ 0.16°, altitude offset ≤ 1 km, within 1,000 km. 17,814 payloads, 12.6 million pairs.

| Satellite | Other object | Plane angle | Altitude offset | Along-track | Reading |
|---|---|---|---|---|---|
| ICEYE-X36 | Cosmos 2612 (Russia) | 0.004° | −0.18 km | 623 km behind | The October intruder. Back in the same orbit since 21 Oct and holding |
| Sentinel-2A (EU Copernicus) | Object B, launch 2026-178 | 0.039° | +0.69 km | 191 km behind | Probably benign; see below |

Set aside: 24 pairs that are the International Space Station and vehicles docked to it.

**The Sentinel-2 companion.** Launch 2026-178 left a Chinese sea-launch site on 5 Aug 2026 and placed two large payloads in Sentinel-2's orbit, 0.7 km higher. By date and orbit they appear to be the two commercial hyperspectral imaging satellites reported launched that day; the catalogue has not yet named them or assigned a country. They drift slowly through the Sentinel-2 constellation: one passed 21 km from Sentinel-2B and its twin 16 km from Sentinel-2C on 8 Oct, and one passed 13 km from Sentinel-2A on 25 Nov. Imaging missions often choose this orbit so their data lines up with Sentinel-2, and nothing indicates hostile intent. The ladder raised Parked on 16 Nov and Approach on 23 Nov. This is the false-alarm class the rule cannot remove: it sees geometry, not purpose.

**Watchlist for ICEYE-X37** (same plane, not parked):

| Other object | Plane angle | Altitude offset | Along-track | Closing | Outlook if nothing changes |
|---|---|---|---|---|---|
| Cosmos 2613 | 0.194° | +3.41 km | 6,567 km | 476 km/day | Draws level around 11 Dec |
| Cosmos 2611 | 0.053° | +1.32 km | 9,943 km | 181 km/day | Draws level in late January |

Reuters reported on 5 Nov that two sibling satellites were drifting toward ICEYE-X37.

## 7. Measured against Copernicus

Public element sets for Sentinel-1C were compared with its Copernicus precise orbit (from the onboard navigation receiver), 70 points across September 2026, always using the newest set published at that moment.

| Error | Value |
|---|---|
| Median | 442 m |
| 95th percentile | 1,592 m |
| Worst | 3,272 m (set 35 h old) |
| RMS radial / along-track / cross-track | 99 m / 809 m / 158 m |

This is the basis for the 1 km tracking floor. It also shows what a defended satellite gains by supplying its own receiver orbit: its half of the error disappears.

## 8. Prior art to acknowledge

- **PairWatch (CIKM 2026):** a machine-learning detector on the same public data, 11 real events, precision 0.917 at 1% false positives. It reports no lead time.
- **GMV (AMOS 2024):** predicted a geostationary approach six days ahead from daily element sets.
- **SpaceX Stargaze:** reported to flag unannounced manoeuvres by non-cooperative spacecraft; US-run, free.
- **LeoLabs:** sells approach monitoring, mainly to defence customers.
- **EU SST:** collision-avoidance service only; no approach alerting.

What appears to be missing is a free, openly documented approach warning for European operators.

## 9. Caveats

- **Four events is a small sample**, and the thresholds were set knowing the 2026 one.
- **Low orbit only.** In geostationary orbit nearly everything shares a plane, so the Watch rule would not discriminate.
- **Tonight is one snapshot.** It is a frozen run, not a monitoring service.
- **The Sentinel-2 companions' identity is my inference** from launch date, site and orbit.
- **Dates for other sources' warnings come from press reports**, gathered by a research agent; I did not open them myself.
- **The comparison with collision screening uses my reimplementation** of the standard method on public data, not the output of any actual service.
- **The Copernicus comparison ignores small frame differences** (tens of metres), which do not change the result.

## 10. Sources

- Space-Track.org: element-set history and catalogue (account required)
- Copernicus precise orbits, ESA STEP mirror: https://step.esa.int/auxdata/orbits/Sentinel-1/POEORB/
- Launch of 5 Aug 2026: http://en.people.cn/n3/2026/0805/c90000-20485738.html ; https://forum.nasaspaceflight.com/index.php?topic=64976.0
- CSIS analysis: https://www.csis.org/analysis/could-russia-be-poised-use-orbit-weapon-against-commercial-satellite
- SatTrackCam Leiden: https://sattrackcam.blogspot.com/2026/10/kosmos-2612-and-iceye-x36-worrisome-cat.html
- LeoLabs statement (as reported): https://newspaceeconomy.ca/2026/10/18/leolabs-reports-cosmos-2612-approaching-iceye-x36/
- Reuters, 5 Nov (as reported): https://www.devdiscourse.com/article/international/4001797-russia-may-have-rehearsed-attack-on-satellite-specialist-says-flagging-another-approach
- NASA Conjunction Assessment Handbook: https://ntrs.nasa.gov/api/citations/20260000453/downloads/CA_Handbook_Volume1-NASA-SP-20205011318_REV2-VOL1.pdf
- PairWatch: https://arxiv.org/pdf/2610.39679
- GMV, AMOS 2024: https://amostech.com/TechnicalPapers/2024/Poster/Serrano.pdf
- EU SST services: https://www.eusst.eu/about-us/faq

## Sentinel-1 passes over Klaipėda: real acquisitions (added 28 Nov 2026)

`node cli.js sentinel --lat 55.7 --lon 21.1 --days 14` against the Copernicus Data Space catalogue (no account needed),
run on 28 Nov 2026: **55 products in 11 distinct passes** by Sentinel-1C and 1D between 15 and 27 November, stored in
`data/sentinel1_klaipeda.json`. Passes fall at about 04:50–05:00 and 16:10–16:30 UTC; the longest gap between two
Sentinel-1 passes is 83.6 h.

- The recovery model's Sentinel-1 bridge added 11 passes in 14 days from nominal orbits (67 to 78). The real catalogue shows 11. The count agrees.
- The real passes come in clusters with multi-day gaps between them, so the bridge helps on some days and not on others. The model's "longest gap 10.3 h" has not been recomputed with these real times.
- A catalogue entry is an acquisition that happened, not a product a customer could have tasked or received in time.
