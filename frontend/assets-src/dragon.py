"""The ice dragon boss for /game, with its ice props (dragon.glb).

Usage: blender -b --factory-startup -P assets-src/dragon.py -- assets-src/models [preview.png]

Faces -Y, about 4 m tall at the head. dragon.ts poses the parts by name.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import COLORS, OUT, args, ball, export, join, piece, shots, spike, sweep

COLORS.update({"Scale": (0.10, 0.30, 0.62), "ScaleDark": (0.035, 0.10, 0.32), "Belly": (0.66, 0.84, 0.95), "Ice": (0.50, 0.86, 1.0), "Membrane": (0.16, 0.42, 0.74), "Claw": (0.88, 0.94, 0.98), "Glow": (0.75, 0.97, 1.0), "Maw": (0.05, 0.07, 0.20)})
random.seed(21)


def shard(a, b, w, m="Ice", n=5):
    """Straight faceted crystal."""
    ob = spike(a, b, w, m, flat=0.75, n=n, steps=3, facets=True)
    for p in ob.data.polygons:
        p.use_smooth = False
    return ob


def ridge(points, size):
    return [shard(Vector(p) + Vector((0, 0.10, -0.12)), Vector(p) + Vector((0, 0.42 * size, 0.62 * size)), 0.13 * size) for p in points]


body = join("Body", [
    sweep([((0, -1.75, 2.45), 0.34, 0.42), ((0, -1.35, 2.35), 0.62, 0.72), ((0, -0.75, 2.22), 0.82, 0.92), ((0, 0.1, 2.15), 0.76, 0.80), ((0, 0.9, 2.15), 0.70, 0.74), ((0, 1.5, 2.18), 0.50, 0.54), ((0, 1.9, 2.20), 0.34, 0.38)], "Scale", 16),
    sweep([((0, -1.72, 2.26), 0.24, 0.34), ((0, -1.3, 2.10), 0.44, 0.62), ((0, -0.7, 1.92), 0.58, 0.74), ((0, 0.1, 1.88), 0.52, 0.62), ((0, 0.9, 1.92), 0.46, 0.56), ((0, 1.5, 2.05), 0.28, 0.44)], "Belly", 14),
    *ridge([(0, -1.2, 3.0), (0, -0.65, 3.1), (0, -0.1, 2.98), (0, 0.45, 2.9), (0, 0.95, 2.85), (0, 1.4, 2.7)], 1.0),
    *[shard((s * 0.55, -0.9 + 0.3 * k, 2.75), (s * (0.95 + 0.1 * k), -0.55 + 0.35 * k, 3.15 - 0.1 * k), 0.12) for s in (-1, 1) for k in range(3)],
], (0, 0, 2.2))

neck = [((0, -1.55, 2.50), 0.44, 0.50), ((0, -2.05, 3.05), 0.35, 0.40), ((0, -2.35, 3.60), 0.29, 0.33), ((0, -2.65, 4.08), 0.25, 0.28)]
prev = body
for i in range(3):
    (a, ra, rb), (b, sa, sb) = neck[i], neck[i + 1]
    va, vb = Vector(a), Vector(b)
    d = (vb - va).normalized()
    front = Vector((0, -0.10, -0.07))
    prev = join(f"Neck{i + 1}", [
        sweep([(va - d * 0.14, ra * 0.92, rb * 0.92), (va, ra, rb), ((va + vb) / 2, (ra + sa) / 2, (rb + sb) / 2), (vb, sa, sb), (vb + d * 0.08, sa * 0.9, sb * 0.9)], "Scale", 14),
        sweep([(va + front, ra * 0.7, rb * 0.92), ((va + vb) / 2 + front, sa * 0.75, sb * 1.0), (vb + front, sa * 0.7, sb * 0.92)], "Belly", 12),
        *[shard(va.lerp(vb, t) + Vector((0, 0.18, 0.12)), va.lerp(vb, t) + Vector((0, 0.62, 0.42)), 0.09) for t in (0.25, 0.75)],
    ], a, prev)

H = Vector((0, -2.65, 4.12))
head = join("Head", [
    sweep([(H + Vector((0, 0.18, 0.0)), 0.20, 0.22), (H + Vector((0, -0.08, 0.06)), 0.32, 0.30), (H + Vector((0, -0.42, 0.06)), 0.30, 0.25), (H + Vector((0, -0.80, 0.0)), 0.20, 0.16), (H + Vector((0, -1.18, -0.04)), 0.17, 0.13), (H + Vector((0, -1.36, -0.07)), 0.09, 0.07)], "Scale", 14),
    sweep([(H + Vector((0, -0.25, 0.27)), 0.14, 0.06), (H + Vector((0, -0.75, 0.17)), 0.09, 0.05), (H + Vector((0, -1.20, 0.10)), 0.05, 0.03)], "ScaleDark", 8),
    *[o for s in (-1, 1) for o in (
        # brow, eye, swept crystal horns, cheek frill
        spike(H + Vector((s * 0.14, -0.62, 0.20)), H + Vector((s * 0.36, -0.10, 0.36)), 0.07, "ScaleDark", flat=0.6),
        spike(H + Vector((s * 0.215, -0.66, 0.11)), H + Vector((s * 0.340, -0.36, 0.175)), 0.060, "Glow", flat=0.6, n=6),
        spike(H + Vector((s * 0.20, 0.0, 0.22)), H + Vector((s * 0.52, 1.10, 0.95)), 0.12, "Ice", (s * 0.12, 0.05, -0.18), 1, 6, 7),
        spike(H + Vector((s * 0.26, 0.02, 0.05)), H + Vector((s * 0.72, 0.62, 0.22)), 0.08, "Ice", (s * 0.06, 0, -0.05), 1, 5, 5),
        spike(H + Vector((s * 0.24, 0.04, -0.12)), H + Vector((s * 0.58, 0.42, -0.24)), 0.06, "Ice", flat=1, n=5),
        ball(0.028, "Maw", at=H + Vector((s * 0.08, -1.24, 0.06)), n=8, rings=6),
        *[shard(H + Vector((s * (0.15 - 0.05 * k / 3), -0.72 - 0.17 * k, -0.08)), H + Vector((s * (0.15 - 0.05 * k / 3), -0.74 - 0.17 * k, -0.25 + 0.02 * k)), 0.034, "Claw", 4) for k in range(4)],
    )],
], H, prev)
join("Jaw", [
    sweep([(H + Vector((0, -0.10, -0.16)), 0.20, 0.08), (H + Vector((0, -0.50, -0.20)), 0.19, 0.08), (H + Vector((0, -0.95, -0.19)), 0.12, 0.06), (H + Vector((0, -1.24, -0.16)), 0.06, 0.04)], "Belly", 10),
    sweep([(H + Vector((0, -0.20, -0.10)), 0.13, 0.03), (H + Vector((0, -0.95, -0.13)), 0.08, 0.02)], "Maw", 8),
    *[shard(H + Vector((s * 0.10, -0.80 - 0.18 * k, -0.15)), H + Vector((s * 0.10, -0.81 - 0.18 * k, -0.03)), 0.026, "Claw", 4) for s in (-1, 1) for k in range(3)],
    *[shard(H + Vector((0, -0.45 - 0.25 * k, -0.26)), H + Vector((0, -0.30 - 0.25 * k, -0.52 + 0.06 * k)), 0.05) for k in range(3)],
], H + Vector((0, -0.12, -0.12)), head)

tail = [((0, 1.75, 2.18), 0.38, 0.40), ((0, 2.7, 1.75), 0.29, 0.30), ((0, 3.6, 1.20), 0.22, 0.23), ((0, 4.5, 0.80), 0.16, 0.17), ((0, 5.3, 0.62), 0.11, 0.12), ((0, 6.1, 0.60), 0.06, 0.07)]
prev = body
for i in range(5):
    (a, ra, rb), (b, sa, sb) = tail[i], tail[i + 1]
    va, vb = Vector(a), Vector(b)
    d = (vb - va).normalized()
    parts = [sweep([(va - d * 0.10, ra * 0.92, rb * 0.92), (va, ra, rb), ((va + vb) / 2, (ra + sa) / 2, (rb + sb) / 2), (vb, sa, sb), (vb + d * 0.05, sa * 0.8, sb * 0.8)], "Scale", 12), *ridge([(va.lerp(vb, t) + Vector((0, 0, (rb + sb) / 2))) for t in (0.3, 0.8)], 0.72 - 0.10 * i)]
    if i == 4:
        parts += [shard(vb, vb + Vector((x, y, z)), 0.15) for x, y, z in ((0, 0.95, 0.10), (0.55, 0.62, 0.05), (-0.55, 0.62, 0.05), (0, 0.50, 0.50))]
    prev = join(f"Tail{i + 1}", parts, a, prev)

for s, tag in ((1, "L"), (-1, "R")):
    # front leg
    hip, knee, foot = Vector((s * 0.70, -1.0, 2.05)), Vector((s * 0.98, -0.78, 1.15)), Vector((s * 1.0, -1.15, 0.16))
    leg = join("Front" + tag, [sweep([(hip + Vector((-s * 0.1, 0, 0.18)), 0.26, 0.34), (hip.lerp(knee, 0.4), 0.27, 0.34), (knee, 0.18, 0.21), (knee + Vector((0, 0, -0.08)), 0.15, 0.17)], "Scale", 12), shard(knee + Vector((0, 0.08, 0.05)), knee + Vector((s * 0.1, 0.50, 0.32)), 0.09)], hip, body)
    join("Claw" + tag, [sweep([(knee + Vector((0, 0, 0.06)), 0.17, 0.19), (knee.lerp(foot, 0.5), 0.14, 0.16), (foot, 0.16, 0.18), (foot + Vector((0, -0.28, -0.03)), 0.19, 0.12)], "Scale", 12),
                        *[spike(foot + Vector((s * x, -0.32, 0.0)), foot + Vector((s * x * 1.5, -0.74, -0.13)), 0.062, "Claw", (0, 0, 0.09), 1, 6) for x in (-0.13, 0, 0.13)]], knee, leg)
    # hind leg
    hip, knee, foot = Vector((s * 0.62, 1.05, 2.1)), Vector((s * 1.0, 0.70, 1.15)), Vector((s * 1.0, 1.20, 0.16))
    leg = join("Hind" + tag, [sweep([(hip + Vector((-s * 0.1, 0, 0.15)), 0.30, 0.42), (hip.lerp(knee, 0.4), 0.33, 0.44), (knee, 0.19, 0.24), (knee + Vector((0, 0.05, -0.08)), 0.15, 0.18)], "Scale", 12)], hip, body)
    join("Foot" + tag, [sweep([(knee + Vector((0, 0, 0.05)), 0.17, 0.20), (knee.lerp(foot, 0.5), 0.13, 0.15), (foot, 0.15, 0.17), (foot + Vector((0, -0.38, -0.03)), 0.19, 0.12)], "Scale", 12),
                        *[spike(foot + Vector((s * x, -0.40, 0.0)), foot + Vector((s * x * 1.5, -0.78, -0.13)), 0.058, "Claw", (0, 0, 0.09), 1, 6) for x in (-0.13, 0, 0.13)]], knee, leg)
    # wing: arm, then a hand with three fingers; the inner web hangs from the arm, the outer from the fingers
    root, elbow = Vector((s * 0.50, -0.55, 2.85)), Vector((s * 2.1, -0.15, 4.25))
    tips = [Vector((s * 5.4, 0.35, 4.75)), Vector((s * 4.9, 2.0, 3.55)), Vector((s * 3.4, 2.75, 2.75))]
    back = Vector((s * 0.45, 1.25, 2.65))

    def web(corner, edge, m="Membrane"):
        """Scalloped fan from one corner to a row of tips."""
        v, f = [corner], []
        for a, b in zip(edge, edge[1:]):
            row = []
            for k in range(6):
                t = k / 5
                p = a.lerp(b, t)
                p = p + (corner - p) * 0.20 * math.sin(math.pi * t) + Vector((0, 0, -0.10 * math.sin(math.pi * t)))
                row.append(len(v))
                v.append(p)
            f += [(0, row[k], row[k + 1]) for k in range(5)]
        return piece(v, f, m)

    wing = join("Wing" + tag, [
        sweep([(root - Vector((s * 0.15, 0, 0.1)), 0.20, 0.22), (root.lerp(elbow, 0.35), 0.17, 0.19), (elbow, 0.10, 0.11)], "Scale", 10),
        web(elbow, [tips[2], back, root]), shard(elbow, elbow + Vector((s * 0.05, -0.55, 0.42)), 0.10),
    ], root, body)
    join("Hand" + tag, [
        *[spike(elbow, t, 0.095 - 0.012 * k, "Scale", (0, 0, 0.18), 1, 7, 7) for k, t in enumerate(tips)],
        web(elbow, tips), *[shard(t, t + (t - elbow).normalized() * 0.35, 0.05) for t in tips],
    ], elbow, wing)
DRAGON = list(bpy.context.scene.objects)

# ---------------------------------------------------------------- ice props, each at the origin
join("Spire", [shard((x * 0.5, y * 0.5, -0.4), (x * 1.3, y * 1.3, h), w, n=6) for x, y, h, w in ((0, 0.1, 3.2, 0.42), (0.7, -0.2, 1.9, 0.30), (-0.6, 0.3, 2.2, 0.32), (0.1, -0.8, 1.3, 0.26), (-0.4, -0.6, 1.0, 0.22))])
block = [shard((x, y, -0.15), (x * 1.25, y * 1.25, h), w, n=6) for x, y, h, w in ((0, 0, 2.35, 0.62), (0.34, 0.1, 1.75, 0.34), (-0.36, 0.05, 1.95, 0.34), (0.08, -0.36, 1.5, 0.32), (-0.1, 0.36, 1.6, 0.32))]
join("Block", block)
# the falling glacier, point down
join("Glacier", [shard((0, 0, 7.0), (0, 0, -1.0), 3.6, n=8), *[shard((math.cos(a) * 1.8, math.sin(a) * 1.8, 7.4 + (i % 2)), (math.cos(a) * 2.9, math.sin(a) * 2.9, 1.6 + 1.3 * (i % 3)), 1.35, n=6) for i, a in enumerate(math.tau * k / 8 for k in range(8))], *[shard((math.cos(a) * 1.2, math.sin(a) * 1.2, 6.2), (math.cos(a) * 2.2, math.sin(a) * 2.2, 9.6 - (i % 2)), 1.1, n=6) for i, a in enumerate(math.tau * k / 6 + 0.3 for k in range(6))]])
PROPS = [o for o in bpy.context.scene.objects if o not in DRAGON]

export(DRAGON + PROPS, os.path.join(OUT, "dragon.glb"), 0.8, PROPS, 0.6, (1, 0.94, 0.8))
if len(args) > 1:
    for i, o in enumerate(PROPS):
        o.location = (-5 + i * 5, 9, 0)
    base = os.path.splitext(os.path.abspath(args[1]))[0]
    shots(base, [("a", (8.5, -10.5, 4.6), (0, 0.8, 2.6), 42), ("c", (2.6, -6.6, 4.2), (0, -2.5, 3.6), 50)], (700, 620), hide=[o.name for o in PROPS])
    for o in PROPS:
        o.hide_render = False
    shots(base, [("p", (0, -9, 6), (0, 9, 3.5), 40)], (700, 620), hide=[o.name for o in DRAGON])
