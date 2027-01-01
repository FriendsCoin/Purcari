"""Packs the animals of «Красная книга» for the page.

    python clouds.py IN_DIR OUT_DIR

IN_DIR holds one `<name>.npz` for a species, as `clouds_gpu.py` leaves it: positions,
log-scales, quaternions (w first), colours and opacities of a Gaussian cloud. OUT_DIR gets
`<name>.bin`, the strokes that matter most, enough for a phone, and `<name>-more.bin`, the
finer ones. A file is a header, then planes of bytes in Morton order, deflated. The page
undoes it in `src/installation/gl/cloud.ts`.

How a cloud comes about, step by step:

1. The plate. J. G. Keulemans for H. E. Dresser's «A History of the Birds of Europe»
   (1871-1881), A. Thorburn's wildcat from «British Mammals» (1920): out of copyright.
2. The picture. An image model, through Pollinations, repaints the one animal of
   the plate, in its own pose and plumage, as if it stood in a studio.
3. The cloud. `clouds_gpu.py` turns the picture into 262 144 Gaussians with Idol
   (Apache 2.0) in ComfyUI. The side the plate does not show is the model's guess.
4. Here the strokes nobody can see are dropped and the rest are packed.
"""

import json
import sys
import zlib
from pathlib import Path

import numpy as np

DROP = 0.035
#: Strokes in the first file, and in both.
FEW, MANY = 48000, 120000
FRONT = -90
#: For some of them: `turn`, by how many degrees more it is turned about the upright, to be
#: seen at its best; `post`, what holds up a branch that the picture left in the air.
WISHES = json.loads((Path(__file__).parent / "clouds.json").read_text())


def rotate(q, deg):
    """Turns quaternions (w first) about y."""
    h = np.radians(deg) / 2
    c, s = np.cos(h), np.sin(h)
    w, x, y, z = q.T
    return np.stack([c * w - s * y, c * x + s * z, c * y + s * w, c * z - s * x], 1)


def post(x, sc, q, c, al, box, at, by):
    """Sets a branch on a post of its own wood. The piece of it in `box` (left, right, foot, top)
    is copied, made `by` times as big, stood on end and put with its upper end at `at`. All in
    shares: across, of the width from the middle; upward, of the height."""
    lo, hi = x.min(0), x.max(0)
    mid, foot = (lo[0] + hi[0]) / 2, lo[1]
    wide, tall = hi[0] - lo[0], hi[1] - lo[1]
    u, v = (x[:, 0] - mid) / wide, (x[:, 1] - foot) / tall
    m = (u > box[0]) & (u < box[1]) & (v > box[2]) & (v < box[3])
    d = x[m] - np.median(x[m], 0)
    d = np.stack([-d[:, 1], d[:, 0], d[:, 2]], 1) * by
    s = np.sqrt(0.5)
    w, i, j, k = q[m].T
    turned = np.stack([s * w - s * k, s * i - s * j, s * j + s * i, s * k + s * w], 1)
    near = m & (np.abs(u - at[0]) < 0.04)
    to = np.array([mid + at[0] * wide, foot + at[1] * tall - d[:, 1].max(), np.median(x[near if near.any() else m, 2])])
    return tuple(np.concatenate(pair) for pair in ((x, d + to), (sc, sc[m] + np.log(by)), (q, turned), (c, c[m]), (al, al[m])))


def spread(v):
    v = v.astype(np.uint64)
    for shift, mask in ((16, 0x0000FF0000FF), (8, 0x00F00F00F00F), (4, 0x0C30C30C30C3), (2, 0x249249249249)):
        v = (v | v << shift) & mask
    return v


def delta(v, bits):
    """Differences of neighbours, wrapped, the sign in the lowest bit."""
    d = np.diff(v.astype(np.int64), prepend=0) & ((1 << bits) - 1)
    d = np.where(d >= 1 << (bits - 1), d - (1 << bits), d)
    return ((d << 1) ^ (d >> 63)) & ((1 << bits) - 1)


def pack(src, out, name):
    a = np.load(src)
    x, sc, q, c, al = (a[k].astype(np.float64) for k in ("x", "scale", "rot", "colour", "alpha"))
    # Its y points down and the reader stands at its side.
    x = x * [1, -1, -1]
    q = np.stack([-q[:, 1], q[:, 0], -q[:, 3], q[:, 2]], 1)
    wish = WISHES.get(name, {})
    deg = FRONT + wish.get("turn", 0)
    r = np.radians(deg)
    x = np.stack([x[:, 0] * np.cos(r) + x[:, 2] * np.sin(r), x[:, 1], -x[:, 0] * np.sin(r) + x[:, 2] * np.cos(r)], 1)
    q = rotate(q / np.linalg.norm(q, axis=1, keepdims=True), deg)
    if "post" in wish:
        solid = (al > 0.2) & (np.exp(sc).max(1) < 0.12)
        x, sc, q, c, al = post(x[solid], sc[solid], q[solid], c[solid], al[solid], **wish["post"])
    size = np.exp(sc)
    area = np.sort(size, 1)[:, 1:].prod(1)
    weight = al * area
    ok = (al > DROP) & (size.max(1) < 0.12)
    # Strokes that float by themselves off the body.
    cell = np.floor((x - x.min(0)) / 0.03).astype(int)
    key = cell[:, 0] + 1000 * (cell[:, 1] + 1000 * cell[:, 2])
    _, inv, many = np.unique(key, return_inverse=True, return_counts=True)
    ok &= many[inv] > 3
    idx = np.nonzero(ok)[0]
    idx = idx[np.argsort(-weight[idx])][:MANY]
    x, sc, q, c, al = x[idx], sc[idx], q[idx], c[idx], al[idx]
    lo, hi = x.min(0), x.max(0)
    k = np.round((x - lo) / (hi - lo) * 65535).astype(np.uint16)
    even = np.round((x - lo) / (hi - lo).max() * 4095).astype(np.uint16)
    code = spread(even[:, 0]) | spread(even[:, 1]) << 1 | spread(even[:, 2]) << 2
    thin, thick = np.percentile(sc, 0.2), sc.max()
    top = np.abs(q).argmax(1)
    q = q * np.sign(q[np.arange(len(q)), top])[:, None]
    head = np.float32([*lo, *hi, thin, thick]).tobytes()
    told = []
    for part, tail in ((slice(0, FEW), ""), (slice(FEW, None), "-more")):
        o = np.arange(len(x))[part]
        o = o[np.argsort(code[o])]
        z = planes(k[o], (sc[o] - thin) / (thick - thin), top[o], q[o], np.column_stack([c[o], al[o]]))
        z = zlib.compress(np.uint32(len(o)).tobytes() + head + z, 9)
        (out / f"{name}{tail}.bin").write_bytes(z)
        told.append(f"{len(o)} strokes {len(z) // 1024} KB")
    print(name, len(ok), "->", ", ".join(told), np.round(hi - lo, 3))


def planes(k, sc, top, q, c):
    """Everything there is of the strokes, a byte plane after a byte plane."""
    out = []
    for axis in range(3):
        d = delta(k[:, axis], 16)
        out += [d >> 8, d & 255]
    out += [np.round(np.clip(v, 0, 1) * 255) for v in sc.T]
    out.append(top)
    others = np.array([[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]])[top]
    # Five bits and a half are enough to lay a feather by.
    for j in range(3):
        v = q[np.arange(len(q)), others[:, j]] * np.sqrt(2)
        out.append(np.round(np.clip(v, -1, 1) * 127 / 4) * 4 + 127)
    for v in c.T:
        out.append(np.diff(np.round(np.clip(v, 0, 1) * 255).astype(int), prepend=0) & 255)
    return b"".join(np.clip(p, 0, 255).astype(np.uint8).tobytes() for p in out)


if __name__ == "__main__":
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for f in sorted(src.glob("*.npz")):
        pack(f, out, f.stem)
