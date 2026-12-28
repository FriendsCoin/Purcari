"""The estate at dusk as one Cycles scene, and what the web needs cut out of it.

    python stage.py preview OUT            quick look, both lights together
    python stage.py all OUT [--final]      every layer, written as .npy + layout.json

Two lights are rendered apart, `sky` and `lamps`, so the page can still turn the
clock: it multiplies one by the hour and the other by the dark.
"""

import json
import math
import os
import sys
import time

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import house  # noqa: E402
import look  # noqa: E402
import plants  # noqa: E402
from house import FLOOR, ground, shoreline  # noqa: E402

SCALE = 0.62
EYE = np.array([2.0, 4.3, 71.0]) / SCALE
LON, LAT = 58.0, (-7.6, 13.4)  # degrees either side of straight ahead; below, above
STAIR, WALKWAY = 15.0, house.ARBOUR[0]


def B(p):
    """Scene axes to Blender's."""
    p = np.asarray(p, float)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


# ---------------------------------------------------------------- scene basics


def obj(name, data, at=(0, 0, 0), rot=0.0, scale=1.0):
    o = bpy.data.objects.new(name, data)
    o.location = B(at)
    o.rotation_euler = (0, 0, rot)
    o.scale = (scale,) * 3 if np.isscalar(scale) else scale
    bpy.context.scene.collection.objects.link(o)
    return o


def mason_mesh(name, m, mats, keep=None):
    idx = range(len(m.f)) if keep is None else keep
    v, f, mat, uv, warm = [], [], [], [], []
    for i in idx:
        n = len(v)
        for k in m.f[i]:
            v.append(m.v[k])
            uv.append(m.uv[k])
            warm.append(m.warm[i])
        f.append(tuple(range(n, len(v))))
        mat.append(m.m[i])
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in B(np.array(v))], [], f)
    me.polygons.foreach_set("material_index", np.array(mat, np.int32))
    layer = me.uv_layers.new(name="metres")
    layer.data.foreach_set("uv", np.array(uv, np.float32).ravel())
    a = me.attributes.new("warm", "FLOAT", "POINT")
    a.data.foreach_set("value", np.array(warm, np.float32))
    for x in mats:
        me.materials.append(x)
    me.update()
    return me


def scatter(name, points, rot, scale, mesh, tilt=None):
    """Many copies of a mesh as one object, through geometry nodes."""
    me = bpy.data.meshes.new(name)
    n = len(points)
    me.vertices.add(n)
    me.vertices.foreach_set("co", B(points).astype(np.float32).ravel())
    e = np.zeros((n, 3), np.float32)
    e[:, 2] = rot
    if tilt is not None:
        e[:, :2] = tilt
    me.attributes.new("rot", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", e.ravel())
    me.attributes.new("size", "FLOAT", "POINT").data.foreach_set("value", np.asarray(scale, np.float32))
    src = bpy.data.objects.new(name + "_src", mesh)
    g = bpy.data.node_groups.new(name, "GeometryNodeTree")
    g.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    g.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    N, L = g.nodes, g.links
    i, o = N.new("NodeGroupInput"), N.new("NodeGroupOutput")
    inst, info = N.new("GeometryNodeInstanceOnPoints"), N.new("GeometryNodeObjectInfo")
    info.inputs["Object"].default_value = src
    pts = N.new("GeometryNodeMeshToPoints")
    r, s = N.new("GeometryNodeInputNamedAttribute"), N.new("GeometryNodeInputNamedAttribute")
    r.data_type, s.data_type = "FLOAT_VECTOR", "FLOAT"
    r.inputs["Name"].default_value, s.inputs["Name"].default_value = "rot", "size"
    e2r = N.new("FunctionNodeEulerToRotation")
    L.new(i.outputs[0], pts.inputs["Mesh"])
    L.new(pts.outputs[0], inst.inputs["Points"])
    L.new(info.outputs["Geometry"], inst.inputs["Instance"])
    L.new(r.outputs["Attribute"], e2r.inputs[0])
    L.new(e2r.outputs[0], inst.inputs["Rotation"])
    L.new(s.outputs["Attribute"], inst.inputs["Scale"])
    L.new(inst.outputs[0], o.inputs[0])
    ob = obj(name, me)
    ob.modifiers.new("scatter", "NODES").node_group = g
    return ob


def world():
    w = bpy.context.scene.world or bpy.data.worlds.new("dusk")
    bpy.context.scene.world = w
    w.use_nodes = True
    n = look.Nodes(w)
    d = n.xyz(n.add("ShaderNodeTexCoord", out=0))
    h = n.math("MAXIMUM", d[2], 0.0)
    flat = n.math("SQRT", n.math("ADD", n.math("MULTIPLY", d[0], d[0]), n.math("MULTIPLY", d[1], d[1])))
    west = n.math("ADD", n.math("MULTIPLY", n.math("DIVIDE", d[1], n.math("ADD", flat, 1e-4)), 0.5), 0.5)
    glow = n.math("MULTIPLY", n.math("POWER", west, 5.0), 0.8)
    c = n.mix(glow, (0.0922, 0.0804, 0.1542, 1), (0.521, 0.1206, 0.0703, 1))
    c = n.mix(n.ramp(h, 0.0, 0.24), c, (0.0174, 0.033, 0.1016, 1))
    c = n.mix(n.ramp(h, 0.14, 0.75), c, (0.0034, 0.0082, 0.0334, 1))
    below = n.math("GREATER_THAN", d[2], -0.02)
    bg = n.add("ShaderNodeBackground", {"Color": n.mix(below, (0.004, 0.006, 0.008, 1), c), "Strength": 1.0}, name="sky")
    w.node_tree.links.new(bg, w.node_tree.nodes.new("ShaderNodeOutputWorld").inputs[0])


# -------------------------------------------------------------------- planting


def build(rich):
    """Everything in the picture. Returns the layers the page takes apart."""
    r = np.random.default_rng(1945)
    mats, G = look.architecture(), look.garden()
    layers = {"sprites": [], "hill": [[], [], []], "ground": [], "reeds": [[], []], "arch": []}
    world()

    # Ground, cut where the layers are.
    def land(name, z0, z1, nx, nz, x0=-330, x1=330):
        X, Z = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(z0, z1, nz))
        Y = ground(X, Z)
        v = B(np.stack([X, Y, Z], -1).reshape(-1, 3))
        i = np.arange(nx * nz).reshape(nz, nx)
        f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        me = bpy.data.meshes.new(name)
        me.from_pydata(v.tolist(), [], f.tolist())
        me.attributes.new("bank", "FLOAT", "POINT").data.foreach_set(
            "value", house.smooth(-2.6, -1.2, Z - shoreline(X)).ravel().astype(np.float32))
        me.materials.append(G["soil"])
        me.polygons.foreach_set("use_smooth", np.ones(len(f), bool))
        return obj(name, me)

    layers["ground"].append(land("lawn", -24, 60, 420, 170, -150, 150))
    for k, (z0, z1) in enumerate(((-230, -106), (-106, -60), (-60, -24))):
        layers["hill"][k].append(land(f"hill{k}", z0, z1, 160, 40))
    water = bpy.data.meshes.new("pond")
    water.from_pydata(B([[-330, 0, 44], [-330, 0, 330], [330, 0, 330], [330, 0, 44]]).tolist(), [], [(0, 1, 2, 3)])
    wet = look.material("water", lambda n: n.surface(look.rgb("#1a2420"), None, 0.08))
    water.materials.append(wet)
    obj("pond", water)

    # Woods.
    trees = [plants.broadleaf(k, G["wood"], count=26000 if rich else 9000, leaf=0.24 if rich else 0.36, spread=s, height=h, lumps=u)
             for k, (s, h, u) in enumerate(((4.6, 11, 0.2), (3.9, 12.5, 0.26), (5.2, 10, 0.16), (3.4, 9.5, 0.3)))]
    pop, pin = plants.poplar(11, G["wood"]), plants.pine(12, G["pine"])
    pool = {**{f"b{k}": m for k, m in enumerate(trees)}, "poplar": pop, "pine": pin}
    spots = []
    for z in np.arange(-31, -205, -7.2):
        half = 165 - z * 1.05
        for x in np.arange(-half, half, 7.4):
            p = (x + r.normal(0, 2.3), z + r.normal(0, 2.2))
            if p[1] > -29 or r.random() < 0.07:
                continue
            kind = "pine" if r.random() < 0.13 and p[0] > -60 else "poplar" if p[0] < -70 and p[1] > -52 and r.random() < 0.6 else f"b{r.integers(4)}"
            spots.append((*p, kind, r.uniform(0.62, 1.18)))
    for band, (z0, z1) in enumerate(((-999, -106), (-106, -60), (-60, 0))):
        for kind, mesh in pool.items():
            s = [q for q in spots if z0 <= q[1] < z1 and q[2] == kind]
            if s:
                P = np.array([(q[0], ground(q[0], q[1]) - 0.4, q[1]) for q in s])
                layers["hill"][band].append(scatter(f"wood{band}{kind}", P, r.uniform(0, 6.28, len(s)), [q[3] for q in s], mesh))

    # Plants worth a card of their own.
    def plant(name, mesh, x, z, size, sink=0.05, dy=None):
        y = float(ground(x, z)) if dy is None else dy
        o = obj(name, mesh, (x, y - sink, z), r.uniform(0, 6.28), size)
        layers["sprites"].append((o, x, z))
        return o

    globes = [plants.globe(k, G["globe"], count=34000 if rich else 12000, leaf=0.062 if rich else 0.1) for k in range(4)]
    plum = plants.globe(7, G["plum"], count=26000 if rich else 9000, leaf=0.07 if rich else 0.11, squash=0.95)
    taken = []
    while len(taken) < 46:
        x, z = r.uniform(-66, 74), r.uniform(9.5, 41)
        size = r.uniform(1.15, 2.7)
        if abs(x - STAIR) < 4.2 + size or z > shoreline(x) - 5 or abs(z - 27) < size * 0.6 + 0.3:
            continue
        if -21 < x < 3 and size > 1.9 or -21 < x < 3 and z > 30:
            continue
        if any(math.hypot(x - a, z - b) < 1.05 * (size + c) for a, b, c in taken):
            continue
        taken.append((x, z, size))
        mesh = plum if r.random() < 0.13 else globes[r.integers(4)]
        o = plant(f"globe{len(taken)}", mesh, x, z, size)
        o.scale = (size * r.uniform(0.95, 1.2), size * r.uniform(0.95, 1.2), size * r.uniform(0.72, 1.02))
    cyps = [plants.cypress(k, G["cypress"], count=36000 if rich else 14000) for k in range(3)]
    for z in (8.6, 13.0, 17.6, 22.4, 30.2, 35.4):
        for x in (STAIR - 3.1, STAIR + 3.1):
            plant(f"cypress{x}{z}", cyps[r.integers(3)], x, z, r.uniform(0.86, 1.08))
    mul = [plants.mulberry(k, G["mulberry"]) for k in range(3)]
    for x in np.arange(21.5, 59, 6.2):
        plant(f"mulberry{x}", mul[r.integers(3)], x, 1.7, r.uniform(0.95, 1.12), 0, FLOOR)
    will = [plants.willow(k, G["willow"]) for k in range(2)]
    for x, z, s in ((-58, 37, 1.0), (-71, 30, 1.15), (49, 40.5, 0.72), (63, 35, 1.0), (77, 27, 1.1), (-41, 42.5, 0.6)):
        plant(f"willow{x}", will[r.integers(2)], x, z, s)
    for k, (x, z, s) in enumerate(((-29, 1.5, 0.8), (-39, -1, 0.95), (-53, -4, 1.1), (-66, 4, 1.05), (67, -5, 1.05), (79, 3, 1.15), (92, -8, 1.2), (-83, -6, 1.2))):
        plant(f"shade{k}", trees[k % 4], x, z, s)
    for k, (x, z, s) in enumerate(((-24.5, 9, 0.42), (64, 9.5, 0.5))):
        plant(f"pine{k}", pin, x, z, s)

    # Reeds along the bank, thinner by the stair and the walkway.
    clumps = [plants.reeds(k, G["reed"], 46 if rich else 26) for k in range(4)]
    for row, (a, b, n) in enumerate(((-1.1, 0.7, 330), (0.7, 2.9, 420))):
        x = r.uniform(-105, 110, n * 3)
        thick = 0.5 + 0.5 * np.sin(x * 0.19 + row) * np.sin(x * 0.067 + 2)
        ok = (np.abs(x - STAIR) > 4.5 + 2 * r.random(len(x))) & (np.abs(x - WALKWAY) > 2.0) & (r.random(len(x)) < 0.25 + 0.75 * thick)
        x = x[ok][:n]
        z = shoreline(x) + r.uniform(a, b, len(x))
        P = np.stack([x, np.maximum(ground(x, z), -0.25), z], 1)
        pickv = r.integers(0, 4, len(x))
        for k in range(4):
            s = pickv == k
            layers["reeds"][row].append(scatter(f"reeds{row}{k}", P[s], r.uniform(0, 6.28, s.sum()), r.uniform(0.62, 1.02, s.sum()) * (0.85 + 0.25 * thick[ok][:n][s]), clumps[k]))

    # Grass and beds.
    tufts = [plants.tuft(k, G["grass"], blades=20, height=h, spread=0.2) for k, h in enumerate((0.13, 0.19, 0.3))]
    n = 420000 if rich else 70000
    x = r.uniform(-112, 116, n)
    z = 6.5 + (r.random(n) ** 0.8) * 42
    keep = (z < shoreline(x) - 0.9) & (np.abs(x - STAIR) > 2.3) & (np.abs(z - 27) > 0.45)
    x, z = x[keep], z[keep]
    wild = np.clip(np.sin(x * 0.13 + 1) * np.sin(z * 0.21 + x * 0.05) * 0.5 + 0.5 + r.normal(0, 0.16, len(x)), 0, 0.999)
    kind = (wild * 3).astype(int)
    P = np.stack([x, ground(x, z), z], 1)
    for k in range(3):
        s = kind == k
        layers["ground"].append(scatter(f"grass{k}", P[s], r.uniform(0, 6.28, s.sum()), r.uniform(0.6, 1.3, s.sum()) * (1 if rich else 1.7), tufts[k]))
    flo = [plants.bloom(k, G["bloom"]) for k in range(2)]
    for k in range(2):
        x = np.concatenate([r.uniform(-25, 11, 170), r.uniform(19, 60, 170)])
        z = 7.7 + 0.9 * np.sin(x * 0.7 + k) * r.random(len(x)) + r.normal(0, 0.3, len(x))
        layers["ground"].append(scatter(f"bed{k}", np.stack([x, ground(x, z), z], 1), r.uniform(0, 6.28, len(x)), r.uniform(0.8, 1.6, len(x)), flo[k]))

    # Buildings.
    ch, ar = house.chateau(), house.arbour()
    m = house.Mason()
    for q in (ch, ar):
        o = len(m.v)
        m.v += q.v
        m.uv += q.uv
        m.f += [tuple(i + o for i in f) for f in q.f]
        m.m += q.m
        m.warm += q.warm
    m.split = len(ch.f)
    layers["mason"], layers["mats"] = m, mats
    layers["arch"].append(obj("arch", mason_mesh("arch", m, mats)))

    # Lamps.
    def lamp(at, power, size=0.12, color=(1.0, 0.56, 0.24), spot=None, aim=None):
        L = bpy.data.lights.new("lamp", "SPOT" if spot else "POINT")
        L.energy, L.color, L.shadow_soft_size = power * 3.2, color, size
        o = obj("lamp", L, at)
        if spot:
            L.spot_size, L.spot_blend = math.radians(spot), 0.9
            from mathutils import Vector

            o.rotation_euler = Vector(tuple(B(np.subtract(aim, at)))).to_track_quat("-Z", "Y").to_euler()
        return o

    lamps = []
    for x in np.arange(5.5, 58, 6.2):
        z = house.bow(x)
        lamps.append(lamp((x, FLOOR + 0.35, z + 1.5), 260, 0.1, spot=125, aim=(x, FLOOR + 6, z)))
    for x in (-17, -11):
        lamps.append(lamp((x, FLOOR + 0.3, 3.4), 620, 0.12, spot=62, aim=(x + (0.6 if x < -14 else -0.6), FLOOR + 13, 0)))
    for x in (-8.6, 0.4):
        lamps.append(lamp((x, FLOOR + 0.3, 2.6), 330, 0.12, spot=70, aim=(-4 + (x + 4) * 0.4, FLOOR + 9, -0.8)))
    lamps.append(lamp((-14, FLOOR + 4.7, 1.0), 95))
    lamps.append(lamp((-4, FLOOR + 3.0, 1.2), 85))
    for k in range(5):
        lamps.append(lamp((-44.9 + k * 5.4, FLOOR + 2.7, -8.2), 60))
    for x in (-50, -33, -22, -3, 7, 23, 37, 52, 66):
        lamps.append(lamp((x, float(ground(x, 28.2)) + 1.0, 28.2), 75, 0.08))
    for z in (10.8, 20, 32.5):
        for s in (-2.35, 2.35):
            lamps.append(lamp((STAIR + s, float(ground(STAIR, z)) + 0.7, z), 26, 0.06))
    lamps.append(lamp((house.ARBOUR[0], 4.7, house.ARBOUR[1]), 170, 0.1))
    layers["lamps"] = lamps
    layers["bulbs"] = [[-14, FLOOR + 4.7, 1.0, 1.5], [-4, FLOOR + 3.0, 1.2, 1.4], [house.ARBOUR[0], 4.7, house.ARBOUR[1], 2.4]]
    layers["bulbs"] += [[-44.9 + k * 5.4, FLOOR + 2.7, -8.2, 1.1] for k in range(5)]
    layers["bulbs"] += [[x, float(ground(x, 28.2)) + 1.0, 28.2, 1.7] for x in (-50, -33, -22, -3, 7, 23, 37, 52, 66)]
    layers["bulbs"] += [[STAIR + s, float(ground(STAIR, z)) + 0.7, z, 0.9] for z in (10.8, 20, 32.5) for s in (-2.35, 2.35)]

    moon = bpy.data.lights.new("moon", "SUN")
    moon.energy, moon.angle, moon.color = 0.42, math.radians(2), (0.62, 0.68, 1.0)
    from mathutils import Vector

    o = obj("moon", moon)
    o.rotation_euler = Vector(tuple(-B([-0.443, 0.727, 0.524]))).to_track_quat("-Z", "Y").to_euler()
    layers["moon"] = [o]
    return layers


# ------------------------------------------------------------------- rendering


def light(layers, which):
    sky, lamps = which in ("sky", "both"), which in ("lamps", "both")
    bpy.context.scene.world.node_tree.nodes["sky"].inputs["Strength"].default_value = 1.0 if sky else 0.0
    for o in layers["moon"]:
        o.hide_render = not sky
    for o in layers["lamps"]:
        o.hide_render = not lamps
    layers["mats"][house.GLASS].node_tree.nodes["power"].outputs[0].default_value = 6.0 if lamps else 0.0


def engine(samples, gpu):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    c = s.cycles
    c.samples, c.use_adaptive_sampling, c.adaptive_threshold = samples, True, 0.02
    c.use_denoising, c.denoiser = True, "OPENIMAGEDENOISE"
    c.max_bounces, c.diffuse_bounces, c.transmission_bounces, c.glossy_bounces, c.transparent_max_bounces = 6, 4, 4, 2, 4
    c.sample_clamp_indirect, c.caustics_reflective, c.caustics_refractive = 4.0, False, False
    s.render.film_transparent = True
    s.render.use_persistent_data = True
    s.view_settings.view_transform = "Raw"
    s.render.image_settings.file_format = "OPEN_EXR"
    s.render.image_settings.color_depth = "16"
    if gpu:
        p = bpy.context.preferences.addons["cycles"].preferences
        for kind in ("OPTIX", "CUDA"):
            try:
                p.compute_device_type = kind
                p.refresh_devices()
                use = [d for d in p.devices if d.type == kind]
                if use:
                    for d in p.devices:
                        d.use = d.type == kind
                    c.device = "GPU"
                    print("device", kind, [d.name for d in use], flush=True)
                    break
            except TypeError:
                continue


def panorama(ppd):
    s = bpy.context.scene
    cam = bpy.data.cameras.new("pano")
    cam.type = "PANO"
    cam.clip_end = 2000
    holder = cam if hasattr(cam, "panorama_type") else cam.cycles
    holder.panorama_type = "EQUIRECTANGULAR"
    holder.longitude_min, holder.longitude_max = math.radians(-LON), math.radians(LON)
    holder.latitude_min, holder.latitude_max = math.radians(LAT[0]), math.radians(LAT[1])
    o = obj("pano", cam, EYE)
    o.rotation_euler = (math.pi / 2, 0, 0)
    s.camera = o
    s.render.resolution_x, s.render.resolution_y = round(2 * LON * ppd), round((LAT[1] - LAT[0]) * ppd)


def frame(box=None):
    """Limit a render to (lon0, lon1, lat0, lat1); returns its pixel box, top-left origin."""
    s = bpy.context.scene
    W, H = s.render.resolution_x, s.render.resolution_y
    s.render.use_border = s.render.use_crop_to_border = box is not None
    if box is None:
        return 0, 0, W, H
    x0, x1 = (int(np.clip(round((v + LON) / (2 * LON) * W), 0, W)) for v in box[:2])
    y0, y1 = (int(np.clip(round((v - LAT[0]) / (LAT[1] - LAT[0]) * H), 0, H)) for v in box[2:])
    r = s.render
    r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = x0 / W, x1 / W, y0 / H, y1 / H
    return x0, H - y1, x1, H - y0


def shoot(path):
    s = bpy.context.scene
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path)
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(im.size[1], im.size[0], 4)[::-1]
    bpy.data.images.remove(im)
    os.remove(path)
    return a


def only(layers, show):
    """Everything still lights the scene; the camera sees only `show`."""
    show = set(o.name for o in show)
    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            o.visible_camera = o.name in show


def lonlat(p):
    d = np.asarray(p, float) - EYE
    return np.degrees(np.arctan2(d[..., 0], -d[..., 2])), np.degrees(np.arctan2(d[..., 1], np.hypot(d[..., 0], d[..., 2])))


def groups(layers, gap=0.35):
    """Sprites that never touch on the frame share a render."""
    out = []
    for o, x, z in layers["sprites"]:
        bb = np.array([o.matrix_world @ __import__("mathutils").Vector(c) for c in o.bound_box])
        lo, la = lonlat(np.stack([bb[:, 0], bb[:, 2], -bb[:, 1]], 1))
        box = (lo.min() - gap, lo.max() + gap, la.min() - gap, la.max() + gap)
        for g in out:
            if all(box[1] < b[0] or box[0] > b[1] or box[3] < b[2] or box[2] > b[3] for _, b, _ in g):
                g.append((o, box, (x, z)))
                break
        else:
            out.append([(o, box, (x, z))])
    return out


# ------------------------------------------------------------------ buildings


def in_sight(m, eyes):
    """How squarely each face meets a visitor's eye, zero when something always stands in the way."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree

    tree = BVHTree.FromPolygons([tuple(v) for v in m.v], m.f)
    out = np.zeros(len(m.f))
    for i, f in enumerate(m.f):
        p = np.array([m.v[k] for k in f], float)
        n = np.cross(p[1] - p[0], p[-1] - p[0])
        size = np.linalg.norm(n)
        if size < 1e-7:
            continue
        n /= size
        c = p.mean(0)
        spots = [c] + [c + (q - c) * 0.9 for q in p] + ([c + (q - c) * 0.45 for q in p] if size > 4 else [])
        for e in eyes:
            face = float((e - c) @ n / np.linalg.norm(e - c))
            if face < 0.02 or face <= out[i]:
                continue
            for q in spots:
                o = q + n * 0.012
                d = e - o
                if tree.ray_cast(Vector(o), Vector(d / np.linalg.norm(d)), float(np.linalg.norm(d)))[0] is None:
                    out[i] = face
                    break
    return out


def unwrap(m, density, width, sight):
    """One chart per face, packed on shelves. Faces no visitor can see are left out."""
    weight = {house.PAVE: 0.3, house.IRON: 0.5, house.BRICK: 0.6, house.THATCH: 1.1, house.GLASS: 1.0}
    charts = []
    for i, f in enumerate(m.f):
        p = np.array([m.v[k] for k in f], float)
        e = p[1] - p[0]
        n = np.cross(e, p[-1] - p[0])
        if sight[i] <= 0 or np.linalg.norm(e) < 1e-6:
            continue
        n /= np.linalg.norm(n)
        u = e / np.linalg.norm(e)
        q = np.stack([(p - p[0]) @ u, (p - p[0]) @ np.cross(n, u)], 1)
        q -= q.min(0)
        near = 1.45 if i >= m.split else 1.0  # the arbour stands closer
        k = density * weight.get(m.m[i], 1.0) * near * (0.4 + 0.6 * sight[i])
        w, h = np.maximum(np.ceil(q.max(0) * k), 2).astype(int)
        charts.append((h, w, i, q, k))
    charts.sort(key=lambda c: (-c[0], -c[1]))
    x = y = shelf = 0
    out = {}
    for h, w, i, q, k in charts:
        w2, h2 = w + 4, h + 4
        if x + w2 > width:
            x, y, shelf = 0, y + shelf, 0
        size = np.maximum(q.max(0), 1e-6)
        out[i] = np.stack([(x + 2 + q[:, 0] / size[0] * w) / width, y + 2 + q[:, 1] / size[1] * h], 1)
        x += w2
        shelf = max(shelf, h2)
    return out, y + shelf


def buildings(L, out, width, height, spp):
    """Bake light and colour into the façades' own unwrapping, and write their geometry."""
    m = L["mason"]
    eyes = [np.array([2 + math.sin(a) * 71, y, math.cos(a) * 71]) / SCALE for a in (-0.42, 0, 0.42) for y in (4.3, -4.3, 14)]
    sight = in_sight(m, eyes)
    lo, hi = 1.0, 200.0
    for _ in range(14):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if unwrap(m, mid, width, sight)[1] <= height else (lo, mid)
    uv, used = unwrap(m, lo, width, sight)
    print("facade texels per metre", round(lo, 1), "faces", len(uv), "of", len(m.f), flush=True)
    keep = sorted(uv)
    seen = obj("arch_seen", mason_mesh("arch_seen", m, L["mats"], keep))
    rest = obj("arch_rest", mason_mesh("arch_rest", m, L["mats"], [i for i in range(len(m.f)) if i not in uv]))
    for o in L["arch"]:
        o.hide_render = True
    layer = seen.data.uv_layers.new(name="atlas")
    flat = np.concatenate([uv[i] for i in keep]) / [1, height]
    layer.data.foreach_set("uv", flat.astype(np.float32).ravel())
    seen.data.uv_layers.active = layer
    im = bpy.data.images.new("atlas", width, height, float_buffer=True, alpha=True)
    im.generated_color = (0, 0, 0, 0)
    for mat in L["mats"]:
        n = mat.node_tree.nodes.new("ShaderNodeTexImage")
        n.image = im
        mat.node_tree.nodes.active = n
    c = bpy.context.scene.cycles
    before, c.samples = c.samples, spp
    for o in bpy.context.scene.objects:
        o.select_set(False)
    seen.select_set(True)
    bpy.context.view_layer.objects.active = seen
    for which in ("sky", "lamps"):
        t = time.time()
        light(L, which)
        bpy.ops.object.bake(type="COMBINED", margin=2, margin_type="EXTEND", use_clear=True, uv_layer="atlas")
        a = np.empty(width * height * 4, np.float32)
        im.pixels.foreach_get(a)
        np.save(f"{out}/facade-{which}.npy", a.reshape(height, width, 4)[::-1].astype(np.float16))
        print("baked", which, round(time.time() - t, 1), flush=True)
    c.samples = before
    bpy.data.objects.remove(seen)
    bpy.data.objects.remove(rest)
    for o in L["arch"]:
        o.hide_render = False
    pos, tex, idx, lit = [], [], [], []
    for i in keep:
        n = len(pos)
        for k, v in enumerate(m.f[i]):
            pos.append(m.v[v])
            tex.append((uv[i][k][0], uv[i][k][1] / height))
            lit.append(m.warm[i] if m.m[i] == house.GLASS else 0)
        idx += [(n, n + 1, n + 2)] + ([(n, n + 2, n + 3)] if len(m.f[i]) == 4 else [])
    np.savez(f"{out}/facade.npz", pos=np.array(pos, np.float32), uv=np.array(tex, np.float32), idx=np.array(idx, np.int32), lit=np.array(lit, np.float32))


def layers_out(L, out, ppd):
    """Panorama layers: woods by depth, the lawn, every plant alone, reeds by row."""
    panorama(ppd)
    s = bpy.context.scene
    meta = {"lon": LON, "lat": LAT, "ppd": ppd, "size": [s.render.resolution_x, s.render.resolution_y], "eye": EYE.tolist(), "layers": {}, "sprites": [], "bulbs": L["bulbs"]}
    plan = [(f"hill{k}", L["hill"][k], [-LON, LON, -1.0, LAT[1]]) for k in range(3)]
    plan.append(("ground", L["ground"], [-LON, LON, LAT[0], 1.5]))
    plan += [(f"reeds{k}", L["reeds"][k], [-LON, LON, LAT[0], -1.0]) for k in range(2)]
    G = groups(L)
    for k, g in enumerate(G):
        b = np.array([q[1] for q in g])
        plan.append((f"plants{k}", [q[0] for q in g], [b[:, 0].min(), b[:, 1].max(), b[:, 2].min(), b[:, 3].max()]))
        for o, box, at in g:
            meta["sprites"].append({"name": o.name, "group": f"plants{k}", "box": [float(v) for v in box], "at": [float(v) for v in at]})
    for which in ("sky", "lamps"):
        light(L, which)
        for name, show, box in plan:
            t = time.time()
            only(L, show)
            meta["layers"][name] = frame(box)
            np.save(f"{out}/{name}-{which}.npy", shoot(f"{out}/t.exr").astype(np.float16))
            print(name, which, round(time.time() - t, 1), flush=True)
    json.dump(meta, open(f"{out}/layout.json", "w"))


if __name__ == "__main__":
    mode, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    opt = lambda k, d: type(d)(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
    gpu, rich = "--gpu" in sys.argv, "--rich" in sys.argv
    bpy.ops.wm.read_factory_settings(use_empty=True)
    t = time.time()
    L = build(rich)
    engine(opt("--spp", 16), gpu)
    print("built", round(time.time() - t, 1), flush=True)
    if mode == "preview":
        panorama(opt("--ppd", 14.0))
        crop = opt("--crop", "")
        frame([float(v) for v in crop.split(",")] if crop else None)
        for w in opt("--light", "sky,lamps").split(","):
            t = time.time()
            light(L, w)
            np.save(f"{out}/preview-{w}.npy", shoot(f"{out}/p.exr").astype(np.float16))
            print(w, round(time.time() - t, 1), flush=True)
    else:
        if "facade" in mode or mode == "all":
            w, h = (int(v) for v in opt("--atlas", "1024x512").split("x"))
            buildings(L, out, w, h, opt("--bakespp", 24))
        if "layers" in mode or mode == "all":
            layers_out(L, out, opt("--ppd", 14.0))
    print("done", flush=True)
