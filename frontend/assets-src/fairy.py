"""Pelita, the light fairy for /game (fairy.glb).

Usage: blender -b --factory-startup -P assets-src/fairy.py -- assets-src/models [preview.png]

Joint names and heights match the cook in game.py, so hero.ts can pose her too.
WingL and WingR hinge at the spine; hero.ts flaps them and spreads them for the ultimate.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import COLORS, HEAD, OUT, RX, RY, RZ, args, ball, decal, export, join, lathe, piece, shots, spike, sweep

COLORS.update({
    "Skin": (0.97, 0.74, 0.60), "Honey": (0.93, 0.60, 0.20), "HoneyDeep": (0.74, 0.38, 0.10), "Ivory": (0.95, 0.90, 0.78), "Petal": (0.95, 0.47, 0.40),
    "Sprout": (0.22, 0.52, 0.22), "Eye": (0.05, 0.22, 0.10), "Iris": (0.30, 0.70, 0.30), "Gold": (0.92, 0.60, 0.14), "Wood": (0.42, 0.24, 0.11),
    "Wing": (1.0, 0.90, 0.58), "Glow": (1.0, 0.84, 0.36),
})


def petal(base, tip, width, m, out, n=7):
    """Leaf-shaped sheet from base to tip, bulging along `out`; two sided."""
    a, b, o = Vector(base), Vector(tip), Vector(out)
    side = (b - a).cross(o).normalized()
    v, f = [], []
    for lift in (0, 0.006):
        for i in range(n + 1):
            t = i / n
            w = width * math.sin(math.pi * (0.16 + 0.84 * t)) ** 0.8 if t < 1 else 0.0008
            mid = a.lerp(b, t) + o * (0.05 * math.sin(math.pi * t) + lift)
            v += [mid - side * w - o * 0.012, mid, mid + side * w - o * 0.012]
    k = 3 * (n + 1)
    for layer in (0, 1):
        for i in range(n):
            for c in (0, 1):
                p = layer * k + i * 3 + c
                q = (p, p + 1, p + 4, p + 3)
                f.append(q if layer else tuple(reversed(q)))
    return piece(v, f, m)


# ---------------------------------------------------------------- body
skirt = [lathe([(0.10, 0.72), (0.125, 0.76), (0.120, 0.82), (0.100, 0.88)], "Ivory", squash=0.8)]
# two rings of petals make the skirt, blush under ivory
for ring, count, low, wide, spread, m in ((0, 9, 0.545, 0.070, 0.235, "Petal"), (1, 8, 0.625, 0.074, 0.215, "Ivory")):
    for i in range(count):
        a = 2 * math.pi * (i + 0.5 * ring) / count
        d = Vector((math.cos(a), math.sin(a) * 0.9, 0))
        skirt.append(petal(d * 0.095 + Vector((0, 0, 0.875)), d * spread + Vector((0, 0, low)), wide, m, d))
hips = join("Hips", skirt, (0, 0, 0.78))
torso = join("Torso", [
    lathe([(0.108, 0.84), (0.096, 0.90), (0.106, 0.96), (0.126, 1.03), (0.114, 1.09), (0.056, 1.13), (0.044, 1.17)], "Skin", 20, squash=0.74),
    lathe([(0.115, 0.845), (0.102, 0.90), (0.112, 0.96), (0.131, 1.015), (0.126, 1.045)], "Ivory", 20, squash=0.78),
    lathe([(0.112, 0.866), (0.119, 0.872), (0.115, 0.900), (0.106, 0.904)], "Gold", 20, squash=0.80),
    # leaves folded over the bodice, a glowing drop at the heart
    *[petal((s * 0.012, -0.100, 1.010), (s * 0.120, -0.062, 1.085), 0.030, "Sprout", (s * 0.2, -1, 0.2), 5) for s in (-1, 1)],
    ball(0.020, "Glow", at=(0, -0.112, 1.012), scale=(1, 0.7, 1.25), n=10, rings=8),
], (0, 0, 0.88), hips)

face = [ball(1, "Skin", at=HEAD, scale=(RX, RY, RZ), n=24, rings=16), lathe([(0.038, 1.12), (0.036, 1.2)], "Skin", 12)]
for v in face[0].data.vertices:
    t = max(0.0, (HEAD.z - 0.02 - v.co.z) / RZ)
    v.co.x *= 1 - 0.36 * t * t
    v.co.y = v.co.y * (1 - 0.18 * t * t) - 0.012 * t
for s in (-1, 1):
    x = s * 0.068
    face += [
        decal(x, 1.330, 0.040, 0.050, "White", 0.004, power=2.6), decal(x - s * 0.002, 1.328, 0.030, 0.047, "Eye", 0.0055), decal(x - s * 0.002, 1.314, 0.024, 0.030, "Iris", 0.007),
        decal(x - 0.010, 1.350, 0.010, 0.013, "White", 0.0085, 10), decal(x + 0.010, 1.308, 0.005, 0.006, "White", 0.0085, 8),
        decal(x + s * 0.004, 1.384, 0.045, 0.0080, "Lash", 0.0075, tilt=-s * 0.12), decal(x + s * 0.002, 1.420, 0.024, 0.0045, "HoneyDeep", 0.004, 10, tilt=-s * 0.10),
        decal(s * 0.100, 1.275, 0.024, 0.011, "Blush", 0.003, 10),
        # long pointed ears
        spike((s * 0.150, 0.010, 1.335), (s * 0.300, 0.045, 1.415), 0.032, "Skin", (0, 0, -0.012), flat=0.4, n=8),
    ]
face.append(decal(0, 1.250, 0.015, 0.0055, "Lash", 0.006, 10))

hair = [ball(1, "Honey", at=HEAD + Vector((0, 0.022, 0.024)), scale=(0.190, 0.184, 0.190), n=22, rings=14)]
for v in hair[0].data.vertices:
    if v.co.y < -0.02 and v.co.z < 1.46:
        v.co.y = -0.02 + (v.co.y + 0.02) * 0.15
for x, tx, tz, w in ((-0.12, -0.152, 1.35, 0.046), (-0.08, -0.108, 1.395, 0.046), (-0.03, -0.060, 1.412, 0.046), (0.02, 0.000, 1.405, 0.044), (0.07, 0.066, 1.410, 0.046), (0.115, 0.148, 1.350, 0.046)):
    hair.append(spike((x * 0.75, -0.085, 1.525), (tx, -0.155 if abs(tx) < 0.13 else -0.10, tz), w, "Honey", (0, -0.05, 0.015)))
for s in (-1, 1):
    hair.append(spike((s * 0.140, -0.05, 1.47), (s * 0.172, -0.075, 1.17), 0.032, "Honey", (s * 0.03, -0.03, 0)))
    # high twin tails curling outward
    for k, (dx, dy, dz, w, m) in enumerate(((0.36, 0.10, -0.40, 0.066, "Honey"), (0.28, 0.17, -0.46, 0.058, "HoneyDeep"), (0.42, 0.03, -0.26, 0.044, "Honey"))):
        root = Vector((s * 0.145, 0.075, 1.500))
        hair.append(spike(root, root + Vector((s * (dx - 0.12), dy, dz)), w, m, (s * 0.15, 0.03, 0.07), steps=8))
    hair.append(ball(0.036, "Gold", at=(s * 0.150, 0.072, 1.500), scale=(0.7, 1, 1), n=12, rings=8))
for i in range(7):
    a = math.radians(20 + 140 * i / 6)
    d = Vector((math.cos(a), math.sin(a), 0))
    hair.append(spike(HEAD + d * 0.13 + Vector((0, 0.02, 0.05)), HEAD + Vector((d.x * 0.165, 0.05 + d.y * 0.12, -0.215)), 0.056, "HoneyDeep" if i % 2 else "Honey", d * 0.06, steps=5))
# circlet of leaves with one lit bud
for i in range(9):
    a = math.radians(-160 + 140 * i / 8)
    at = HEAD + Vector((math.cos(a) * 0.196, 0.018 + math.sin(a) * 0.196, 0.105))
    along = Vector((-math.sin(a), math.cos(a), 0)) * (1 if i >= 4 else -1)
    if i != 4:
        hair.append(spike(at, at + along * 0.075 + Vector((0, 0, 0.040)), 0.018, "Sprout", flat=0.35, n=6, steps=4))
    else:
        hair += [ball(0.022, "Glow", at=at + Vector((0, -0.004, 0.012)), scale=(1, 0.8, 1.25), n=10, rings=8), *[spike(at, at + Vector((q * 0.040, -0.004, 0.040)), 0.015, "Gold", flat=0.4, n=6, steps=3) for q in (-1, 1)]]
join("Head", face + hair, (0, 0, 1.15), torso)

for s, tag in ((1, "L"), (-1, "R")):
    sx = s * 0.142
    arm = join("Arm" + tag, [
        lathe([(0.026, 0.86), (0.029, 0.92), (0.036, 1.055)], "Skin", 12, at=(sx, 0, 0)), ball(0.036, "Skin", at=(sx, 0, 1.055), n=12, rings=8),
        *[petal((sx, 0, 1.085), (sx + math.cos(a) * 0.075, math.sin(a) * 0.075, 0.985), 0.034, "Petal", (math.cos(a), math.sin(a), 0.2), 5) for a in (0.3, 1.55, 2.8, 4.05, 5.3)],
    ], (sx, 0, 1.055), torso)
    join("Fore" + tag, [
        lathe([(0.022, 0.685), (0.026, 0.76), (0.028, 0.87)], "Skin", 12, at=(sx, 0, 0)), lathe([(0.027, 0.700), (0.031, 0.707), (0.031, 0.728), (0.027, 0.735)], "Gold", 12, at=(sx, 0, 0)),
        ball(0.031, "Skin", at=(sx, -0.004, 0.655), scale=(0.8, 1, 1.15), n=12, rings=8), ball(0.012, "Skin", at=(sx - s * 0.01, -0.031, 0.665), scale=(1, 1, 1.6), n=8, rings=6),
    ], (sx, 0, 0.865), arm)
    lx = s * 0.066
    leg = join("Leg" + tag, [lathe([(0.044, 0.42), (0.054, 0.50), (0.066, 0.66), (0.066, 0.76)], "Skin", 14, at=(lx, 0, 0))], (lx, 0, 0.74), hips)
    join("Shin" + tag, [
        lathe([(0.027, 0.08), (0.031, 0.13), (0.046, 0.30), (0.043, 0.44)], "Skin", 14, at=(lx, 0, 0)), ball(0.043, "Skin", at=(lx, 0, 0.43), n=12, rings=8),
        # pointed slippers with a leaf at the ankle; toes hang down because she never lands
        spike((lx, 0.020, 0.105), (lx, -0.075, -0.030), 0.042, "Sprout", (0, 0.012, 0), flat=0.8, n=10, steps=6), ball(0.036, "Sprout", at=(lx, 0.010, 0.095), n=12, rings=8),
        lathe([(0.034, 0.118), (0.038, 0.124), (0.036, 0.138), (0.031, 0.142)], "Gold", 12, at=(lx, 0, 0)),
        spike((lx + s * 0.030, 0.015, 0.125), (lx + s * 0.085, 0.055, 0.205), 0.018, "Glow", flat=0.35, n=6, steps=4),
    ], (lx, 0, 0.43), leg)

# ---------------------------------------------------------------- wings
# Flat in the XZ plane behind her back: a tall upper wing and a rounder lower one, each side.
for s, tag in ((1, "L"), (-1, "R")):
    hinge = Vector((s * 0.030, 0.105, 1.030))
    parts = []
    for rise, reach, fat, share in ((0.80, 0.88, 0.235, 0.55), (-0.62, 0.52, 0.165, 0.50)):
        axis = Vector((math.cos(rise), 0, math.sin(rise)))
        across = Vector((-axis.z, 0, axis.x))
        n = 26
        rim = []
        for i in range(n):
            a = 2 * math.pi * i / n
            t = 0.5 - 0.5 * math.cos(a)
            # narrow at the hinge, widest past the middle, soft point at the end
            w = fat * math.sin(a) * (0.30 + 0.95 * t ** share)
            rim.append(axis * (t * reach) + across * (w + 0.10 * reach * math.sin(math.pi * t)))
        to = lambda p, y=0.0: hinge + Vector((p.x * s, 0.05 * p.length + y, p.z))
        hub = axis * (reach * 0.5) + across * (0.10 * reach)
        parts.append(piece([to(hub)] + [to(p) for p in rim], [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], "Wing"))
        parts.append(sweep([(to(p), 0.0055, 0.0055) for p in rim[1:]], "Glow", 5))
        for k in (0.30, 0.42, 0.58, 0.70):
            p = rim[int(n * k)]
            parts.append(sweep([(to(p * q + across * 0.02 * math.sin(math.pi * q)), 0.0045 * (1.1 - q * 0.6), 0.0045 * (1.1 - q * 0.6)) for q in (0.06, 0.35, 0.65, 0.97)], "Glow", 5))
    join("Wing" + tag, parts, hinge, torso)

# ---------------------------------------------------------------- staff
# Lies front to back at rest, head forward, so it stands upright once the forearm is raised ahead.
hx = -0.142
hz = 0.650
staff = [sweep([((hx, 0.46 - 1.06 * t, hz + 0.010 * math.sin(t * 9)), 0.0125 + 0.005 * t, 0.0125 + 0.005 * t) for t in (i / 10 for i in range(11))], "Wood", 8)]
top = Vector((hx, -0.60, hz))
heart = top + Vector((0, -0.135, 0))
# two branches curl around a small lamp
for s in (-1, 1):
    staff.append(sweep([(top + Vector((s * 0.115 * math.sin(a), -0.135 + 0.135 * math.cos(a), 0)), 0.0125 * (1.15 - a / 3.4), 0.0125 * (1.15 - a / 3.4)) for a in (0.0, 0.4, 0.8, 1.2, 1.6, 2.0, 2.4, 2.75)], "Gold", 8))
    staff.append(spike(top + Vector((s * 0.02, 0.03, 0)), top + Vector((s * 0.120, 0.030, 0.02)), 0.022, "Sprout", (0, 0.02, 0), flat=0.35, n=6, steps=4))
staff.append(ball(0.052, "Glow", at=heart, n=14, rings=10))
for a in range(4):
    d = Vector((math.cos(a * math.pi / 2), 0, math.sin(a * math.pi / 2)))
    staff.append(spike(heart, heart + d * 0.085, 0.020, "Glow", flat=1, n=4, steps=3))
join("Staff", staff, (hx, 0, 0.655), bpy.data.objects["ForeR"])

export(list(bpy.context.scene.objects), os.path.join(OUT, "fairy.glb"))

if len(args) > 1:
    shots(os.path.splitext(os.path.abspath(args[1]))[0], [("front", (0.9, -3.8, 1.35), (0, 0, 0.88), 52), ("back", (-1.6, 3.6, 1.6), (0, 0, 0.92), 52), ("face", (0.35, -1.5, 1.42), (0, 0, 1.36), 62)])
