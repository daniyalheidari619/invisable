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

## Galileo OSNMA (optional)

Checks that a recording's Galileo navigation messages carry valid OSNMA signatures, using the open-source
[OSNMAlib](https://github.com/Algafix/OSNMA) (EUPL-1.2), which includes the official public keys from the European GNSS Service Centre.

```bash
git clone https://github.com/Algafix/OSNMA tools/osnmalib
python3 -m venv tools/.venv
tools/.venv/bin/pip install -r tools/osnmalib/requirements.txt
```

Needs an Android phone that provides Galileo navigation messages (`Nav` lines in GnssLogger; enable them in GnssLogger's settings) and a recording of at least 5–10 minutes under open sky.

## Status

- [x] Project setup, 3D map of Kaunas (CesiumJS)
- [x] Trust Engine: jamming and spoofing checks, 2+ checks rule, simulator, tests
- [x] Report server: anonymous reports combined into ≈1 km areas, live stream
- [x] Live trust map with alerts, simulated attacks clearly labelled
- [x] Phone page: live verdict from location + motion sensors (tin test, mock-location test)
- [x] Check a GnssLogger recording second by second (timeline)
- [x] Threat intelligence: campaigns (same fake position) exported as STIX 2.1
- [x] Proof of Location: Ed25519-signed trip certificates + verify page
- [x] Signed phone reports: device id from its key, fresh and not replayed; unsigned reports only in the simulation layer
- [x] Real and simulated data on separate map layers (real by default); recordings drawn as a route coloured by verdict
- [ ] Galileo OSNMA check (code ready, needs OSNMAlib installed)
- [x] Finding the source: Bayesian estimate of the jammer's location from which areas are affected, with a 68 % circle
- [x] Anti-fake-phone limits: new devices per network per hour, one report per second, max devices per network per area
- [x] Theft alarm: jammed while the vehicle is moving (`phone.html?vehicle`)
- [x] Traffic light (green / amber / red, red = a human decides) with advice, on the phone and in recording analysis
- [x] Time spoofing check: satellite time vs network time
- [x] Band check: L1/E1 jammed while L5/E5 is clean → amber, "switch to L5/E5"
- [x] Bridge: estimated position from the last trusted fix, with a growing error radius
- [x] Works offline: phone keeps signed reports and sends them when the network returns (server accepts up to 30 min late)
- [x] Real-data test on aircraft (OpenSky ADS-B): impossible speed, GNSS vs barometric altitude, frozen position; one source estimate per interference zone (several jammers)
- [x] Live aircraft from the OpenSky API (every 5 min; run the server on a laptop, OpenSky blocks most cloud servers)
- [x] Camera assist on the phone: on-device object detection (TensorFlow.js), only equipment names are sent, people are blacked out
- [x] Hosted as one Node service (`npm run build && npm start`)
- [x] Imagery detections layer: open a GeoJSON export (e.g. FlyPix AI) and see what is on the ground near an alarm; "vehicle went dark" alarms with cargo (e.g. hazardous waste)
- [x] LitPOS reference stations: open station RINEX files (2.11 / 3.x) in the dashboard; L1 strength drop = interference period; station shown on the map
- [x] "Regional or this vehicle?": every vehicle alarm says whether nearby devices and stations were also affected, and the certificate carries it
- [x] Copernicus land cover (ESA WorldCover 2021, CC BY 4.0, `tools/builtup.py` → `server/builtup.json`): one phone losing its fix in a dense built-up area is amber until a second device agrees
- [x] Offline demo: `npm run demo` (build + server on one port); with no internet the map falls back to Cesium's bundled imagery
- [x] `npm run check -- <GnssLogger file>`: verdict summary, signals, AGC, Galileo nav messages, OSNMA if installed

## Rules we follow

- No keys in git: tokens live in `.env`.
- We never transmit on GNSS frequencies; attacks are simulated or come from public recordings.
- Equipment and places only: no faces or number plates in any data.

## Real aircraft data (optional)

Put an OpenSky state-vector CSV (columns `snapshot_time, icao24, callsign, time_position, last_contact, lat, lon, velocity_ms, geo_minus_baro_m, on_ground`) in `data/raw/` (not committed), or point `OPENSKY_CSV` at it, then press **Show real aircraft** on the map. Data: The OpenSky Network, https://opensky-network.org (non-commercial research use).
