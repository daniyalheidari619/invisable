"""Replay a satellite approach from two public orbit histories (TLE files), using at each moment only data already published.

Usage: python replay.py data/raw/cosmos2612.tle data/raw/iceye-x36.tle
Prints, per day: angle between the two orbit planes, difference in orbital period, and the closest distance
over the next 24 h. Then the overall closest approach, and what "both objects coast" predicted a day earlier.
Needs: pip install sgp4. Data: fetch your own copy from space-track.org (not redistributed here).
"""
import sys, math
from datetime import datetime, timedelta, timezone
from sgp4.api import Satrec, jday

def load(path):
    lines = [l.rstrip() for l in open(path) if l.strip()]
    sats = [Satrec.twoline2rv(a, b) for a, b in zip(lines[::2], lines[1::2]) if a[0] == '1' and b[0] == '2']
    return sorted(sats, key=lambda s: s.jdsatepoch + s.jdsatepochF)

epoch = lambda s: s.jdsatepoch + s.jdsatepochF
def latest(sats, jd):  # newest orbit update published at or before jd
    best = None
    for s in sats:
        if epoch(s) <= jd: best = s
        else: break
    return best

def pos(s, jd):
    e, r, _ = s.sgp4(math.floor(jd - 0.5) + 0.5, jd - (math.floor(jd - 0.5) + 0.5))
    return r if e == 0 else None

def normal(s):  # unit vector perpendicular to the orbit plane
    i, o = s.inclo, s.nodeo
    return (math.sin(i) * math.sin(o), -math.sin(i) * math.cos(o), math.cos(i))

def plane_angle(a, b):
    d = sum(x * y for x, y in zip(normal(a), normal(b)))
    return math.degrees(math.acos(max(-1, min(1, d))))

def closest(a, b, jd0, jd1, step_s=10):
    best = (1e9, jd0); jd = jd0
    while jd <= jd1:
        pa, pb = pos(a, jd), pos(b, jd)
        if pa and pb:
            d = math.dist(pa, pb)
            if d < best[0]: best = (d, jd)
        jd += step_s / 86400
    return best

def date(jd): return (datetime(2000, 1, 1, 12, tzinfo=timezone.utc) + timedelta(days=jd - 2451545.0)).strftime('%Y-%m-%d %H:%M')

if __name__ == '__main__':
    chaser, target = load(sys.argv[1]), load(sys.argv[2])
    start, end = max(epoch(chaser[0]), epoch(target[0])), min(epoch(chaser[-1]), epoch(target[-1]))
    print(f'{len(chaser)} + {len(target)} orbit updates, {date(start)} to {date(end)} UTC')
    print('date        plane angle (deg)  period diff (s)  closest next 24 h (km), coasting')
    jd = math.ceil(start)
    while jd < end:
        a, b = latest(chaser, jd), latest(target, jd)
        if a and b:
            dper = (2 * math.pi / a.no_kozai - 2 * math.pi / b.no_kozai) * 60
            print(f'{date(jd)[:10]}  {plane_angle(a, b):17.3f}  {dper:15.2f}  {closest(a, b, jd, jd + 1, 30)[0]:10.1f}')
        jd += 1
    # arrival = first time the two come within 10 km, at every moment using the newest update of each published by then.
    # Public orbit data is only good to about 1 km, so distances below a few km are "right next to it", not exact.
    arrival = best = None; jd = start
    while jd < end:
        a, b = latest(chaser, jd), latest(target, jd)
        d, t = closest(a, b, jd, min(end, jd + 0.25), 10)
        if best is None or d < best[0]: best = (d, t)
        if arrival is None and d < 10: arrival = (d, t)
        jd += 0.25
    print(f'\nSmallest distance in the data: {best[0]:.1f} km at {date(best[1])} UTC (orbit data is good to ~1 km)')
    if arrival:
        print(f'Arrival (first time within 10 km): {date(arrival[1])} UTC')
        for days in (1, 2, 3):
            a, b = latest(chaser, arrival[1] - days), latest(target, arrival[1] - days)
            print(f'  {days} day(s) earlier, assuming both coast: {closest(a, b, arrival[1] - 0.1, arrival[1] + 0.1, 5)[0]:.0f} km predicted')
