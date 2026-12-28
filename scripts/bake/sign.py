"""The wire sign on the long wall: a script word and its bunch of grapes.

    python sign.py MonsieurLaDoulaise.ttf ../../src/installation/assets/estate/sign.webp

The font is Monsieur La Doulaise (SIL Open Font License).
"""

import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H, K = 768, 512, 3
im = Image.new("L", (W * K, H * K), 0)
d = ImageDraw.Draw(im)
f = ImageFont.truetype(sys.argv[1], 268 * K)
x0, y0, x1, y1 = d.textbbox((0, 0), "Purcari", font=f)
d.text(((W * K - (x1 - x0)) / 2 - x0, 20 * K - y0), "Purcari", font=f, fill=255, stroke_width=K)
cx, cy, r = 408 * K, 392 * K, 13 * K
for row, n in enumerate((4, 3, 2, 1)):
    for k in range(n):
        x, y = cx + (k - (n - 1) / 2) * r * 2.1, cy + row * r * 1.8
        d.ellipse((x - r, y - r, x + r, y + r), outline=255, width=4 * K)
d.line((cx, cy - r, cx + 10 * K, cy - 62 * K), fill=255, width=4 * K)
a = np.asarray(im.resize((W, H), Image.LANCZOS))
Image.fromarray(np.dstack([np.full_like(a, 255)] * 3 + [a])).save(sys.argv[2], quality=80, alpha_quality=90)
