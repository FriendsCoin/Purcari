"""Cycles materials, all procedural, and the small node vocabulary they share."""

import bpy

BUMP = 1.0


class Nodes:
    """Terse node building: n.mix(...), n.noise(...) return output sockets."""

    def __init__(self, mat):
        self.t = mat.node_tree
        self.t.nodes.clear()

    def add(self, kind, inputs=None, out=0, **props):
        node = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(node, k, v)
        for k, v in (inputs or {}).items():
            self.set(node.inputs[k], v)
        return node.outputs[out]

    def set(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        else:
            sock.default_value = v

    def math(self, op, a, b=0.0, c=0.0, clamp=False):
        return self.add("ShaderNodeMath", {0: a, 1: b, 2: c}, operation=op, use_clamp=clamp)

    def ramp(self, v, a, b, lo=0.0, hi=1.0):
        return self.add("ShaderNodeMapRange", {"Value": v, "From Min": a, "From Max": b, "To Min": lo, "To Max": hi})

    def mix(self, f, a, b, mode="MIX"):
        n = self.t.nodes.new("ShaderNodeMix")
        n.data_type, n.blend_type = "RGBA", mode
        self.set(n.inputs[0], f)
        self.set(n.inputs[6], a)
        self.set(n.inputs[7], b)
        return n.outputs[2]

    def vec(self, x, y, z=0.0):
        return self.add("ShaderNodeCombineXYZ", {0: x, 1: y, 2: z})

    def xyz(self, v):
        n = self.t.nodes.new("ShaderNodeSeparateXYZ")
        self.set(n.inputs[0], v)
        return n.outputs

    def noise(self, v, scale, detail=4.0, rough=0.55):
        return self.add("ShaderNodeTexNoise", {"Vector": v, "Scale": scale, "Detail": detail, "Roughness": rough})

    def bump(self, h, dist, strength=1.0):
        return self.add("ShaderNodeBump", {"Height": h, "Distance": dist * BUMP, "Strength": strength})

    def surface(self, color, normal=None, rough=0.85):
        i = {"Base Color": color, "Roughness": rough, "Specular IOR Level": 0.25}
        if normal is not None:
            i["Normal"] = normal
        self.out(self.add("ShaderNodeBsdfPrincipled", i))

    def out(self, shader):
        self.t.links.new(shader, self.t.nodes.new("ShaderNodeOutputMaterial").inputs[0])


def rgb(h):
    c = [int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return (*[x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c], 1.0)


def material(name, build):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    build(Nodes(m))
    return m


def wall_coords(n):
    """(run along the wall, height) in metres whichever way a wall faces."""
    p = n.xyz(n.add("ShaderNodeNewGeometry", out=0))
    q = n.xyz(n.add("ShaderNodeNewGeometry", out=3))
    side = n.math("GREATER_THAN", n.math("ABSOLUTE", q[0]), 0.7)
    u = n.math("ADD", n.math("MULTIPLY", p[1], side), n.math("MULTIPLY", p[0], n.math("SUBTRACT", 1.0, side)))
    flat = n.math("GREATER_THAN", n.math("ABSOLUTE", q[2]), 0.7)
    v = n.math("ADD", n.math("MULTIPLY", p[1], flat), n.math("MULTIPLY", p[2], n.math("SUBTRACT", 1.0, flat)))
    return u, v, n.add("ShaderNodeNewGeometry", out=0), p


def _lime(n):
    u, v, P, p = wall_coords(n)
    big = n.noise(P, 0.35, 5, 0.6)
    streak = n.noise(n.vec(n.math("MULTIPLY", u, 2.6), n.math("MULTIPLY", v, 0.22)), 1.0, 5, 0.65)
    c = n.mix(n.ramp(big, 0.35, 0.7), rgb("#efe9dc"), rgb("#d9cfbb"))
    c = n.mix(n.ramp(streak, 0.55, 0.78, 0, 0.45), c, rgb("#a69a84"))
    damp = n.ramp(n.math("ADD", p[2], n.math("MULTIPLY", big, 2.4)), 7.0, 9.4, 0.38, 0.0)
    c = n.mix(damp, c, rgb("#8d8268"))
    n.surface(c, n.bump(n.noise(P, 5.0, 8, 0.7), 0.035), 0.92)


def _stone(n):
    u, v, P, p = wall_coords(n)
    wob = n.noise(P, 0.9, 3)
    row = n.math("DIVIDE", n.math("ADD", v, n.math("MULTIPLY", wob, 0.12)), 0.27)
    r = n.math("FLOOR", row)
    jit = n.add("ShaderNodeTexWhiteNoise", {"W": r}, noise_dimensions="1D")
    run = n.math("DIVIDE", n.math("ADD", u, n.math("MULTIPLY", jit, 5.0)), n.math("ADD", 0.38, n.math("MULTIPLY", jit, 0.5)))
    cell = n.vec(n.math("FLOOR", run), r, 3.0)
    tone = n.add("ShaderNodeTexWhiteNoise", {"Vector": cell}, noise_dimensions="3D")
    fu, fv = n.math("FRACT", run), n.math("FRACT", row)
    eu = n.math("MULTIPLY", n.math("MINIMUM", fu, n.math("SUBTRACT", 1.0, fu)), 0.7)
    ev = n.math("MULTIPLY", n.math("MINIMUM", fv, n.math("SUBTRACT", 1.0, fv)), 0.27)
    edge = n.math("ADD", n.math("MINIMUM", eu, ev), n.math("MULTIPLY", n.math("SUBTRACT", n.noise(P, 7.0, 4), 0.5), 0.05))
    face = n.ramp(edge, 0.008, 0.045)
    face.node.interpolation_type = "SMOOTHSTEP"
    grain = n.noise(P, 6.0, 8, 0.72)
    c = n.mix(tone, rgb("#c9ad7c"), rgb("#9b8460"))
    c = n.mix(n.ramp(grain, 0.42, 0.72, 0, 0.6), c, rgb("#e0cda4"))
    c = n.mix(n.ramp(n.noise(P, 0.6, 4), 0.55, 0.75, 0, 0.5), c, rgb("#6f6450"))
    c = n.mix(face, rgb("#7a6c54"), c)
    h = n.math("ADD", n.math("MULTIPLY", face, n.math("ADD", 0.6, n.math("MULTIPLY", tone, 0.6))), n.math("MULTIPLY", grain, 0.55))
    n.surface(c, n.bump(h, 0.085), 0.92)


def _coping(n):
    u, v, P, p = wall_coords(n)
    grain = n.noise(P, 5.0, 7, 0.7)
    joint = n.math("FRACT", n.math("DIVIDE", u, 0.95))
    j = n.ramp(n.math("MINIMUM", joint, n.math("SUBTRACT", 1.0, joint)), 0.006, 0.02)
    c = n.mix(grain, rgb("#8f7d5e"), rgb("#d3bf98"))
    c = n.mix(n.ramp(n.noise(P, 1.3, 5), 0.5, 0.75, 0, 0.6), c, rgb("#5d5646"))
    n.surface(n.mix(j, rgb("#5e5341"), c), n.bump(n.math("ADD", n.math("MULTIPLY", j, 0.5), grain), 0.035), 0.9)


def _wood(n):
    P = n.add("ShaderNodeNewGeometry", out=0)
    p = n.xyz(P)
    g = n.noise(n.vec(n.math("MULTIPLY", p[0], 9.0), n.math("MULTIPLY", p[1], 9.0), n.math("MULTIPLY", p[2], 1.3)), 1.0, 6, 0.7)
    n.surface(n.mix(n.ramp(g, 0.3, 0.72), rgb("#241812"), rgb("#6b4c36")), n.bump(g, 0.03), 0.8)


def _tile(n):
    uv = n.xyz(n.add("ShaderNodeUVMap", uv_map="metres"))
    row = n.math("DIVIDE", uv[1], 0.34)
    r = n.math("FLOOR", row)
    col = n.math("DIVIDE", uv[0], 0.23)
    k = n.math("FLOOR", col)
    tone = n.add("ShaderNodeTexWhiteNoise", {"Vector": n.vec(k, r)}, noise_dimensions="2D")
    fr, fc = n.math("FRACT", row), n.math("FRACT", col)
    barrel = n.math("SINE", n.math("MULTIPLY", fc, 3.14159))
    lip = n.math("SUBTRACT", 1.0, fr)
    P = n.add("ShaderNodeNewGeometry", out=0)
    old = n.noise(P, 0.8, 5)
    c = n.mix(tone, rgb("#a4553a"), rgb("#6d3527"))
    c = n.mix(n.ramp(old, 0.5, 0.75, 0, 0.55), c, rgb("#4b3a31"))
    c = n.mix(n.math("MULTIPLY", n.ramp(fr, 0.0, 0.14, 1.0, 0.0), 0.75), c, rgb("#2a1712"))
    c = n.mix(n.math("MULTIPLY", n.ramp(barrel, 0.0, 0.4, 1.0, 0.0), 0.6), c, rgb("#2a1712"))
    h = n.math("ADD", n.math("MULTIPLY", barrel, 0.5), n.math("ADD", n.math("MULTIPLY", lip, 0.75), n.math("MULTIPLY", tone, 0.2)))
    n.surface(c, n.bump(h, 0.12), 0.78)


def _thatch(n):
    uv = n.xyz(n.add("ShaderNodeUVMap", uv_map="metres"))
    straw = n.noise(n.vec(n.math("MULTIPLY", uv[0], 16.0), n.math("MULTIPLY", uv[1], 0.9)), 1.0, 6, 0.75)
    clump = n.noise(n.vec(n.math("MULTIPLY", uv[0], 2.2), n.math("MULTIPLY", uv[1], 1.1)), 1.0, 4)
    ends = n.ramp(uv[1], 0.0, 0.5, 0.75, 0.0)
    c = n.mix(n.ramp(straw, 0.28, 0.72), rgb("#5b3f29"), rgb("#d3a873"))
    c = n.mix(n.ramp(clump, 0.35, 0.7, 0.5, 0), c, rgb("#5b4630"))
    c = n.mix(n.math("MULTIPLY", ends, n.ramp(straw, 0.4, 0.6)), c, rgb("#2b1e13"))
    n.surface(c, n.bump(n.math("ADD", straw, n.math("MULTIPLY", clump, 1.4)), 0.13), 0.95)


def _pave(n):
    P = n.add("ShaderNodeNewGeometry", out=0)
    b = n.add("ShaderNodeTexBrick", {"Vector": P, "Color1": rgb("#a5684b"), "Color2": rgb("#7e4d38"), "Mortar": rgb("#57483a"),
                                      "Scale": 1.0, "Mortar Size": 0.012, "Brick Width": 0.42, "Row Height": 0.21})
    n.surface(n.mix(n.ramp(n.noise(P, 0.7, 5), 0.45, 0.8, 0, 0.6), b, rgb("#8d7f68")), None, 0.75)


def _iron(n):
    n.surface(rgb("#1b1815"), None, 0.5)


def _brick(n):
    uv = n.add("ShaderNodeUVMap", uv_map="metres")
    b = n.add("ShaderNodeTexBrick", {"Vector": uv, "Color1": rgb("#b4694a"), "Color2": rgb("#8a4a34"), "Mortar": rgb("#a08c74"),
                                      "Scale": 1.0, "Mortar Size": 0.02, "Brick Width": 0.5, "Row Height": 0.17})
    n.surface(b, n.bump(n.noise(uv, 6.0), 0.03), 0.9)


def _glass(n):
    """A lit room behind old panes: brighter low down, a curtain either side."""
    uv = n.xyz(n.add("ShaderNodeUVMap", uv_map="metres"))
    side = n.math("ABSOLUTE", n.math("SUBTRACT", uv[0], 0.5))
    folds = n.math("MULTIPLY", n.math("SINE", n.math("MULTIPLY", side, 95.0)), 0.14)
    cloth = n.math("MULTIPLY", n.ramp(side, 0.26, 0.4), 0.42)
    low = n.ramp(uv[1], 0.0, 1.0, 1.15, 0.62)
    room = n.noise(n.vec(n.math("MULTIPLY", uv[0], 1.7), uv[1], n.add("ShaderNodeObjectInfo", out=5)), 2.6, 2)
    k = n.math("MULTIPLY", low, n.math("ADD", 0.62, n.math("MULTIPLY", room, 0.75)))
    k = n.math("MULTIPLY", k, n.math("SUBTRACT", 1.0, n.math("MULTIPLY", cloth, n.math("ADD", 1.0, folds))))
    warm = n.add("ShaderNodeAttribute", attribute_name="warm", out=2)
    e = n.add("ShaderNodeEmission", {"Color": (1.0, 0.52, 0.19, 1), "Strength": n.math("MULTIPLY", n.math("MULTIPLY", k, warm), n.add("ShaderNodeValue", name="power"))})
    n.out(e)



def leaf(name, light, dark, back, spread=0.14):
    def build(n):
        tint = n.add("ShaderNodeAttribute", attribute_name="tint", out=2)
        each = n.add("ShaderNodeObjectInfo", out=5)
        c = n.mix(n.ramp(tint, 0.55, 1.25), rgb(dark), rgb(light))
        c = n.add("ShaderNodeHueSaturation", {"Hue": n.ramp(each, 0, 1, 0.5 - spread * 0.1, 0.5 + spread * 0.2), "Saturation": n.ramp(each, 0, 1, 0.8, 1.1),
                                              "Value": n.ramp(each, 0, 1, 1 - spread * 2.2, 1 + spread * 1.6), "Color": c})
        d = n.add("ShaderNodeBsdfDiffuse", {"Color": c})
        t = n.add("ShaderNodeBsdfTranslucent", {"Color": n.mix(0.55, c, rgb(back))})
        g = n.add("ShaderNodeBsdfGlossy", {"Color": (0.6, 0.6, 0.6, 1), "Roughness": 0.42})
        s = n.add("ShaderNodeMixShader", {0: 0.36, 1: d, 2: t})
        n.out(n.add("ShaderNodeMixShader", {0: 0.05, 1: s, 2: g}))

    return material(name, build)


def _bark(n):
    P = n.add("ShaderNodeNewGeometry", out=0)
    g = n.noise(P, 8.0, 5, 0.7)
    n.surface(n.mix(g, rgb("#2e251c"), rgb("#75634d")), n.bump(g, 0.03), 0.95)


def _soil(n):
    P = n.add("ShaderNodeNewGeometry", out=0)
    dry = n.ramp(n.noise(P, 0.09, 4), 0.4, 0.62)
    fine = n.noise(P, 3.0, 6, 0.7)
    c = n.mix(dry, rgb("#4f5a2a"), rgb("#8f7a45"))
    c = n.mix(n.ramp(fine, 0.35, 0.7), c, rgb("#5d4c30"))
    bank = n.add("ShaderNodeAttribute", attribute_name="bank", out=2)
    c = n.mix(bank, c, n.mix(fine, rgb("#5e5444"), rgb("#a69a82")))
    n.surface(c, n.bump(fine, 0.07), 0.97)


def architecture():
    """In the order of the slot constants in house.py."""
    return [material(n, b) for n, b in (("lime", _lime), ("stone", _stone), ("coping", _coping), ("wood", _wood), ("tile", _tile),
                                        ("thatch", _thatch), ("glass", _glass), ("pave", _pave), ("iron", _iron), ("brick", _brick))]


def garden():
    bark = material("bark", _bark)
    L = lambda *a, **k: [bark, leaf(*a, **k)]
    return {
        "bark": bark,
        "soil": material("soil", _soil),
        "wood": L("leaf_wood", "#9a9a55", "#4c5630", "#cdbf68", spread=0.3),
        "globe": L("leaf_globe", "#93b04e", "#4a6a27", "#cfe070"),
        "plum": L("leaf_plum", "#8a4a4c", "#4a2430", "#c0605a", spread=0.08),
        "cypress": L("leaf_cypress", "#5f7a3c", "#2e4522", "#8aa04c", spread=0.06),
        "mulberry": L("leaf_mulberry", "#7fa03e", "#456022", "#c4d85c", spread=0.08),
        "willow": L("leaf_willow", "#b9bd58", "#76803a", "#e2dc78", spread=0.08),
        "pine": L("leaf_pine", "#56703c", "#2b4020", "#7f9448", spread=0.1),
        "reed": [leaf("reed_stalk", "#d6bb78", "#a08a50", "#ecd394", spread=0.1), leaf("reed_leaf", "#bfb060", "#7f8240", "#e2d483", spread=0.12)],
        "grass": [bark, leaf("grass", "#a3a453", "#5f6d2f", "#d0cc70", spread=0.24)],
        "bloom": [bark, leaf("stem", "#8f9c6c", "#66744c", "#b4bd86"), leaf("petal", "#a08fc8", "#6f5c9c", "#c6b4e0", spread=0.3)],
    }
