"""Kelam, the dark-flame knight for /game (knight.glb).

Usage: blender -b --factory-startup -P assets-src/knight.py -- assets-src/models [preview.png]

Only a silhouette: dark.ts burns "Void" parts with a flame shader and lights
"Ember" parts. Joint names and heights match the cook in game.py.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import COLORS, OUT, args, ball, box, export, join, lathe, piece, shots, spike

COLORS.update({"Void": (0.03, 0.01, 0.07), "Ember": (0.62, 0.22, 1.0), "Steel": (0.06, 0.03, 0.12)})
random.seed(9)

hips = join("Hips", [
    lathe([(0.10, 0.68), (0.150, 0.74), (0.140, 0.82), (0.112, 0.88)], "Void", squash=0.8),
    # tattered flame skirt
    *[spike((math.cos(a) * 0.12, math.sin(a) * 0.10, 0.84), (math.cos(a) * (0.23 + 0.03 * (i % 2)), math.sin(a) * 0.21, 0.44 + 0.08 * (i % 3)), 0.066, "Void", (math.cos(a) * 0.03, math.sin(a) * 0.03, 0), 0.4) for i, a in enumerate(math.tau * k / 11 for k in range(11))],
], (0, 0, 0.78))
torso = join("Torso", [
    lathe([(0.118, 0.84), (0.112, 0.90), (0.150, 1.00), (0.176, 1.07), (0.130, 1.12), (0.06, 1.15), (0.05, 1.18)], "Void", 18, squash=0.76),
    # split breastplate, light leaking through the seam
    spike((0, -0.128, 1.10), (0, -0.098, 0.87), 0.020, "Ember", flat=0.5, n=6),
    spike((0.035, -0.128, 1.05), (0.115, -0.085, 0.985), 0.010, "Ember", flat=0.5, n=6), spike((-0.035, -0.128, 1.05), (-0.115, -0.085, 0.985), 0.010, "Ember", flat=0.5, n=6),
    *[spike((s * 0.10, 0.06, 1.12), (s * (0.17 + 0.05 * k), 0.16 + 0.04 * k, 1.36 - 0.10 * k), 0.045, "Void", (0, 0.05, 0)) for s in (-1, 1) for k in (0, 1)],
], (0, 0, 0.88), hips)
head = [
    lathe([(0.05, 1.12), (0.05, 1.20)], "Void", 12),
    lathe([(0.050, 1.175), (0.110, 1.215), (0.142, 1.30), (0.150, 1.40), (0.118, 1.50), (0.05, 1.555), (0.004, 1.57)], "Void", 18, squash=1.06),
    # beaked visor
    spike((0, -0.10, 1.40), (0, -0.215, 1.225), 0.080, "Void", (0, -0.02, 0.02), 0.8, 8),
]
for s in (-1, 1):
    head += [
        spike((s * 0.022, -0.176, 1.340), (s * 0.128, -0.128, 1.402), 0.030, "Ember", flat=0.7, n=6),
        # swept horns
        spike((s * 0.11, -0.01, 1.47), (s * 0.27, 0.10, 1.80), 0.046, "Void", (s * 0.10, -0.02, -0.03), 1, 8, 8),
    ]
# a mane of fire instead of hair
for i in range(9):
    a = math.radians(35 + 110 * i / 8)
    head.append(spike((math.cos(a) * 0.08, math.sin(a) * 0.09, 1.50 - 0.05 * (i % 2)), (math.cos(a) * 0.17, 0.20 + 0.12 * math.sin(a), 1.68 - 0.20 * (i % 3)), 0.055, "Void", (0, 0.05, 0.06)))
join("Head", head, (0, 0, 1.15), torso)

for s, tag in ((1, "L"), (-1, "R")):
    sx = s * 0.165
    arm = join("Arm" + tag, [
        ball(0.082, "Void", at=(sx + s * 0.012, 0, 1.085), scale=(1.1, 1.05, 0.85), n=14, rings=8),
        spike((sx + s * 0.03, 0, 1.11), (sx + s * 0.16, 0.02, 1.25), 0.052, "Void", (s * 0.03, 0, -0.02), 0.8), spike((sx + s * 0.05, 0.02, 1.07), (sx + s * 0.17, 0.05, 1.11), 0.040, "Void", flat=0.8),
        lathe([(0.034, 0.86), (0.042, 0.92), (0.052, 1.06)], "Void", 12, at=(sx, 0, 0)),
    ], (sx, 0, 1.055), torso)
    join("Fore" + tag, [
        lathe([(0.030, 0.685), (0.050, 0.72), (0.046, 0.82), (0.036, 0.87)], "Void", 12, at=(sx, 0, 0)),
        lathe([(0.051, 0.735), (0.053, 0.742), (0.051, 0.749)], "Ember", 12, at=(sx, 0, 0)),
        spike((sx + s * 0.02, 0.03, 0.80), (sx + s * 0.05, 0.13, 0.93), 0.030, "Void"),
        ball(0.042, "Void", at=(sx, -0.004, 0.655), scale=(0.85, 1, 1.1), n=10, rings=8),
        *[spike((sx + (k - 1) * 0.020, -0.02, 0.635), (sx + (k - 1) * 0.024, -0.05, 0.575), 0.012, "Void", (0, -0.015, 0), 1, 5, 3) for k in range(3)],
    ], (sx, 0, 0.865), arm)
    lx = s * 0.078
    leg = join("Leg" + tag, [lathe([(0.052, 0.42), (0.072, 0.52), (0.086, 0.66), (0.078, 0.76)], "Void", 12, at=(lx, 0, 0))], (lx, 0, 0.74), hips)
    join("Shin" + tag, [
        lathe([(0.050, 0.05), (0.056, 0.14), (0.066, 0.30), (0.054, 0.44)], "Void", 12, at=(lx, 0, 0)),
        spike((lx, -0.05, 0.40), (lx, -0.085, 0.55), 0.040, "Void"), spike((lx, -0.066, 0.36), (lx, -0.056, 0.16), 0.010, "Ember", flat=0.5, n=6),
        spike((lx, 0.02, 0.045), (lx, -0.17, 0.02), 0.058, "Void", (0, 0, 0.02), 0.7, 8),
    ], (lx, 0, 0.43), leg)

# a ragged cape of flame tongues
cape = []
for i in range(9):
    u = i / 4 - 1
    cape.append(spike((u * 0.13, 0.115, 1.12), (u * 0.30, 0.27 - 0.05 * u * u, 0.30 + 0.12 * (i % 3) + 0.10 * abs(u)), 0.072, "Void", (u * 0.03, 0.05, 0), 0.28, 7, 7))
join("Cape", cape, (0, 0.10, 1.11), torso)

# greatsword, blade forward at rest like the cook's
hx = -0.165
fore = bpy.data.objects["ForeR"]


def slab(outline, half, m):
    n = len(outline)
    mid = [(hx, -y, 0.655 + z * 0.12) for y, z in outline]
    rim = [(hx, -y, 0.655 + z) for y, z in outline]
    v = [(hx - half, *p[1:]) for p in mid] + rim + [(hx + half, *p[1:]) for p in mid]
    f = [tuple(range(n)), tuple(reversed(range(2 * n, 3 * n)))]
    for i in range(n):
        j = (i + 1) % n
        f += [(i, n + i, n + j, j), (n + i, 2 * n + i, 2 * n + j, n + j)]
    return piece(v, f, m, smooth=False)


blade = [(0.13, -0.060), (0.34, -0.078), (0.42, -0.110), (0.50, -0.080), (1.10, -0.070), (1.42, 0.0), (1.10, 0.062), (0.74, 0.070), (0.66, 0.100), (0.58, 0.070), (0.13, 0.055)]
join("Sword", [
    slab(blade, 0.016, "Steel"),
    slab([(0.20, -0.016), (1.18, -0.010), (1.30, 0.0), (1.18, 0.010), (0.20, 0.016)], 0.021, "Ember"),
    spike((hx, -0.11, 0.655), (hx, -0.20, 0.85), 0.034, "Steel", (0, 0.03, 0)), spike((hx, -0.11, 0.655), (hx, -0.20, 0.46), 0.034, "Steel", (0, 0.03, 0)),
    ball(0.030, "Ember", at=(hx, -0.115, 0.655), n=10, rings=8),
    lathe([(0.017, 0), (0.019, 0.28)], "Steel", 10, at=(hx, 0.18, 0.655), rot=(math.pi / 2, 0, 0)), spike((hx, 0.17, 0.655), (hx, 0.26, 0.655), 0.030, "Steel", flat=1),
], (hx, 0, 0.655), fore)

# bat wings of shadow for gliding
glider = []
for s in (-1, 1):
    hand = Vector((s * 0.42, 0.10, 1.98))
    tips = [Vector(p) for p in ((s * 1.45, 0.12, 1.90), (s * 1.18, 0.52, 1.72), (s * 0.72, 0.78, 1.62), (s * 0.10, 0.62, 1.62))]
    root = Vector((s * 0.05, 0.10, 1.42))
    v, f = [root, hand], []
    for k in range(3):
        a, b = tips[k], tips[k + 1]
        i = len(v)
        v += [a, (a + b) / 2 + (hand - (a + b) / 2) * 0.24, b]
        f += [(1, i, i + 1), (1, i + 1, i + 2)]
    f.append((0, 1, len(v) - 1))
    glider.append(piece(v, f, "Void", smooth=False))
    for q in [root, *tips[:3]]:
        glider.append(spike(hand, q, 0.022, "Void", flat=1, n=6))
join("Glider", glider, (0, 0.08, 1.05), torso)

export(list(bpy.context.scene.objects), os.path.join(OUT, "knight.glb"))
if len(args) > 1:
    shots(os.path.splitext(os.path.abspath(args[1]))[0], [("a", (1.2, -4.0, 1.5), (0, -0.2, 0.95), 55), ("b", (-2.2, 3.6, 1.6), (0, 0, 0.95), 55)], hide=("Glider",))
