# OrbitWitness

Make the satellite not worth attacking: see a deliberate approach coming, lock down and record, keep the service running.

CASSINI Hackathon #12 · Challenge 1: cybersecurity for space-based strategic enablers.

## Replay an approach

```bash
pip install sgp4
python replay.py data/raw/cosmos2612.tle data/raw/iceye-x36.tle
```

For each day it prints, using only orbit updates published by then: the angle between the two orbit planes, the
difference in orbital period, and the closest distance over the next 24 h if both objects simply coast. It ends with
the arrival time and what the coasting assumption predicted one, two and three days earlier.

**Data:** the orbit histories (TLE files) are not in this repo. Download them with your own free account from
space-track.org (GP history for catalogue numbers 68762 and 59103, 1 May to 31 Oct 2026) into `data/raw/`.
