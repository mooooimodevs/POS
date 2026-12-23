"""Mesh helpers shared by the /game model scripts. Importing it empties the scene."""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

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


def rounded(points, times=1):
    """Cut the corners of a path of number tuples; the ends stay put."""
    for _ in range(times):
        cut = [points[0]]
        for a, b in zip(points, points[1:]):
            cut += [tuple(p * 0.75 + q * 0.25 for p, q in zip(a, b)), tuple(p * 0.25 + q * 0.75 for p, q in zip(a, b))]
        points = [*cut, points[-1]]
    return points


def lathe(profile, m, n=16, at=(0, 0, 0), squash=1.0, rot=(0, 0, 0), soft=True):
    """Revolve (radius, height) pairs; squash flattens front to back."""
    n = round(n * 1.25)
    if soft:
        profile = rounded(profile)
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
    rings = round(rings * 1.2)
    prof = [(max(0.0008, math.sin(math.pi * i / rings)) * r, -math.cos(math.pi * i / rings) * r) for i in range(rings + 1)]
    ob = lathe(prof, m, n, soft=False)
    M = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1))
    ob.data.transform(M)
    return ob


def spike(base, tip, width, m, bend=(0, 0, 0), flat=0.55, n=7, steps=5, facets=False):
    """Tapered lock of hair from base to tip, bent along the way."""
    if not facets:
        n, steps = max(8, round(n * 1.15)), round(steps * 1.5)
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
    ob = piece([M @ Vector(p) for p in v], f, m, smooth=False)
    # worn edges catch the light
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(w, d, h) * 0.12, segments=2, profile=0.5, affect="EDGES")
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def rough(ob, amount, size=1.0):
    """Push a shape modelled around the origin in and out with smooth noise."""
    off = Vector((random.uniform(0, 50), random.uniform(0, 50), random.uniform(0, 50)))
    for v in ob.data.vertices:
        v.co *= 1 + amount * noise.noise(v.co * size + off)
    return ob


def sweep(rings, m, n=14, smooth=True):
    """Tube through (center, half width, half height) rings, each ring square to the path."""
    n = round(n * 1.35)
    rings = [((x, y, z), rx, rz) for x, y, z, rx, rz in rounded([(*r[0], r[1], r[2]) for r in rings])]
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
    n = round(n * 1.4)
    v = [on_face(cx, cz, lift)]
    # rings from the middle out, so the patch follows the curve of the face
    ROWS = 2
    for q, i in ((q, i) for q in range(1, ROWS + 1) for i in range(n)):
        a = 2 * math.pi * i / n
        x = abs(math.cos(a)) ** (2 / power) * math.copysign(w, math.cos(a)) * q / ROWS
        z = abs(math.sin(a)) ** (2 / power) * math.copysign(h, math.sin(a)) * q / ROWS
        v.append(on_face(cx + x * math.cos(tilt) - z * math.sin(tilt), cz + x * math.sin(tilt) + z * math.cos(tilt), lift))
    f = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    f += [(1 + q * n + i, 1 + (q + 1) * n + i, 1 + (q + 1) * n + (i + 1) % n, 1 + q * n + (i + 1) % n) for q in range(ROWS - 1) for i in range(n)]
    return piece(v, f, m)


# painted or glowing parts keep their pure color
BRIGHT = {"White", "Eye", "Iris", "Lash", "Blush", "Glow", "Moonlight", "Fire", "Ember", "Wing"}


def shade(obs, reach, strength=0.62, tint=(1, 0.96, 0.84), rays=28):
    """Paint soft contact shadows into vertex colors: the more of the view around a point is blocked nearby, the darker it gets."""
    bpy.context.view_layer.update()
    verts, tris = [], []
    for o in obs:
        base = len(verts)
        verts += [o.matrix_world @ v.co for v in o.data.vertices]
        tris += [[base + i for i in p.vertices] for p in o.data.polygons]
    tree = BVHTree.FromPolygons(verts, tris)
    # evenly spread directions, denser along the normal
    dirs = []
    for i in range(rays):
        r, a = math.sqrt((i + 0.5) / rays), i * 2.39996
        dirs.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r * r))))
    for o in obs:
        me = o.data
        plain = set()
        for p in me.polygons:
            if me.materials[p.material_index].name in BRIGHT:
                plain.update(p.vertices)
        layer = me.color_attributes.new("Shade", "BYTE_COLOR", "POINT")
        me.color_attributes.active_color = layer
        spin = o.matrix_world.to_3x3()
        for v in me.vertices:
            dark = 0.0
            if v.index not in plain:
                nor = (spin @ v.normal).normalized()
                turn = nor.to_track_quat("Z", "Y")
                at = o.matrix_world @ v.co + nor * reach * 0.012
                for d in dirs:
                    hit = tree.ray_cast(at, turn @ d, reach)
                    if hit[0] is not None:
                        dark += 1 - hit[3] / reach
                dark = min(1.0, dark / rays * 1.35) * strength
            layer.data[v.index].color = (*(1 - dark * k for k in tint), 1)


def export(obs, path, reach=0.16, alone=(), strength=0.46, tint=(0.62, 1, 0.95)):
    """Shadows lean warm by default, which keeps skin and hair alive. `alone` parts share the origin or are hidden most of the time, so nothing else shades them."""
    solo = [o for o in obs if o in alone or o.name == "Glider"]
    shade([o for o in obs if o not in solo], reach, strength, tint) if len(solo) < len(obs) else None
    for o in solo:
        shade([o], max(o.dimensions) * 0.28, strength, tint)
    for o in bpy.context.scene.objects:
        o.select_set(o in obs)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_texcoords=False, export_animations=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    print("TRIS", os.path.basename(path), sum(len(p.vertices) - 2 for o in obs for p in o.data.polygons), os.path.getsize(path))
