"""Builds the Takar chip used in the landing hero and exports it as GLB.

Usage: blender -b --factory-startup -P assets-src/chip.py -- public/landing-v3/chip.glb [chip.blend]

The substrate is 1 x 1 unit with its underside at height 0; the web scene scales it.
chipScene.ts reads two kinds of names: the material "Glow", which it lights, and
the objects Lid, Die, Frame, Base and Leads, which it pulls apart on scroll.
"""
import math
import os
import sys

import bpy

args = sys.argv[sys.argv.index("--") + 1 :]
bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, rgb, metal, rough, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*rgb, 1)
        b.inputs["Emission Strength"].default_value = emit
    return m


BOARD = material("Substrate", (0.012, 0.028, 0.085), 0.1, 0.5)
LID = material("Lid", (0.045, 0.058, 0.095), 0.9, 0.3)
GOLD = material("Gold", (0.83, 0.56, 0.22), 1.0, 0.3)
PART = material("Part", (0.055, 0.045, 0.04), 0.1, 0.55)
CAP_END = material("CapEnd", (0.72, 0.74, 0.78), 1.0, 0.28)
ETCH = material("Etch", (0.34, 0.42, 0.58), 0.8, 0.45)
SILICON = material("Silicon", (0.05, 0.035, 0.12), 0.85, 0.22)
GLOW = material("Glow", (0.10, 0.28, 1.0), 0.0, 0.4, 1.0)


def rounded(w, d, r, steps=6):
    """Outline of a rounded rectangle, counter-clockwise."""
    pts = []
    for cx, cy, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for i in range(steps + 1):
            a = math.radians(a0 + 90 * i / steps)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


LAYER = "Base"


def add(name, verts, faces, mat, bevel=0.0, segments=2):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    ob["layer"] = LAYER
    bpy.context.collection.objects.link(ob)
    me.materials.append(mat)
    if bevel:
        mod = ob.modifiers.new("Bevel", "BEVEL")
        mod.width, mod.segments = bevel, segments
        mod.limit_method, mod.angle_limit = "ANGLE", math.radians(40)
        mod.harden_normals = True
    for p in me.polygons:
        p.use_smooth = True
    if not bevel:
        me.set_sharp_from_angle(angle=math.radians(35))
    return ob


def slab(name, w, d, r, z0, z1, mat, bevel=0.0, at=(0, 0), segments=2, steps=6):
    out = rounded(w, d, r, steps)
    n = len(out)
    verts = [(x + at[0], y + at[1], z) for z in (z0, z1) for x, y in out]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return add(name, verts, faces, mat, bevel, segments)


def ring(name, w, r, t, z0, z1, mat, steps=14):
    a, b = rounded(w, w, r, steps), rounded(w - 2 * t, w - 2 * t, max(r - t, 0.012), steps)
    n = len(a)
    verts = [(x, y, z) for z in (z0, z1) for o in (a, b) for x, y in o]
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces += [(2 * n + i, 2 * n + j, 3 * n + j, 3 * n + i), (i, j, 2 * n + j, 2 * n + i), (n + j, n + i, 3 * n + i, 3 * n + j)]
    return add(name, verts, faces, mat)


slab("Substrate", 1.0, 1.0, 0.05, 0.03, 0.09, BOARD, 0.012, steps=12)
ring("Ring", 0.80, 0.07, 0.010, 0.085, 0.098, GLOW)

# Contacts under the die, hidden until the chip is opened.
for i in range(11):
    for j in range(11):
        slab("Pad", 0.018, 0.018, 0.004, 0.0895, 0.0915, GOLD, at=((i - 5) * 0.036, (j - 5) * 0.036), steps=1)

LAYER = "Frame"
ring("Frame", 0.72, 0.05, 0.11, 0.09, 0.125, LID, steps=12)
ring("FrameLine", 0.66, 0.035, 0.004, 0.1248, 0.1262, GOLD)

# The die: a floorplan of blocks around a lit core.
LAYER = "Die"
slab("Die", 0.44, 0.44, 0.012, 0.096, 0.114, SILICON, 0.002)
for x, y, w, d, mat in (
    (0, 0, 0.13, 0.13, GLOW), (-0.145, 0.145, 0.12, 0.12, ETCH), (0.0, 0.155, 0.13, 0.10, SILICON), (0.145, 0.145, 0.12, 0.12, ETCH),
    (-0.15, 0.0, 0.11, 0.13, SILICON), (0.15, 0.0, 0.11, 0.13, SILICON), (-0.145, -0.145, 0.12, 0.12, ETCH), (0.0, -0.155, 0.13, 0.10, SILICON), (0.145, -0.145, 0.12, 0.12, ETCH),
):
    slab("Block", w, d, 0.006, 0.113, 0.1165, mat, at=(x, y), steps=2)
    if mat is SILICON:
        for i in range(5):
            slab("Row", w * 0.8, 0.005, 0.0024, 0.116, 0.1175, GOLD, at=(x, y + (i - 2) * d * 0.17), steps=1)
    if mat is ETCH:
        for i in range(3):
            for j in range(3):
                slab("Cell", 0.028, 0.028, 0.003, 0.116, 0.1175, SILICON, at=(x + (i - 1) * 0.036, y + (j - 1) * 0.036), steps=1)

LAYER = "Lid"
slab("LidTop", 0.62, 0.62, 0.045, 0.12, 0.185, LID, 0.018, segments=4, steps=12)
ring("LidLine", 0.52, 0.03, 0.0035, 0.184, 0.1862, ETCH)

# Takar mark from Logo.tsx (32 px tile): a round-ended T, raised just above the lid.
k = 0.36 / 32
LIFT = 0.045
slab("LogoBar", 16 * k, 4.2 * k, 2.09 * k, 0.183, 0.193, GLOW, at=(0, (16 - 10.6) * k + LIFT), bevel=0.003, steps=10)
slab("LogoStem", 4.2 * k, 15.5 * k, 2.09 * k, 0.183, 0.1925, GLOW, at=(0, (16 - 16.25) * k + LIFT), bevel=0.003, steps=10)

# Name etched under the mark, and the pin-1 dot.
font = bpy.data.curves.new("Name", "FONT")
font.body, font.size, font.align_x, font.extrude, font.resolution_u = "TAKAR", 0.06, "CENTER", 0.0012, 4
font.space_character = 1.25
label = bpy.data.objects.new("Name", font)
label.location = (0, -0.185, 0.185)
bpy.context.collection.objects.link(label)
bpy.context.view_layer.update()
mesh = bpy.data.meshes.new_from_object(label)
bpy.data.objects.remove(label)
add("Name", [(v.co.x, v.co.y - 0.185, v.co.z + 0.185) for v in mesh.vertices], [tuple(p.vertices) for p in mesh.polygons], ETCH)
slab("Pin1", 0.03, 0.03, 0.0149, 0.183, 0.1862, ETCH, at=(-0.215, -0.215), steps=8)

LAYER = "Leads"
# Gull-wing leads: a side profile extruded to the lead width, repeated on four sides.
prof = [(0.485, 0.066), (0.535, 0.066), (0.560, 0.016), (0.605, 0.016), (0.605, 0.0), (0.550, 0.0), (0.525, 0.050), (0.485, 0.050)]
verts, faces = [], []
count, width = 13, 0.030
for side in range(4):
    c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][side]
    for i in range(count):
        o = (i - (count - 1) / 2) * 0.068
        base = len(verts)
        for y in (o - width / 2, o + width / 2):
            verts += [(x * c - y * s, x * s + y * c, z) for x, z in prof]
        n = len(prof)
        faces += [tuple(base + q for q in range(n)), tuple(base + n + q for q in reversed(range(n)))]
        faces += [(base + (q + 1) % n, base + q, base + n + q, base + n + (q + 1) % n) for q in range(n)]
add("Leads", verts, faces, GOLD, 0.0035, 1)

LAYER = "Base"
# Decoupling capacitors between the ring and the substrate edge.
for i in range(5):
    o = (i - 2) * 0.15
    for j, (x, y) in enumerate(((o, 0.445), (o, -0.445), (0.445, o), (-0.445, o))):
        w, d = (0.05, 0.026) if j < 2 else (0.026, 0.05)
        slab(f"Cap{i}{j}", w, d, 0.003, 0.09, 0.107, PART, at=(x, y), steps=1)
        for e in (-1, 1):
            ex, ey = (x + e * 0.021, y) if j < 2 else (x, y + e * 0.021)
            slab(f"End{i}{j}{e}", 0.012 if j < 2 else 0.0275, 0.0275 if j < 2 else 0.012, 0.003, 0.0895, 0.1085, CAP_END, at=(ex, ey), steps=1)

# Gold fingers and vias on the substrate, one per lead.
for i in range(count):
    o = (i - (count - 1) / 2) * 0.068
    if abs(o) > 0.42:
        continue
    for x, y, along_x in ((o, 0.474, False), (o, -0.474, False), (0.474, o, True), (-0.474, o, True)):
        w, d = (0.024, 0.012) if along_x else (0.012, 0.024)
        slab("Finger", w, d, 0.003, 0.0895, 0.0912, GOLD, at=(x, y), steps=1)
    for x, y in ((o, 0.415), (o, -0.415), (0.415, o), (-0.415, o)):
        slab("Via", 0.011, 0.011, 0.0054, 0.0895, 0.0912, GOLD, at=(x, y), steps=3)

# One object per layer; the exporter splits it into one primitive per material.
bpy.context.view_layer.update()
for layer in ("Lid", "Die", "Frame", "Base", "Leads"):
    obs = [o for o in bpy.context.scene.objects if o.type == "MESH" and o["layer"] == layer]
    for o in obs:
        with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
            for m in list(o.modifiers):
                bpy.ops.object.modifier_apply(modifier=m.name)
    if len(obs) > 1:
        with bpy.context.temp_override(object=obs[0], active_object=obs[0], selected_objects=obs, selected_editable_objects=obs):
            bpy.ops.object.join()
    obs[0].name = obs[0].data.name = layer

for o in bpy.context.scene.objects:
    o.select_set(True)
if len(args) > 1:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args[1]))
bpy.ops.export_scene.gltf(filepath=os.path.abspath(args[0]), export_format="GLB", export_yup=True, export_texcoords=False, export_animations=False)
print("TRIS", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects})
