"""Trees for the valley, seen from a hill: colour and normal of sixteen
plants from the visitor's height, on one sheet. The page lights them by the hour.

    python impostors.py ../../src/installation/assets/trees.webp ../../src/installation/assets/trees-normal.webp

Then `crowns.py` evens the light across the crowns, once.
"""

import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import look  # noqa: E402
import plants  # noqa: E402
import stage  # noqa: E402

CELL, COLS, ROWS, PITCH = 256, 4, 4, math.radians(24)
OUT, OUTN = sys.argv[1], sys.argv[2]

bpy.ops.wm.read_factory_settings(use_empty=True)
G = look.garden()
s = bpy.context.scene
w = bpy.data.worlds.new("even")
s.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
stage.engine(48, False)


def vine(seed):
    """Two metres of a trellised row in July: posts, wires hidden in leaf, shoots on top."""
    g = plants.Grower(seed)
    n = 5200
    x = g.r.uniform(-1.35, 1.35, n)
    z = 0.55 + 1.35 * g.r.beta(1.6, 1.2, n) + 0.16 * np.sin(x * 5 + seed) * g.r.random(n)
    y = g.r.normal(0, 0.2, n) * (1.2 - 0.35 * z)
    at = np.stack([x, y, z], 1)
    g.leaves(at, np.stack([x * 0, np.sign(y), x * 0 + 0.7], 1), 0.17, 0.95, droop=0.7)
    for k in range(9):
        a = np.array([[g.r.uniform(-1.2, 1.2), 0, 1.6]])
        b = a + [[g.r.normal(0, 0.25), g.r.normal(0, 0.12), g.r.uniform(0.3, 0.7)]]
        t = g.r.random((26, 1))
        g.leaves(a + (b - a) * t + g.r.normal(0, 0.03, (26, 3)), np.tile([0, 0, 1.0], (26, 1)), 0.13, 0.9)
    for x0 in (-1.0, 0.0, 1.0):
        g.tube(np.array([[x0, 0, 0.0]]), np.array([[x0 + 0.05, 0, 0.75]]), np.array([0.045]), np.array([0.035]), 6)
    return g.mesh(f"vine{seed}", G["mulberry"])


def clump(seed, blades, height, spread):
    """A sward patch a couple of metres across, long grass gone to seed at its heart."""
    return plants.tuft(seed, G["grass"], blades=blades, height=height, spread=spread)


B = lambda k, **a: plants.broadleaf(k, G["wood"], count=22000, leaf=0.32, **a)
SHEET = [
    B(0, spread=4.6, height=11, lumps=0.2), B(1, spread=3.9, height=12.5, lumps=0.26), B(2, spread=5.2, height=9.5, lumps=0.16), B(3, spread=3.4, height=9, lumps=0.3),
    plants.poplar(11, G["wood"]), plants.pine(12, G["pine"]), plants.willow(1, G["willow"]), plants.globe(5, G["globe"], count=16000, leaf=0.09),
    vine(1), vine(2), plants.reeds(3, G["reed"], 40), plants.cypress(4, G["cypress"], count=18000),
    B(21, spread=2.6, height=3.6, clear=0.1, lumps=0.34), B(22, spread=3.4, height=2.9, clear=0.05, lumps=0.3), clump(3, 520, 0.7, 0.45), clump(4, 420, 0.5, 0.55),
]
cam = bpy.data.cameras.new("c")
cam.type = "ORTHO"
c = stage.obj("c", cam)
s.camera = c
s.render.resolution_x = s.render.resolution_y = CELL
fwd = Vector((0, math.cos(PITCH), -math.sin(PITCH)))
c.rotation_euler = fwd.to_track_quat("-Z", "Y").to_euler()
R = np.array(c.rotation_euler.to_matrix())


def _facing(n):
    v = n.add("ShaderNodeVectorTransform", {0: n.add("ShaderNodeNewGeometry", out=1)}, vector_type="NORMAL", convert_from="WORLD", convert_to="CAMERA")
    v = n.add("ShaderNodeVectorMath", {0: v, 1: (0.5, 0.5, -0.5)}, operation="MULTIPLY")
    n.out(n.add("ShaderNodeEmission", {"Color": n.add("ShaderNodeVectorMath", {0: v, 1: (0.5, 0.5, 0.5)}, operation="ADD")}))


facing = look.material("facing", _facing)
sheet = np.zeros((ROWS * CELL, COLS * CELL, 4), np.float32)
normal = np.zeros((ROWS * CELL, COLS * CELL, 3), np.float32)
size = []
for k, me in enumerate(SHEET):
    o = stage.obj(f"p{k}", me)
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", v)
    v = v.reshape(-1, 3)
    p = v @ R  # into camera axes
    x = np.abs(p[:, 0]).max()
    y0, y1 = p[:, 1].min(), p[:, 1].max()
    # The foot of the plant sits on the bottom edge of its cell, in the middle.
    span = max(2 * x, y1 - y0) * 1.04
    cam.ortho_scale = span
    mid = R @ np.array([0, y0 + span / 2 - 0.02 * span, 0]) - np.array(fwd) * 60
    c.location = mid
    cam.clip_end = 300
    size.append(round(float(span), 2))
    a = {}
    for what in ("light", "normal"):
        s.view_layers[0].material_override = facing if what == "normal" else None
        s.cycles.use_denoising = what == "light"
        a[what] = stage.shoot("/tmp/impostor.exr")
    r, q = k // COLS, k % COLS
    al = a["light"][..., 3:4]
    un = lambda t: np.where(al > 1e-3, t[..., :3] / np.maximum(al, 1e-3), 0)
    hole = al[..., 0] < 0.1
    i = ndimage.distance_transform_edt(hole, return_distances=False, return_indices=True)
    col, nor = un(a["light"])[i[0], i[1]], un(a["normal"])[i[0], i[1]]
    # Leaf normals are noise at this size; lean them on the crown's own roundness.
    body = ndimage.binary_fill_holes(ndimage.gaussian_filter(al[..., 0], 3) > 0.35)
    deep = ndimage.distance_transform_edt(body)
    t = np.clip(deep / (deep.max() + 1e-6), 0, 1)
    dome = ndimage.gaussian_filter(np.sqrt(t * (2 - t)), 5) * deep.max()
    gy, gx = np.gradient(dome)
    round_n = np.stack([-gx, gy, np.full_like(gx, 0.8)], -1)
    round_n /= np.linalg.norm(round_n, axis=-1, keepdims=True)
    n = (nor * 2 - 1) * 0.55 + round_n
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-6
    sheet[r * CELL : (r + 1) * CELL, q * CELL : (q + 1) * CELL] = np.concatenate([col, al], -1)
    normal[r * CELL : (r + 1) * CELL, q * CELL : (q + 1) * CELL] = n * 0.5 + 0.5
    bpy.data.objects.remove(o)

top = np.percentile(sheet[..., :3][sheet[..., 3] > 0.5], 99.7)
c8 = np.clip(sheet[..., :3] / top, 0, 1)
c8 = np.where(c8 <= 0.0031308, c8 * 12.92, 1.055 * c8 ** (1 / 2.4) - 0.055)
Image.fromarray((np.dstack([c8, np.clip(sheet[..., 3], 0, 1)]) * 255 + 0.5).astype(np.uint8)).save(OUT, quality=88, alpha_quality=92, method=5)
Image.fromarray((np.clip(normal, 0, 1) * 255 + 0.5).astype(np.uint8)).save(OUTN, quality=88, method=5)
print("metres across", size, "gain", round(float(top), 4), os.path.getsize(OUT), os.path.getsize(OUTN))
