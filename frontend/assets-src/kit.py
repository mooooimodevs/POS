"""Mesh helpers shared by the /game model scripts. Importing it empties the scene."""
import math
import os
import random
import sys

import bpy
from mathutils import Euler, Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1 :]
OUT = os.path.abspath(args[0])
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(4)

COLORS = {
    "Skin": (0.96, 0.70, 0.55), "Hair": (0.20, 0.085, 0.05), "HairTip": (0.62, 0.20, 0.08), "Eye": (0.02, 0.10, 0.28), "Iris": (0.08, 0.42, 0.80),
    "White": (0.95, 0.95, 0.95), "Lash": (0.05, 0.02, 0.02), "Blush": (0.95, 0.42, 0.36), "Cream": (0.90, 0.80, 0.62), "Blue": (0.035, 0.12, 0.50),
    "Navy": (0.02, 0.04, 0.13), "Red": (0.75, 0.055, 0.04), "Gold": (0.90, 0.55, 0.12), "Leather": (0.20, 0.08, 0.03), "Blade": (0.72, 0.82, 0.92),
    "Bark": (0.24, 0.12, 0.06), "Leaf": (0.12, 0.42, 0.10), "LeafLight": (0.30, 0.60, 0.13), "Rock": (0.36, 0.37, 0.40), "Iron": (0.06, 0.065, 0.08),
    "Fire": (1.0, 0.32, 0.03), "Green": (0.10, 0.45, 0.08), "Onion": (0.55, 0.06, 0.20), "Sack": (0.72, 0.55, 0.32), "Shell": (0.95, 0.80, 0.62), "Soy": (0.05, 0.015, 0.01), "Stone": (0.62, 0.60, 0.54),
}
MATS = {}


def mat(name):
    if name not in MATS:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs["Base Color"].default_value = (*COLORS[name], 1)
        b.inputs["Roughness"].default_value = 0.8
        m.diffuse_color = (*COLORS[name], 1)
        MATS[name] = m
    return MATS[name]


def piece(verts, faces, m, smooth=True):
    me = bpy.data.meshes.new("p")
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate()
    me.materials.append(mat(m))
    for p in me.polygons:
        p.use_smooth = smooth
    ob = bpy.data.objects.new("p", me)
    bpy.context.collection.objects.link(ob)
    return ob


def lathe(profile, m, n=16, at=(0, 0, 0), squash=1.0, rot=(0, 0, 0)):
    """Revolve (radius, height) pairs; squash flattens front to back."""
    v, f = [], []
    for r, z in profile:
        v += [(r * math.cos(2 * math.pi * i / n), r * squash * math.sin(2 * math.pi * i / n), z) for i in range(n)]
    for k in range(len(profile) - 1):
        for i in range(n):
            j = (i + 1) % n
            f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    f.append(tuple(reversed(range(n))))
    f.append(tuple(range((len(profile) - 1) * n, len(profile) * n)))
    M = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4()
    return piece([M @ Vector(p) for p in v], f, m)


def ball(r, m, at=(0, 0, 0), scale=(1, 1, 1), n=18, rings=12, rot=(0, 0, 0)):
    prof = [(max(0.0008, math.sin(math.pi * i / rings)) * r, -math.cos(math.pi * i / rings) * r) for i in range(rings + 1)]
    ob = lathe(prof, m, n)
    M = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1))
    ob.data.transform(M)
    return ob


def spike(base, tip, width, m, bend=(0, 0, 0), flat=0.55, n=7, steps=5):
    """Tapered lock of hair from base to tip, bent along the way."""
    a, b, c = Vector(base), Vector(tip), Vector(bend)
    axis = (b - a).normalized()
    side = axis.cross(Vector((0, 0, 1)) if abs(axis.z) < 0.9 else Vector((0, 1, 0))).normalized()
    up = side.cross(axis)
    v, f = [], []
    for k in range(steps + 1):
        t = k / steps
        p = a.lerp(b, t) + c * math.sin(math.pi * t)
        w = width * (1 - t) ** 0.75 * (0.75 + 0.6 * math.sin(math.pi * min(1, t * 1.4))) + 0.001
        v += [p + side * math.cos(2 * math.pi * i / n) * w + up * math.sin(2 * math.pi * i / n) * w * flat for i in range(n)]
    for k in range(steps):
        for i in range(n):
            j = (i + 1) % n
            f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    f.append(tuple(reversed(range(n))))
    return piece(v, f, m)


def box(w, d, h, m, at=(0, 0, 0), rot=(0, 0, 0), taper=1.0):
    v = [(sx * w / 2 * (taper if z else 1), sy * d / 2 * (taper if z else 1), z * h) for z in (0, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    f = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    M = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4()
    return piece([M @ Vector(p) for p in v], f, m, smooth=False)


def sweep(rings, m, n=14, smooth=True):
    """Tube through (center, half width, half height) rings, each ring square to the path."""
    pts = [Vector(r[0]) for r in rings]
    v, f = [], []
    for i, (_, rx, rz) in enumerate(rings):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = d.cross(Vector((0, 0, 1)) if abs(d.z) < 0.95 else Vector((0, -1, 0))).normalized()
        up = side.cross(d)
        v += [pts[i] + side * math.cos(2 * math.pi * k / n) * rx + up * math.sin(2 * math.pi * k / n) * rz for k in range(n)]
    for i in range(len(rings) - 1):
        for k in range(n):
            j = (k + 1) % n
            f.append((i * n + k, i * n + j, (i + 1) * n + j, (i + 1) * n + k))
    f.append(tuple(reversed(range(n))))
    f.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    return piece(v, f, m, smooth)


def shots(base, views, size=(480, 620), hide=()):
    """Workbench previews; views are (name, camera, look at, lens)."""
    sc = bpy.context.scene
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "MATERIAL"
    sc.view_settings.view_transform = "Standard"
    sc.render.film_transparent = False
    sc.render.resolution_x, sc.render.resolution_y = size
    for o in hide:
        bpy.data.objects[o].hide_render = True
    for n, loc, look, lens in views:
        cam.data.lens = lens
        cam.location = loc
        cam.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{base}-{n}.png"
        bpy.ops.render.render(write_still=True)


def join(name, obs, origin=(0, 0, 0), parent=None):
    """Join pieces modelled in world space and move the origin to the joint."""
    bpy.context.view_layer.update()
    with bpy.context.temp_override(object=obs[0], active_object=obs[0], selected_objects=obs, selected_editable_objects=obs):
        bpy.ops.object.join()
    ob = obs[0]
    ob.name = ob.data.name = name
    ob.data.transform(Matrix.Translation(-Vector(origin)))
    ob["joint"] = list(origin)
    ob.location = Vector(origin) - (Vector(parent["joint"]) if parent else Vector())
    if parent:
        ob.parent = parent
    return ob


# ---- face, shared so every character keeps the same head size
HEAD = Vector((0, 0, 1.36))
RX, RY, RZ = 0.172, 0.168, 0.185


def on_face(x, z, lift=0.0015):
    k = max(0.0, 1 - (x / RX) ** 2 - ((z - HEAD.z) / RZ) ** 2)
    return Vector((x, -(RY + lift) * math.sqrt(k) - lift, z))


def decal(cx, cz, w, h, m, lift, n=16, tilt=0.0, power=2.0):
    v = [on_face(cx, cz, lift)]
    for i in range(n):
        a = 2 * math.pi * i / n
        x = abs(math.cos(a)) ** (2 / power) * math.copysign(w, math.cos(a))
        z = abs(math.sin(a)) ** (2 / power) * math.copysign(h, math.sin(a))
        v.append(on_face(cx + x * math.cos(tilt) - z * math.sin(tilt), cz + x * math.sin(tilt) + z * math.cos(tilt), lift))
    return piece(v, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], m)


def export(obs, path):
    for o in bpy.context.scene.objects:
        o.select_set(o in obs)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_texcoords=False, export_animations=False)
    print("TRIS", os.path.basename(path), sum(len(p.vertices) - 2 for o in obs for p in o.data.polygons), os.path.getsize(path))
