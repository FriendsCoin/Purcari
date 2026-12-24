"""Plants grown from rules: branches by space colonisation, leaves as real quads.

Every function returns a Blender mesh in metres with its foot at the origin. The
estate instances a handful of these, so a wood of six hundred trees costs a dozen.
"""

import bpy
import numpy as np
from scipy.spatial import cKDTree


class Grower:
    def __init__(self, seed):
        self.r = np.random.default_rng(seed)
        self.v, self.f, self.tint, self.mat = [], [], [], []
        self.n = 0

    # -- raw geometry -------------------------------------------------------
    def quads(self, corners, tint, mat):
        """corners: (N, 4, 3); tint: (N,)"""
        k = len(corners)
        self.v.append(corners.reshape(-1, 3))
        self.f.append(np.arange(self.n, self.n + 4 * k).reshape(-1, 4))
        self.tint.append(np.repeat(tint, 4))
        self.mat.append(np.full(k, mat))
        self.n += 4 * k

    def tube(self, a, b, ra, rb, sides=5):
        """Tapered tubes from a to b; all arguments are arrays of length N."""
        d = b - a
        d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        up = np.where(np.abs(d[:, 2:3]) > 0.9, [[1.0, 0, 0]], [[0, 0, 1.0]])
        u = np.cross(d, up)
        u /= np.linalg.norm(u, axis=1, keepdims=True) + 1e-9
        w = np.cross(d, u)
        for k in range(sides):
            t0, t1 = 2 * np.pi * k / sides, 2 * np.pi * (k + 1) / sides
            o0 = np.cos(t0) * u + np.sin(t0) * w
            o1 = np.cos(t1) * u + np.sin(t1) * w
            q = np.stack(
                [a + o0 * ra[:, None], a + o1 * ra[:, None], b + o1 * rb[:, None], b + o0 * rb[:, None]], 1
            )
            self.quads(q, self.r.uniform(0.7, 1.0, len(a)), 0)

    def leaves(self, at, face, size, aspect=0.55, tint=None, droop=0.0):
        """Kite-shaped leaves at points, loosely facing `face`."""
        n = len(at)
        nrm = face + self.r.normal(0, 0.75, (n, 3))
        nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-9
        t = self.r.normal(0, 1, (n, 3)) + np.array([0, 0, -droop])
        t -= (t * nrm).sum(1, keepdims=True) * nrm
        t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
        s = np.cross(nrm, t)
        L = size * self.r.uniform(0.7, 1.35, n)[:, None]
        fold = nrm * L * 0.16
        q = np.stack([at, at + t * L * 0.45 + s * L * aspect * 0.5 + fold, at + t * L,
                      at + t * L * 0.45 - s * L * aspect * 0.5 + fold], 1)
        self.quads(q, self.r.uniform(0.6, 1.25, n) if tint is None else tint, 1)

    # -- growth -------------------------------------------------------------
    def colonise(self, targets, trunk, step, reach, kill, rounds=140):
        nodes = [np.array(p, float) for p in trunk]
        parent = [-1] + list(range(len(trunk) - 1))
        alive = np.ones(len(targets), bool)
        for _ in range(rounds):
            if not alive.any():
                break
            P = np.array(nodes)
            T = targets[alive]
            d, i = cKDTree(P).query(T)
            near = d < reach
            if not near.any():
                break
            pull = np.zeros_like(P)
            u = (T[near] - P[i[near]]) / (d[near, None] + 1e-9)
            np.add.at(pull, i[near], u)
            hit = np.unique(i[near])
            dirs = pull[hit]
            dirs /= np.linalg.norm(dirs, axis=1, keepdims=True) + 1e-9
            dirs += self.r.normal(0, 0.18, dirs.shape)
            new = P[hit] + dirs * step
            base = len(nodes)
            nodes.extend(new)
            parent.extend(hit.tolist())
            dn, _ = cKDTree(new).query(targets)
            alive &= dn > kill
            if len(nodes) > 9000 or len(nodes) == base:
                break
        P, par = np.array(nodes), np.array(parent)
        w = np.zeros(len(P))
        kids = np.bincount(par[par >= 0], minlength=len(P))
        w[kids == 0] = 1
        for k in range(len(P) - 1, 0, -1):
            w[par[k]] += w[k]
        return P, par, w

    def wood(self, P, par, w, r0, power=0.42, thin=0.004):
        rad = np.maximum(r0 * (w / w[0]) ** power, thin)
        k = np.arange(1, len(P))
        thick = rad[k] > r0 * 0.12
        for sel, sides in ((k[thick], 7), (k[~thick], 3)):
            if len(sel):
                self.tube(P[par[sel]], P[sel], rad[par[sel]] * 0.96, rad[sel], sides)
        return rad

    def mesh(self, name, materials):
        m = bpy.data.meshes.new(name)
        v, f = np.concatenate(self.v), np.concatenate(self.f)
        m.vertices.add(len(v))
        m.vertices.foreach_set("co", v.astype(np.float32).ravel())
        m.loops.add(f.size)
        m.loops.foreach_set("vertex_index", f.astype(np.int32).ravel())
        m.polygons.add(len(f))
        m.polygons.foreach_set("loop_start", np.arange(0, f.size, 4, dtype=np.int32))
        m.polygons.foreach_set("material_index", np.concatenate(self.mat).astype(np.int32))
        a = m.attributes.new("tint", "FLOAT", "POINT")
        a.data.foreach_set("value", np.concatenate(self.tint).astype(np.float32))
        for mat in materials:
            m.materials.append(mat)
        m.update(calc_edges=True)
        return m


def in_crown(r, n, shape):
    """Points in a lumpy ellipsoid; shape = (rx, ry, rz, z0, lumps)."""
    rx, ry, rz, z0, lumps = shape
    p = r.normal(0, 1, (n, 3))
    p /= np.linalg.norm(p, axis=1, keepdims=True)
    ph = r.uniform(0, 6.28, 6)
    bump = 1 + lumps * (np.sin(p[:, 0] * 4.1 + ph[0]) * np.sin(p[:, 1] * 3.7 + ph[1])
                        + 0.6 * np.sin(p[:, 2] * 6.3 + ph[2]) * np.sin(p[:, 0] * 7.1 + ph[3]))
    q = p * (r.uniform(0.12, 1, n) ** 0.45)[:, None] * bump[:, None]
    return q * [rx, ry, rz] + [0, 0, z0]


def broadleaf(seed, mats, height=11.0, spread=4.6, clear=2.2, leaf=0.2, count=42000, lumps=0.2):
    g = Grower(seed)
    rz = (height - clear) / 2
    T = in_crown(g.r, 1500, (spread, spread, rz, clear + rz, lumps))
    lean = g.r.normal(0, 0.25, 2)
    trunk = [(lean[0] * t * t, lean[1] * t * t, t * clear * 1.15) for t in np.linspace(0, 1, 7)]
    P, par, w = g.colonise(T, trunk, height * 0.035, height * 0.6, height * 0.05)
    g.wood(P, par, w, height * 0.026)
    twig = np.where(w <= 5)[0]
    pick = g.r.choice(twig, count)
    at = P[pick] + g.r.normal(0, height * 0.021, (count, 3))
    out = at - [0, 0, clear + rz * 0.7]
    out /= np.linalg.norm(out, axis=1, keepdims=True) + 1e-9
    g.leaves(at, out * 0.7 + [0, 0, 0.6], leaf, tint=None, droop=0.5)
    return g.mesh(f"broadleaf{seed}", mats)


def globe(seed, mats, count=34000, leaf=0.062, squash=0.86):
    """A clipped shrub of radius one: leaves crowd the shell, the inside is bare."""
    g = Grower(seed)
    T = in_crown(g.r, 700, (0.95, 0.95, 0.95 * squash, squash * 0.98, 0.05))
    P, par, w = g.colonise(T, [(0, 0, 0), (0, 0, 0.12), (0, 0, 0.24)], 0.07, 1.4, 0.1)
    g.wood(P, par, w, 0.05)
    d = g.r.normal(0, 1, (count, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    a, b, c = d[:, 0], d[:, 1], d[:, 2]
    lump = (1 + 0.085 * np.sin(a * 4 + seed) * np.sin(b * 3.6 + seed * 2) + 0.06 * np.sin(c * 7 + a * 5 + seed)
            + 0.045 * np.sin(b * 11 + c * 6) * np.sin(a * 10 + seed))
    rad = (1 - np.abs(g.r.normal(0, 0.085, count)) + 0.05 * (g.r.random(count) < 0.06)) * lump
    at = d * rad[:, None] * [1, 1, squash] + [0, 0, squash * 0.98]
    keep = at[:, 2] > 0.02
    g.leaves(at[keep], d[keep] + [0, 0, 0.35], leaf)
    return g.mesh(f"globe{seed}", mats)


def cypress(seed, mats, height=6.4, radius=0.72, count=36000):
    g = Grower(seed)
    z = g.r.uniform(0.02, 1, count) ** 0.9
    prof = np.sin(np.clip(z * 1.02, 0, 1) ** 0.62 * np.pi) ** 0.62 * (1 - 0.35 * z)
    a = g.r.uniform(0, 6.283, count)
    r = radius * prof * (1 - np.abs(g.r.normal(0, 0.14, count))) * (1 + 0.1 * np.sin(a * 5 + z * 23 + seed))
    at = np.stack([np.cos(a) * r, np.sin(a) * r, z * height], 1)
    out = np.stack([np.cos(a), np.sin(a), np.full(count, 0.5)], 1)
    n = len(at)
    t = out * 0.35 + [0, 0, 1.0] + g.r.normal(0, 0.22, (n, 3))
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    s = np.cross(t, out)
    s /= np.linalg.norm(s, axis=1, keepdims=True) + 1e-9
    L = 0.17 * g.r.uniform(0.6, 1.3, n)[:, None]
    q = np.stack([at, at + t * L * 0.5 + s * L * 0.2, at + t * L, at + t * L * 0.5 - s * L * 0.2], 1)
    g.quads(q, g.r.uniform(0.55, 1.2, n), 1)
    z = np.linspace(0, height * 0.9, 9)
    P = np.stack([z * 0, z * 0, z], 1)
    g.tube(P[:-1], P[1:], np.linspace(0.09, 0.02, 8), np.linspace(0.08, 0.015, 8))
    return g.mesh(f"cypress{seed}", mats)


def mulberry(seed, mats, clear=2.0, spread=1.7):
    """The umbrella trees along the wall: a stem, a cap, and shoots that hang."""
    g = Grower(seed)
    T = in_crown(g.r, 500, (spread, spread, 0.55, clear + 0.55, 0.12))
    P, par, w = g.colonise(T, [(0, 0, z) for z in np.linspace(0, clear * 1.02, 8)], 0.13, 2.4, 0.16)
    g.wood(P, par, w, 0.085)
    twig = np.where(w <= 4)[0]
    n = 9000
    at = P[g.r.choice(twig, n)] + g.r.normal(0, 0.12, (n, 3))
    g.leaves(at, np.tile([0, 0, 1.0], (n, 1)), 0.17, 0.8, droop=0.7)
    tips = P[g.r.choice(twig, 420)]
    edge = np.linalg.norm(tips[:, :2], axis=1) > spread * 0.5
    for p in tips[edge]:
        k = g.r.integers(9, 22)
        out = p[:2] / (np.linalg.norm(p[:2]) + 1e-9)
        t = np.linspace(0, 1, k)
        drop = g.r.uniform(0.5, 1.15)
        q = np.stack([p[0] + out[0] * t * 0.3, p[1] + out[1] * t * 0.3, p[2] - drop * t**1.5], 1)
        g.leaves(q + g.r.normal(0, 0.04, q.shape), np.tile([*out, 0.5], (k, 1)), 0.16, 0.8, droop=1.4)
    return g.mesh(f"mulberry{seed}", mats)


def willow(seed, mats, height=9.5, spread=5.2):
    g = Grower(seed)
    T = in_crown(g.r, 900, (spread * 0.8, spread * 0.8, height * 0.27, height * 0.7, 0.16))
    trunk = [(0.25 * np.sin(z), 0.2 * z / 3, z) for z in np.linspace(0, height * 0.33, 8)]
    P, par, w = g.colonise(T, trunk, 0.34, height * 0.7, 0.5)
    g.wood(P, par, w, 0.3)
    twig = np.where(w <= 6)[0]
    starts = P[g.r.choice(twig, 1500)]
    at, face = [], []
    for p in starts:
        room = p[2] - g.r.uniform(0.3, 2.6)
        if room < 0.6:
            continue
        L = min(room, g.r.uniform(1.4, 5.4))
        k = int(L / 0.085)
        t = np.linspace(0, 1, k)
        out = p[:2] / (np.linalg.norm(p[:2]) + 1e-9)
        swing = g.r.uniform(0.15, 0.7) * np.sin(t * 1.7)
        at.append(np.stack([p[0] + out[0] * swing, p[1] + out[1] * swing, p[2] - L * t], 1))
        face.append(np.tile([*out, 0.35], (k, 1)))
    at, face = np.concatenate(at), np.concatenate(face)
    g.leaves(at + g.r.normal(0, 0.035, at.shape), face, 0.19, 0.24, droop=2.6)
    return g.mesh(f"willow{seed}", mats)


def poplar(seed, mats, height=17.0):
    return broadleaf(seed, mats, height=height, spread=1.7, clear=1.6, leaf=0.17, count=30000, lumps=0.12)


def pine(seed, mats, height=12.0):
    g = Grower(seed)
    z = np.linspace(0, height, 24)
    P = np.stack([0.12 * np.sin(z * 0.7), 0 * z, z], 1)
    g.tube(P[:-1], P[1:], np.linspace(0.2, 0.03, 23), np.linspace(0.19, 0.02, 23), 7)
    at, face = [], []
    for h in np.arange(height * 0.22, height * 0.98, 0.34):
        reach = (1 - (h / height)) ** 0.75 * 3.3 + 0.25
        for a in g.r.uniform(0, 6.283, 7):
            L = reach * g.r.uniform(0.7, 1.1)
            t = np.linspace(0.08, 1, int(8 + L * 7))
            p = np.stack([np.cos(a) * t * L, np.sin(a) * t * L, h + 0.16 * L * t - 0.3 * L * t * t], 1)
            g.tube(p[:-1], p[1:], np.full(len(t) - 1, 0.018), np.full(len(t) - 1, 0.012), 3)
            q = np.repeat(p, 13, 0) + g.r.normal(0, 0.085 + 0.02 * L, (len(p) * 13, 3))
            at.append(q)
            face.append(np.tile([np.cos(a) * 0.3, np.sin(a) * 0.3, 1.0], (len(q), 1)))
    at, face = np.concatenate(at), np.concatenate(face)
    g.leaves(at, face, 0.2, 0.2)
    return g.mesh(f"pine{seed}", mats)


def ribbon(g, base, heading, height, lean, width, segs, tint, mat=1):
    """A blade that rises and arches over."""
    t = np.linspace(0, 1, segs + 1)
    x = base[0] + np.cos(heading) * lean * t**2.2
    y = base[1] + np.sin(heading) * lean * t**2.2
    z = base[2] + height * (t - 0.22 * (lean / max(height, 1e-3)) * t**3)
    c = np.stack([x, y, z], 1)
    s = np.array([-np.sin(heading), np.cos(heading), 0]) * width * 0.5
    w = np.sin(np.clip(1 - t, 0.02, 1) ** 0.6 * np.pi * 0.5)[:, None]
    q = np.stack([c[:-1] - s * w[:-1], c[:-1] + s * w[:-1], c[1:] + s * w[1:], c[1:] - s * w[1:]], 1)
    g.quads(q, np.full(segs, tint), mat)
    return c


def reeds(seed, mats, stalks=46):
    """A clump of common reed about a metre and a half across, some in plume."""
    g = Grower(seed)
    for _ in range(stalks):
        b = [*g.r.normal(0, 0.5, 2), -0.4]
        h = g.r.uniform(1.7, 3.2)
        a = g.r.uniform(0, 6.283)
        c = ribbon(g, b, a, h, g.r.uniform(0.05, 0.45), 0.028, 6, g.r.uniform(0.8, 1.2), 0)
        for k in range(1, 6):
            ribbon(g, c[k], a + g.r.normal(0, 1.4), g.r.uniform(0.25, 0.6), g.r.uniform(0.3, 0.75), 0.05, 5,
                   g.r.uniform(0.6, 1.25))
        if g.r.random() < 0.55:
            n = 70
            t = g.r.uniform(0, 1, n)
            p = c[-1] + np.stack([np.cos(a) * t * 0.14, np.sin(a) * t * 0.14, t * 0.36 - 0.1], 1)
            g.leaves(p + g.r.normal(0, 0.028, (n, 3)), np.tile([0, 0, 0.4], (n, 1)), 0.1, 0.22,
                     tint=np.full(n, 1.9), droop=1.2)
    return g.mesh(f"reeds{seed}", mats)


def tuft(seed, mats, blades=16, height=0.2, spread=0.16):
    g = Grower(seed)
    for _ in range(blades):
        ribbon(g, [*g.r.normal(0, spread, 2), -0.02], g.r.uniform(0, 6.283), height * g.r.uniform(0.5, 1.3),
               g.r.uniform(0.02, height * 0.8), 0.022, 3, g.r.uniform(0.6, 1.3))
    return g.mesh(f"tuft{seed}", mats)


def bloom(seed, mats, heads=26):
    """Lavender-like: grey-green stems, coloured tips."""
    g = Grower(seed)
    for _ in range(heads):
        a = g.r.uniform(0, 6.283)
        c = ribbon(g, [*g.r.normal(0, 0.14, 2), 0], a, g.r.uniform(0.25, 0.5), g.r.uniform(0.05, 0.25), 0.018, 3,
                   g.r.uniform(0.7, 1.1))
        n = 12
        p = c[-1] + np.stack([np.zeros(n), np.zeros(n), np.linspace(-0.1, 0.05, n)], 1)
        k = len(g.mat)
        g.leaves(p + g.r.normal(0, 0.012, (n, 3)), np.tile([0, 0, 0.5], (n, 1)), 0.05, 0.7)
        g.mat[k] = np.full(n, 2)
    return g.mesh(f"bloom{seed}", mats)
