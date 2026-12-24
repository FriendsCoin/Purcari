"""Château Purcari and the arbour as geometry, in metres, read off photographs.

Coordinates follow the web scene: x along the façade, y up, z toward the pond.
Surfaces carry a material slot and, for roofs, a second UV in metres so that tiles
and thatch run down the slope. Everything finer than a hand's width is shading.
"""

import math

import numpy as np

LIME, STONE, COPING, WOOD, TILE, THATCH, GLASS, PAVE, IRON, BRICK = range(10)
FLOOR = 6.0


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def shoreline(x):
    return 47 + 4 * np.sin(x * 0.045) + 2.4 * np.sin(x * 0.13 + 1)


def ground(x, z):
    """Mirror of estateGround() in src/installation/estateModel.ts."""
    x, z = np.asarray(x, float), np.asarray(z, float)
    shore = shoreline(x)
    lawn = FLOOR * (1 - _ramp(7, shore, z))
    bank = np.where(z > shore - 3, -1.4 * _ramp(shore - 3, shore + 5, z), 0)
    swell = 0.35 * np.sin(x * 0.11 + z * 0.07) * smooth(8, 22, z) * (1 - smooth(34, 44, z))
    hill = _ramp(-24, -190, z) * (30 + 9 * np.sin(x * 0.017 + 0.8) + 4 * np.sin(x * 0.05))
    shoulder = smooth(62, 170, np.abs(x)) * 5 * (1 - smooth(20, 60, z))
    return lawn + bank + swell + hill + shoulder


def _ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Mason:
    def __init__(self):
        self.v, self.f, self.m, self.uv, self.warm = [], [], [], [], []

    def quad(self, a, b, c, d, mat, uv=None, warm=1.0):
        n = len(self.v)
        self.v += [a, b, c, d]
        self.f.append((n, n + 1, n + 2, n + 3))
        self.m.append(mat)
        self.uv += uv or [(0, 0)] * 4
        self.warm.append(warm)

    def tri(self, a, b, c, mat, uv=None, warm=1.0):
        n = len(self.v)
        self.v += [a, b, c]
        self.f.append((n, n + 1, n + 2))
        self.m.append(mat)
        self.uv += uv or [(0, 0)] * 3
        self.warm.append(warm)

    def box(self, x0, y0, z0, x1, y1, z1, mat, skip=""):
        q = self.quad
        if "f" not in skip:
            q((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), mat)
        if "k" not in skip:
            q((x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0), mat)
        if "l" not in skip:
            q((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0), mat)
        if "r" not in skip:
            q((x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1), mat)
        if "t" not in skip:
            q((x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0), mat)
        if "b" not in skip:
            q((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), mat)

    def beam(self, a, b, w, mat):
        """Square timber between two points."""
        a, b = np.array(a, float), np.array(b, float)
        d = (b - a) / np.linalg.norm(b - a)
        s = np.cross(d, [0, 1, 0] if abs(d[1]) < 0.95 else [0, 0, 1])
        s = s / np.linalg.norm(s) * w / 2
        t = np.cross(s, d)
        c = [(-s - t), (s - t), (s + t), (-s + t)]
        for k in range(4):
            p, r = c[k], c[(k + 1) % 4]
            self.quad(tuple(a + r), tuple(a + p), tuple(b + p), tuple(b + r), mat)
        self.quad(*[tuple(b + k) for k in c], mat)
        self.quad(*[tuple(a + k) for k in c[::-1]], mat)

    def slope(self, a, b, c, d, mat):
        """Roof plane; a-b is the eave, d-c the ridge. UV in metres."""
        A, B, C, D = (np.array(p, float) for p in (a, b, c, d))
        along = (B - A) / (np.linalg.norm(B - A) + 1e-9)
        n = np.cross(B - A, D - A)
        up = np.cross(n, along)
        up /= np.linalg.norm(up) + 1e-9
        uv = [(float((p - A) @ along) + 40, float((p - A) @ up)) for p in (A, B, C, D)]
        self.quad(a, b, c, d, mat, uv)

    # -- openings -----------------------------------------------------------
    def _outline(self, x, y, w, h, grow, n=12):
        R, st = w / 2, h - w / 2
        p = [(x + R + grow, y - (grow if grow < 0 else 0))]
        for i in range(n + 1):
            a = i / n * math.pi
            p.append((x + math.cos(a) * (R + grow), y + st + math.sin(a) * (R + grow)))
        p.append((x - R - grow, y - (grow if grow < 0 else 0)))
        return p

    def arch(self, x, y, z, w, h, warm=1.0, sill=True, door=False):
        """Arched opening: a stone surround standing proud, a deep dark frame, a lit pane."""
        out, inn, pane = (self._outline(x, y, w, h, g) for g in (0.27, 0.0, -0.09))
        zo, zi, zp = z + 0.13, z + 0.02, z + 0.035
        for i in range(len(out) - 1):
            a, b, c, d = out[i], out[i + 1], inn[i + 1], inn[i]
            self.quad((*a, zo), (*b, zo), (*c, zo), (*d, zo), COPING)
            self.quad((*b, zo), (*a, zo), (*a, z), (*b, z), COPING)
            self.quad((*d, zo), (*c, zo), (*c, zi), (*d, zi), COPING)
            self.quad((*inn[i], zi + 0.03), (*inn[i + 1], zi + 0.03), (*pane[i + 1], zi + 0.03), (*pane[i], zi + 0.03), WOOD)
        c = (x, y + h * 0.45, zp)
        ring = pane
        for i in range(len(ring)):
            a, b = ring[i], ring[(i + 1) % len(ring)]
            self.tri(c, (*a, zp), (*b, zp), GLASS, [((c[0] - x) / w + 0.5, (c[1] - y) / h), ((a[0] - x) / w + 0.5, (a[1] - y) / h),
                                                   ((b[0] - x) / w + 0.5, (b[1] - y) / h)], warm)
        t, zb = 0.055, zp + 0.05
        bars = [0.0] if w < 1.8 else [-w / 4, 0.0, w / 4]
        for u in bars:
            top = y + h - w / 2 + math.sqrt(max((w / 2) ** 2 - u * u, 0)) - 0.08
            self.box(x + u - t / 2, y + 0.05, zp, x + u + t / 2, top, zb, WOOD, "kb")
        for k in range(1, 4 if h > 2.4 else 3):
            yy = y + (h - w / 2) * k / (3 if h > 2.4 else 2)
            self.box(x - w / 2 + 0.05, yy - t / 2, zp, x + w / 2 - 0.05, yy + t / 2, zb, WOOD, "k")
        if door:
            self.box(x - w / 2 + 0.06, y, zp, x + w / 2 - 0.06, y + 0.95, zp + 0.07, WOOD, "k")
        elif sill:
            self.box(x - w / 2 - 0.4, y - 0.18, z, x + w / 2 + 0.4, y, z + 0.24, COPING, "k")

    def rose(self, x, y, z, r, warm):
        n = 28
        for i in range(n):
            a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            P = lambda t, q, d: (x + math.cos(t) * q, y + math.sin(t) * q, z + d)
            self.quad(P(a, r, 0.16), P(a, r * 1.34, 0.16), P(b, r * 1.34, 0.16), P(b, r, 0.16), COPING)
            self.quad(P(a, r * 1.34, 0.16), P(a, r * 1.34, 0), P(b, r * 1.34, 0), P(b, r * 1.34, 0.16), COPING)
            self.quad(P(b, r, 0.16), P(b, r, 0.03), P(a, r, 0.03), P(a, r, 0.16), COPING)
            self.tri((x, y, z + 0.03), P(a, r, 0.03), P(b, r, 0.03), GLASS,
                     [(0.5, 0.5), (0.5 + math.cos(a) / 2, 0.5 + math.sin(a) / 2), (0.5 + math.cos(b) / 2, 0.5 + math.sin(b) / 2)], warm)
        for k in range(4):
            a = k * math.pi / 4
            self.beam((x - math.cos(a) * r, y - math.sin(a) * r, z + 0.07), (x + math.cos(a) * r, y + math.sin(a) * r, z + 0.07), 0.06, WOOD)

    # -- roofs --------------------------------------------------------------
    def flared(self, cx, cz, profile, mat=TILE):
        for (r0, y0), (r1, y1) in zip(profile, profile[1:]):
            c = lambda r, y, q: (cx + (-r if q in (0, 3) else r), y, cz + (r if q < 2 else -r))
            for q in range(4):
                self.slope(c(r0, y0, q), c(r0, y0, (q + 1) % 4), c(r1, y1, (q + 1) % 4), c(r1, y1, q), mat)
                self.beam(c(r0, y0 + 0.05, q), c(max(r1, 0.03), y1 + 0.05, q), 0.24, TILE)
        r, y = profile[0]
        for q in range(4):
            c = lambda r, y, q: (cx + (-r if q in (0, 3) else r), y, cz + (r if q < 2 else -r))
            self.quad(c(r, y - 0.16, q), c(r, y - 0.16, (q + 1) % 4), c(r, y, (q + 1) % 4), c(r, y, q), WOOD)

    def gable(self, x0, x1, z0, z1, y, rise, ridge, ends=True):
        if ridge == "x":
            m = (z0 + z1) / 2
            self.slope((x0, y, z1), (x1, y, z1), (x1, y + rise, m), (x0, y + rise, m), TILE)
            self.slope((x1, y, z0), (x0, y, z0), (x0, y + rise, m), (x1, y + rise, m), TILE)
            self.beam((x0, y + rise + 0.05, m), (x1, y + rise + 0.05, m), 0.26, TILE)
            self.box(x0, y - 0.18, z1 - 0.1, x1, y, z1 + 0.02, WOOD, "kt")
            if ends:
                self.tri((x0 + 0.4, y, z0 + 0.4), (x0 + 0.4, y, z1 - 0.4), (x0 + 0.4, y + rise - 0.2, m), LIME)
                self.tri((x1 - 0.4, y, z1 - 0.4), (x1 - 0.4, y, z0 + 0.4), (x1 - 0.4, y + rise - 0.2, m), LIME)
        else:
            m = (x0 + x1) / 2
            self.slope((x0, y, z0), (x0, y, z1), (m, y + rise, z1), (m, y + rise, z0), TILE)
            self.slope((x1, y, z1), (x1, y, z0), (m, y + rise, z0), (m, y + rise, z1), TILE)
            self.beam((m, y + rise + 0.05, z0), (m, y + rise + 0.05, z1), 0.24, TILE)
            for a, b in (((x0, y, z1), (m, y + rise, z1)), ((x1, y, z1), (m, y + rise, z1))):
                self.beam((a[0], a[1] - 0.05, a[2] + 0.02), (b[0], b[1] - 0.05, b[2] + 0.02), 0.2, WOOD)

    def dome(self, cx, cy, cz, r):
        U, W = 36, 10
        P = lambda u, w: (cx + math.cos(u / U * 2 * math.pi) * math.cos(w / W * math.pi / 2) * r, cy + math.sin(w / W * math.pi / 2) * r * 0.86,
                          cz + math.sin(u / U * 2 * math.pi) * math.cos(w / W * math.pi / 2) * r)
        for w in range(W):
            for u in range(U):
                uv = [((u + a) * 0.9, (w + b) * 1.0) for a, b in ((1, 0), (0, 0), (0, 1), (1, 1))]
                self.quad(P(u + 1, w), P(u, w), P(u, w + 1), P(u + 1, w + 1), BRICK, uv)


def bow(x):
    return -2.2 - 0.0016 * (x - 30) ** 2


def chateau():
    m, F = Mason(), FLOOR

    # Tower: stone to the first floor, lime above, a timber-bracketed flared roof.
    m.box(-18, F + 6.4, -8, -10, F + 17, 0, LIME, "bt")
    m.box(-18.1, F - 1, -8, -9.95, F + 6.4, 0.1, STONE, "b")
    m.box(-18.22, F + 6.38, -8, -9.9, F + 6.62, 0.2, COPING)
    m.box(-18.12, F + 14.6, -8, -9.92, F + 14.8, 0.1, COPING)
    for z0, z1 in ((-2.6, 0.55), (-8, -5.6)):  # raking buttresses
        m.quad((-22.8, F - 1, z1), (-18, F - 1, z1), (-18, F + 7.4, z1), (-18.5, F + 7.4, z1), STONE)
        m.quad((-18, F - 1, z0), (-22.8, F - 1, z0), (-18.5, F + 7.4, z0), (-18, F + 7.4, z0), STONE)
        m.quad((-22.8, F - 1, z0), (-22.8, F - 1, z1), (-18.5, F + 7.4, z1), (-18.5, F + 7.4, z0), COPING)
        m.box(-18.7, F + 7.3, z0 - 0.08, -17.9, F + 7.6, z1 + 0.08, COPING)
    m.box(-19.9, F + 16.75, -9.9, -8.1, F + 16.95, 1.9, WOOD)
    for k in range(9):
        u = -17.7 + k * 0.92
        m.beam((u, F + 15.0, 0.05), (u, F + 16.75, 1.75), 0.2, WOOD)
        m.box(u - 0.1, F + 16.5, 0, u + 0.1, F + 16.76, 1.9, WOOD, "k")
        v = -7.7 + k * 0.92
        m.beam((-18.05, F + 15.0, v), (-19.75, F + 16.75, v), 0.2, WOOD)
        m.beam((-9.95, F + 15.0, v), (-8.25, F + 16.75, v), 0.2, WOOD)
    m.flared(-14, -4, [(6.25, F + 16.95), (5.3, F + 17.65), (4.5, F + 18.6), (3.75, F + 19.6), (2.9, F + 20.95), (1.9, F + 22.6), (0.95, F + 24.1), (0.06, F + 25.2)])
    m.beam((-14, F + 25.0, -4), (-14, F + 26.3, -4), 0.1, IRON)
    for x in (-15.7, -12.3):
        m.box(x - 0.85, F + 11.7, 0, x + 0.85, F + 15.0, 0.12, COPING, "k")
        n = len(m.v)
        m.quad((x - 0.58, F + 11.95, 0.13), (x + 0.58, F + 11.95, 0.13), (x + 0.58, F + 14.75, 0.13), (x - 0.58, F + 14.75, 0.13), GLASS,
               [(0, 0), (1, 0), (1, 1), (0, 1)], 0.42)
        m.box(x - 0.03, F + 11.95, 0.13, x + 0.03, F + 14.75, 0.19, WOOD, "k")
        for y in (12.9, 13.85):
            m.box(x - 0.58, F + y - 0.03, 0.13, x + 0.58, F + y + 0.03, 0.19, WOOD, "k")
        m.box(x - 1.0, F + 11.5, 0, x + 1.0, F + 11.72, 0.3, COPING, "k")
        m.arch(x, F + 6.95, 0.02, 1.08, 2.15, 0.95)
    m.rose(-14, F + 10.55, 0.02, 1.15, 0.62)
    m.arch(-14, F, 0.12, 2.9, 4.1, 1.1, False, True)
    for v in (-6.2, -3.6):  # the tower's flank, seen when the visitor leans left or right
        m.box(-9.97, F + 9.6, v - 0.7, -9.86, F + 12.4, v + 0.7, COPING, "l")
        m.quad((-9.85, F + 9.8, v + 0.5), (-9.85, F + 9.8, v - 0.5), (-9.85, F + 12.2, v - 0.5), (-9.85, F + 12.2, v + 0.5), GLASS,
               [(0, 0), (1, 0), (1, 1), (0, 1)], 0.4)

    # Gabled wing with its stepped parapet.
    m.box(-10, F + 4.9, -14, 2, F + 8.4, -0.8, LIME, "bt")
    m.box(-10, F - 1, -14, 2.05, F + 4.9, -0.72, STONE, "b")
    m.box(-10, F + 4.88, -1.2, 2.14, F + 5.1, -0.62, COPING)
    for k in range(6):
        i, y0 = k, F + 8.4 + k * 0.95
        m.box(-10 + i, y0, -1.5, 2 - i, y0 + 0.95, -0.8, LIME, "b")
        m.box(-10 + i - 0.12, y0 + 0.95, -1.65, -10 + i + 1.06, y0 + 1.17, -0.66, COPING)
        m.box(2 - i - 1.06, y0 + 0.95, -1.65, 2 - i + 0.12, y0 + 1.17, -0.66, COPING)
    m.gable(-9.6, 1.6, -14, -1.5, F + 8.3, 5.2, "z")
    for x in (-6.7, -4, -1.3):
        m.arch(x, F + 5.6, -0.78, 1.35, 2.5, 1.0)
    m.arch(-4, F + 9.2, -0.78, 1.3, 3.0, 0.75)
    for x in (-6.05, -1.95):
        m.arch(x, F + 9.15, -0.78, 1.1, 1.6, 0.62)
    m.gable(-6.9, -1.1, -0.8, 2.5, F + 3.4, 1.8, "z")  # porch
    for x in (-6.5, -1.5):
        m.box(x - 0.14, F, 1.9, x + 0.14, F + 3.4, 2.18, WOOD)
        m.beam((x, F + 2.4, 2.04), (x + (0.9 if x < -4 else -0.9), F + 3.35, 2.04), 0.16, WOOD)
    m.box(-6.7, F + 3.2, 1.86, -1.3, F + 3.42, 2.2, WOOD)
    m.arch(-4, F, -0.7, 2.3, 3.2, 1.15, False, True)
    for y0 in (F + 5.2,):
        m.beam((-9.6, y0, -0.6), (-9.6, F + 8.6, -0.6), 0.14, IRON)

    # The long wall, gently bowed, crenellated.
    for x in range(2, 60, 2):
        z0, z1 = bow(x), bow(x + 2)
        z = (z0 + z1) / 2
        m.quad((x, F + 1.7, z0), (x + 2, F + 1.7, z1), (x + 2, F + 6.2, z1), (x, F + 6.2, z0), LIME)
        m.quad((x, F - 1, z0 + 0.22), (x + 2, F - 1, z1 + 0.22), (x + 2, F + 1.7, z1 + 0.22), (x, F + 1.7, z0 + 0.22), STONE)
        m.quad((x, F + 1.7, z0 + 0.26), (x + 2, F + 1.7, z1 + 0.26), (x + 2, F + 1.86, z1), (x, F + 1.86, z0), COPING)
        m.quad((x, F + 6.6, z0 + 0.16), (x + 2, F + 6.6, z1 + 0.16), (x + 2, F + 6.6, z1 - 1.1), (x, F + 6.6, z0 - 1.1), COPING)
        m.quad((x, F + 6.2, z0 + 0.16), (x + 2, F + 6.2, z1 + 0.16), (x + 2, F + 6.6, z1 + 0.16), (x, F + 6.6, z0 + 0.16), COPING)
        m.quad((x + 2, F + 6.2, z1 + 0.16), (x, F + 6.2, z0 + 0.16), (x, F + 6.2, z0), (x + 2, F + 6.2, z1), COPING)
        m.quad((x + 2, F - 1, z1 - 1), (x, F - 1, z0 - 1), (x, F + 6.6, z0 - 1), (x + 2, F + 6.6, z1 - 1), LIME)
        m.box(x + 0.4, F + 6.6, z - 0.95, x + 1.6, F + 7.35, z + 0.04, STONE, "b")
        m.box(x + 0.32, F + 7.35, z - 1.05, x + 1.68, F + 7.52, z + 0.14, COPING)
    m.box(59.6, F - 1, bow(60) - 3, 62.4, F + 5.6, bow(60) + 0.6, STONE, "b")
    m.box(59.4, F + 5.6, bow(60) - 3.2, 62.6, F + 5.9, bow(60) + 0.8, COPING)

    # Behind the wall and to the left.
    m.box(4, F, -19, 20, F + 5.6, -8, LIME, "bt")
    m.gable(3.2, 20.8, -19.8, -7.2, F + 5.6, 4.6, "x")
    m.dome(29, F + 4.2, -14, 6.4)
    m.box(-46, F - 1, -21, -18, F + 4.6, -9, LIME, "bt")
    m.box(-46.1, F - 1, -21, -18, F + 1.1, -8.88, STONE, "b")
    m.gable(-47, -17.4, -22, -8, F + 4.5, 5.2, "x")
    for k in range(5):
        x = -43 + k * 5.4
        m.box(x, F + 5.6, -11.4, x + 1.9, F + 7.2, -9.2, LIME, "bt")
        m.gable(x - 0.35, x + 2.25, -12.6, -8.85, F + 7.2, 1.15, "z")
        m.quad((x + 0.4, F + 5.9, -9.17), (x + 1.5, F + 5.9, -9.17), (x + 1.5, F + 6.95, -9.17), (x + 0.4, F + 6.95, -9.17), GLASS,
               [(0, 0), (1, 0), (1, 1), (0, 1)], 0.8)
        m.box(x + 0.92, F + 5.9, -9.17, x + 0.98, F + 6.95, -9.11, WOOD, "k")
        m.arch(x + 1, F + 0.9, -8.86, 1.4, 2.5, 0.9)
        m.beam((x - 1.9, F + 2.6, -8.7), (x - 1.9, F + 2.95, -8.7), 0.22, IRON)

    # Terrace, stair to the water, retaining wall.
    m.box(-27, F - 0.7, 3.4, 62, F + 0.02, 6.2, PAVE, "kb")
    m.quad((-27, F + 0.02, 3.4), (62, F + 0.02, 3.4), (62, F + 0.02, -4), (-27, F + 0.02, -1), PAVE)
    m.box(-27, F + 0.02, 5.9, 12.6, F + 0.42, 6.25, STONE, "b")
    m.box(17.6, F + 0.02, 5.9, 62, F + 0.42, 6.25, STONE, "b")
    z = 6.3
    while z < shoreline(15) - 2:
        y = float(ground(15, z))
        m.box(13.5, y - 0.5, z, 16.7, y + 0.16, z + 0.62, COPING, "kb")
        z += 0.6
    for x in (13.2, 16.75):
        zz = 6.3
        while zz < shoreline(15) - 2:
            y0, y1 = float(ground(15, zz)), float(ground(15, zz + 2.4))
            m.beam((x + 0.12, y0 + 0.25, zz), (x + 0.12, y1 + 0.25, zz + 2.4), 0.34, STONE)
            zz += 2.4
    x = -64.0
    while x < 76:
        if not 11.6 < x < 17.8:
            y = float(ground(x + 1, 27))
            m.box(x, y - 0.6, 26.7, x + 2, y + 0.55, 27.25, STONE, "kb")
            m.box(x, y + 0.55, 26.6, x + 2, y + 0.68, 27.35, COPING, "kb")
        x += 2
    return m


ARBOUR = (-12.0, 55.0)


def arbour():
    """Thatched arbour on stilts over the water, with its walkway to the bank."""
    m, (AX, AZ) = Mason(), ARBOUR
    N = 8
    P = lambda a, r, y: (AX + math.cos(a) * r, y, AZ + math.sin(a) * r)
    ang = [2 * math.pi * k / N + math.pi / N for k in range(N)]
    for k, a in enumerate(ang):
        b = ang[(k + 1) % N]
        m.beam(P(a, 3.8, 1.9), P(a, 3.8, 5.3), 0.24, WOOD)
        m.beam(P(a, 3.4, -1.6), P(a, 3.8, 2.0), 0.26, WOOD)
        m.beam(P(a, 3.5, -0.6), P(b, 3.7, 1.7), 0.13, WOOD)
        m.beam(P(b, 3.5, -0.6), P(a, 3.7, 1.7), 0.13, WOOD)
        if k != 5:  # the side the walkway comes in by
            for y in (3.15, 2.45):
                m.beam(P(a, 3.8, y), P(b, 3.8, y), 0.12, WOOD)
            for t in (0.0, 0.5):
                c, d = np.array(P(a, 3.8, 0)), np.array(P(b, 3.8, 0))
                p, q = c + (d - c) * t, c + (d - c) * (t + 0.5)
                m.beam((p[0], 2.45, p[2]), (q[0], 3.15, q[2]), 0.07, WOOD)
                m.beam((q[0], 2.45, q[2]), (p[0], 3.15, p[2]), 0.07, WOOD)
        m.beam(P(a, 3.8, 5.2), P(b, 3.8, 5.2), 0.2, WOOD)
        m.beam(P(a, 3.8, 4.4), tuple(np.array(P(a, 3.8, 5.2)) + (np.array(P(b, 3.8, 5.2)) - np.array(P(a, 3.8, 5.2))) * 0.22), 0.11, WOOD)
        m.tri((AX, 2.02, AZ), P(b, 4.15, 2.02), P(a, 4.15, 2.02), WOOD)
        m.quad(P(b, 4.15, 1.78), P(a, 4.15, 1.78), P(a, 4.15, 2.02), P(b, 4.15, 2.02), WOOD)
    S = 28
    tiers = [((5.7, 4.75), (3.55, 6.45)), ((3.95, 6.3), (1.75, 7.75)), ((2.15, 7.6), (0.06, 9.35))]
    for (r0, y0), (r1, y1) in tiers:
        L = math.hypot(r0 - r1, y1 - y0)
        for k in range(S):
            a, b = 2 * math.pi * k / S, 2 * math.pi * (k + 1) / S
            u0, u1 = a * 4.5, b * 4.5
            m.quad(P(b, r0, y0), P(a, r0, y0), P(a, r1, y1), P(b, r1, y1), THATCH, [(u1, 0), (u0, 0), (u0, L), (u1, L)])
            m.quad(P(b, r0 - 0.12, y0 - 0.3), P(a, r0 - 0.12, y0 - 0.3), P(a, r0, y0), P(b, r0, y0), THATCH, [(u1, 0), (u0, 0), (u0, 0.3), (u1, 0.3)])
            m.quad(P(a, r0 - 0.12, y0 - 0.3), P(b, r0 - 0.12, y0 - 0.3), P(b, 0.5, y0 + 0.9), P(a, 0.5, y0 + 0.9), WOOD)
    # Walkway.
    z = float(shoreline(AX)) - 3
    m.box(AX - 1.0, 1.72, z, AX + 1.0, 1.92, AZ - 3.6, WOOD, "k")
    while z < AZ - 3.6:
        for s in (-1, 1):
            m.beam((AX + s * 0.95, -1, z), (AX + s * 0.95, 2.95, z), 0.14, WOOD)
            m.beam((AX + s * 0.95, 2.9, z), (AX + s * 0.95, 2.9, min(z + 2.2, AZ - 3.6)), 0.09, WOOD)
        z += 2.2
    return m
