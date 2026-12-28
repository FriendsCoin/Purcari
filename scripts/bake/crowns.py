"""Evens the light across the crowns on the sheet of trees.

A path-traced crown is dark inside and thin and bright at its edge. Close to, that is
what a tree looks like. A dozen pixels high it is a dark blot with a line drawn round
it, and a hillside of them is a hillside of rings. So the edge is brought down to the
crown's own brightness, leaf by leaf, and what lies outside it takes that colour too,
for the smaller copies of the picture mix the two.

    python crowns.py ../../src/installation/assets/trees.webp
"""

import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

CELLS = 4
SEEN = np.array([0.22, 0.62, 0.16], np.float32)


def _mean(what, weight, wide):
    """What is around a point, counting only as much of it as is there."""
    over = ndimage.gaussian_filter(weight, wide) + 1e-5
    if what.ndim == 2:
        return ndimage.gaussian_filter(what * weight, wide) / over
    return np.dstack([ndimage.gaussian_filter(what[..., k] * weight, wide) / over for k in range(what.shape[-1])])


def even(sheet, cells=CELLS, lift=1.32):
    """`sheet` is linear colour and coverage, height x width x 4; returns the same, evened."""
    out = sheet.copy()
    n = sheet.shape[0] // cells
    for r in range(cells):
        for q in range(cells):
            at = (slice(r * n, (r + 1) * n), slice(q * n, (q + 1) * n))
            col, a = sheet[at][..., :3], np.clip(sheet[at][..., 3], 0, 1)
            if a.max() < 0.5:
                continue
            light = col @ SEEN
            body = ndimage.binary_fill_holes(ndimage.gaussian_filter(a, 2) > 0.4)
            deep = ndimage.distance_transform_edt(body)
            reach = max(np.percentile(deep[deep > 0], 90), 2.0)
            core = a**2 * np.clip(deep / (0.5 * reach), 0, 1) ** 2
            # The brightness the crown has inside, carried out to its edge and a little beyond.
            inside = _mean(light, core, n * 0.09)
            around = _mean(light, a**2 + 1e-4, n * 0.012)
            share = np.clip(inside / np.maximum(around, 1e-4), 0.3, 1.25)
            col = col * share[..., None]
            # Thin air has the colour of the leaves next to it.
            solid = np.where(a > 0.9, a, 0) ** 2
            near = _mean(col, solid + 1e-6, n * 0.02)
            keep = np.clip((a - 0.25) / 0.6, 0, 1)[..., None]
            col = near * (1 - keep) + col * keep
            out[at] = np.dstack([np.clip(col * lift, 0, 1), sheet[at][..., 3]])
    return out


def linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - 0.055)


def save(sheet, path):
    c = np.dstack([srgb(np.clip(sheet[..., :3], 0, 1)), np.clip(sheet[..., 3], 0, 1)])
    # `exact`: the colour under the clear parts is meant, and must not be thrown away.
    Image.fromarray((c * 255 + 0.5).astype(np.uint8)).save(path, quality=88, alpha_quality=92, method=6, exact=True)


if __name__ == "__main__":
    path = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else path
    c = np.asarray(Image.open(path).convert("RGBA")).astype(np.float32) / 255
    save(even(np.dstack([linear(c[..., :3]), c[..., 3]]).astype(np.float32)), out)
    print(out, os.path.getsize(out))
