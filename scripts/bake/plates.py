"""Old plates for the pop-up book of protected species.

    python -I scripts/bake/plates.py <masks> <out> [name ...]

The birds are J. G. Keulemans' hand-coloured lithographs for H. E. Dresser, «A History
of the Birds of Europe» (1871–1881); the wildcat is A. Thorburn's, from «British Mammals»
(1920). Both are out of copyright; the scans are the Internet Archive's, items
`historyofbirdsof12dres` … `historyofbirdsof18dres` and `britishmammals01arch`.

Every plate is cut twice, as a pop-up is: the animal, by its mask in <masks> (made with
BiRefNet), and the whole vignette it was drawn in, by its difference from the paper.
What the animal hides of its vignette is filled in from round it. All of it goes on one
sheet, top to bottom:

    the plate            W x H
    animal | vignette    W/2 x H/2 each, white where the paper stays
    filled-in vignette   W/4 x H/4
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

# The colour every page of the book is made of, sRGB.
PAPER = np.array([0.937, 0.898, 0.812])
WIDE, HIGH = 880, 960

# Another species on the same plate, as shares of the scan: painted over with what is round it.
OUT = {
    # The crested coot, over the common one.
    "fulica": [
        [(0, 0), (0.74, 0), (0.69, 0.16), (0.63, 0.3), (0.6, 0.4), (0.575, 0.455)]
        + [(0.53, 0.482), (0.45, 0.487), (0.2, 0.49), (0.1, 0.505), (0, 0.51)]
    ],
    # The collared flycatcher, over the pied one.
    "hypoleuca": [
        [(0.36, 0), (0.4, 0.3), (0.45, 0.4), (0.5, 0.424), (0.565, 0.43)]
        + [(0.61, 0.47), (0.65, 0.53), (0.7, 0.575), (1, 0.58), (1, 0)]
    ],
}
# What the masks have missed: the white legs of the eagle and the bough it stands on.
IN = {
    "pennatus": [
        [(0.5, 0.42), (0.535, 0.62), (0.515, 0.66), (0.47, 0.7), (0.45, 0.76), (0.46, 0.82), (0.505, 0.885)]
        + [(0.555, 0.85), (0.6, 0.79), (0.66, 0.8), (0.735, 0.79), (0.735, 0.72), (0.7, 0.66), (0.645, 0.64)]
        + [(0.645, 0.58), (0.66, 0.5)]
    ],
}
# Smallest piece of a cut that is kept, as a share of the largest; the dunlin's legs are small.
LEAST = {"alpina": 0.004}
# A sheet printed on a tint, with no bare paper round the picture to go by.
TINT = {"silvestris"}
# An animal that a printer's ink has closed up: its darks are opened again, by this power.
OPEN = {"silvestris": 0.62}


def paper_of(a: np.ndarray) -> np.ndarray:
    """The paper as if nothing were printed on it: a smooth surface through the bare parts."""
    h, w, _ = a.shape
    y, x = np.mgrid[0:h, 0:w]
    x, y = x / w - 0.5, y / h - 0.5
    basis = np.stack([np.ones_like(x), x, y, x * x, y * y, x * y], -1)
    edge = (np.abs(x) < 0.47) & (np.abs(y) < 0.47)
    bare = edge & ((np.abs(x) > 0.36) | (np.abs(y) > 0.38))
    out = a
    for reach in (0.12, 0.06, 0.04, 0.03):
        some = np.flatnonzero(bare)[:: max(1, bare.sum() // 60000)]
        k, *_ = np.linalg.lstsq(basis.reshape(-1, 6)[some], a.reshape(-1, 3)[some], rcond=None)
        out = basis @ k
        bare = edge & (np.abs(a - out).max(-1) < reach)
    return out


def biggest(m: np.ndarray, least: float = 0.06) -> np.ndarray:
    lab, n = nd.label(m)
    if n < 2:
        return m
    size = nd.sum(m, lab, range(1, n + 1))
    return np.isin(lab, 1 + np.flatnonzero(size > size.max() * least))


def fill(a: np.ndarray, hole: np.ndarray, known: np.ndarray) -> np.ndarray:
    """Whatever is round a hole, run into it, the nearest first."""
    have = known & ~hole
    out, weight = np.zeros_like(a), np.zeros(a.shape[:2])
    for s in (2, 4, 8, 16, 32, 64, 128):
        g = nd.gaussian_filter(have.astype(float), s)
        c = np.stack([nd.gaussian_filter(a[..., i] * have, s) for i in range(3)], -1)
        add = (1 - weight) * np.clip(g * 6, 0, 1)
        out += add[..., None] * c / np.maximum(g, 1e-6)[..., None]
        weight += add
    out /= np.maximum(weight, 1e-6)[..., None]
    return np.where(hole[..., None], out, a)


def cut(name: str, masks: Path, out: Path) -> dict:
    im = Image.open(masks / f"{name}.png").convert("RGB")
    a = np.asarray(im, np.float64) / 255
    h, w, _ = a.shape
    animal = np.asarray(Image.open(masks / f"{name}-m.png").convert("L").resize(im.size), float) / 255
    if name in TINT:
        paper = np.median(a[int(h * 0.93) : int(h * 0.98), int(w * 0.05) : int(w * 0.95)], axis=(0, 1))
        a = np.minimum(a / paper, 1.06)
        paper = np.ones_like(a)
    else:
        paper = paper_of(a)
    # Every plate on the same paper, whatever a century and a scanner have made of its own.
    a = np.clip(a / np.maximum(paper, 0.2) * PAPER, 0, 1)

    def shape(rings: list) -> np.ndarray:
        m = Image.new("L", im.size)
        for ring in rings:
            ImageDraw.Draw(m).polygon([(x * w, y * h) for x, y in ring], fill=255)
        return np.asarray(m) > 127

    animal = np.maximum(animal, nd.gaussian_filter(shape(IN.get(name, [])).astype(float), 2))
    drop = shape(OUT.get(name, []))
    other = nd.binary_dilation((animal > 0.2) & drop, iterations=9) & drop
    animal[drop] = 0
    solid = biggest(animal > 0.5, LEAST.get(name, 0.06))
    animal = animal * nd.binary_dilation(solid, iterations=6)
    if other.any():
        a = fill(a, other, ~nd.binary_dilation(solid, iterations=6))
    if name in OPEN:
        light = a.max(-1, keepdims=True)
        lit = a * np.maximum(light, 0.02) ** (OPEN[name] - 1)
        a = a + (lit - a) * nd.gaussian_filter(animal, 2)[..., None]
    off = nd.gaussian_filter(np.sqrt(((a - PAPER) ** 2).sum(-1)), 2)
    print(f"  {name}: painted {np.mean(off > 0.045):.2f} of the page")
    ink = nd.gaussian_filter((off > 0.045).astype(float), 9) > 0.42
    edge = 0.004 if name in TINT else 0.045
    ink[: int(h * edge)] = ink[int(h * (1 - edge)) :] = False
    ink[:, : int(w * edge)] = ink[:, int(w * (1 - edge)) :] = False
    # Its own name and number are printed apart from the drawing.
    lab, _ = nd.label(ink)
    ink = np.isin(lab, [i for i in np.unique(lab[solid]) if i]) | nd.binary_dilation(solid, iterations=7)
    scene = nd.gaussian_filter(nd.binary_fill_holes(ink).astype(float), 11) > 0.44
    scene = nd.binary_fill_holes(biggest(scene | nd.binary_dilation(solid, iterations=7)))
    soft = nd.gaussian_filter(scene.astype(float), 1.6)
    ys, xs = np.nonzero(scene)
    x0, x1, y0, y1 = max(0, xs.min() - 8), min(w, xs.max() + 9), max(0, ys.min() - 8), min(h, ys.max() + 9)
    feet = np.nonzero(solid)[0].max()
    a, animal, soft, scene = (m[y0:y1, x0:x1] for m in (a, animal, soft, scene))
    hidden = nd.binary_dilation(animal > 0.25, iterations=5)
    back = fill(a, hidden, scene)
    a = np.where(scene[..., None], a, PAPER)
    k = min(WIDE / (x1 - x0), HIGH / (y1 - y0))
    # Down to whole quarters, so that the panels under the plate have whole pixels.
    W, H = (max(4, int((n * k) // 4) * 4) for n in (x1 - x0, y1 - y0))
    sheet = Image.new("RGB", (W, H + H // 2 + H // 4), tuple(int(c * 255) for c in PAPER))
    pic = lambda m, size: Image.fromarray((np.clip(m, 0, 1) * 255).astype("uint8")).resize(size, Image.LANCZOS)
    sheet.paste(pic(a, (W, H)), (0, 0))
    sheet.paste(pic(animal, (W // 2, H // 2)).convert("RGB"), (0, H))
    sheet.paste(pic(soft, (W // 2, H // 2)).convert("RGB"), (W // 2, H))
    sheet.paste(pic(back, (W // 4, H // 4)), (0, H + H // 2))
    sheet.save(out / f"{name}.webp", quality=80, method=6)
    return {"w": W, "h": H, "feet": round((feet - y0) / (y1 - y0), 3)}


if __name__ == "__main__":
    masks, out = map(Path, sys.argv[1:3])
    out.mkdir(parents=True, exist_ok=True)
    names = sys.argv[3:] or sorted(p.stem for p in masks.glob("*.png") if not p.stem.endswith("-m"))
    print(json.dumps({n: cut(n, masks, out) for n in names}))
