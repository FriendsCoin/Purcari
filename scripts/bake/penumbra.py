"""The gable throws a shadow on the long wall that ends right at the sign, as straight as a
ruler, so that the sign seems to stand on a plate of its own. This gives the shadow the soft
edge a hazy evening would. Run it once, after pack.py, on the pictures pack.py has written.

    python scripts/bake/penumbra.py
"""

import os

import numpy as np
from PIL import Image
from squeeze import shrink

OUT = os.path.join(os.path.dirname(__file__), "../../src/installation/assets/estate")
# The stretch of wall in the picture, from below the gable to past the sign.
TOP, FOOT, LEFT, RIGHT = 1320, 1524, 342, 716
# Where there is only shade, where there is only light, and how wide the edge becomes.
DARK, LIGHT, WIDE = slice(40, 80), slice(130, 330), 130


def ramp(x, at, wide):
    t = np.clip((x - at) / wide + 0.5, 0, 1)
    return (t * t * (3 - 2 * t))[:, None]


full = Image.open(f"{OUT}/facade-sky.webp").convert("RGB")
picture = np.asarray(full).astype(np.float32).copy()
wall = picture[TOP:FOOT, LEFT:RIGHT]
x = np.arange(wall.shape[1])
for row in wall:
    if row[150:170].mean() < 150:  # shaded by the battlements, or between two pictures
        continue
    shade, light = np.median(row[DARK], 0), row[LIGHT].mean(0)
    edge = 60 + int(np.argmax(row.mean(1)[60:] > (shade.mean() + light.mean()) / 2))
    if row.mean(1)[edge + 1 :].min() < 120:
        continue
    grain = row / (shade + (light - shade) * ramp(x, edge, 14))
    soft = ramp(x, edge + 4, WIDE)
    # In the shade there is no grain to speak of: it comes in with the light.
    near = slice(0, edge + 10)
    lit = np.roll(row, -110, 0)[near] / light
    kept = np.where(np.abs(x[near, None] - edge) < 11, 1, grain[near])
    grain[near] = kept * (1 + (lit - 1) * soft[near])
    there = row.mean(1, keepdims=True) > 20
    row[:] = np.where(there, (shade + (light - shade) * soft) * grain, row)
done = Image.fromarray(np.clip(picture + 0.5, 0, 255).astype(np.uint8))
done.save(f"{OUT}/facade-sky.webp", quality=90, method=6)
shrink(f"{OUT}/facade-sky.webp")
