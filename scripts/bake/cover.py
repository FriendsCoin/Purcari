"""What the ground of the whole map is, for the stone map of zones.

    python -I scripts/bake/cover.py <ESA_WorldCover_10m_2021_v200_N45E027_Map.tif> [picture.png]

OpenStreetMap has the vineyards parcel by parcel and every house, but only a few of the
fields, meadows and woods between them. ESA WorldCover 2021 (10 m, CC BY 4.0) has all of
the ground and does not know a vineyard. So the vines and the houses stay as they are, and
everything between them is cut from WorldCover: fields, grass, wood, water, and the village
as the ground its houses stand on. Neighbours share their edges to the point.

Writes `cover` into public/landscape.json. Needs numpy, scipy, rasterio and shapely.
"""

import json
import sys
from pathlib import Path

import numpy as np
import rasterio
import shapely
from rasterio.features import rasterize, shapes, sieve
from rasterio.transform import from_origin
from rasterio.windows import from_bounds
from scipy import ndimage
from shapely.geometry import Polygon, shape

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'landscape.json'
CELL = 3.0  # metres
KINDS = ['fields', 'steppe', 'wood', 'water', 'homes']
FIELDS, STEPPE, WOOD, WATER, HOMES = range(1, 6)
# Wet meadow is grass; bare ground is so little here that it goes with it.
CLASSES = {40: FIELDS, 30: STEPPE, 20: STEPPE, 60: STEPPE, 90: STEPPE, 10: WOOD, 80: WATER}
LEAST = 0.8  # hectares
SLACK = 190.0  # square metres of the corner an outline may lose


def main(tif, picture=None):
    land = json.loads(OUT.read_text())
    box = land['bbox']
    per_lat = 111320.0
    per_lng = per_lat * np.cos(np.radians((box['lat0'] + box['lat1']) / 2))
    wide = (box['lng1'] - box['lng0']) * per_lng
    tall = (box['lat1'] - box['lat0']) * per_lat
    w, h = round(wide / CELL), round(tall / CELL)
    grid = from_origin(0, tall, wide / w, tall / h)

    def ring(s):
        p = Polygon([((lng - box['lng0']) * per_lng, (lat - box['lat0']) * per_lat) for lat, lng in s['pts']])
        return p if p.is_valid else p.buffer(0)

    def draw(polys):
        polys = [p for p in polys if not p.is_empty]
        return rasterize(polys, (h, w), transform=grid).astype(bool) if polys else np.zeros((h, w), bool)

    with rasterio.open(tif) as src:
        window = from_bounds(box['lng0'], box['lat0'], box['lng1'], box['lat1'], src.transform)
        found = src.read(1, window=window.round_offsets().round_lengths())

    # Built-up here is roads for the most part: it takes the kind of whatever is nearest.
    coarse = np.zeros(found.shape, np.uint8)
    for code, kind in CLASSES.items():
        coarse[found == code] = kind
    near = ndimage.distance_transform_edt(coarse == 0, return_distances=False, return_indices=True)
    coarse = coarse[tuple(near)]

    # Finer, with the steps of the pixels rounded off.
    rows = (np.arange(h) + 0.5) / h * found.shape[0] - 0.5
    cols = (np.arange(w) + 0.5) / w * found.shape[1] - 0.5
    at = np.meshgrid(rows, cols, indexing='ij')
    share = [
        ndimage.map_coordinates(
            ndimage.gaussian_filter((coarse == k).astype(np.float32), 0.0 if k == WATER else 1.6), at, order=1, mode='nearest'
        )
        for k in (FIELDS, STEPPE, WOOD, WATER)
    ]
    share[WATER - 1] = ndimage.gaussian_filter(share[WATER - 1], 2.0) * 1.15
    kind = (np.argmax(share, axis=0) + 1).astype(np.uint8)

    # What people have drawn by hand is better than a pixel, where they have drawn it.
    scrub = draw([p for p in map(ring, land['scrub']) if p.area > 4000])
    kind[scrub & (kind == FIELDS)] = STEPPE
    kind[draw([ring(s) for s in land['farmland']])] = FIELDS
    kind[draw([ring(s) for s in land['wood']])] = WOOD
    kind[draw([ring(s) for s in land['water']])] = WATER

    # The village: the ground within thirty metres of a house, where houses keep together.
    yards = shapely.union_all([ring(s).buffer(30) for s in land['buildings']]).buffer(26).buffer(-34)
    parts = [p for p in getattr(yards, 'geoms', [yards]) if p.area > 9000]
    kind[draw([Polygon(p.exterior) if p.area < 4e4 else p for p in parts]) & (kind != WATER)] = HOMES

    # Vines lie on top of it all, parcel by parcel, and the lanes between them are theirs.
    vines = shapely.union_all([ring(s).buffer(7) for s in land['vineyards']]).buffer(-5)
    kind = sieve(kind, int(LEAST * 1e4 / CELL**2), connectivity=4)
    kind[draw([vines])] = 0
    kind = sieve(kind, int(0.16 * 1e4 / CELL**2), connectivity=4)

    cut = [(shape(g), int(k)) for g, k in shapes(kind, mask=kind > 0, transform=grid, connectivity=4)]
    polys = shapely.coverage_simplify([p for p, _ in cut], np.sqrt(SLACK), simplify_boundary=True)
    cover = []
    for p, (_, k) in zip(polys, cut):
        for q in getattr(p, 'geoms', [p]):
            if q.is_empty or q.area < 900:
                continue
            back = lambda c: [
                [round(box['lat0'] + y / per_lat, 5), round(box['lng0'] + x / per_lng, 5)] for x, y in list(c.coords)[:-1]
            ]
            cover.append({'kind': KINDS[k - 1], 'rings': [back(q.exterior), *(back(i) for i in q.interiors if Polygon(i).area > 700)]})
    cover.sort(key=lambda c: KINDS.index(c['kind']))
    land['cover'] = cover
    OUT.write_text(json.dumps(land, ensure_ascii=False, separators=(',', ':')))

    points = sum(len(r) for c in cover for r in c['rings'])
    print(f'{len(cover)} pieces, {points} points, {len(json.dumps(cover)) // 1024} KB')
    for k, name in enumerate(KINDS, 1):
        print(f'  {name}: {(kind == k).mean() * wide * tall / 1e4:.0f} ha in {sum(c["kind"] == name for c in cover)}')
    print(f'  vines: {vines.area / 1e4:.0f} ha with their lanes, of {wide * tall / 1e4:.0f}')
    if picture:
        from PIL import Image, ImageDraw

        tone = dict(zip(KINDS, ['#c79445', '#a3ab6d', '#2f8a68', '#3f6fc4', '#e6dac3']))
        im = Image.new('RGB', (w, h), '#8d5a9c')
        d = ImageDraw.Draw(im)
        to = lambda r: [((g - box['lng0']) / (box['lng1'] - box['lng0']) * w, (box['lat1'] - a) / (box['lat1'] - box['lat0']) * h) for a, g in r]
        for c in sorted(cover, key=lambda c: -shapely.Polygon(c['rings'][0]).area):
            d.polygon(to(c['rings'][0]), fill=tone[c['kind']], outline='black')
        for s in land['vineyards']:
            d.polygon(to(s['pts']), fill='#8d5a9c', outline='white')
        im.save(picture)


if __name__ == '__main__':
    main(*sys.argv[1:])
