"""Built-up share per inVisable map cell (~1 km) from Copernicus-based ESA WorldCover 2021 (class 50 = built-up).
Output: server/builtup.json {"<cell key>": share 0-1}, only cells >= 0.2. Data: ESA WorldCover 2021 v200, CC BY 4.0.
Usage: python tools/builtup.py  (reads decimated views of 3 tiles over HTTP; no full download)"""
import json, numpy as np, rasterio
from rasterio.enums import Resampling

CELL_LAT, CELL_LON = 0.009, 0.0156   # must match server/cells.js
TILES = ['N54E018', 'N54E021', 'N54E024']  # 54-57N, 18-27E: Lithuania + Kaliningrad
URL = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{}_Map.tif'
DEC = 10  # ~83 m pixels: enough for a 1 km share

out = {}
for t in TILES:
    with rasterio.open('/vsicurl/' + URL.format(t)) as src:
        h, w = src.height // DEC, src.width // DEC
        a = src.read(1, out_shape=(h, w), resampling=Resampling.nearest)
        b = src.bounds
    lat = b.top - (np.arange(h) + 0.5) * (b.top - b.bottom) / h
    lon = b.left + (np.arange(w) + 0.5) * (b.right - b.left) / w
    ci = np.floor(lat / CELL_LAT).astype(int)[:, None].repeat(w, 1)
    cj = np.floor(lon / CELL_LON).astype(int)[None, :].repeat(h, 0)
    built = (a == 50)
    keys = ci.astype(np.int64) * 100000 + cj
    tot = np.bincount((keys - keys.min()).ravel())
    hit = np.bincount((keys - keys.min()).ravel(), weights=built.ravel())
    for k in np.nonzero(tot)[0]:
        share = hit[k] / tot[k]
        if share >= 0.2:
            full = k + keys.min()
            out[f'{full // 100000}:{full % 100000}'] = round(float(share), 2)
    print(t, len(out))
json.dump(out, open('server/builtup.json', 'w'), separators=(',', ':'))
