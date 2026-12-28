"""How the estate is written down for the page: numbers small enough for a thin line,
and every picture in three sizes. `gl/baked.ts` reads them back.
"""

import base64
import os

import numpy as np
from PIL import Image

# Ending of the name, width, quality. The first is on the wall within a moment, the second is
# as much as a phone can show, the last is the render itself.
SIZES = (("-small", 1024, 72), ("-mid", 2048, 82))


def squeeze(a, stride=1):
    """Each number as its step from the one `stride` before it, seven bits to a byte."""
    a = np.asarray(a).astype(np.int64).ravel()
    d = a.copy()
    d[stride:] -= a[:-stride]
    out = bytearray()
    for v in np.where(d < 0, -2 * d - 1, 2 * d).tolist():
        while v > 127:
            out.append(v & 127 | 128)
            v >>= 7
        out.append(v)
    return base64.b64encode(bytes(out)).decode()


def shrink(path):
    """The smaller sizes of a finished picture, beside it."""
    im = Image.open(path)
    for tail, width, quality in SIZES:
        size = (width, round(im.height * width / im.width))
        # Premultiplied, or the colour of nothing bleeds into the edges of the leaves.
        if im.mode == "RGBA":
            small = im.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")
        else:
            small = im.resize(size, Image.LANCZOS)
        root, ext = os.path.splitext(path)
        small.save(f"{root}{tail}{ext}", quality=quality, alpha_quality=80, method=6)
