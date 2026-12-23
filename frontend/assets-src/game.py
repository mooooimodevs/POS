"""Models for /game: the cook-adventurer (hero.glb) and the world props (props.glb).

Usage: blender -b --factory-startup -P assets-src/game.py -- assets-src/models [preview.png]

Hero parts are separate objects parented at their joints; hero.ts poses them by
name. Blender -Y is the front, which becomes +Z in the page.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import HEAD, OUT, RX, RY, RZ, args, ball, box, decal, export, join, lathe, piece, rough, spike

# ---------------------------------------------------------------- hero, 1.62 tall
hips = join("Hips", [lathe([(0.10, 0.70), (0.135, 0.74), (0.13, 0.82), (0.105, 0.88)], "Navy", squash=0.8)], (0, 0, 0.78))
torso = join("Torso", [
    lathe([(0.155, 0.70), (0.15, 0.74), (0.112, 0.86), (0.115, 0.93), (0.14, 1.03), (0.13, 1.09), (0.06, 1.13), (0.045, 1.17)], "Cream", 20, squash=0.72),
    # open blue vest, belt with buckle and pouch
    lathe([(0.182, 0.78), (0.136, 0.88), (0.136, 0.94), (0.157, 1.03), (0.146, 1.092), (0.075, 1.13)], "Blue", 20, squash=0.8),
    box(0.10, 0.03, 0.27, "Cream", at=(0, -0.116, 0.81), taper=0.9),
    lathe([(0.140, 0.866), (0.150, 0.870), (0.150, 0.904), (0.140, 0.908)], "Leather", 20, squash=0.90),
    box(0.05, 0.02, 0.045, "Gold", at=(0, -0.132, 0.865)),
    ball(0.045, "Leather", at=(0.15, -0.02, 0.84), scale=(0.7, 1, 1)),
    # scarf ring
    lathe([(0.075, 1.10), (0.105, 1.115), (0.108, 1.145), (0.078, 1.17), (0.05, 1.165)], "Red", 18, squash=0.92),
], (0, 0, 0.88), hips)

face = [ball(1, "Skin", at=HEAD, scale=(RX, RY, RZ), n=24, rings=16), lathe([(0.042, 1.12), (0.04, 1.2)], "Skin", 12)]
# pull the lower half in for a small chin
for v in face[0].data.vertices:
    t = max(0.0, (HEAD.z - 0.02 - v.co.z) / RZ)
    v.co.x *= 1 - 0.34 * t * t
    v.co.y = v.co.y * (1 - 0.18 * t * t) - 0.012 * t
for s in (-1, 1):
    x = s * 0.066
    face += [
        decal(x, 1.338, 0.034, 0.046, "White", 0.004, power=2.6), decal(x - s * 0.002, 1.336, 0.025, 0.042, "Eye", 0.0055), decal(x - s * 0.002, 1.322, 0.018, 0.022, "Iris", 0.007),
        decal(x - 0.009, 1.355, 0.0085, 0.011, "White", 0.0085, 10), decal(x + s * 0.002, 1.381, 0.040, 0.0085, "Lash", 0.0075, tilt=s * 0.12), decal(x + s * 0.004, 1.418, 0.030, 0.005, "Hair", 0.004, 10, tilt=s * 0.10),
        decal(s * 0.098, 1.285, 0.020, 0.009, "Blush", 0.003, 10), ball(0.03, "Skin", at=(s * 0.172, 0.01, 1.335), scale=(0.4, 0.8, 1.1), n=10, rings=8),
    ]
face.append(decal(0, 1.258, 0.014, 0.0045, "Lash", 0.006, 10))
hair = [ball(1, "Hair", at=HEAD + Vector((0, 0.022, 0.022)), scale=(0.19, 0.183, 0.19), n=22, rings=14)]
# open the cap over the face
for v in hair[0].data.vertices:
    if v.co.y < -0.02 and v.co.z < 1.46:
        v.co.y = -0.02 + (v.co.y + 0.02) * 0.15
for x, tx, tz, w in ((-0.13, -0.165, 1.24, 0.045), (-0.09, -0.115, 1.355, 0.045), (-0.04, -0.045, 1.375, 0.046), (0.02, 0.005, 1.40, 0.044), (0.07, 0.09, 1.375, 0.046), (0.115, 0.15, 1.345, 0.045), (0.14, 0.17, 1.24, 0.042)):
    hair.append(spike((x * 0.75, -0.085, 1.525), (tx, -0.155 if abs(tx) < 0.13 else -0.09, tz), w, "Hair", (0, -0.05, 0.015)))
for i in range(15):
    a = math.radians(-20 + 220 * i / 14)
    d = Vector((math.cos(a), math.sin(a), 0))
    hair.append(spike(HEAD + d * 0.13 + Vector((0, 0.02, 0.05)), HEAD + d * (0.225 + 0.02 * (i % 2)) + Vector((0, 0.03, -0.20 + 0.035 * (i % 3))), 0.058, "Hair", d * 0.05))
for x, y, tx, ty, tz in ((-0.06, 0.02, -0.17, 0.05, 1.60), (0.05, 0.03, 0.13, 0.10, 1.63), (0, 0.08, -0.03, 0.22, 1.59), (0.0, -0.02, -0.05, -0.09, 1.62)):
    hair.append(spike((x, y, 1.50), (tx, ty, tz), 0.05, "Hair", (0, 0, 0.03)))
hair.append(spike((0.02, 0.17, 1.38), (0.05, 0.27, 0.98), 0.042, "HairTip", (0, 0.09, 0)))
hair.append(lathe([(0.028, -0.014), (0.03, 0), (0.028, 0.014)], "Gold", 10, at=(0.022, 0.20, 1.36), rot=(0.5, 0, 0)))
head = join("Head", face + hair, (0, 0, 1.15), torso)

for s, tag in ((1, "L"), (-1, "R")):
    # +X is the character's left when it faces -Y
    sx = s * 0.150
    arm = join("Arm" + tag, [ball(0.052, "Blue", at=(sx, 0, 1.055), n=12, rings=8), lathe([(0.030, 0.86), (0.036, 0.90), (0.052, 0.93), (0.048, 1.055)], "Cream", 12, at=(sx, 0, 0))], (sx, 0, 1.055), torso)
    fore = [lathe([(0.026, 0.685), (0.030, 0.74), (0.033, 0.87)], "Skin", 12, at=(sx, 0, 0)), lathe([(0.037, 0.695), (0.042, 0.71), (0.041, 0.785), (0.035, 0.80)], "Leather", 12, at=(sx, 0, 0)),
            ball(0.036, "Skin", at=(sx, -0.004, 0.655), scale=(0.8, 1, 1.15), n=12, rings=8), ball(0.014, "Skin", at=(sx - s * 0.01, -0.036, 0.665), scale=(1, 1, 1.6), n=8, rings=6)]
    join("Fore" + tag, fore, (sx, 0, 0.865), arm)
    lx = s * 0.072
    leg = join("Leg" + tag, [lathe([(0.052, 0.42), (0.066, 0.50), (0.078, 0.66), (0.074, 0.76)], "Navy", 14, at=(lx, 0, 0))], (lx, 0, 0.74), hips)
    join("Shin" + tag, [
        lathe([(0.047, 0.06), (0.05, 0.12), (0.058, 0.28), (0.052, 0.44)], "Leather", 14, at=(lx, 0, 0)), lathe([(0.062, 0.335), (0.067, 0.345), (0.067, 0.385), (0.060, 0.395)], "Cream", 14, at=(lx, 0, 0)),
        ball(0.062, "Leather", at=(lx, -0.032, 0.045), scale=(0.85, 1.5, 0.75), n=14, rings=8), ball(0.055, "Navy", at=(lx, -0.028, 0.018), scale=(1, 1.75, 0.35), n=14, rings=8),
    ], (lx, 0, 0.43), leg)

# short cape: a curved sheet with thickness
v, f = [], []
R, C = 13, 17
for side in (0, 1):
    for r in range(R):
        t = r / (R - 1)
        for c in range(C):
            u = c / (C - 1) * 2 - 1
            w = 0.115 + 0.13 * t
            v.append((u * w, 0.105 + 0.10 * t - 0.055 * u * u + side * 0.012 + 0.012 * math.cos(u * 9) * t, 1.115 - 0.56 * t + (0.04 * abs(u) if r == R - 1 else 0)))
for side in (0, 1):
    o = side * R * C
    for r in range(R - 1):
        for c in range(C - 1):
            q = (o + r * C + c, o + r * C + c + 1, o + (r + 1) * C + c + 1, o + (r + 1) * C + c)
            f.append(q if side else tuple(reversed(q)))
edge = [c for c in range(C)] + [r * C + C - 1 for r in range(1, R)] + [(R - 1) * C + c for c in range(C - 2, -1, -1)] + [r * C for r in range(R - 2, 0, -1)]
for i, a in enumerate(edge):
    b = edge[(i + 1) % len(edge)]
    f.append((a, b, b + R * C, a + R * C))
join("Cape", [piece(v, f, "Red")], (0, 0.10, 1.11), torso)

# cleaver sword, held in the right hand, blade forward
fore_r = bpy.data.objects["ForeR"]
hx = -0.150
blade = [(-0.0, 0.10), (-0.055, 0.14), (-0.085, 0.70), (0.02, 0.92), (0.055, 0.80), (0.05, 0.14)]
bv = [(hx + t, -(y - 0.0), 0.655 + x) for t in (-0.009, 0.009) for x, y in blade]
nb = len(blade)
bf = [tuple(range(nb)), tuple(reversed(range(nb, 2 * nb)))] + [((i + 1) % nb, i, nb + i, nb + (i + 1) % nb) for i in range(nb)]
join("Sword", [piece(bv, bf, "Blade", smooth=False), box(0.03, 0.03, 0.15, "Gold", at=(hx, -0.10, 0.58)), lathe([(0.016, 0), (0.018, 0.2)], "Leather", 10, at=(hx, 0.09, 0.655), rot=(math.pi / 2, 0, 0)), ball(0.026, "Gold", at=(hx, 0.10, 0.655), n=10, rings=8)], (hx, 0, 0.655), fore_r)

# leaf-shaped glider
gv, gf = [], []
S, K = 24, 9
for s in (-1, 1):
    o = len(gv)
    for i in range(S + 1):
        t = i / S
        for k in range(K):
            u = k / (K - 1)
            chord = 0.62 * math.sin(math.pi * (0.16 + 0.84 * t) ** 0.8) * (1 - 0.25 * t) + 0.02
            gv.append((s * (0.03 + 1.25 * t), 0.10 + 0.25 * t * t - chord * 0.35 + u * chord, 1.78 + 0.16 * math.sin(math.pi * t * 0.8) - 0.10 * t + 0.05 * math.sin(math.pi * u)))
    for i in range(S):
        for k in range(K - 1):
            a = o + i * K + k
            gf.append((a, a + 1, a + K + 1, a + K))
            
glider = [piece(gv, gf, "Blue")]
sol = glider[0].modifiers.new("S", "SOLIDIFY"); sol.thickness = 0.02
with bpy.context.temp_override(object=glider[0], active_object=glider[0], selected_objects=[glider[0]]):
    bpy.ops.object.modifier_apply(modifier="S")
for s in (-1, 1):
    glider.append(spike((s * 0.02, 0.06, 1.80), (s * 1.24, 0.30, 1.80), 0.022, "Gold", (0, -0.05, 0.10), 1, 6, 10))
    glider.append(spike((s * 0.14, 0.02, 1.02), (s * 0.16, 0.08, 1.88), 0.010, "Leather", flat=1))
join("Glider", glider, (0, 0.08, 1.05), torso)

HERO = list(bpy.context.scene.objects)

# ---------------------------------------------------------------- props
random.seed(11)


def tree(name, tall, far=False):
    """`far` is the light version drawn in the distance: same shape, a third of the triangles."""
    random.seed(tall)
    obs = [lathe([(0.34, -0.3), (0.22, 0.3), (0.16, tall * 0.5), (0.10, tall)], "Bark", 5 if far else 9, soft=not far)]
    for i in range(5):
        a = i * 1.257
        obs.append(spike((0, 0, tall * 0.62), (math.cos(a) * 1.0, math.sin(a) * 1.0, tall * 0.98), 0.09, "Bark", flat=1, n=3 if far else 6, steps=2 if far else 4, facets=True))
    blobs = [(0, 0, tall + 0.75, 1.25)] + [(math.cos(i * 1.257) * 1.05, math.sin(i * 1.257) * 1.05, tall + 0.15 * (i % 2) - 0.02, 0.92) for i in range(5)]
    for i, (x, y, z, r) in enumerate(blobs):
        obs.append(rough(ball(r, "LeafLight" if i in (0, 3) else "Leaf", scale=(1, 1, 0.78), n=7 if far else 11, rings=5 if far else 8), 0.16, 1.9))
        obs[-1].data.transform(Matrix.Translation((x, y, z)))
    join(name, obs)


tree("TreeA", 2.6)
tree("TreeB", 3.5)
tree("TreeAFar", 2.6, True)
tree("TreeBFar", 3.5, True)
random.seed(5)
r = rough(ball(0.8, "Rock", scale=(1.1, 0.9, 0.75), n=13, rings=8), 0.42, 1.7)
join("Rock", [r])
join("Pillar", [box(1.3, 1.3, 0.35, "Stone"), lathe([(0.44, 0.35), (0.38, 0.6), (0.36, 3.0), (0.43, 3.2)], "Stone", 10), box(1.05, 1.05, 0.28, "Stone", at=(0, 0, 3.2)), box(0.5, 0.8, 0.1, "Gold", at=(0, 0, 3.48))])
join("Camp", [
    lathe([(0.12, 0.55), (0.46, 0.60), (0.60, 0.85), (0.58, 1.12), (0.64, 1.16), (0.64, 1.20), (0.54, 1.18), (0.50, 1.02), (0.02, 1.0)], "Iron", 20),
    lathe([(0.5, 1.04), (0.02, 1.07)], "Fire", 16),
    *[spike((math.cos(a) * 1.05, math.sin(a) * 1.05, 0), (-math.cos(a) * 0.12, -math.sin(a) * 0.12, 2.25), 0.07, "Bark", flat=1, n=6) for a in (0.5, 2.6, 4.7)],
    *[lathe([(0.10, -0.55), (0.10, 0.55)], "Bark", 8, at=(0, 0, 0.12), rot=(math.pi / 2, 0, a)) for a in (0.3, 1.35, 2.4)],
    *[spike((math.cos(i) * 0.22, math.sin(i) * 0.22, 0.12), (math.cos(i) * 0.12, math.sin(i) * 0.12, 0.62), 0.13, "Fire") for i in range(6)],
])
join("Telur", [ball(0.30, "Shell", scale=(1, 1, 1.28))])
join("Cabai", [spike((0, 0, 0.32), (0.10, 0, -0.45), 0.17, "Red", (-0.12, 0, 0), 1, 12, 9), ball(0.12, "Green", at=(0, 0, 0.34), scale=(1.2, 1.2, 0.5)), spike((0, 0, 0.36), (0.08, 0, 0.58), 0.04, "Green", flat=1)])
join("Bawang", [lathe([(0.03, -0.34), (0.20, -0.26), (0.32, -0.05), (0.27, 0.13), (0.12, 0.27), (0.05, 0.42), (0.02, 0.5)], "Onion", 16), spike((0.02, 0, 0.36), (0.1, 0, 0.66), 0.04, "Green", flat=1), spike((-0.02, 0, 0.36), (-0.08, 0.02, 0.6), 0.035, "Green", flat=1)])
join("Beras", [lathe([(0.24, -0.38), (0.34, -0.30), (0.35, 0.0), (0.26, 0.22), (0.12, 0.30), (0.20, 0.42), (0.17, 0.44)], "Sack", 14, squash=0.8), lathe([(0.135, 0.27), (0.15, 0.30), (0.135, 0.33)], "Red", 14, squash=0.8), ball(0.15, "White", at=(0, 0, 0.42), scale=(1, 0.8, 0.5))])
join("Kecap", [lathe([(0.17, -0.40), (0.18, -0.36), (0.18, 0.08), (0.07, 0.24), (0.065, 0.40)], "Soy", 16), lathe([(0.183, -0.26), (0.184, -0.02)], "Cream", 16), lathe([(0.08, 0.38), (0.08, 0.50)], "Red", 12)])
PROPS = [o for o in bpy.context.scene.objects if o not in HERO]


export(HERO, os.path.join(OUT, "hero.glb"))
export(PROPS, os.path.join(OUT, "props.glb"), alone=PROPS, strength=0.62, tint=(1, 0.96, 0.84))

if len(args) > 1:
    for i, o in enumerate(PROPS):
        o.location = ((i - 5) * 2.6, 9, 0.5)
    sc = bpy.context.scene
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "MATERIAL"
    sc.display.shading.show_object_outline = True
    sc.render.resolution_x, sc.render.resolution_y = 560, 700
    gl = bpy.data.objects["Glider"]
    base = os.path.splitext(os.path.abspath(args[1]))[0]
    for n, loc, look, lens, hide in (("front", (0.9, -3.6, 1.35), (0, 0, 0.85), 60, True), ("back", (-1.6, 3.2, 1.5), (0, 0, 0.85), 60, True), ("face", (0.35, -1.5, 1.42), (0, 0, 1.36), 70, True), ("props", (0, -9, 5), (0, 9, 1.6), 32, False)):
        gl.hide_render = hide
        cam.data.lens = lens
        cam.location = loc
        cam.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{base}-{n}.png"
        bpy.ops.render.render(write_still=True)
