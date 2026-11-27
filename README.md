# inVisable

**inVisable turns everyday phones into a live network that detects GPS jamming and spoofing, warns the vehicles and drones affected, and helps authorities find the attacker.**

CASSINI Hackathon, Kaunas, 27–29 November 2026 · Challenge 1: cybersecurity for space-based strategic enablers.

## Run it

```bash
npm install
cp .env.example .env   # add your Cesium ion token
npm run server         # report server on :8787
npm run dev            # dashboard: open the printed localhost link
npm test               # engine and server tests
```

**Phones:** run `HTTPS=1 npm run dev`, then open `https://<laptop-ip>:5173/phone.html` on a phone on the same Wi-Fi (accept the certificate warning). Browsers only allow location and motion sensors over HTTPS.

## Status

- [x] Project setup, 3D map of Kaunas (CesiumJS)
- [x] Trust Engine: jamming and spoofing checks, 2+ checks rule, simulator, tests
- [x] Report server: anonymous reports combined into ≈1 km areas, live stream
- [x] Live trust map with alerts, simulated attacks clearly labelled
- [x] Phone page: live verdict from location + motion sensors (tin test, mock-location test)
- [x] Check a GnssLogger recording second by second (timeline)
- [x] Threat intelligence: campaigns (same fake position) exported as STIX 2.1
- [x] Proof of Location: Ed25519-signed trip certificates + verify page
- [x] Theft alarm: jammed while the vehicle is moving (`phone.html?vehicle`)

## Rules we follow

- No keys in git: tokens live in `.env`.
- We never transmit on GNSS frequencies; attacks are simulated or come from public recordings.
- Equipment and places only: no faces or number plates in any data.
