"""
Writes out how every voice goes: pitch upwards, time to the right, one tile to a species,
in the order of voices-credits.json. The choir has it on its glass.

  src/installation/assets/voices-writing.webp

    python scripts/voices/write.py

What is heard at a moment is put where it is, not where the window of the transform is
(the reassigned spectrogram), so a whistle is a line and not a smear.
"""

import json
import os
import subprocess
from multiprocessing import Pool

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'src', 'installation', 'assets')
SR = 48000
# As in writing.ts.
WIDE, TALL, ACROSS = 256, 96, 8
LOW, HIGH = 100.0, 9000.0


def mel(hz):
    """Pitch as an ear has it: an octave low down counts for more than one high up."""
    return 2595 * np.log10(1 + hz / 700)


def load(path):
    r = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
        capture_output=True,
        check=True,
    )
    return np.frombuffer(r.stdout, np.float32).astype(np.float64)


def frames(x, window, hop):
    n = len(window)
    padded = np.pad(x, n // 2)
    many = (len(x) - 1) // hop + 1
    at = np.arange(many)[:, None] * hop + np.arange(n)[None, :]
    return np.fft.rfft(padded[at] * window, axis=1)


def heard(x, n):
    """Where the energy is: seconds, pitch as a share of LOW..HIGH, and how much of it."""
    hop = 48
    t = np.arange(n) - (n - 1) / 2
    window = np.hanning(n)
    plain = frames(x, window, hop)
    safe = np.where(np.abs(plain) > 1e-9, plain, 1e-9)
    slope = np.imag(frames(x, np.gradient(window), hop) / safe)
    hz = np.fft.rfftfreq(n, 1 / SR)[None, :] - slope * SR / (2 * np.pi)
    when = (np.arange(len(plain))[:, None] * hop + np.real(frames(x, window * t, hop) / safe)) / SR
    power = np.abs(plain) ** 2
    v = (mel(np.maximum(hz, 1)) - mel(LOW)) / (mel(HIGH) - mel(LOW))
    ok = (when >= 0) & (v >= 0) & (v < 1) & (power > power.max() * 1e-7)
    return when[ok], v[ok], power[ok]


def ink(when, v, power, seconds, lo, hi):
    """The same as a drawing of TALL lines between two pitches."""
    fine = 2
    grid, _, _ = np.histogram2d(
        v,
        when / seconds,
        bins=(TALL * fine, WIDE * fine),
        range=((lo, hi), (0, 1)),
        weights=power,
    )
    # Thin lines, but as thick as a pen: and round the glass, so it has no edge in time.
    grid = gaussian_filter(grid, (1.7, 1.3), mode=('nearest', 'wrap'))
    grid = grid.reshape(TALL, fine, WIDE, fine).mean((1, 3))
    db = 10 * np.log10(grid / np.percentile(grid[grid > 0], 99.6) + 1e-12)
    # What is there all the time at a pitch is the place and not the bird, unless it is loud:
    # a nightjar does not stop for breath.
    floor = np.clip(np.median(db, axis=1, keepdims=True) + 9, -28, -15)
    own = np.clip((db - floor) / np.maximum(6, -floor), 0, 1)
    # A speck that stands alone is not a note either.
    near = np.clip((gaussian_filter(own, 2.6, mode=('nearest', 'wrap')) - 0.09) / 0.16, 0, 1)
    return own * near * near * (3 - 2 * near)


def tile(task):
    path, seconds = task
    x = load(path)[: int(seconds * SR)]
    p = np.abs(np.fft.rfft(x)) ** 2
    middle = (p * np.fft.rfftfreq(len(x), 1 / SR)).sum() / p.sum()
    # A low voice needs a long look to tell its pitch, a high one a short look to keep its time.
    found = heard(x, 4096 if middle < 1100 else 2048 if middle < 2200 else 1024)
    # Every line is as tall as its voice is wide, and none so narrow that a hum is a mountain.
    rows = (ink(*found, seconds, 0, 1) ** 2).sum(1).cumsum()
    lo, hi = (np.searchsorted(rows, rows[-1] * k) / TALL for k in (0.02, 0.98))
    wide = min(1, max(0.34, (hi - lo) * 1.16))
    lo = min(1 - wide, max(0, (lo + hi - wide) / 2))
    return ink(*found, seconds, lo, lo + wide)


def main():
    with open(os.path.join(OUT, 'voices-credits.json')) as f:
        credits = json.load(f)
    down = -(-len(credits) // ACROSS)
    sheet = np.zeros((down * TALL, ACROSS * WIDE), np.uint8)
    tasks = [
        (os.path.join(OUT, 'voices', sci.lower().replace(' ', '-') + '.mp3'), own['seconds'])
        for sci, own in credits.items()
    ]
    with Pool() as pool:
        for i, drawn in enumerate(pool.imap(tile, tasks)):
            row, column = divmod(i, ACROSS)
            sheet[row * TALL : (row + 1) * TALL, column * WIDE : (column + 1) * WIDE] = np.round(
                drawn * 255
            )
    path = os.path.join(OUT, 'voices-writing.webp')
    Image.fromarray(sheet).convert('RGB').save(path, quality=70, method=6)
    print(len(credits), sheet.shape[::-1], os.path.getsize(path) // 1024, 'KB')


if __name__ == '__main__':
    main()
