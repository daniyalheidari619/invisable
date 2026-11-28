# inVisable: 3-minute pitch (timed to the ▶ Demo, 6 steps)

CASSINI Hackathon #12, Kaunas · Challenge 1 · RRT local challenge "Jammed, Spoofed, Cut Off: Still Connected".
Run `npm run demo` on the laptop, press **▶ Demo**, and speak to each step.

**0:00 Hook (before clicking) · one still image: a Santa at the wheel of a van, a small jammer on the dashboard**
> "It's December. A man in a red suit loads a van that isn't his and drives off. The van's tracker goes dark. The owner calls the police and hears: 'Probably jamming from across the border. Happens every week here.' Was it? Or was it the fifty-euro jammer in the glovebox? Today nobody can tell. We can."

Deliver it deadpan, 15 seconds, then straight to the map. Sober fallback if a mentor looks puzzled in rehearsal:
> "In Lithuania, 'the GPS was jammed' is said almost every day. So when a truck's position goes dark, nobody can tell jamming from across the border from a 50-euro jammer in the cab. inVisable gives one of three answers, region, this vehicle, or not enough witnesses, and signs it."

**0:20 Step 1 · Real attack, 10 Nov 2026**
> "This is real data. On 10 November, 13 of 151 aircraft over the region reported GPS altitudes kilometres off or impossible speeds. Another 25 stopped updating their position, which can also be a gap in receiver coverage, so we count those separately. Aircraft see interference from far away; a truck on the ground mostly does not, which is why the ground needs its own sensors."

**0:45 Step 2 · Hidden jammer on the ground (simulated)**
> "Aircraft only see interference from high up. On the ground, phones and trackers do. Here a hidden jammer switches on in Kaunas; the network narrows it to a few hundred metres."

**1:10 Step 3 · Galileo (simulated recording)**
> "Inside one phone: a cheap spoofer fakes GPS, but Galileo stays consistent. We turn amber and say 'use Galileo only'. The L5/E5 band is an extra independent check, and Copernicus land cover lowers false alarms in built-up areas: one phone losing signal between buildings stays amber until a second device agrees."

**1:35 Step 4 · A vehicle goes dark (simulated)**
> "Now one tracked vehicle goes dark while moving. In step 1 the aircraft showed a whole region affected. Here four vehicles nearby still report normally, so the verdict is 'this vehicle only': a jammer on board or a tracker tampered with. Silence from one vehicle is itself the evidence."

**2:00 Step 5 · Proof**
> "Detection is not enough. Every trip gets a signed certificate that says when tracking broke and why. Change one character and verification fails. Campaigns go to the national CERT as STIX threat intelligence."

**2:20 Step 6 · When the network is jammed too (Kinéis kit on the table)**
> "Cargo thieves often jam the mobile network together with GPS. The common jammers do not cover the band this satellite kit uses, so a short alert still gets out, in minutes, not seconds. It carries the verdict and a short check code; the full signed record follows when the network is back. We transmitted from this kit this weekend."

**2:40 Close**
> "Buyers: hauliers through tracker makers like Teltonika, and the regulator as a public service. Built this weekend, tested on a real Lithuanian attack day. So: was it Kaliningrad, or was it Santa?"

## Words the judging sheet uses
- **Relevance:** Galileo (second constellation, OSNMA where the phone supports it), EGNOS, Copernicus land cover and Sentinel-2, LitPOS.
- **Innovation and business:** per-vehicle attribution from crowd + reference stations; existing state infrastructure, no new stations.
- **Team:** real aircraft data, 56 passing tests, signed evidence, honest labels.

## Honesty lines (keep them in)
- "The phone crowd is simulated; the aircraft data is real."
- "Galileo authentication is built; we say 'where the phone supports it' until it has run on our own recording."
- "Laser links are for fixed stations and satellites, not trucks; that part is a concept model."
- "On a phone we cannot tell a jammer from foil or a garage: the record says 'jamming or blocked sky'."
- "The Kinéis alert was transmitted; reception is being confirmed with Kinéis."
- Do not promise "metres after 10 minutes", "microseconds" or "court-proof": our own research says phones cannot meet them.
