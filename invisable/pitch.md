# inVisable: 3-minute pitch (timed to the ▶ Demo, 6 steps)

CASSINI Hackathon #12, Kaunas · Challenge 1 · RRT local challenge "Jammed, Spoofed, Cut Off: Still Connected".
Run `npm run demo` on the laptop, press **▶ Demo**, and speak to each step.

**0:00 Hook (before clicking)**
> "In Lithuania, 'the GPS was jammed' is true almost every day. So when a truck's position goes dark or jumps, nobody can tell Kaliningrad from a 50-euro jammer in the cab. inVisable tells you within seconds which one it was, and signs the proof."

**0:20 Step 1 · Real attack, 10 Nov 2026**
> "This is real data. On 10 November, 13 of 151 aircraft over the region reported GPS altitudes kilometres off or impossible speeds. Another 25 stopped updating their position, which can also be a gap in receiver coverage, so we count those separately. Aircraft see interference from far away; a truck on the ground mostly does not, which is why the ground needs its own sensors."

**0:45 Step 2 · Hidden jammer on the ground (simulated)**
> "Aircraft only see interference from high up. On the ground, phones and trackers do. Here a hidden jammer switches on in Kaunas; the network narrows it to a few hundred metres."

**1:10 Step 3 · Galileo (simulated recording)**
> "Inside one phone: a cheap spoofer fakes GPS, but Galileo stays consistent. We turn amber and say 'use Galileo only'. The L5/E5 band is an extra independent check, and Copernicus land cover keeps a single phone between tall buildings from raising a false alarm."

**1:35 Step 4 · A vehicle goes dark (simulated)**
> "Now one tracked vehicle goes dark while moving. In step 1 the aircraft showed a whole region affected. Here four vehicles nearby still report normally, so the verdict is 'this vehicle only': a jammer on board or a tracker tampered with. Silence from one vehicle is itself the evidence."

**2:00 Step 5 · Proof**
> "Detection is not enough. Every trip gets a signed certificate that says when tracking broke and why. Change one character and verification fails. Campaigns go to the national CERT as STIX threat intelligence."

**2:20 Step 6 · Optical backbone (concept model)**
> "And if the attacker also jams the radio we report over? The proof can travel over light: fibre already links the LitPOS stations, and Europe's EDRS already relays Copernicus by laser. In this model we jam the radio and the laser path still delivers every signed verdict."

**2:40 Close**
> "Buyers: hauliers through tracker makers like Teltonika, and the regulator as a public service. Built this weekend, tested on a real Lithuanian attack day. inVisable: was it Kaliningrad, or was it you?"

## Words the judging sheet uses
- **Relevance:** Galileo (second constellation, OSNMA where the phone supports it), EGNOS, Copernicus land cover and Sentinel-2, LitPOS.
- **Innovation and business:** per-vehicle attribution from crowd + reference stations; existing state infrastructure, no new stations.
- **Team:** real aircraft data, 45 passing tests, signed evidence, honest labels.

## Honesty lines (keep them in)
- "The phone crowd is simulated; the aircraft data is real."
- "Galileo authentication is built; we say 'where the phone supports it' until it has run on our own recording."
- "The optical delivery is a concept model, not flight hardware."
- Do not promise "metres after 10 minutes", "microseconds" or "court-proof": our own research says phones cannot meet them.
