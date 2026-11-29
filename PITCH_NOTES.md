# Pitch deck notes

For the team, Saturday night. How to present inVisable after our own research review (dossiers V2 to V9) and the security patch. Everything here is checked against the code on `main` unless marked otherwise.

## The one sentence

When a vehicle's position goes dark or jumps, inVisable says whether it was the region, this vehicle, or not enough witnesses to tell, and seals the answer in a record anyone can check.

That three-way verdict for road freight, delivered as a sealed record, is the part that is ours.

Since Sunday morning (Vlada's fix) there is a fourth answer: "a jammer near this vehicle, not regional". It covers a cab jammer at a truck stop that also silences the neighbours' phones; before, that case came out as "regional". In the pitch you can still say "region or vehicle"; use the fourth answer if a judge asks about truck stops. Details: `invisable/docs/attribution-fix.md`. Detection and crowd reporting are not new, so we do not claim them.

## The opener (optional, test it on a mentor first)

One still image: a Santa at the wheel of a van, a small jammer on the dashboard. Then, deadpan, 15 seconds:

> "It's December. A man in a red suit loads a van that isn't his and drives off. The van's tracker goes dark. The owner calls the police and hears: 'Probably jamming from across the border. Happens every week here.' Was it? Or was it the fifty-euro jammer in the glovebox? Today nobody can tell. We can."

Closing line: "So: was it Kaliningrad, or was it Santa?"

Rules for it:
- 15 seconds, no video. A clip costs time and can fail to play.
- A van of stolen goods, not a bank. Our buyer is freight.
- A drawn or generated picture of a generic Santa. No real crime photos, no weapons, no film stills.
- If a mentor looks puzzled in rehearsal, use the sober opener in `invisable/pitch.md`.

## Suggested slides (3 minutes)

| # | Slide | Say | Show |
|---|---|---|---|
| 1 | Problem | "The GPS was jammed" has become an excuse nobody can check. | One line, one photo |
| 2 | What the sky sees | On 10 Nov, 13 of 151 aircraft reported altitudes kilometres off or impossible speeds. Aircraft see emitters up to about 450 km away. | Live demo step 1 (real data) |
| 3 | What the ground sees | A truck is shielded beyond about 30 km. Away from the border and coast, a truck that loses GPS is almost certainly carrying its own jammer. | Map with the border belt |
| 4 | The verdict | Region, this vehicle, or not enough witnesses. Never blames a vehicle without three witnesses. | Demo step 4 |
| 5 | A real phone | We wrapped a phone in foil. It turned red, and the signed record shows the outage 20:55 to 20:59. | Dani's two screenshots |
| 6 | The record | Signed, numbered, chained on the server. Change one character and it fails. | Verify page |
| 7 | When mobile is jammed too | A short alert still leaves by satellite. We transmitted one from the Kinéis kit. | The kit on the table |
| 8 | What we do not claim | See the list below. | Five lines |
| 9 | Who pays, and next step | Tracker makers and cargo insurers. Next: a pilot with trackers. | Mentor quote if we have one |

Orbit module: 20 seconds at most, as "the same evidence engine also watches satellites". Open the orbit page, show the live distance, move on.

## What we do not claim (put this on a slide)

1. On a phone we cannot tell a jammer from foil or a garage. The record says "jamming or blocked sky".
2. Without three witnesses nearby the answer is "not enough witnesses".
3. A cab jammer hidden under regional jamming cannot be separated.
4. Phones are a demo. Trackers are the sensor.
5. Satellite alerts take minutes and carry a short message, not the full record.

Naming limits first is a strength. Judges break overclaims; they rarely punish a stated limit.

## Say this, not that

| Do not say | Say | Why |
|---|---|---|
| "We detect jamming" as the novelty | "Trackers already detect. We answer whose fault it was and seal it." | A €31 Teltonika tracker already separates a cab jammer from a car park (their own documentation). |
| "38 of 151 aircraft" | "At least 10 of 151 reported impossible data; about 25 more went silent" | 25 are frozen positions, which can be a receiver coverage gap. |
| "Aircraft confirm the ground is jammed" | "Aircraft show what the sky sees" | Our V3 dossier: aircraft and ground are decoupled between about 30 and 455 km. |
| "EGNOS check" | Nothing, or "recorded, not used for the verdict" | At 55°N a tree line blocks EGNOS. It is not in our verdict code. |
| "Switches to Galileo" | "Advises using Galileo when GPS and Galileo disagree" | Nothing switches. Cheap jammers hit Galileo E1 too: same frequency as GPS L1. |
| "Galileo authentication proves the position" | "Galileo comparison today; authentication where hardware supports it, such as the smart tachograph" | OSNMA takes 44 to 119 s, is not on these trackers, and does not stop replayed signals. |
| "Finds the jammer" | "Gives a rough area" | Our own maths: 0.5 to 5 km at best, 15 to 50 km across a border. |
| "Laser link from the truck" | "Laser and fibre between fixed stations and satellites" | Fog, vibration and cost rule out trucks (V6). |
| "Copernicus tells buildings from jammers" | "Copernicus land cover lowers false alarms in built-up areas" | We use a land-cover prior, not a sky mask. |
| "Trained on DestinE GeoAI" | "On-device object detection with an open model" | The pre-hackathon model is not in the product. |
| "RRT challenge" | "RRT experts mentored us" | The Kaunas page lists RRT experts, not an RRT challenge. |
| "€2 to €4 per vehicle per month" | "A small add-on through the tracker maker, or a fee per verified claim paid by the insurer" | Basic tracking costs €14 to €24 a year. Our add-on cannot cost more than the product. |
| "Kinéis alert received" | "Transmitted; reception is being confirmed with Kinéis" | Nothing has appeared on the platform yet. |

## If a judge asks

| Question | Answer |
|---|---|
| Is this not already patented? | Crowd reporting from vehicles is: GM holds a US patent (US 12,145,625). Its claims cover reporting and a threshold. Ours is the three-way verdict and the sealed record. Before selling, a patent attorney checks freedom to operate. |
| GMV has an EU contract for this. | For a continental monitor. We do the per-vehicle verdict and record for freight. Complementary. |
| ESA studied signed location for insurance. | Yes, AuthSurance, a feasibility study. It shows the need is recognised. |
| A truck in Kaunas is 241 km from the emitter. Is there a problem? | For regional jamming on the ground, only near the border and coast. Everywhere else the question is the vehicle itself, which is our main verdict. |
| At 3 AM there are no witnesses. | Then we say so. "Not enough witnesses" is an answer, and it is the honest one. |
| Can someone fake a crowd of phones? | Reports are signed per device, limited per network, and an area needs two networks to go red. Not solved for good; trackers with secure hardware are the real answer. |
| Can a driver delete the bad minutes? | No. Reports are numbered and the server record is chained, so a gap shows. |
| Can a rooted phone lie? | Yes. Software alone cannot stop that. One more reason for trackers. |
| GDPR? | We store areas of about 1 km, shortened device IDs and no routes. The employer still has to inform drivers and do an impact assessment; that duty is theirs and we know it. |
| What exactly did you build this weekend? | The repository history shows it: first code commit Friday 27 Nov at 18:27 Kaunas time. 56 tests pass. |
| Did you use AI? | Yes, as a development tool. The rules allow any tools. |

## Good news from our own research (use it)

- The common €50 and €150 to €200 theft jammers do not cover the 400 MHz band the Kinéis kit uses (V6). This is the reason the kit belongs in the pitch.
- Kinéis can locate a transmitter without GPS, to roughly 1 to 5 km for a moving truck. One line as a next step: a position that jamming cannot touch.
- The orbit timeline in V7 matches our numbers: closest approach under 0.79 km on 18 Oct, about 174 to 180 m/s of manoeuvres. The withdrawn "26 m" press figure is a good example of why a record of what was known when matters.
- Margins: the average major cargo theft loss is around €112,000 (our insurance PDF). That supports charging the insurer per claim.

## Demo order and fallbacks

1. Live site, press Demo, six steps. Step 6 is now the Kinéis story.
2. Real phone with foil: allow 30 seconds wrapped. Amber after about 3 s, red after about 7 s. The striped area appears on the map when the phone reconnects.
3. If the foil misbehaves: open `/phone.html?demo` and press "Simulate signal loss". The screen and the record say SIMULATED.
4. Backup video of the demo, recorded Sunday morning.

On the live map a single real phone now shows amber at most: after the security patch an area needs two devices on two networks to go red. That is correct behaviour; say it if asked.

## From the review sheet (Sunday, 13:45)

Code items 1 and 3 are merged. No other code changes before submission: they would change the demo numbers an hour before the deadline. The rest is wording.

- **Aircraft number: say "at least 10 of 151".** Counted strictly (altitude more than 1.5 km off, or impossible speed) it is 10 or 11; with our looser 500 m altitude rule it is 13. "At least 10 reported impossible data, speeds up to 1,670 m/s; about 25 more went silent" is true under every count. The demo screen shows more flagged because it also counts the silent ones.
- **Four answers on the solution slide:** region, a jammer nearby, this vehicle, not enough witnesses.
- **Competitors row:** "Teltonika detects jamming, tachographs log anomalies. Nobody says whether it was Kaliningrad, a jammer in the car park, or this truck."
- **Another Challenge 1 team, GNSS Integrity Watch,** does detection with reference stations. Our difference: a verdict for one specific vehicle, plus signed proof.
- **Limits to say out loud:** a cheap jammer hits GPS and Galileo together (same frequency), so against it the band comparison works, not GPS against Galileo. Near Kaliningrad, GPS has been seen spoofed while Galileo is jammed; our check does not yet treat "Galileo lost, GPS normal" as a spoofing sign. The driver's own phone on another network still counts as a witness.
- **Business:** do not promise to solve all cargo theft; say "jammer-assisted theft and false alarms from Baltic interference". "Insurers pay" is a hypothesis to validate. A stronger first buyer: security monitoring centres, which must raise an alarm when GPS is lost for more than 7 minutes (TAPA TSR 2026) and need to know "area interference, wait" or "this vehicle, escalate".
- **Labels:** "169 pilot reports, Jan 2026 (Oro Navigacija via RRT)"; Copernicus "a dense built-up area", not "a tall building"; remove the laser-links row.

After the event: altitude threshold to about 1,500 m, silent aircraft shown amber and left out of the source estimate, companion devices excluded as witnesses, exact clock parsing.

## Right before submission

- On the pitch laptop: `git pull`, then `npm run demo` in `invisable/`. "Live aircraft" only works there; on the hosted site OpenSky blocks it. "Recorded aircraft (10 Nov)" works everywhere.

## Still open

- Kinéis: reception not confirmed. The representative is checking device 213124.
- Mentor quotes from RRT and Teltonika: add names and exact words to slide 9.
- One sourced number for interference cases in Lithuania, from RRT.
- Confirm the official start time on Friday was before 18:27.

## Not checked

- The market figures in the earlier chat were estimates, not sources. Use only numbers from our PDFs or from mentors.
- V9 (advanced methods) was skimmed only. Use it for one roadmap sentence: "We know the stronger methods; this weekend we built the simple, honest version."
