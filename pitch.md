# inVisable — 90-second pitch (timed to the guided demo)

CASSINI Hackathon #12 · Challenge: *Jammed, Spoofed, Cut Off — Still Connected* (RRT, Kaunas).
Run the dashboard, press **▶ Guided demo**, and speak to each step. Times are cumulative.

---

**0:00 — Hook (before clicking)**
> "GPS can lie. Across the Baltic, receivers are being jammed and spoofed every week — a truck, a drone, or a responder can be told it's somewhere it isn't, and never know. inVisable is the second opinion: within seconds it says whether the whole region is under attack or just you — and signs the proof."

**0:12 — Step 1/5 · Real sky (green)**
> "This is live. Real aircraft and phones, every position trusted — green means navigate as normal. We run Galileo, including OSNMA authentication, EGNOS and Copernicus, on the device itself."

**0:24 — Step 2/5 · Hidden jammer**
> "A jammer switches on. We don't just flag it — we locate the region it's coming from, from how the fix degrades across many receivers. One honest error bar: amber means degraded but usable — switch to the clean L5/E5 band, sharpened by Galileo HAS and LitPOS."

**0:40 — Step 3/5 · Spoofing campaign**
> "Now a spoofing campaign — many phones shoved to one fake point at sea. Two independent signs before we ever say 'spoofed', so we don't cry wolf. Red means stop, or hand the decision to a human."

**0:54 — Step 4/5 · Signed evidence**
> "Detection isn't enough — a regulator needs proof. We sign every trip and every campaign: an Ed25519 trip certificate and a STIX 2.1 threat-intelligence bundle the RRT and national CERT can act on. Tamper one byte and it fails verification."

**1:06 — Step 5/5 · Optical backbone (opens, RF jammed)**
> "But the attacker owns the radio spectrum. So we deliver the proof over light. These are laser links — ground to satellite, satellite to satellite, back down to the regulator. Watch: we jam the radio, the cyan packets die — the magenta laser beams carry every signed verdict through. Cloud the ground station and they buffer and re-send. And it's no new hardware: the LitPOS stations are already linked by fibre, and Europe's EDRS already relays Copernicus by laser. Lithuania's own AstroLight builds these terminals."

**1:24 — Close**
> "inVisable: a position and time you can prove, even while the sky is lying. Metres, not kilometres. Microseconds, not minutes. Built this weekend, on real Lithuanian conditions."

---

## Judging hooks (say the words the sheet uses)
- **Relevance (1/3):** Galileo OSNMA + HAS, EGNOS, Copernicus, LitPOS RINEX — all named and on screen.
- **Innovation + business (1/3):** buyers = hauliers via Teltonika, regulator RRT, CERTs for threat intel; "existing state infrastructure, new mission, no new stations."
- **Team (1/3):** real data (aircraft, LitPOS RINEX), 37 passing tests, signed evidence, honest labelling of what's simulated.

## Honesty line (keep it in)
> "Phone crowd is simulated; aircraft data is real. The optical delivery is a working model, not flight hardware — but every piece it uses already flies today."
