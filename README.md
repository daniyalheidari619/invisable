# inVisable

**Fake GPS, caught.** inVisable turns ordinary phones, vehicle trackers and cameras into a network that detects GNSS (GPS/Galileo) spoofing and jamming, proves where a vehicle really was, and helps find the source.

Built at the **12th CASSINI Hackathon** (Kaunas, 27–29 November 2026), **Challenge 1: cybersecurity for space-based strategic enablers**.

> Status: hackathon project. Everything shown in the demo is labelled **real** or **simulated**.

## The problem

Everything that moves trusts a signal from space. GNSS jamming and spoofing around the Baltic Sea now affect aircraft, ships, trucks and drones. A spoofed receiver doesn't know it's being lied to: the position looks normal, it's just wrong. Thieves use cheap jammers to make stolen trucks disappear from tracking.

## What inVisable does

| Layer | What it does |
|---|---|
| **Sensor** | An app/SDK on phones and fleet trackers runs integrity checks every second. **Camera assist** (phones, dashcams, drones) switches on only when a source is suspected and the user allows it. |
| **Trust Engine** | Sky check, GPS vs Galileo, time check, motion vs position (Kalman fusion), attack-type classifier, Bayesian source map. "Spoofed" needs 2+ independent checks; otherwise "uncertain". |
| **Proof of Location** | Signed trip certificates (Ed25519): every segment is `verified`, `uncertain` or `broken`, with reasons. Anyone can check one. |
| **Alerts** | Theft alarm (jamming + vehicle moving), spoofing and jamming warnings, a trust feed API for fleets and drones. |
| **Threat Intel** | Groups incidents into campaigns and shares them with CERTs as STIX 2.1. |

## EU space assets used

- **Galileo**: second constellation for cross-checks; OSNMA authentication where the receiver supports it
- **EGNOS**: integrity information
- **Copernicus**: Sentinel-2 imagery and ESA WorldCover (built-up areas lower confidence instead of raising false alarms), via CDSE / openEO
- **DestinE GeoAI**: object detection on very-high-resolution imagery (academic access)

## Repository layout (planned)

```
app/        phone/web app: sensor checks, camera assist, alerts
engine/     Trust Engine: checks, fusion, classifier, source map
dashboard/  3D map (CesiumJS), campaigns, evidence packs
certs/      Proof of Location: sign + verify page
data/       small sample files only; large data stays out of git
docs/       architecture, pitch, validation results
```

## Running it

Setup instructions will be added during the hackathon.

**Keys:** put API keys in a local `.env` file (never committed). Copy `.env.example` and fill in your own values.

## Rules we follow

- **No keys, passwords or personal data in this repo.**
- **Equipment and places only**: no faces, people or number plates in any image, video or dataset.
- **We never transmit.** Jamming or spoofing without a licence is illegal in the EU. We test on public recordings (e.g. Jammertest, TEXBAT) and simulations.
- Detection and evidence only. Enforcement stays with the authorities, and a human confirms before any alarm goes to the police or an insurer.

## Team

| Name | Role |
|---|---|
| | App and sensor |
| | Trust Engine (maths and AI) |
| | Dashboard and threat intel |
| | Camera AI |
| | Pitch and video |

## Licence

To be decided by the team (e.g. MIT or Apache-2.0). Third-party data and libraries keep their own licences; see `docs/CREDITS.md`.
