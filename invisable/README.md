# inVisable

**When a vehicle's position goes dark or jumps, inVisable says within seconds whether it was regional interference or that vehicle alone, and gives proof backed by Galileo.** Phones and fleet trackers form the sensor network; reference stations and aircraft data cross-check it.

CASSINI Hackathon, Kaunas, 27–29 November 2026 · Challenge 1: cybersecurity for space-based strategic enablers.

**Live demo:** https://web-production-f3bdbf24.up.railway.app · press **▶ Demo** for a 5-step tour.

## What it does

| | |
|---|---|
| **Detect** | Per-second checks on a phone: signal collapse, Doppler vs distance, clock jump, time offset, GPS vs Galileo, L1 vs L5/E5, EGNOS. Two independent signs are needed before it says "spoofed". |
| **Decide** | Green / amber / red with advice ("use Galileo only", "switch to L5"); amber and red carry an automatic diagnosis (cause and what the device does about it). An estimated position with a growing error bridges outages. |
| **Attribute** | "Regional, a jammer next to the vehicle, or this vehicle?" from other devices nearby and LitPOS reference stations. A Bayesian estimate of where the source is. |
| **Prove** | Signed trip certificates anyone can verify; campaigns exported as STIX 2.1 for CERTs. |

**EU space data used:** Galileo (second constellation, OSNMA authentication where the phone supports it), EGNOS (extra signal evidence), Copernicus (Sentinel-2 base map; ESA WorldCover land cover to avoid false alarms in dense built-up areas), DestinE GeoAI (object detection on aerial imagery).

**Real vs simulated:** the aircraft layer uses real OpenSky data (10 Nov 2026). The phone crowd, attacks and trip certificate in the demo are simulated and labelled SIMULATED. OSNMA has not yet been run on our own phones.

## Run it

```bash
npm install
cp .env.example .env   # add your Cesium ion token
npm run server         # report server on :8787
npm run dev            # dashboard: open the printed localhost link
npm test               # engine and server tests
npm run demo           # build + one server on :8787 (works with no internet)
npm run check -- <GnssLogger file>   # verdict summary for a recording
```

**Deploy:** any Node host; `npm run build` then `npm start`. Set `VITE_CESIUM_ION_TOKEN` at build time and `CERT_KEY_FILE` to a path on a persistent disk so certificates stay valid across restarts.

**Phones:** run `HTTPS=1 npm run dev`, then open `https://<laptop-ip>:5173/phone.html` on a phone on the same Wi-Fi (accept the certificate warning). Browsers only allow location and motion sensors over HTTPS.

## Checking a certificate yourself

A certificate is a JSON file signed with the server's Ed25519 key. The signature proves it was issued by inVisable and has not been changed since. It does not by itself prove the sensor readings were genuine: the signed `basis` field says the verdicts are device-reported, not independently re-measured.

Each certificate names its key in `keyId`: the first 16 hex characters of the SHA-256 of the public key. To get the key and its ID from the live server:

```bash
curl -s https://web-production-f3bdbf24.up.railway.app/api/public-key > inVisable-key.pem
sha256sum < inVisable-key.pem | cut -c1-16      # must equal the certificate's keyId
```

Public-key fingerprint (keyId) of the live server: _to be filled in once `CERT_KEY_FILE` is set on Railway, so the key stays the same across restarts_.

Offline check with Node only, no inVisable code (`node verify-offline.mjs certificate.json inVisable-key.pem`):

```js
import { readFileSync } from 'node:fs'; import { verify, createPublicKey } from 'node:crypto'
const canonical = v => Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}` : JSON.stringify(v)
const { signature, ...body } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const ok = /^[A-Za-z0-9+/]{86}==$/.test(signature) && verify(null, Buffer.from(canonical(body)), createPublicKey(readFileSync(process.argv[3])), Buffer.from(signature, 'base64'))
console.log(ok ? 'VALID' : 'NOT VALID')
```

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
- [x] Traffic light (green / amber / red, with an automatic diagnosis for amber and red), on the phone and in recording analysis
- [x] Time spoofing check: satellite time vs network time
- [x] Band check: L1/E1 jammed while L5/E5 is clean → amber, "switch to L5/E5"
- [x] Bridge: estimated position from the last trusted fix, with a growing error radius
- [x] Works offline: phone keeps signed reports and sends them when the network returns (server accepts up to 30 min late)
- [x] Real-data test on aircraft (OpenSky ADS-B): impossible speed, GNSS vs barometric altitude, frozen position; one source estimate per interference zone (several jammers)
- [x] Live aircraft from the OpenSky API (every 5 min; run the server on a laptop, OpenSky blocks most cloud servers)
- [x] Camera assist on the phone: on-device object detection (TensorFlow.js), only equipment names are sent, people are blacked out
- [x] Hosted as one Node service (`npm run build && npm start`)
- [x] Imagery detections layer: open a GeoJSON export (e.g. FlyPix AI) and see what is on the ground near an alarm; "vehicle went dark" alarms
- [x] LitPOS reference stations: open station RINEX files (2.11 / 3.x) in the dashboard; L1 strength drop = interference period; station shown on the map
- [x] "Regional or this vehicle?": every vehicle alarm says whether nearby devices and stations were also affected, and the certificate carries it. Three answers: regional, a jammer near the vehicle, or this vehicle only ([docs/attribution-fix.md](docs/attribution-fix.md))
- [x] Copernicus land cover (ESA WorldCover 2021, CC BY 4.0, `tools/builtup.py` → `server/builtup.json`): one phone losing its fix in a dense built-up area is amber until a second device agrees
- [x] Offline demo: `npm run demo` (build + server on one port); with no internet the map falls back to Cesium's bundled imagery
- [x] `npm run check -- <GnssLogger file>`: verdict summary, signals, AGC, Galileo nav messages, OSNMA if installed
- [x] Guided demo (▶ Demo), panel tabs, one alert card per incident, clean simulation per demo run
- [x] Phone test support: screen stays on, satellite-loss detection when the phone falls back to network position, and a "Recent phone events" log built from saved reports
- [x] Signing key kept on disk (`CERT_KEY_FILE`) so certificates survive restarts

## Rules we follow

- No keys in git: tokens live in `.env`.
- We never transmit on GNSS frequencies; attacks are simulated or come from public recordings.
- Equipment and places only: no faces or number plates in any data.

## Real aircraft data (optional)

Put an OpenSky state-vector CSV (columns `snapshot_time, icao24, callsign, time_position, last_contact, lat, lon, velocity_ms, geo_minus_baro_m, on_ground`) in `data/raw/` (not committed), or point `OPENSKY_CSV` at it, then press **Show real aircraft** on the map. Data: The OpenSky Network, https://opensky-network.org (non-commercial research use).
