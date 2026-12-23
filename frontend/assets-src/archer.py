"""Candra, the moon archer for /game (archer.glb).

Usage: blender -b --factory-startup -P assets-src/archer.py -- assets-src/models [preview.png]

Joint names and heights match the cook in game.py, so hero.ts can pose both.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import COLORS, HEAD, OUT, RX, RY, RZ, args, ball, box, decal, export, join, lathe, piece, spike

COLORS.update({
    "Skin": (0.93, 0.68, 0.55), "Silver": (0.66, 0.72, 0.84), "SilverDeep": (0.36, 0.43, 0.62), "Night": (0.022, 0.045, 0.17), "NightLight": (0.07, 0.15, 0.42),
    "Amber": (0.85, 0.48, 0.06), "Eye": (0.16, 0.05, 0.02), "Pearl": (0.88, 0.90, 0.95), "Moonlight": (0.72, 0.86, 1.0), "Boot": (0.03, 0.04, 0.10),
})


def crescent(r, thick, m, place, bite=0.80, shift=0.42, n=16):
    """Flat crescent opening toward +X in its own XY plane, then moved by `place`."""
    # both arcs end at the same two horns
    c = (r * r - (r * bite) ** 2 + (r * shift) ** 2) / (2 * r * shift)
    outer, inner = math.acos(c / r), math.acos((c - r * shift) / (r * bite))
    pts = [(r * math.cos(a), r * math.sin(a)) for a in (outer + (2 * math.pi - 2 * outer) * i / n for i in range(n + 1))]
    pts += [(r * shift + r * bite * math.cos(a), r * bite * math.sin(a)) for a in (2 * math.pi - inner - (2 * math.pi - 2 * inner) * i / n for i in range(1, n))]
    k = len(pts)
    v = [place @ Vector((x, y, z)) for z in (-thick / 2, thick / 2) for x, y in pts]
    f = [((i + 1) % k, i, k + i, k + (i + 1) % k) for i in range(k)]
    for i in range(n):
        a, b = i, i + 1
        c0, d = (2 * n - i) % k, (2 * n - i - 1) % k
        quad = [q for q in dict.fromkeys((a, b, d if i < n - 1 else n, c0))]
        if len(quad) > 2:
            f += [tuple(quad), tuple(k + q for q in reversed(quad))]
    return piece(v, f, m, smooth=False)


def put(at, x=(1, 0, 0), y=(0, 0, 1)):
    x, y = Vector(x).normalized(), Vector(y).normalized()
    m = Matrix((x, y, x.cross(y))).transposed().to_4x4()
    m.translation = at
    return m


# ---------------------------------------------------------------- body
hips = join("Hips", [
    lathe([(0.10, 0.70), (0.135, 0.74), (0.13, 0.82), (0.105, 0.88)], "Night", squash=0.8),
    # flared skirt with a pale hem
    lathe([(0.225, 0.615), (0.185, 0.70), (0.145, 0.80), (0.108, 0.885)], "Night", 22, squash=0.88),
    lathe([(0.226, 0.598), (0.235, 0.606), (0.230, 0.632), (0.215, 0.634)], "Silver", 22, squash=0.88),
], (0, 0, 0.78))
torso = join("Torso", [
    lathe([(0.115, 0.84), (0.104, 0.90), (0.112, 0.96), (0.134, 1.03), (0.124, 1.09), (0.06, 1.13), (0.046, 1.17)], "Pearl", 20, squash=0.74),
    # fitted bodice under a pale collar
    lathe([(0.122, 0.84), (0.110, 0.90), (0.118, 0.96), (0.137, 1.005), (0.128, 1.02)], "Night", 20, squash=0.78),
    lathe([(0.117, 0.872), (0.124, 0.878), (0.121, 0.906), (0.112, 0.910)], "Amber", 20, squash=0.80),
    lathe([(0.150, 1.045), (0.150, 1.065), (0.085, 1.135), (0.060, 1.14)], "NightLight", 20, squash=0.84),
    crescent(0.032, 0.014, "Amber", put((0.004, -0.128, 1.035), (0.5, 0, 0.87), (-0.87, 0, 0.5))),
    # quiver across the back with three fletched arrows
    lathe([(0.042, -0.20), (0.050, 0.16), (0.056, 0.17), (0.050, 0.18)], "NightLight", 12, at=(-0.05, 0.175, 1.00), rot=(0.10, -0.45, 0)),
    *[spike((-0.13 - 0.02 * i, 0.18 + 0.02 * (i % 2), 1.16), (-0.175 - 0.025 * i, 0.185 + 0.03 * (i % 2), 1.29), 0.022, "Moonlight", flat=0.3, steps=3) for i in range(3)],
], (0, 0, 0.88), hips)

face = [ball(1, "Skin", at=HEAD, scale=(RX, RY, RZ), n=24, rings=16), lathe([(0.040, 1.12), (0.038, 1.2)], "Skin", 12)]
for v in face[0].data.vertices:
    t = max(0.0, (HEAD.z - 0.02 - v.co.z) / RZ)
    v.co.x *= 1 - 0.38 * t * t
    v.co.y = v.co.y * (1 - 0.18 * t * t) - 0.012 * t
for s in (-1, 1):
    x = s * 0.066
    face += [
        decal(x, 1.336, 0.036, 0.044, "White", 0.004, power=2.6), decal(x - s * 0.002, 1.334, 0.026, 0.042, "Eye", 0.0055), decal(x - s * 0.002, 1.322, 0.020, 0.026, "Amber", 0.007),
        decal(x - 0.009, 1.352, 0.0085, 0.011, "White", 0.0085, 10), decal(x + s * 0.005, 1.378, 0.043, 0.0095, "Lash", 0.0075, tilt=s * 0.22), decal(x + s * 0.004, 1.416, 0.028, 0.0045, "SilverDeep", 0.004, 10, tilt=s * 0.06),
        decal(s * 0.098, 1.285, 0.020, 0.008, "Blush", 0.003, 10), ball(0.03, "Skin", at=(s * 0.172, 0.01, 1.335), scale=(0.4, 0.8, 1.1), n=10, rings=8),
        spike((s * 0.180, 0.0, 1.305), (s * 0.184, 0.0, 1.235), 0.011, "Amber", flat=1, n=6, steps=3),
    ]
face.append(decal(0, 1.258, 0.012, 0.004, "Lash", 0.006, 10))

hair = [ball(1, "Silver", at=HEAD + Vector((0, 0.022, 0.022)), scale=(0.19, 0.183, 0.19), n=22, rings=14)]
for v in hair[0].data.vertices:
    if v.co.y < -0.02 and v.co.z < 1.46:
        v.co.y = -0.02 + (v.co.y + 0.02) * 0.15
# swept fringe and long side locks
for x, tx, tz, w in ((-0.12, -0.150, 1.33, 0.046), (-0.07, -0.105, 1.375, 0.046), (-0.02, -0.050, 1.392, 0.046), (0.03, 0.015, 1.398, 0.044), (0.075, 0.085, 1.385, 0.046), (0.115, 0.148, 1.335, 0.046)):
    hair.append(spike((x * 0.75, -0.085, 1.525), (tx, -0.155 if abs(tx) < 0.13 else -0.10, tz), w, "Silver", (0, -0.05, 0.015)))
for s in (-1, 1):
    hair.append(spike((s * 0.135, -0.06, 1.47), (s * 0.165, -0.085, 1.02), 0.036, "Silver", (s * 0.045, -0.03, 0)))
    hair.append(spike((s * 0.15, -0.02, 1.46), (s * 0.185, -0.02, 1.12), 0.040, "Silver", (s * 0.045, 0, 0)))
# a long fall down the back, darker underneath
for i in range(11):
    a = math.radians(12 + 156 * i / 10)
    d = Vector((math.cos(a), math.sin(a), 0))
    long = 0.60 + 0.07 * (i % 3) + 0.10 * math.sin(a)
    hair.append(spike(HEAD + d * 0.12 + Vector((0, 0.02, 0.06)), HEAD + Vector((d.x * 0.19, 0.10 + d.y * 0.14, -long)), 0.064, "SilverDeep" if i % 2 else "Silver", d * 0.09, steps=7))
hair.append(crescent(0.062, 0.016, "Amber", put((0.150, -0.075, 1.475), (0.35, 0.35, 0.87), (-0.45, -0.75, 0.48))))
hair.append(ball(0.014, "Moonlight", at=(0.166, -0.080, 1.492), n=10, rings=8))
join("Head", face + hair, (0, 0, 1.15), torso)

for s, tag in ((1, "L"), (-1, "R")):
    sx = s * 0.150
    arm = join("Arm" + tag, [
        ball(0.050, "NightLight", at=(sx, 0, 1.055), scale=(1.1, 1.1, 1), n=12, rings=8),
        lathe([(0.029, 0.86), (0.032, 0.92), (0.040, 1.055)], "Skin", 12, at=(sx, 0, 0)),
    ], (sx, 0, 1.055), torso)
    join("Fore" + tag, [
        lathe([(0.025, 0.685), (0.029, 0.74), (0.031, 0.87)], "Night", 12, at=(sx, 0, 0)), lathe([(0.034, 0.835), (0.038, 0.842), (0.038, 0.862), (0.033, 0.868)], "Silver", 12, at=(sx, 0, 0)),
        lathe([(0.033, 0.700), (0.038, 0.71), (0.036, 0.77), (0.031, 0.78)], "Amber" if s > 0 else "NightLight", 12, at=(sx, 0, 0)),
        ball(0.034, "Skin", at=(sx, -0.004, 0.655), scale=(0.8, 1, 1.15), n=12, rings=8), ball(0.013, "Skin", at=(sx - s * 0.01, -0.034, 0.665), scale=(1, 1, 1.6), n=8, rings=6),
    ], (sx, 0, 0.865), arm)
    lx = s * 0.072
    leg = join("Leg" + tag, [lathe([(0.050, 0.42), (0.062, 0.50), (0.074, 0.66), (0.074, 0.76)], "Skin", 14, at=(lx, 0, 0)), lathe([(0.056, 0.41), (0.067, 0.50), (0.071, 0.56), (0.066, 0.565)], "Boot", 14, at=(lx, 0, 0)), lathe([(0.071, 0.545), (0.075, 0.552), (0.075, 0.568), (0.070, 0.574)], "Silver", 14, at=(lx, 0, 0))], (lx, 0, 0.74), hips)
    join("Shin" + tag, [
        lathe([(0.044, 0.06), (0.046, 0.12), (0.056, 0.28), (0.052, 0.44)], "Boot", 14, at=(lx, 0, 0)),
        crescent(0.030, 0.012, "Amber", put((lx, -0.055, 0.40), (0, 0, 1), (1, 0, 0))),
        ball(0.058, "Boot", at=(lx, -0.032, 0.045), scale=(0.82, 1.5, 0.75), n=14, rings=8), ball(0.052, "Silver", at=(lx, -0.028, 0.016), scale=(1, 1.75, 0.32), n=14, rings=8),
    ], (lx, 0, 0.43), leg)

# two long tails instead of one short cape
tails = []
for s in (-1, 1):
    v, f = [], []
    R, C = 9, 5
    for side in (0, 1):
        for r in range(R):
            t = r / (R - 1)
            for c in range(C):
                u = c / (C - 1) * 2 - 1
                w = 0.045 + 0.045 * math.sin(math.pi * min(1, t * 1.25) * 0.8)
                v.append((s * (0.065 + 0.085 * t) + u * w * (1 - 0.75 * max(0, t - 0.8) / 0.2), 0.125 + 0.13 * t + side * 0.010 + 0.010 * math.cos(u * 3), 1.10 - 0.68 * t))
    for side in (0, 1):
        o = side * R * C
        for r in range(R - 1):
            for c in range(C - 1):
                q = (o + r * C + c, o + r * C + c + 1, o + (r + 1) * C + c + 1, o + (r + 1) * C + c)
                f.append(q if side else tuple(reversed(q)))
    tails.append(piece(v, f, "NightLight"))
join("Cape", tails, (0, 0.10, 1.11), torso)

# ---------------------------------------------------------------- bow
# Limbs lie front to back at rest, so the bow stands upright once the left arm points ahead.
fore_l = bpy.data.objects["ForeL"]
hx = 0.150
bow = [lathe([(0.017, -0.075), (0.020, 0), (0.017, 0.075)], "Night", 10, at=(hx, 0, 0.640), rot=(math.pi / 2, 0, 0))]
tips = []
for s in (-1, 1):
    pts = []
    for i in range(13):
        t = i / 12
        pts.append((Vector((hx, s * (0.06 + 0.60 * math.sin(t * 1.35)), 0.640 - 0.05 * math.sin(math.pi * min(1, t * 2)) * (t < 0.5) + 0.40 * t ** 2.1)), 0.044 * math.sin(math.pi * (0.22 + 0.78 * t)) ** 0.8 + 0.004))
    v, f = [], []
    for i, (p, w) in enumerate(pts):
        q = (pts[min(i + 1, 12)][0] - pts[max(i - 1, 0)][0]).normalized()
        nrm = Vector((0, -q.z, q.y))
        v += [p + nrm * w, p + Vector((0.011, 0, 0)), p - nrm * w * 0.55, p - Vector((0.011, 0, 0))]
    for i in range(12):
        for k in range(4):
            a, b = i * 4 + k, i * 4 + (k + 1) % 4
            f.append((a, b, b + 4, a + 4))
    bow.append(piece(v, f, "Silver", smooth=False))
    tips.append(pts[-1][0])
    bow.append(ball(0.020, "Amber", at=(hx, s * 0.085, 0.640), n=10, rings=8))
    bow.append(spike(pts[7][0], pts[7][0] + Vector((0, s * 0.13, -0.10)), 0.026, "Amber", flat=0.4, steps=4))
bow.append(lathe([(0.0035, 0), (0.0035, (tips[1] - tips[0]).length)], "Moonlight", 6, at=tips[0], rot=(-math.pi / 2, 0, 0)))
join("Bow", bow, (hx, 0, 0.655), fore_l)
join("Arrow", [
    lathe([(0.007, 0.42), (0.007, 1.12)], "Moonlight", 8, at=(hx + 0.02, 0, 0)),
    lathe([(0.001, 0.32), (0.026, 0.40), (0.008, 0.43)], "Moonlight", 6, at=(hx + 0.02, 0, 0)),
    *[box(0.004, 0.06, 0.11, "Pearl", at=(hx + 0.02, 0, 0.99), rot=(0, 0, a)) for a in (0, 1.05, 2.1)],
], (hx, 0, 0.655), fore_l)

# ---------------------------------------------------------------- crescent glider
wing = crescent(1.30, 0.03, "NightLight", put((0, -0.72, 1.80), (0, -1, 0), (1, 0, 0)), bite=0.92, shift=0.50, n=28)
edge = crescent(1.33, 0.012, "Silver", put((0, -0.72, 1.80), (0, -1, 0), (1, 0, 0)), bite=0.985, shift=0.10, n=28)
for ob in (wing, edge):
    for v in ob.data.vertices:
        v.co.z += 0.14 - 0.16 * v.co.x ** 2
cords = [spike((s * 0.14, 0.02, 1.02), (s * 0.22, -0.18, 1.92), 0.010, "Boot", flat=1) for s in (-1, 1)]
join("Glider", [wing, edge, *cords], (0, 0.08, 1.05), torso)

ALL = list(bpy.context.scene.objects)
export(ALL, os.path.join(OUT, "archer.glb"))

if len(args) > 1:
    sc = bpy.context.scene
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "MATERIAL"
    sc.display.shading.show_object_outline = True
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x, sc.render.resolution_y = 480, 620
    base = os.path.splitext(os.path.abspath(args[1]))[0]
    for n, loc, look, lens, glide in (("front", (0.9, -3.6, 1.35), (0, 0, 0.85), 60, False), ("back", (-1.6, 3.2, 1.5), (0, 0, 0.85), 60, False), ("face", (0.35, -1.5, 1.42), (0, 0, 1.36), 70, False), ("glide", (2.4, -5.0, 3.2), (0, 0.2, 1.35), 50, True)):
        bpy.data.objects["Glider"].hide_render = not glide
        cam.data.lens = lens
        cam.location = loc
        cam.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{base}-{n}.png"
        bpy.ops.render.render(write_still=True)
