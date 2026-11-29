# Handover

For whoever picks this up next. State as of Sunday 29 Nov 2026, commit `a329596` plus this file.

## What is here

| Folder | What it is |
|---|---|
| `invisable/` | The lead project: jamming and spoofing detection, verdict, signed record. Web dashboard plus a small Node server. |
| `orbitwitness/` | Second module: satellite approach warning. One page, built into `invisable/public/orbit.html`. |
| `sectests/` | Attack tests against the server. |
| `security-fixes/` | Notes on the security patch. |
| `PITCH_NOTES.md`, `invisable/pitch.md` | How to present it, what not to claim, judge questions. |
| `ROADMAP.md` | What comes next. |

## Run it

```bash
cd invisable
npm install
npm test        # 56 tests
npm run demo    # builds, then serves on http://localhost:8787 unless PORT is set
```

Copy `invisable/.env.example` to `.env` and add a Cesium ion token for the 3D map. Never commit `.env`.

Pages: `/` dashboard (press Demo), `/phone.html` (add `?demo` for the simulate button), `/verify.html`, `/orbit.html`.

Orbit module: `cd orbitwitness && npm install && npm test && node build.js`.

## Live site

- https://web-production-f3bdbf24.up.railway.app, hosted on Railway under Dani's account.
- It redeploys on every push to `main`. A failed build keeps the old version running.
- The signing key and the record live on a volume at `/data`. Deleting the volume makes old certificates unverifiable.

Server settings (environment variables):

| Name | Purpose | Live value |
|---|---|---|
| `CERT_KEY_FILE` | Where the signing key is kept | `/data/cert-key.pem` |
| `LEDGER_FILE` | Where the record is kept (default: next to the key) | not set |
| `TRUST_PROXY_HOPS` | Proxies in front of the server, for rate limits | `1` |
| `MIN_DEVICES` | Devices needed before an area shows | `1` for the demo. **Set back to 3 after the event.** |
| `MAX_NEW_PER_HOUR` | New phones allowed per network per hour | `300` for the demo |
| `STATION_TOKEN` | Secret for reference-station reports | not set |
| `OPENSKY_CSV` | Path to an aircraft recording | not set; the server uses the committed summary |
| `VITE_CESIUM_ION_TOKEN` | Map token, needed at build time | set |

## Real and not real

- Real: the aircraft analysis, the phone foil test, certificates and verification, the orbit data.
- Simulated: the crowd of phones and the attacks on the map. They are labelled and kept on a separate layer.
- Approximate: the reference-station list is typed by hand. The Copernicus built-up layer (`server/builtup.json`) is a prior, not a sky mask.
- An iPhone web page cannot sense jamming. It only notices the position going away.

## Known limits

- State is in memory plus one record file. A restart keeps certificates and outages, not live cells.
- On a phone, a jammer looks the same as foil or a garage.
- A single real phone shows amber at most; red needs two devices on two networks.
- A rooted phone can lie. Trackers with secure hardware are the answer, and are not built.
- The CelesTrak relay (`/api/tle`) was not reachable from the cloud build machine; the orbit page fetches from the browser instead.

## Open items

- Kinéis: device 213124 transmits, nothing has arrived on the platform. The Kinéis representative is checking.
- Mentor quotes from RRT and Teltonika, and one sourced interference number from RRT.
- Branch `optical-backbone-wip` has two old commits that were left out on purpose.
- The Santa opener picture is not made.

## Rules we kept, keep them

- No keys, `.env` files or raw data in git. Two agreed exceptions, both derived data: `server/builtup.json` and `server/aircraft-2026-11-10.json`.
- Raw Space-Track data is never committed or shared; each person uses their own account.
- Simulated data is always labelled.
- Never transmit on GNSS frequencies. Say "flagged", never "hostile". A region for a state jammer, never a site.
- Do not rewrite git history.

## People

Dani (lead), Nerijus (security), Donatas (business, pitch), Margiris (economics), Gajus (business, data), Vlada (data).
