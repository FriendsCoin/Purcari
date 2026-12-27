"""Turn the renders into what the page loads.

    python pack.py RENDERS ../../src/installation/assets/estate

Writes estate.json (scales and lamps), estate-shape.json (geometry, see squeeze.py) and
four pictures in three sizes each: `plants` is every card and the lawn, `facade` every
wall, each once by skylight and once by lamplight.
"""

import json
import math
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house import ground, shoreline  # noqa: E402
from squeeze import shrink, squeeze  # noqa: E402

SRC, OUT = sys.argv[1], sys.argv[2]
WIDTH = 4096
PAD = 6
os.makedirs(OUT, exist_ok=True)
M = json.load(open(f"{SRC}/layout.json"))
EYE, PPD, LON, LAT = np.array(M["eye"]), M["ppd"], M["lon"], M["lat"]
FULL_H = M["size"][1]


def load(name, which):
    return np.load(f"{SRC}/{name}-{which}.npy").astype(np.float32)


def angles(px, py):
    """Frame pixel to (longitude, latitude), radians."""
    return np.radians(px / PPD - LON), np.radians(LAT[1] - py / PPD)


def straight(a):
    """Un-premultiply and let colour run out under the transparent edge."""
    al = a[..., 3:4]
    c = np.where(al > 1e-3, a[..., :3] / np.maximum(al, 1e-3), 0)
    hole = al[..., 0] < 0.08
    if hole.any() and not hole.all():
        i = ndimage.distance_transform_edt(hole, return_distances=False, return_indices=True)
        c = c[i[0], i[1]]
    return np.concatenate([c, np.clip(al, 0, 1)], -1)


tiles = []  # dict(name, cool, warm, x0, y0 (frame px), step, kind, order, at)


def cut(name, cool, warm, x0, y0, step=1, **k):
    al = cool[..., 3] > 0.02
    if not al.any():
        return
    ys, xs = np.where(al.any(1))[0], np.where(al.any(0))[0]
    a, b, c, d = xs[0], xs[-1] + 1, ys[0], ys[-1] + 1
    cool, warm = cool[c:d, a:b], warm[c:d, a:b]
    x0, y0 = x0 + a, y0 + c
    if step > 1:
        h, w = (n // step * step for n in cool.shape[:2])
        f = lambda q: q[:h, :w].reshape(h // step, step, w // step, step, 4).mean((1, 3))
        cool, warm = f(cool), f(warm)
    warm = np.concatenate([warm[..., :3], cool[..., 3:4]], -1)
    tiles.append(dict(name=name, cool=straight(cool), warm=straight(warm), x0=x0, y0=y0, step=step, **k))


def wide(name, kind, order, step=1, **k):
    cool, warm = load(name, "sky"), load(name, "lamps")
    x0, y0 = M["layers"][name][:2]
    span = 1360 * step
    for s in range(0, cool.shape[1], span):
        # one texel of overlap, so filtering never opens a seam
        cut(name, cool[:, s : s + span + step], warm[:, s : s + span + step], x0 + s, y0, step, kind=kind, order=order, **k)


for i in range(3):
    wide(f"hill{i}", "curtain", i, step=2 if PPD > 30 and i < 2 else 1, z=(-128.0, -80.0, -40.0)[i])
wide("ground", "ground", 10)
far = lambda at: math.hypot(at[0] - EYE[0], at[1] - EYE[2])
cache = {}
for s in M["sprites"]:
    g = s["group"]
    if g not in cache:
        cache[g] = load(g, "sky"), load(g, "lamps")
    cool, warm = cache[g]
    gx, gy = M["layers"][g][:2]
    x0, x1 = (int(np.clip(round((v + LON) * PPD) - gx, 0, cool.shape[1])) for v in s["box"][:2])
    y1, y0 = (int(np.clip(round((LAT[1] - v) * PPD) - gy, 0, cool.shape[0])) for v in s["box"][2:])
    if x1 - x0 < 2 or y1 - y0 < 2:
        continue
    cut(s["name"], cool[y0:y1, x0:x1], warm[y0:y1, x0:x1], gx + x0, gy + y0, kind="card", order=1000 - far(s["at"]), at=s["at"])
for i in range(2):
    wide(f"reeds{i}", "ribbon", 1000 - 60 + i * 0.5, off=(-0.3, 1.7)[i])

# -- atlas ---------------------------------------------------------------------
x = y = shelf = 0
for t in sorted(tiles, key=lambda t: (-t["cool"].shape[0], -t["cool"].shape[1])):
    h, w = t["cool"].shape[:2]
    if x + w + 2 * PAD > WIDTH:
        x, y, shelf = 0, y + shelf, 0
    t["u"], t["v"] = x + PAD, y + PAD
    x += w + 2 * PAD
    shelf = max(shelf, h + 2 * PAD)
H = (y + shelf + 7) // 8 * 8
print("atlas", WIDTH, H, "tiles", len(tiles), "fill", round(sum(t["cool"].shape[0] * t["cool"].shape[1] for t in tiles) / WIDTH / H, 2))
cool, warm = np.zeros((H, WIDTH, 4), np.float32), np.zeros((H, WIDTH, 3), np.float32)
for t in tiles:
    h, w = t["cool"].shape[:2]
    u, v = t["u"], t["v"]
    e = ((PAD, PAD), (PAD, PAD), (0, 0))
    c = np.pad(t["cool"], e, mode="edge")
    if t["kind"] == "card":  # transparent all round, so leaves can stir without a hard edge
        c[:PAD, :, 3] = c[-PAD:, :, 3] = c[:, :PAD, 3] = c[:, -PAD:, 3] = 0
    cool[v - PAD : v + h + PAD, u - PAD : u + w + PAD] = c
    warm[v - PAD : v + h + PAD, u - PAD : u + w + PAD] = np.pad(t["warm"], e, mode="edge")[..., :3]


def encode(a, pct, mask=None):
    v = a[..., :3].max(-1)
    top = float(np.percentile(v[mask] if mask is not None else v[v > 1e-5], pct))
    c = np.clip(a[..., :3] / top, 0, 1)
    c = np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
    return (c * 255 + 0.5).astype(np.uint8), top


gain = {}
rgb, gain["plantsCool"] = encode(cool, 99.9, cool[..., 3] > 0.5)
Image.fromarray(np.dstack([rgb, (cool[..., 3] * 255 + 0.5).astype(np.uint8)])).save(f"{OUT}/plants-sky.webp", quality=84, alpha_quality=88, method=5)
rgb, gain["plantsWarm"] = encode(warm, 99.93)
Image.fromarray(rgb).save(f"{OUT}/plants-lamps.webp", quality=80, method=5)

# -- cards ---------------------------------------------------------------------
P, S, T, I = [], [], [], []  # position, (across, sway, seed), uv, index


def patch(t, nx, ny, place, seed=0.0):
    h, w = t["cool"].shape[:2]
    n0 = len(P)
    for j in range(ny + 1):
        for i in range(nx + 1):
            fx, fy = i / nx, j / ny
            lo, la = angles(t["x0"] + fx * w * t["step"], t["y0"] + fy * h * t["step"])
            p, across, sway = place(lo, la, fx, fy)
            P.append(p)
            S.append((across, sway, seed))
            T.append(((t["u"] + fx * w) / WIDTH, 1 - (t["v"] + fy * h) / H))
    for j in range(ny):
        for i in range(nx):
            a = n0 + j * (nx + 1) + i
            b, c, d = a + 1, a + nx + 1, a + nx + 2
            I.extend((a, c, b, b, c, d))


def on_plane(z):
    def place(lo, la, fx, fy):
        d = (EYE[2] - z) / math.cos(lo)
        return (EYE[0] + math.sin(lo) * d, EYE[1] + math.tan(la) * d, z), 0, 0

    return place


def on_shore(off):
    def place(lo, la, fx, fy):
        z = 50.0
        for _ in range(12):
            z = float(shoreline(EYE[0] + math.tan(lo) * (EYE[2] - z))) + off
        d = (EYE[2] - z) / math.cos(lo)
        return (EYE[0] + math.sin(lo) * d, EYE[1] + math.tan(la) * d, z), 0, 1 - fy

    return place


def on_card(at):
    d = far(at)
    mid = math.atan2(at[0] - EYE[0], EYE[2] - at[1])

    def place(lo, la, fx, fy):
        across = d * math.tan(lo - mid)
        return (at[0], EYE[1] + math.tan(la) * d / math.cos(lo - mid), at[1]), across, 1 - fy

    return place


G = []  # the lawn's tiles
for t in sorted(tiles, key=lambda t: t["order"]):
    if t["kind"] == "curtain":
        patch(t, 16, 4, on_plane(t["z"]))
    elif t["kind"] == "ribbon":
        patch(t, 40, 2, on_shore(t["off"]), t["x0"] * 0.01)
    elif t["kind"] == "card":
        patch(t, 1, 3, on_card(t["at"]), t["at"][0] * 0.37 + t["at"][1])
    elif t["kind"] == "ground":
        G.append(dict(x0=int(t["x0"]), w=t["cool"].shape[1], u=t["u"], v=t["v"], y0=int(t["y0"]), h=t["cool"].shape[0]))
        continue

# The lawn is real ground wearing the frame that was rendered of it.
gp, gt, grids = [], [], []
for t in G:
    lo0, lo1 = (math.radians(v / PPD - LON) for v in (t["x0"], t["x0"] + t["w"]))
    nx, nz = 44, 90
    n0 = len(gp)
    for j in range(nz + 1):
        for i in range(nx + 1):
            lo = lo0 + (lo1 - lo0) * i / nx
            f = (j / nz) ** 0.8
            z = -23.5 + f * (49.5 + 23.5)
            for _ in range(8):
                x = EYE[0] + math.tan(lo) * (EYE[2] - z)
                z = -23.5 + f * (float(shoreline(x)) + 2.4 + 23.5)
            y = float(ground(x, z))
            la = math.atan2(y - EYE[1], math.hypot(x - EYE[0], z - EYE[2]))
            py = (LAT[1] - math.degrees(la)) * PPD
            fy = min(max((py - t["y0"]) / t["h"], 0), 1)
            gp.append((x, y, z))
            gt.append(((t["u"] + i / nx * t["w"]) / WIDTH, 1 - (t["v"] + fy * t["h"]) / H))
    grids.append((n0, nx, nz))  # triangles of a grid need no writing down

# -- façades -------------------------------------------------------------------
fc, fw = load("facade", "sky"), load("facade", "lamps")
rgb, gain["facadeCool"] = encode(fc, 99.9, fc[..., 3] > 0.5)
Image.fromarray(rgb).save(f"{OUT}/facade-sky.webp", quality=86, method=5)
rgb, gain["facadeWarm"] = encode(fw, 97.5, fw[..., 3] > 0.5)
Image.fromarray(rgb).save(f"{OUT}/facade-lamps.webp", quality=86, method=5)
Z = np.load(f"{SRC}/facade.npz")

# Panes that share a corner are one window, and light up together.
room = np.arange(len(Z["pos"]))
ends = {}
for k in np.where(Z["lit"] > 0)[0]:
    room[k] = ends.setdefault(tuple(np.round(Z["pos"][k], 3)), k)
tri = Z["idx"][Z["lit"][Z["idx"][:, 0]] > 0]
for _ in range(40):
    low = room[room[tri]].min(1)
    before = room.copy()
    np.minimum.at(room, room[tri].ravel(), np.repeat(low, 3))
    room = room[room]
    if (room == before).all():
        break
print("windows", len(set(room[tri[:, 0]])))
room = np.where(Z["lit"] > 0, (room * 97) % 251 + 1, 0)


def cm(a):
    return squeeze(np.round(np.asarray(a) * 50), 3)  # two centimetres


def uv16(a):
    return squeeze(np.round(np.clip(a, 0, 1) * 65535), 2)


S = np.array(S)
data = {
    "unit": 0.02,
    "gain": {k: round(v, 5) for k, v in gain.items()},
    "bulbs": [[round(float(v), 2) for v in b] for b in M.get("bulbs", [])],
}
shape = {
    "cards": {"position": cm(P), "across": squeeze(np.round(S[:, 0] * 50)), "sway": squeeze(np.round(S[:, 1] * 255)), "seed": squeeze(np.round(S[:, 2] * 1000)), "uv": uv16(T), "index": squeeze(I)},
    "ground": {"position": cm(gp), "uv": uv16(gt), "grids": grids},
    "facade": {"position": cm(Z["pos"]), "uv": uv16(Z["uv"]), "room": squeeze(room), "index": squeeze(Z["idx"].ravel())},
}
assert len(P) < 65536 and len(gp) < 65536 and len(Z["pos"]) < 65536
for name, what in (("estate", data), ("estate-shape", shape)):
    json.dump(what, open(f"{OUT}/{name}.json", "w"), separators=(",", ":"))
for name in ("plants-sky", "plants-lamps", "facade-sky", "facade-lamps"):
    shrink(f"{OUT}/{name}.webp")
print({k: round(v, 4) for k, v in gain.items()}, "cards", len(P), "ground", len(gp), "facade", len(Z["pos"]))
print({f: f"{os.path.getsize(f'{OUT}/{f}') / 1e6:.2f} MB" for f in sorted(os.listdir(OUT))})
