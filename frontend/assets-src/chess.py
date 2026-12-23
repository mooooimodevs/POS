"""The chess court for /game: queen, king, bishop, rook, knight and pawn (chess.glb).

Usage: blender -b --factory-startup -P assets-src/chess.py -- assets-src/models [preview.png]

Every piece stands on the origin and faces -Y; a board square is 4 m wide. They are
modelled in ivory, and chess.ts repaints copies for the black side.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import COLORS, OUT, args, ball, box, export, join, lathe, shots, spike, sweep

COLORS.update({"Ivory": (0.86, 0.80, 0.68), "Trim": (0.50, 0.36, 0.22), "Gold": (0.92, 0.58, 0.12), "Gem": (0.70, 0.04, 0.14), "Glow": (1.0, 0.86, 0.45)})
F = Vector((0, -1, 0))


def foot(r):
    """The turned base every piece shares."""
    return [
        lathe([(0.001, 0), (r, 0), (r * 1.02, 0.10), (r, 0.22), (r * 0.90, 0.30)], "Trim", 30),
        lathe([(r * 0.90, 0.28), (r * 0.93, 0.40), (r * 0.80, 0.52), (r * 0.70, 0.58)], "Ivory", 30),
        lathe([(r * 0.70, 0.55), (r * 0.75, 0.62), (r * 0.70, 0.70)], "Gold", 30),
    ]


def collar(z, r):
    return [lathe([(r * 0.7, z - 0.05), (r, z), (r * 1.02, z + 0.07), (r * 0.7, z + 0.13)], "Trim", 26), lathe([(r * 0.6, z + 0.10), (r * 0.78, z + 0.15), (r * 0.6, z + 0.22)], "Gold", 26)]


def slits(z, y, gap, w=0.075):
    """Narrow lit eyes for the pieces without a face."""
    return [ball(1, "Glow", (s * gap, y, z), (w, 0.035, 0.032), 10, 6, (0, s * 0.35, 0)) for s in (-1, 1)]


def face(z, r):
    """Eyes, nose and mouth on a round head; the brows are their own joints."""
    y = -r * 0.93
    out = []
    for s in (-1, 1):
        out += [
            ball(1, "White", (s * 0.155, y + 0.035, z + 0.02), (0.088, 0.05, 0.105), 14, 8),
            ball(1, "Iris", (s * 0.150, y - 0.002, z + 0.01), (0.052, 0.03, 0.068), 12, 8),
            ball(1, "Lash", (s * 0.150, y - 0.022, z + 0.01), (0.026, 0.02, 0.036), 10, 6),
            ball(1, "White", (s * 0.150 + 0.02, y - 0.036, z + 0.036), (0.012, 0.01, 0.014), 8, 6),
        ]
    out.append(ball(1, "Ivory", (0, y - 0.03, z - 0.07), (0.035, 0.05, 0.05), 10, 6))
    return out


def brows(owner, z, r, m):
    for s, tag in ((-1, "R"), (1, "L")):
        at = (s * 0.15, -r * 0.95, z + 0.165)
        join(owner + "Brow" + tag, [ball(1, m, at, (0.105, 0.035, 0.024), 12, 6)], at, bpy.data.objects[owner + "Head"])


# ---------------------------------------------------------------- queen: a long gown and a crown of points
queen = join("Queen", [
    *foot(1.18),
    lathe([(0.80, 0.62), (0.74, 0.80), (0.58, 1.05), (0.44, 1.45), (0.37, 1.85), (0.40, 2.15), (0.50, 2.32), (0.44, 2.46), (0.20, 2.52)], "Ivory", 30),
    *[spike((math.cos(a) * 0.70, math.sin(a) * 0.70, 0.72), (math.cos(a) * 0.40, math.sin(a) * 0.40, 1.75), 0.055, "Gold", flat=0.8, n=6) for a in (math.tau * k / 8 for k in range(8))],
    *collar(2.44, 0.50),
    ball(0.075, "Gem", (0, -0.47, 2.30)),
])
Q = 2.98
join("QueenHead", [
    ball(0.36, "Ivory", (0, 0, Q), (1, 0.97, 1.02), 24, 16), *face(Q, 0.36),
    ball(1, "Red", (0, -0.335, Q - 0.165), (0.055, 0.02, 0.018), 10, 6),
    *[ball(1, "Blush", (s * 0.225, -0.262, Q - 0.09), (0.05, 0.02, 0.032), 10, 6, (0, 0, s * 0.7)) for s in (-1, 1)],
    lathe([(0.30, Q + 0.17), (0.36, Q + 0.21), (0.37, Q + 0.27), (0.33, Q + 0.31)], "Gold", 26),
    lathe([(0.32, Q + 0.27), (0.38, Q + 0.42), (0.47, Q + 0.58), (0.30, Q + 0.50), (0.10, Q + 0.52)], "Ivory", 26),
    *[o for k in range(8) for a in [math.tau * k / 8 - math.pi / 2] for o in (
        spike((math.cos(a) * 0.42, math.sin(a) * 0.42, Q + 0.48), (math.cos(a) * 0.54, math.sin(a) * 0.54, Q + 0.84), 0.095, "Gold", flat=0.7, n=6),
        ball(0.05, "Gem" if k % 2 == 0 else "Gold", (math.cos(a) * 0.545, math.sin(a) * 0.545, Q + 0.86), n=10, rings=6),
    )],
    ball(0.10, "Gold", (0, 0, Q + 0.62)),
], (0, 0, 2.56), queen)
brows("Queen", Q, 0.36, "Trim")

# ---------------------------------------------------------------- king: broader, mustache, cross on the crown
king = join("King", [
    *foot(1.32),
    lathe([(0.92, 0.62), (0.88, 0.85), (0.72, 1.15), (0.58, 1.55), (0.54, 1.95), (0.60, 2.25), (0.66, 2.45), (0.55, 2.60), (0.24, 2.66)], "Ivory", 30),
    lathe([(0.60, 1.50), (0.64, 1.56), (0.63, 1.68), (0.57, 1.72)], "Gold", 28),
    ball(0.11, "Gem", (0, -0.62, 1.61)),
    *[spike((s * 0.30, -0.50, 2.45), (s * 0.62, -0.62, 0.95), 0.13, "Red", (0, -0.12, 0), 0.35) for s in (-1, 1)],
    *collar(2.58, 0.62),
])
K = 3.16
join("KingHead", [
    ball(0.40, "Ivory", (0, 0, K), (1, 0.97, 1.0), 24, 16), *face(K, 0.40),
    *[spike((s * 0.02, -0.40, K - 0.13), (s * 0.34, -0.34, K - 0.06), 0.075, "Trim", (0, -0.05, -0.07), 0.8) for s in (-1, 1)],
    spike((0, -0.30, K - 0.20), (0, -0.42, K - 0.62), 0.17, "Trim", (0, -0.05, 0), 0.7),
    lathe([(0.34, K + 0.18), (0.41, K + 0.22), (0.42, K + 0.31), (0.37, K + 0.35)], "Gold", 26),
    lathe([(0.36, K + 0.31), (0.42, K + 0.48), (0.50, K + 0.66), (0.40, K + 0.74), (0.12, K + 0.86)], "Ivory", 26),
    lathe([(0.47, K + 0.62), (0.53, K + 0.66), (0.52, K + 0.73), (0.44, K + 0.76)], "Gold", 26),
    box(0.13, 0.11, 0.56, "Gold", (0, 0, K + 0.80)), box(0.40, 0.11, 0.13, "Gold", (0, 0, K + 1.05)),
], (0, 0, 2.70), king)
brows("King", K, 0.40, "Trim")

# ---------------------------------------------------------------- bishop: a miter with its slit
join("Bishop", [
    *foot(0.98),
    lathe([(0.66, 0.62), (0.56, 0.82), (0.38, 1.15), (0.30, 1.55), (0.36, 1.78), (0.20, 1.86)], "Ivory", 26), *collar(1.80, 0.44),
    lathe([(0.24, 1.92), (0.42, 2.10), (0.46, 2.32), (0.36, 2.62), (0.16, 2.90), (0.03, 3.00)], "Ivory", 26),
    ball(0.09, "Gold", (0, 0, 3.04)),
    box(0.07, 0.34, 0.40, "Trim", (0.10, -0.20, 2.44), (0.30, 0.55, 0)),
    *slits(2.24, -0.445, 0.14),
])

# ---------------------------------------------------------------- rook: a tower with battlements
join("Rook", [
    *foot(1.08),
    lathe([(0.78, 0.62), (0.70, 0.80), (0.60, 1.15), (0.58, 1.75), (0.66, 1.95)], "Ivory", 28, soft=False),
    lathe([(0.62, 1.88), (0.80, 1.98), (0.82, 2.10), (0.82, 2.36), (0.66, 2.36), (0.64, 2.20), (0.02, 2.20)], "Ivory", 28, soft=False),
    lathe([(0.78, 1.98), (0.86, 2.02), (0.86, 2.10), (0.78, 2.14)], "Gold", 28),
    *[box(0.34, 0.20, 0.30, "Ivory", (math.cos(a) * 0.73, math.sin(a) * 0.73, 2.32), (0, 0, a + math.pi / 2)) for a in (math.tau * k / 8 + math.pi / 8 for k in range(8))],
    box(0.34, 0.12, 0.52, "Trim", (0, -0.60, 0.95)),
    *slits(1.66, -0.585, 0.17, 0.09),
])

# ---------------------------------------------------------------- knight: horse head on an arched neck
join("Knight", [
    *foot(1.02),
    lathe([(0.70, 0.62), (0.62, 0.78), (0.52, 0.92), (0.30, 1.0)], "Ivory", 26),
    sweep([((0, 0.10, 0.75), 0.46, 0.52), ((0, 0.24, 1.25), 0.36, 0.48), ((0, 0.20, 1.80), 0.29, 0.42), ((0, 0.00, 2.25), 0.25, 0.36), ((0, -0.16, 2.42), 0.19, 0.26)], "Ivory", 18),
    sweep([((0, 0.12, 2.38), 0.20, 0.24), ((0, -0.16, 2.36), 0.26, 0.33), ((0, -0.50, 2.16), 0.21, 0.25), ((0, -0.84, 1.94), 0.16, 0.18), ((0, -1.00, 1.84), 0.13, 0.14)], "Ivory", 16),
    *[spike((s * 0.13, 0.02, 2.58), (s * 0.19, 0.04, 2.98), 0.10, "Ivory", (0, -0.03, 0), 0.6) for s in (-1, 1)],
    *[spike((0, 0.10 + 0.13 * math.sin(k * 0.55), 2.70 - k * 0.24), (0, 0.62 + 0.12 * math.sin(k * 0.6), 2.62 - k * 0.27), 0.17, "Trim", (0, 0, 0.08), 0.6) for k in range(7)],
    *[ball(1, "Glow", (s * 0.235, -0.27, 2.40), (0.04, 0.085, 0.045), 10, 6, (0.4, 0, 0)) for s in (-1, 1)],
    *[ball(1, "Trim", (s * 0.075, -1.10, 1.88), (0.035, 0.03, 0.04), 8, 6) for s in (-1, 1)],
    sweep([((-0.25, -0.62, 2.10), 0.03, 0.05), ((0, -0.63, 2.36), 0.03, 0.05), ((0.25, -0.62, 2.10), 0.03, 0.05)], "Gold", 8),
    lathe([(0.40, 1.36), (0.45, 1.42), (0.44, 1.52), (0.38, 1.56)], "Gold", 24, (0, 0.22, 0), 1.25),
])

join("Pawn", [*foot(0.84), lathe([(0.56, 0.62), (0.44, 0.80), (0.28, 1.10), (0.24, 1.32), (0.12, 1.36)], "Ivory", 24), *collar(1.34, 0.36), ball(0.34, "Ivory", (0, 0, 1.74), n=20)])

ALL = list(bpy.context.scene.objects)
TOPS = [o for o in ALL if not o.parent]
# spread out while the shade is painted, so they do not darken each other
for i, o in enumerate(TOPS):
    o.location.x = i * 30
export([o for o in ALL], os.path.join(OUT, "chess.glb"), 0.7, (), 0.6, (1, 0.96, 0.84))
if len(args) > 1:
    for i, o in enumerate(TOPS):
        o.location.x = (i - 2.5) * 2.8
    base = os.path.splitext(os.path.abspath(args[1]))[0]
    shots(base, [("a", (0, -17, 4.6), (0, 0, 1.9), 40), ("b", (-7 + 3.2, -6.2, 3.6), (-5.6, 0, 2.8), 50)], (1300, 560))
