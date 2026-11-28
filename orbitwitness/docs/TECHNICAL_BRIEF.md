# OrbitWitness: Technical Brief

*For the team: what the product does, how each part works, and what has actually been tested. Figures as of 27 November 2026.*

## 1. The product in one paragraph

OrbitWitness makes a small satellite not worth attacking. Approaching someone else's satellite pays off only if it comes as a surprise, leaves no record, and can take the service down. The product removes each of the three, and each part answers one of the problems the challenge owner named.

| Part | What it does | Challenge owner's problem |
|---|---|---|
| **Warn** | Spots an approach days ahead from tracking data | A hostile satellite came close to ICEYE and nobody could react |
| **Harden** | Locks down commanding at each alert level and keeps a tamper-evident record | Cyber protection of the satellite and its ground stations |
| **Recover** | Has the replacement plan ready before the satellite is lost | Replacing a satellite in days or weeks has no answer today |

## 2. Where we tested on real data, and the outcome

Everything below used real orbit data pulled from Space-Track with our own account, plus Copernicus precise orbits. The alert rules were run exactly as shipped in the app, and each replay only saw data from the moment it was published.

| Test | Real data used | Outcome |
|---|---|---|
| **1. The October 2026 approach** | ICEYE-X36 (704 element sets) and Cosmos 2612 (569 sets), May to October 2026 | Parked alert on 13 Oct 10:59 UTC: **3.1 days before arrival**, 4.3 days before the smallest tracked separation (0.76 km), and two days before the first public warning we could find |
| **2. Collision screening on the same event** | The same element sets; 82 forecasts made the standard way (newest data, 72 h ahead, no manoeuvres) | **Failed.** Predicted 386 km a day before a 3.4 km arrival, then predicted 12 m and 9 m misses when the objects were 481 and 549 km apart |
| **3. Three older approaches** | Element-set histories for SJ-12 and SJ-6F (2010), Payload C of 2013-037 and SJ-7 (2013), ADRAS-J and an H-2A rocket body (2024) | Alert before arrival in all three: 11.3 days, **7 hours**, and 23.2 days. With October 2026 that is four out of four, one of them late |
| **4. False alarms near the target** | 53 neighbours of ICEYE-X36, including 25 Starlinks: 29,921 element sets over six months | **None** rose above Watch |
| **5. Sibling satellites** | Cosmos 2609 to 2614, launched together | Only 2612 alerted. The rule separated the one that approached from five that did not |
| **6. Whole-catalogue screen** | Current catalogue on 27 Nov 2026, 23:17 UTC: 17,814 low-orbit payloads, 12.6 million pairs | 26 pairs flagged; 24 are the ISS and its docked vehicles. **Two real flags:** Cosmos 2612 behind ICEYE-X36, and a companion beside Sentinel-2A |
| **7. Accuracy of public tracking** | Sentinel-1C public element sets against its Copernicus precise orbit, 70 points, September 2026 | Median error 442 m, 95th percentile 1.6 km, maximum 3.3 km. This is why Close is set at 1 km |
| **8. Publication delay** | Measurement time against publication time on the same element sets | Median 3.5 h, 90% within 5.9 h. All replays use the publication time |
| **9. Silence rule** | Gaps between Cosmos 2612's element sets | At 12 h the rule gave 13 false escalations, so it was moved to 24 h and re-tested |

- **Also seen in the data:** ICEYE-X36 lowered its orbit by about 577 m on 25 to 27 June 2026, months before the approach.
- **Not tested on real data:** Harden has not been run against mission-control software, and Recover uses an example fleet and nominal Sentinel-1 orbits (see section 8).
- **How far to trust it:** one analyst, one account, four events. The browser and Node versions of the engine gave identical results, but nobody outside the team has reproduced the numbers.

## 3. Why existing warnings miss a steered satellite

Collision screening, including the EU's, takes the newest orbit data for two objects and projects both forward 72 hours **assuming neither fires its engine**. That is right for debris and wrong for a satellite that is being flown towards you. We measured the failure on the October 2026 approach of Cosmos 2612 to ICEYE-X36:

- 24 hours before the object arrived 3.4 km away, screening predicted a closest pass of **386 km**.
- On 17 October it predicted misses of 12 m and 9 m; later data put the two objects 481 km and 549 km apart at those times. So it fails in both directions: it misses real approaches and raises false collision alarms.

What we use instead is the physics an approach cannot avoid:

1. **Same plane.** Two satellites stay near each other only if their orbits lie in the same plane. Turning a low orbit by 1° costs about 130 m/s of fuel, so a plane match is almost always chosen at launch. It is the earliest tell.
2. **Same altitude.** A 1 km difference in orbit size makes the two drift apart by 3π × 1 km ≈ 9.4 km every orbit, about 140 km a day. To stay close, the altitudes must match to well under 1 km.
3. **Closing.** The last step is a small, deliberate altitude offset that walks one object towards the other at a chosen rate.

Each step shows up in public tracking data, and the combination is rare among satellites that are not approaching anything.

## 4. Part 1: Warn

### Inputs and features

Public orbit element sets from Space-Track (`gp` for the current catalogue, `gp_history` for replays), propagated with SGP4 (`satellite.js` 5.0.0). In production the feed is meant to be EU SST. For every pair, each new element set yields five numbers: the angle between the two orbit planes, the difference in orbit size (Δa), the along-track separation, the range, and the closing rate.

### The alert ladder

| Level | Condition | Reading |
|---|---|---|
| Watch | Plane angle ≤ 0.16° (drops back only above 0.32°) | It shares your plane |
| Parked | Δa within 1 km and along-track ≤ 1,000 km on two consecutive element sets | It is holding station near you |
| Approach | Closing ≥ 50 km/day with Δa within 5 km and arrival within 72 h, or already inside 20 km | It is coming, with an arrival time |
| Co-located | Inside 20 km on at least 3 element sets spanning 24 h | It has arrived and stayed |
| Close | Range ≤ 1 km, or no new tracking for 24 h while it is near | Below what tracking can resolve |

### Design choices worth knowing

- **Publication clock.** A replay may only use an element set from the moment it was published, which is a median 3.5 h after the measurement (90% within 5.9 h). The lead times below are therefore what an operator would really have had.
- **Silence rule at 24 h, not 12 h.** At 12 h the rule escalated falsely 13 times on real data, because 74 of the 566 gaps between Cosmos 2612's element sets are longer than 12 h.
- **The 1 km floor is measured.** We compared public tracking of Sentinel-1C with its Copernicus precise orbit (70 points, September 2026): median error 442 m, 95th percentile 1.6 km, maximum 3.3 km, mostly along the direction of travel (RMS 809 m, against 99 m radial and 158 m cross-track). Below about 1 km the data cannot say which object is where.
- **Catalogue screen.** All 17,814 low-orbit payloads, 12.6 million pair comparisons, keeping pairs from different launches and different countries.

### Results in detail

| October 2026 timeline (UTC) | Event |
|---|---|
| 16 May 19:59 | Watch: Cosmos 2612 is in ICEYE-X36's plane |
| **13 Oct 10:59** | **Parked: first actionable alert** |
| 15 Oct | First public warning we could find (CSIS) |
| 15 Oct 18:59 | Approach, 19 h before arrival |
| 16 Oct 14:14 | First element set inside 5 km (3.4 km) |
| 17 Oct 17:18 | Smallest tracked separation, 0.76 km |
| 18 Oct 02:59 | Close |

| Approach | Year | Warning before arrival |
|---|---|---|
| ADRAS-J to an H-2A rocket body (Japan, announced debris inspection) | 2024 | 23.2 days |
| SJ-12 to SJ-6F (China) | 2010 | 11.3 days |
| Cosmos 2612 to ICEYE-X36 (Russia) | 2026 | 3.1 days |
| Payload C of launch 2013-037 to SJ-7 (China) | 2013 | 7 hours |

- **False alarms:** 57 other objects near ICEYE-X36 (53 neighbours including 25 Starlinks, plus Cosmos 2612's siblings), about 32,000 element sets over six months. None rose above Watch. Of the six Cosmos 2609 to 2614 satellites, only 2612 alerted.
- **Whole catalogue:** 26 pairs meet the Parked condition. 24 are the ISS and its docked vehicles. The other two are Cosmos 2612, parked 623 km behind ICEYE-X36 since 21 October, and an object from Chinese launch 2026-178 sharing Sentinel-2A's orbit (passed 13 km from it on 25 November; probably a benign imaging satellite).
- **Watchlist:** Cosmos 2613 is in ICEYE-X37's plane, 3.4 km higher and closing at 476 km/day. If nothing changes it draws level around 11 December. Cosmos 2611 follows in late January.

## 5. Part 2: Harden

Each alert level maps to a fixed set of ground-side actions, so the response is decided in advance and not improvised under pressure.

| Level | Actions |
|---|---|
| Watch | Add to watchlist; log whether the object reached the plane by a burn |
| Parked | Request tighter tracking; confirm the two-site approval contacts; start the evidence record and send it to an authority outside the operator |
| Approach | Two-site approval for every command; freeze software and configuration uploads; no time-tagged script that runs past the next pass; pre-compute an evasive burn without flying it |
| Co-located | Notify the national authority and EU SST; schedule the payload away from the object; decide on the burn (a small satellite affords two to four in its life) |
| Close | Payload to a safe state; report the two objects as one unresolved pair; prepare the recovery plan |

**Evidence record.** Every alert and every step is appended as canonical JSON. Each entry stores SHA-256 of the previous entry's hash plus its own content, so changing any entry breaks every hash after it. `cli.js verify` recomputes the chain.

**How enforcement is meant to work.** A command gate sits between operators and the mission-control system. During Approach it rejects upload commands outright and holds high-risk commands until two different keys have signed them. The record is sealed with an external RFC 3161 timestamp so that its existence at that moment can be proven by a third party.

**One point to get right in the demo.** A timestamp taken during a replay proves the mechanism, not that the record pre-dates October. The honest live proof is the watchlist: seal the Cosmos 2613 projection now, and it demonstrably existed before 11 December.

## 6. Part 3: Recover

The recovery model answers one question: if this satellite is lost, how bad is the gap for a given place, and what restores it fastest? Orbits are circular with the slow rotation of the orbit plane caused by Earth's bulge (J2), over a rotating Earth. A pass counts when the target lies within reach of the ground track (350 km either side by default). Output is passes, longest gap and mean gap over 14 days.

Example: six imaging satellites in two planes plus one in-orbit spare, target Klaipėda, satellite A2 lost.

| Case | Passes | Longest gap | Mean gap |
|---|---|---|---|
| Full fleet | 82 | 9.5 h | 4.0 h |
| After the loss | 67 | 13.6 h | 4.9 h |
| Loss + survivors re-phased | 68 | 13.6 h | 4.9 h |
| Loss + Sentinel-1 bridge | 78 | 10.3 h | 4.3 h |
| Re-phased + Sentinel-1 bridge | 79 | 10.3 h | 4.2 h |
| Spare moved into the empty slot | 82 | 9.5 h | 4.0 h |

- **Re-phasing the survivors barely helps** here (68 passes against 67, same longest gap). The two things that work are the Sentinel-1 bridge, available at once, and the spare.
- **Moving the spare:** change the orbit size by Δa, drift at 3π × Δa per orbit, then undo the change. In the example it reaches the slot in 2.5 days for 21.9 m/s. Shifting a survivor by 30° takes 1.3 days for the same fuel.
- **The plan is hashed** into the evidence record, so it is on file when the alert is raised, not written after the loss.

## 7. EU space data

| Asset | Role | State |
|---|---|---|
| Copernicus precise orbits | Measures how wrong public tracking is; sets the 1 km floor | Used, real data |
| Copernicus Sentinel-1 | Bridges coverage after a loss | Modelled from nominal orbits (two satellites, 693 km, 98.18°, 250 km swath) |
| Copernicus satellites | Assets the screen protects (Sentinel-2A flag) | Real result |
| EU SST | Intended tracking feed | Not connected; demo uses the US catalogue |
| Galileo | Authenticated time for the record; operators' own receiver orbits | Not connected |

## 8. What is built and what is not

| Part | Works today | Not done yet |
|---|---|---|
| Warn | Engine, replay on real data, catalogue screen, 22 passing tests, results in the app | Scheduled runs; EU SST feed |
| Harden | Playbook and hash-chained record in the app and CLI | Enforcement inside real mission-control software (Yamcs or OpenC3 COSMOS with its simulator): rejected upload, two-key approval, RFC 3161 timestamp |
| Recover | Coverage model, re-phasing and spare maths, plan hashing | Real ICEYE fleet orbits for October 2026; real Sentinel-1 acquisition and publication times from Copernicus Data Space; numerically propagated burn for the spare |

The right-hand column is the test plan Gajus set out. None of it has been run yet, so do not present those items as results until it has.

## 9. Code map

| Path | Contents |
|---|---|
| `engine/orbit.js` | Constants, drift per orbit, plane angle, cross-track distance, J2 plane rotation, phasing |
| `engine/tle.js` | Element-set parsing, relative geometry, observation series, coplanar screen |
| `engine/ladder.js` | The alert ladder and its thresholds |
| `engine/playbook.js`, `engine/evidence.js` | Actions per level; SHA-256, canonical JSON, append and verify |
| `engine/recover.js` | Passes, gap statistics, re-phasing, recovery plan, example fleet, Sentinel-1 stand-in |
| `tools/export_real.js`, `data/` | Turns raw element sets into the derived series the app embeds |
| `cli.js` | `replay`, `screen`, `recover`, `fetch`, `sentinel`, `verify`, `playbook` |
| `dist/orbitwitness-offline.html` | The whole app in one file: Tonight, Warn, Harden, Recover, Prove, Evidence, Limits |

```
node test/run.js
node cli.js replay --chaser <cosmos2612.tle> --target <iceye-x36.tle>
node cli.js recover
node cli.js playbook
```

**Data rule.** Raw Space-Track element sets may not be redistributed. They stay on the machine that holds the account. Only derived numbers go into the app, the repository or the slides.

## 10. Limits, and questions to expect

- **It cannot read intent.** The Sentinel-2A companion meets the same condition as Cosmos 2612 and is probably harmless. We say "flagged", never "hostile".
- **An inspection still gets its close look.** We make the approach loud and recorded, not impossible.
- **Small sample.** Four approaches, and one of them gave only 7 hours. Low orbit only.
- **US data in the demo.** We have no EU SST access; ask the mentors whether a sample is possible.
- **Prior art.** LeoLabs, Stargaze and GMV sell approach detection. PairWatch (CIKM 2026) classifies 14-day windows with a neural model, on 11 real windows, and reports no lead time. Our claim is narrower: measured warning time, the measured failure of collision screening, and warning, response and recovery joined in one service.
- **Not independently checked.** The identity of the Sentinel-2A companion is inferred from launch date and orbit. Dates of other parties' public warnings come from press reports.
