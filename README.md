# inVisable

**inVisable turns everyday phones into a live network that detects GPS jamming and spoofing, warns the vehicles and drones affected, and helps authorities find the attacker.**

CASSINI Hackathon, Kaunas, 27–29 November 2026 · Challenge 1: cybersecurity for space-based strategic enablers.

## Run it

```bash
npm install
cp .env.example .env   # add your Cesium ion token
npm run dev            # open the printed localhost link
```

## Status

- [x] Project setup, 3D map of Kaunas (CesiumJS)
- [ ] Phone checks and Trust Engine
- [ ] Live trust map
- [ ] Alerts and evidence

## Rules we follow

- No keys in git: tokens live in `.env`.
- We never transmit on GNSS frequencies; attacks are simulated or come from public recordings.
- Equipment and places only: no faces or number plates in any data.
