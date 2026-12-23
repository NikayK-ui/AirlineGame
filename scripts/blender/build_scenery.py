"""Buildings, vehicles, houses and trees round the terminal in the 3D airport view.

    pip install bpy numpy && python scripts/blender/build_scenery.py      (then pack.mjs, see there)

Buildings are made at the size of their site in src/ui/airportLayout.ts, in metres: x along the front, y into the site,
so the front looks towards -y. Vehicles have their nose along +x and stand on z = 0. The game (src/ui/sceneryModels.ts)
paints four materials itself: `brand` (the airline's colour), `roof` (white with snow), `sign` (lit at night) and `tint`
(a colour per copy: cars, house roofs, trees). `facade` is glass with lit rooms behind it at night.
"""
import math
import os
import random
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Mesh, bake_ao, export, material, reset  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'raw')
rnd = random.Random(7)
big, small = [], []


class Kit(Mesh):
    """A mesh with helpers for box-shaped buildings and for vehicles."""

    def size(self, W, D):
        self.W, self.D = W, D
        return self

    def on(self, side, s, out, z):
        """A point on a wall: s to the right as seen from outside, out from the wall, z up."""
        W, D = self.W, self.D
        return {'front': (s, -out, z), 'back': (W - s, D + out, z), 'left': (-out, D - s, z), 'right': (W + out, s, z)}[side]

    def length(self, side):
        return self.W if side in ('front', 'back') else self.D

    def slab(self, side, s0, s1, z0, z1, out, thick, mat):
        """A box against a wall, from `out - thick` to `out`."""
        a, b = self.on(side, s0, out, z0), self.on(side, s1, out - thick, z1)
        self.box([(p + q) / 2 for p, q in zip(a, b)], [abs(p - q) for p, q in zip(a, b)], mat)

    def pane(self, side, s0, s1, z0, z1, out, mat='facade'):
        """Glass, with one of the eight rooms of the game's picture behind it."""
        i, j = rnd.randrange(4) / 4, rnd.randrange(2) / 2
        uv = [(i + .02, j + .06), (i + .23, j + .06), (i + .23, j + .44), (i + .02, j + .44)]
        self.add([self.on(side, s, out, z) for s, z in ((s0, z0), (s1, z0), (s1, z1), (s0, z1))], [(0, 1, 2, 3)], mat, uv, flat=True)

    def band(self, side, s0, s1, z0, z1, pitch, out=.06, frame='frame'):
        """A strip of windows with posts."""
        n = max(1, round((s1 - s0) / pitch))
        for k in range(n):
            self.pane(side, s0 + (s1 - s0) * k / n, s0 + (s1 - s0) * (k + 1) / n, z0, z1, out)
        for k in range(n + 1):
            x = s0 + (s1 - s0) * k / n
            self.slab(side, x - .06, x + .06, z0, z1, out + .1, .12, frame)
        for z in (z0, z1):
            self.slab(side, s0 - .06, s1 + .06, z - .07, z + .07, out + .14, .16, frame)

    def shutter(self, side, s, w, h, mat='shutter', window=False):
        """A roll-up door with ribs and posts, s in the middle."""
        self.slab(side, s - w / 2 - .3, s + w / 2 + .3, 0, h + .35, .12, .2, 'frame')
        n = max(4, round(h / .75))
        for k in range(n):
            z = h * k / n
            if window and k == round(n * .62):
                m = 4
                for i in range(m):
                    self.pane(side, s - w / 2 + .3 + (w - .6) * i / m + .08, s - w / 2 + .3 + (w - .6) * (i + 1) / m - .08, z + .06, z + h / n - .04, .22)
                continue
            self.slab(side, s - w / 2, s + w / 2, z + .03, z + h / n - .03, .2, .1, mat)

    def parapet(self, z, h=1.1, over=.25, mat='trim', thick=.4):
        W, D = self.W, self.D
        for side in ('front', 'back'):
            self.slab(side, -over, W + over, z - .3, z + h, over, thick, mat)
        for side in ('left', 'right'):
            self.slab(side, -over + thick, D + over - thick, z - .3, z + h, over, thick, mat)

    def flat_roof(self, z, mat='roof', x0=0, x1=None, y0=0, y1=None):
        x1, y1 = self.W if x1 is None else x1, self.D if y1 is None else y1
        n, k = max(1, round((x1 - x0) / 12)), max(1, round((y1 - y0) / 12))
        self.grid([[(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * j / k, z) for i in range(n + 1)] for j in range(k + 1)], mat, flat=True)

    def hvac(self, x, y, z, s=1.0):
        self.box((x, y, z + .95 * s), (4.6 * s, 2.6 * s, 1.9 * s), 'unit')
        for dx in (-1.1, 1.1):
            self.tube((x + dx * s, y, z + 1.9 * s), (x + dx * s, y, z + 2.2 * s), .85 * s, 'dark', 14)
        for k in range(5):
            self.box((x, y - 1.32 * s, z + (.35 + k * .3) * s), (4.1 * s, .06, .1 * s), 'dark')

    def text(self, s, size, side, at, z, out, mat='sign', align='CENTER'):
        cu = bpy.data.curves.new('t', 'FONT')
        cu.body, cu.size, cu.align_x, cu.extrude, cu.resolution_u = s, size, align, .12, 3
        ob = bpy.data.objects.new('t', cu)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        self.add([self.on(side, at + v.co.x, out + v.co.z, z + v.co.y) for v in me.vertices], [tuple(p.vertices) for p in me.polygons], mat, flat=True)
        bpy.data.objects.remove(ob)

    def wheel(self, x, y, r, w, n=14):
        """A wheel with a hub; y is its outside."""
        s = 1 if y > 0 else -1
        self.tube((x, y - s * w, r), (x, y, r), r, 'tyre', n)
        self.tube((x, y - s * .02, r), (x, y + s * .025, r), r * .58, 'hub', n - 4)

    def profile(self, pts, y, mat, tuck=0.0, cap=None):
        """A side outline (x, z), run across from -y to y; `tuck` pulls points above a height inwards: (z, metres)."""
        def yy(z):
            return y - (tuck[1] * max(0, z - tuck[0]) if tuck else 0)
        A = [(x, -yy(z), z) for x, z in pts]
        B = [(x, yy(z), z) for x, z in pts]
        self.grid([A, B], mat, close=True, flat=True)
        self.fan(A, cap or mat, flip=False)
        self.fan(B, cap or mat, flip=True)


# ---------------------------------------------------------------- buildings

def hangar(W=240, D=180):
    """Maintenance hangar: three bays under one curved roof, tall sliding doors (one open) and workshops along the side."""
    m = Kit().size(W, D)
    H, rise, n = 25.0, 11.0, 28
    roof = lambda t: H + rise * math.sin(math.pi * t) ** .8
    # Side and back walls in ribbed panels with a glass strip under the roof.
    for side in ('left', 'right', 'back'):
        L = m.length(side)
        m.slab(side, 0, L, 0, H, 0, .5, 'wall')
        for k in range(int(L // 6) + 1):
            m.slab(side, min(L - .35, k * 6), min(L, k * 6 + .35), 0, H, .22, .3, 'wall')
        m.slab(side, 0, L, 0, 1.6, .3, .4, 'concrete')
        if side != 'back':
            m.band(side, 6, L - 6, H - 5.5, H - 2, 6)
    # Curved roof with an edge, ribs and roof lights.
    k = 30
    P = [[(W * i / n, D * j / k, roof(i / n)) for i in range(n + 1)] for j in range(k + 1)]
    m.grid(P, 'roof', flat=False)
    for j in range(7):
        y = D * j / 6
        m.grid([[(W * i / n, y - .5, roof(i / n) + .55) for i in range(n + 1)], [(W * i / n, y + .5, roof(i / n) + .55) for i in range(n + 1)]], 'trim')
        for e in (-.5, .5):
            m.grid([[(W * i / n, y + e, roof(i / n) - .1) for i in range(n + 1)], [(W * i / n, y + e, roof(i / n) + .55) for i in range(n + 1)]], 'trim', flip=e > 0)
    for j in range(6):
        for i in range(4, n - 4, 4):
            y0, y1 = D * j / 6 + 8, D * (j + 1) / 6 - 8
            m.grid([[(W * i / n, y0, roof(i / n) + .25), (W * (i + 1) / n, y0, roof((i + 1) / n) + .25)], [(W * i / n, y1, roof(i / n) + .25), (W * (i + 1) / n, y1, roof((i + 1) / n) + .25)]], 'facade', [[(.1, .1), (.2, .1)], [(.1, .4), (.2, .4)]], flat=True)
    # Front: gable in the airline's colour above the doors.
    zt = 21.0
    lo = [(W * i / n, -1.2, zt) for i in range(n + 1)]
    hi = [(W * i / n, -1.2, roof(i / n) + .7) for i in range(n + 1)]
    m.grid([lo, hi], 'brand', flat=True)
    m.grid([[(x, 0, z) for x, _, z in hi], hi], 'trim', flip=True)
    m.grid([lo, [(x, 1.5, z) for x, _, z in lo]], 'trim', flip=True)
    for i in range(1, n):
        m.box((W * i / n, -1.25, (zt + roof(i / n)) / 2), (.18, .12, roof(i / n) - zt), 'trim')
    m.grid([[(W - x, D, H) for x, _, _ in lo], [(W - x, D, roof(1 - x / W)) for x, _, _ in lo]], 'wall', flat=True)
    # Doors: pillars, and panels with a row of windows. The middle bay stands open.
    bays = [(6, 82), (88, 152), (158, 234)]
    for x in (0, 82, 152, 234):
        m.box((x + 3, .2, zt / 2), (6, 2.6, zt), 'wall')
        m.box((x + 3, -1.15, 1.5), (6, .1, 3), 'yellow')
    for b, (x0, x1) in enumerate(bays):
        p = 7
        w = (x1 - x0) / p
        for q in range(p):
            if b == 1 and 1 <= q <= 5:
                continue
            y = -.35 if q % 2 else .25
            cx = x0 + w * (q + .5)
            m.box((cx, y, zt / 2), (w + .3, .4, zt), 'door')
            for z in np.arange(1.75, zt, 1.75):
                m.box((cx, y - .22, z), (w + .3, .06, .1), 'trim')
            for i in range(3):
                a, c = cx - w * .4 + w * .8 * i / 3 + .15, cx - w * .4 + w * .8 * (i + 1) / 3 - .15
                for z in (8.9, 12.4):
                    m.pane('front', a, c, z, z + 2.6, -y + .23)
            m.box((cx + w / 2, y - .24, zt / 2), (.16, .1, zt), 'frame')
    # Inside the open bay: lit floor, back wall and a yellow work dock.
    x0, x1 = 97, 143
    m.fan([(x0 - 9, 1, .15), (x1 + 9, 1, .15), (x1 + 9, 60, .15), (x0 - 9, 60, .15)], 'floor')
    m.fan([(x0 - 9, 60, 0), (x1 + 9, 60, 0), (x1 + 9, 60, zt), (x0 - 9, 60, zt)], 'inside')
    m.fan([(x0 - 9, 1, 0), (x0 - 9, 60, 0), (x0 - 9, 60, zt), (x0 - 9, 1, zt)], 'inside', flip=True)
    m.fan([(x1 + 9, 1, 0), (x1 + 9, 60, 0), (x1 + 9, 60, zt), (x1 + 9, 1, zt)], 'inside')
    m.fan([(x0 - 9, 1, zt), (x1 + 9, 1, zt), (x1 + 9, 60, zt), (x0 - 9, 60, zt)], 'inside', flip=True)
    for i in range(5):
        m.pane('front', 98 + i * 9.5, 104 + i * 9.5, 14.5, 17.5, -59.8)
    for sx in (100, 136):
        for z in (5, 9.5):
            m.box((sx + 2, 34, z), (5, 30, .3), 'yellow')
            for y in np.arange(20, 50, 5):
                m.box((sx - .4, y, z + .6), (.08, .08, 1.2), 'yellow')
            m.box((sx - .4, 34, z + 1.2), (.1, 30, .1), 'yellow')
        for y in np.arange(20, 50, 7):
            for dx in (0, 4):
                m.box((sx + dx, y, 4.8), (.2, .2, 9.6), 'yellow')
    # Offices and workshops against the right wall.
    for y0, y1 in ((20, 160),):
        m.box((W + 5, (y0 + y1) / 2, 4.5), (10, y1 - y0, 9), 'panel')
        m.box((W + 5, (y0 + y1) / 2, 9.2), (10.6, y1 - y0 + .6, .5), 'trim')
        for z in (1.4, 5.6):
            for q in range(23):
                a = y0 + 2 + q * 6
                m.pane('right', a, a + 4.6, z, z + 2, 10.06)
                m.slab('right', a - .1, a + 4.7, z - .15, z, 10.2, .25, 'frame')
    big.append(m.build('mro', 30))


def shed(name, W, D, H, wall, doors, sign, back, units):
    """Cargo shed: loading doors under a canopy, a strip of windows, lorry docks at the back."""
    m = Kit().size(W, D)
    m.box((W / 2, D / 2, H / 2), (W, D, H), wall)
    for side in ('front', 'back', 'left', 'right'):
        L = m.length(side)
        n = round(L / 4)
        for k in range(n + 1):
            x = L * k / n
            m.slab(side, max(0, x - .12), min(L, x + .12), 0, H, .14, .2, wall)
        m.slab(side, 0, L, 0, 1.2, .2, .3, 'concrete')
        m.slab(side, -.2, L + .2, H - 2.6, H - .2, .3, .35, 'brand' if side == 'front' else 'stripe')
    m.flat_roof(H + .05)
    m.parapet(H, .7)
    n = max(3, round(W / doors))
    for k in range(n):
        x = W * (k + .5) / n
        m.shutter('front', x, 7.4, 6.6)
        m.slab('front', x - 5.2, x + 5.2, 7.1, 7.4, 3.2, 3.2, 'trim')
        for s in (-4.3, 4.3):
            m.tube(m.on('front', x + s, .9, 0), m.on('front', x + s, .9, 1.2), .12, 'yellow', 8)
            m.tube(m.on('front', x + s, 3, 7.25), m.on('front', x + s, .1, 9.6), .06, 'trim', 6)
        m.band('front', x - 4.5, x + 4.5, 8.2, 9.7, 1.8)
    if back:
        n = max(3, round(W / 11))
        for k in range(n):
            x = W * (k + .5) / n
            m.shutter('back', x, 3.6, 4.4)
            m.slab('back', x - 2.3, x + 2.3, 0, 1.15, .55, .5, 'dark')
            if k % 3 == 1:
                # A trailer at the dock.
                a, b = m.on('back', x - 1.3, .7, 1.2), m.on('back', x + 1.3, 13.5, 4.1)
                m.box([(p + q) / 2 for p, q in zip(a, b)], [abs(p - q) for p, q in zip(a, b)], ('unit', 'stripe', 'trim')[k // 3 % 3])
                for o in (9.5, 10.8):
                    for s in (-1.05, 1.05):
                        p = m.on('back', x + s, o, .5)
                        m.tube((p[0] - .15, p[1], p[2]), (p[0] + .15, p[1], p[2]), .5, 'tyre', 12)
                m.box(m.on('back', x, 7, 1.0), (1.2, 12, .3), 'dark')
    if sign:
        m.text(sign, 3.2, 'front', W / 2, H + 1.2, .3)
    for k in range(units):
        m.hvac(W * (k + .5) / units, D * (.35 if k % 2 else .62), H + .1, 1.25)
    for x in np.arange(W / 14, W, W / 7):
        a = [(x - 2, y, H + .5) for y in (D * .1, D * .9)] + [(x + 2, y, H + .5) for y in (D * .9, D * .1)]
        m.fan(a, 'facade', uv=[(.05, .1), (.2, .1), (.2, .4), (.05, .4)], flip=True)
        for dx in (-2, 2):
            m.box((x + dx, D / 2, H + .25), (.2, D * .8, .5), 'trim')
    big.append(m.build(name, 30))


def fire_station(name, W, D=45):
    """Fire station: red folding doors under a band, offices beside them and a look-out tower."""
    m = Kit().size(W, D)
    H, side0 = 8.5, 16
    m.box(((W - side0) / 2, D / 2, H / 2), (W - side0, D, H), 'brick')
    m.box((W - side0 / 2, D * .55, 5.6), (side0, D * .9, 11.2), 'wall')
    m.flat_roof(H + .04, x1=W - side0)
    m.flat_roof(11.24, x0=W - side0, y0=D * .1)
    for a, b, z, y0 in ((0, W - side0, H, 0), (W - side0, W, 11.2, D * .1)):
        for y in (y0, D):
            m.box(((a + b) / 2, y, z + .2), (b - a + .5, .5, 1.1), 'trim')
        for x in (a, b):
            m.box((x, (y0 + D) / 2, z + .2), (.5, D - y0 + .5, 1.1), 'trim')
    n = max(3, int((W - side0 - 3) // 9.4))
    L = W - side0
    for k in range(n):
        x = L * (k + .5) / n
        m.shutter('front', x, 6.6, 5.8, 'red', window=True)
        m.slab('front', x - 3.3, x + 3.3, .0, .06, 9, 9, 'concrete')
        m.text(str(k + 1), 1.3, 'front', x, 6.25, .32)
    m.slab('front', 0, L, 7.5, 8.2, .35, .4, 'red')
    m.slab('front', L * .02, L * .98, 6.05, 6.2, 1.6, 1.6, 'trim')
    m.text('BRANDWEER · FIRE STATION', 1.7, 'front', L / 2, H + 1.0, .1)
    y = -D * .1
    for z in (1, 4.6, 8.2):
        m.band('front', L + 1.5, W - 6.5, z, z + 1.9, 1.7, y + .06)
    m.band('back', 3, W - 3, 1.4, 3, 2.6)
    m.band('back', 3, side0 - 2, 6, 7.8, 2.4)
    for z in (1, 4.6, 8.2):
        m.band('right', D * .1 + 3, D - 3, z, z + 1.9, 2.4)
    # Look-out tower with a glass room and a hose rack.
    tx, ty = W - 4, D * .1 + 1
    m.box((tx, ty, 9.5), (5.4, 5.4, 19), 'brick')
    for z in range(2, 17, 3):
        m.box((tx, ty - 2.73, z), (1.2, .1, 1.7), 'frame')
        m.pane('front', tx - .5, tx + .5, z - .75, z + .75, -(ty - 2.8))
    m.box((tx, ty, 19.2), (7.4, 7.4, .5), 'trim')
    for s, (dx, dy) in enumerate(((0, -1), (1, 0), (0, 1), (-1, 0))):
        a = [(-2.9, 19.4), (2.9, 19.4), (3.2, 22.4), (-3.2, 22.4)]
        o = lambda u, z: 2.9 + (z - 19.4) * .1
        V = [(tx + (u if dx == 0 else dx * o(u, z)) * (1 if dy <= 0 or dx else -1), ty + (dy * o(u, z) if dx == 0 else u * dx), z) for u, z in a]
        m.add(V, [(0, 1, 2, 3)], 'facade', [(.02, .05), (.24, .05), (.24, .45), (.02, .45)], flat=True)
    for ax in (-1, 1):
        for ay in (-1, 1):
            m.tube((tx + ax * 2.9, ty + ay * 2.9, 19.4), (tx + ax * 3.2, ty + ay * 3.2, 22.4), .14, 'frame', 6)
    m.box((tx, ty, 22.8), (7.6, 7.6, .7), 'red')
    m.tube((tx, ty, 23), (tx, ty, 29), .1, 'trim', 6)
    m.tube((tx + 1.5, ty + 1.2, 23), (tx + 1.5, ty + 1.2, 26), .06, 'trim', 6)
    for k in range(3):
        m.hvac(L * (.2 + .3 * k), D * .6, H + .1, .9)
    big.append(m.build(name, 30))


def hotel(W=100, D=60):
    """Airport hotel: a slab of rooms with a rounded glass lift tower, a lobby with a canopy, and a lit name on the roof."""
    m = Kit()
    H0, F, n = 6.6, 3.35, 10
    y0, y1 = 24, 46
    m.size(W, D)
    top = H0 + F * n
    m.box((W / 2, (y0 + y1) / 2, top / 2), (W, y1 - y0, top), 'warm')
    # Rooms: a window with a coloured panel beside it, a floor edge under every row.
    for side, yo in (('front', -y0), ('back', -(D - y1))):
        k = 25
        for f in range(n):
            z = H0 + F * f
            m.slab(side, 0, W, z - .16, z + .16, yo + .24, .3, 'trim')
            for q in range(k):
                x = W * q / k
                if side == 'front' and 11 <= q <= 13:
                    continue
                glass = 'facade' if rnd.random() < .78 else 'glass'
                flip = (q + f) % 2
                a = x + (1.35 if flip else .35)
                m.pane(side, a, a + 2.35, z + .62, z + 2.95, yo + .05, glass)
                p = x + .3 if flip else x + 2.75
                m.slab(side, p, p + .95, z + .62, z + 2.95, yo + .1, .12, 'panel' if (q * 7 + f * 3) % 5 else 'bronze')
                m.slab(side, a - .08, a + 2.43, z + .5, z + .62, yo + .24, .26, 'frame')
        for q in range(k + 1):
            x = min(W - .14, max(.14, W * q / k))
            m.slab(side, x - .14, x + .14, H0, top, yo + .28, .34, 'trim')
    for side in ('left', 'right'):
        for f in range(n):
            z = H0 + F * f
            s = (D - (y0 + y1) / 2) if side == 'left' else (y0 + y1) / 2
            m.pane(side, s - 1.2, s + 1.2, z + .5, z + 2.95, .05)
            m.slab(side, s - 1.4, s + 1.4, z + .3, z + .45, .3, .35, 'frame')
    # Lift tower of glass in the middle of the front.
    cx, r = W / 2, 6.0
    ring = [(cx - r * math.cos(t), y0 - 1.6 - 5.4 * math.sin(t)) for t in np.linspace(0, math.pi, 15)]
    ring = [(cx - r, y0)] + ring + [(cx + r, y0)]
    for f in range(n + 1):
        z0, z1 = H0 + F * f, H0 + F * (f + 1)
        for (ax, ay), (bx, by) in zip(ring, ring[1:]):
            i = rnd.randrange(4) / 4
            m.add([(ax, ay, z0), (bx, by, z0), (bx, by, z1), (ax, ay, z1)], [(0, 1, 2, 3)], 'facade', [(i + .02, .06), (i + .22, .06), (i + .22, .44), (i + .02, .44)])
        P = [[(cx + (x - cx) * k, y0 + (y - y0) * k, z) for x, y in ring] for k, z in ((1.03, z0 - .14), (1.03, z0 + .14))]
        m.grid(P, 'trim')
    for x, y in ring[1:-1:2]:
        m.tube((x, y, H0), (x, y, top + F), .09, 'frame', 6)
    m.fan([(x, y, top + F) for x, y in ring], 'trim')
    m.box((W / 2, (y0 + y1) / 2 - 1, top + F / 2), (2 * r, 16, F), 'panel')
    m.flat_roof(top + .05, y0=y0, y1=y1)
    for y in (y0, y1):
        m.box((W / 2, y, top + .4), (W + .6, .5, 1.3), 'trim')
    for x in (0, W):
        m.box((x, (y0 + y1) / 2, top + .4), (.5, y1 - y0, 1.3), 'trim')
    m.text('HOTEL', 6.2, 'front', W * .24, top + 1.6, -y0 - 1)
    for x in (.62, .74, .86):
        m.hvac(W * x, 36, top + .1, 1.1)
    # Lobby and restaurant: glass walls, a flat white roof with a deep edge, canopy on slim posts.
    m.size(W, D)
    m.box((W / 2, 16.5, .3), (W * .86, 20, .6), 'concrete')
    for (a, b, side, out) in ((9, W - 9, 'front', -7),):
        m.band(side, a, b, .6, 5.6, 2.4, out)
    for side, s0, s1 in (('left', D - 24, D - 7), ('right', 7, 24)):
        m.band(side, s0, s1, .6, 5.6, 2.4, -9)
    m.box((W / 2, 15, 6.1), (W * .86, 19.5, .9), 'trim')
    m.flat_roof(6.58, 'roof', W * .08, W * .92, 6, 24)
    m.box((W / 2, 2.8, 5.2), (24, 8.4, .5), 'trim')
    m.box((W / 2, -1.45, 5.2), (24.3, .2, .7), 'bronze')
    for x in (-10.5, 10.5):
        m.tube((W / 2 + x, -.6, 0), (W / 2 + x, -.6, 5), .22, 'frame', 10)
    m.box((W / 2, y1 + 5, 2.6), (W * .7, 10, 5.2), 'warm')
    m.flat_roof(5.24, 'roof', W * .15, W * .85, y1, y1 + 10)
    big.append(m.build('hotel', 30))


def garage(W=130, D=110):
    """Parking garage: four open decks on columns with green and white screens, ramps and stair towers of glass."""
    m = Kit().size(W, D)
    h = 3.5
    m.box((W / 2, D / 2, .1), (W, D, .2), 'concrete')
    for k in range(1, 5):
        z = k * h
        m.box((W / 2, D / 2, z - .25), (W, D, .5), 'deck' if k < 4 else 'concrete')
        for side in ('front', 'back', 'left', 'right'):
            L = m.length(side)
            m.slab(side, 0, L, z - .55, z + .95 if k < 4 else z + 1.1, .12, .25, 'trim')
            m.slab(side, 0, L, z + (1.15 if k == 4 else 1.05), z + (1.22 if k == 4 else 1.12), .02, .07, 'frame')
    m.flat_roof(4 * h + .02, 'roofdeck')
    # Dark core, so you look into the decks and not through them.
    m.box((W / 2, D / 2, 2 * h - .3), (W - 26, D - 26, 4 * h - .8), 'dark')
    for side in ('front', 'back', 'left', 'right'):
        L = m.length(side)
        n = round(L / 8)
        for k in range(n + 1):
            x = min(L - .35, max(.35, L * k / n))
            m.slab(side, x - .35, x + .35, 0, 4 * h - .5, -.3, .7, 'concrete')
        # Upright screens in groups, in the airline-neutral green of growing plants.
        for k in range(n):
            if k % 3 == 1:
                for q in range(9):
                    x = L * k / n + .7 + q * (L / n - 1.4) / 8
                    m.slab(side, x - .12, x + .12, h - .4, 4 * h + .9, .42, .24, 'leaf' if q % 3 else 'trim')
    m.shutter('front', W * .3, 7, 2.9, 'dark')
    m.shutter('front', W * .7, 7, 2.9, 'dark')
    for x, y in ((3.5, 3.5), (W - 3.5, D - 3.5)):
        z = 4 * h + 4
        m.box((x, y, z / 2), (7.2, 7.2, z), 'panel')
        m.box((x, y, z + .2), (7.8, 7.8, .5), 'trim')
        s = 'front' if y < D / 2 else 'back'
        a = x if s == 'front' else W - x
        for f in range(5):
            m.pane(s, a - 2.6, a + 2.6, f * h + .5, f * h + 3.1, .16)
        m.slab(s, a - .08, a + .08, .3, z - .6, .28, .2, 'frame')
        s = 'left' if x < W / 2 else 'right'
        a = D - y if s == 'left' else y
        m.box(m.on(s, a, .2, z - 3), (.3, 4, 4), 'blue')
        m.text('P', 4.2, s, a, z - 4.5, .5)
    big.append(m.build('garage', 30))


def kitchen(W=100, D=60):
    """Flight kitchen: white panels, raised lorry docks for the catering trucks and a lot of cooling on the roof."""
    m = Kit().size(W, D)
    H = 10
    m.box((W / 2, D / 2, H / 2), (W, D, H), 'panel')
    for side in ('front', 'back', 'left', 'right'):
        L = m.length(side)
        n = round(L / 5)
        for k in range(n + 1):
            x = L * k / n
            m.slab(side, max(0, x - .05), min(L, x + .05), 0, H, .06, .1, 'frame')
        m.slab(side, 0, L, H - 1.5, H - .1, .2, .25, 'brand')
        m.slab(side, 0, L, 0, .9, .14, .2, 'concrete')
    n = 6
    for k in range(n):
        x = W * (k + .5) / n
        m.shutter('front', x, 4.6, 5)
        m.slab('front', x - 3, x + 3, 5.4, 5.65, 2.6, 2.6, 'trim')
        for s in (-2.8, 2.8):
            m.slab('front', x + s - .2, x + s + .2, 0, 1.3, .8, .7, 'yellow')
    m.band('back', 5, W * .6, 1.4, 3.2, 2.2)
    m.band('back', 5, W * .6, 5.4, 7.2, 2.2)
    for side in ('left', 'right'):
        m.band(side, 8, D - 8, 5.4, 7.2, 2.2)
    m.slab('back', W * .72, W * .82, 0, 3.6, .3, .3, 'frame')
    m.pane('back', W * .73, W * .81, .2, 3.4, .34)
    m.slab('back', W * .69, W * .85, 3.8, 4.1, 3, 3, 'trim')
    m.flat_roof(H + .04)
    m.parapet(H, .8)
    for k in range(4):
        m.hvac(W * (.14 + .18 * k), D * .35, H + .1, 1.2)
        m.tube((W * (.14 + .18 * k), D * .66, H), (W * (.14 + .18 * k), D * .66, H + 3.4), .55, 'unit', 14)
        m.tube((W * (.14 + .18 * k), D * .66, H + 3.4), (W * (.14 + .18 * k), D * .66, H + 3.9), .85, 'unit', 14)
    m.box((W * .84, D * .5, H + 1.6), (14, 20, 3.2), 'unit')
    m.box((W * .5, D * .5, H + .7), (W * .72, 1, 1), 'unit')
    big.append(m.build('kitchen', 30))


def depot(W=110, D=70):
    """Winter depot: a timber and steel shed with tall doors for the ploughs, and a salt store with a round roof."""
    m = Kit().size(W, D)
    L, H = 82, 10.5
    m.box((L / 2, D / 2, H / 2), (L, D, H), 'timber')
    for x in np.arange(0, L + .1, 2.05):
        for y, s in ((-.06, 1), (D + .06, 1)):
            m.box((x, y, H / 2), (.16, .14, H), 'timberDark')
    for y in np.arange(0, D + .1, 2.05):
        for x in (-.06, L + .06):
            m.box((x, y, H / 2), (.14, .16, H), 'timberDark')
    # Low pitched roof.
    P = [(-1, D * .5, H + 5), (L + 1, D * .5, H + 5)]
    for y in (-1.2, D + 1.2):
        q = [(-1, y, H), (L + 1, y, H)]
        m.grid([q, P] if y < 0 else [P, q], 'roof', flat=True)
        m.box((L / 2, y, H - .1), (L + 2, .3, .6), 'trim')
    for x in (0, L):
        m.fan([(x, 0, H), (x, D, H), (x, D / 2, H + 4.7)], 'timber', flip=x == 0)
    m.size(L, D)
    for k in range(4):
        x = L * (k + .5) / 4
        m.shutter('front', x, 9.5, 7.4, 'orange', window=True)
    m.band('back', 5, L - 5, 5.6, 7.4, 2.4)
    for side in ('left',):
        m.band(side, 6, D - 6, 5.6, 7.4, 2.4)
    # Salt dome.
    cx, cy, r = L + 14.5, D * .42, 12.5
    m.tube((cx, cy, 0), (cx, cy, 3), r, 'concrete', 28)
    prof = [(r + .5, 3), (r * .9, 6), (r * .68, 9.4), (r * .38, 12), (.9, 13.2)]
    m.grid([[(cx + a * math.cos(t), cy + a * math.sin(t), z) for t in np.arange(28) * math.tau / 28] for a, z in prof], 'roof', close=True)
    m.tube((cx, cy, 13), (cx, cy, 14.4), .9, 'trim', 12)
    m.box((cx, cy - r + .1, 2.6), (6, 2, 5.2), 'dark')
    # Brine tanks.
    for k in range(3):
        x = L + 6 + k * 7.5
        m.tube((x, D - 8, 0), (x, D - 8, 7), 2.7, 'unit', 18)
        m.tube((x, D - 8, 7), (x, D - 8, 7.8), 2.7, 'unit', 18, r2=.6)
    big.append(m.build('winterDepot', 30))


def lounge(W=76, D=46):
    """Roof lounge: a glass room with a floating roof in the airline's colour and a terrace. Stands on the hall's roof."""
    m = Kit().size(W, D)
    z = 11.5
    m.box((W / 2, D / 2, z / 2), (W - 4, D - 4, z), 'trim')
    m.box((W / 2, D / 2, z), (W, D, .8), 'trim')
    m.size(W, D)
    for side in ('front', 'back', 'left', 'right'):
        L = m.length(side)
        m.band(side, 5, L - 5, z + .5, z + 5.2, 2.2, -5)
        for k in range(round(L / 3) + 1):
            x = L * k / round(L / 3)
            m.slab(side, max(0, x - .05), min(L, x + .05), z + .4, z + 1.6, -.1, .1, 'frame')
        m.slab(side, 0, L, z + 1.55, z + 1.65, -.05, .16, 'frame')
    m.box((W / 2, D / 2, z + 5.7), (W - 3, D - 3, .9), 'brand')
    m.flat_roof(z + 6.18, 'roof', 1.5, W - 1.5, 1.5, D - 1.5)
    big.append(m.build('lounge', 30))


def tank():
    """Storage tank, 10 m radius and 11 m high: rings, stairs round the outside, a railing and pipes."""
    m = Kit()
    r, h, n = 10, 11, 40
    m.tube((0, 0, .4), (0, 0, h), r, 'tank', n, caps=False)
    m.tube((0, 0, 0), (0, 0, .5), r + .6, 'concrete', n)
    prof = [(r + .12, h), (r * .8, h + .75), (r * .45, h + 1.3), (.5, h + 1.55)]
    ring = lambda a, z: [(a * math.cos(t), a * math.sin(t), z) for t in np.arange(n) * math.tau / n]
    m.grid([ring(a, z) for a, z in prof], 'roof', close=True)
    m.tube((0, 0, h + 1.4), (0, 0, h + 2), .5, 'trim', 12)
    for z in (2.6, 5.2, 7.8, h - .1):
        m.grid([ring(r + .01, z - .09), ring(r + .16, z - .09), ring(r + .16, z + .09), ring(r + .01, z + .09)], 'trim', close=True)
    k = 34
    for i in range(k):
        t = .3 + i * 2.5 / k
        z = .5 + (h - .4) * i / k
        m.box(((r + .65) * math.cos(t), (r + .65) * math.sin(t), z), (1.1, .75, .1), 'frame', rz=t)
        if i % 3 == 0:
            m.tube(((r + 1.15) * math.cos(t), (r + 1.15) * math.sin(t), z), ((r + 1.15) * math.cos(t), (r + 1.15) * math.sin(t), z + 1.1), .04, 'yellow', 5)
    for i in range(k - 1):
        a, b = .3 + i * 2.5 / k, .3 + (i + 1) * 2.5 / k
        za, zb = 1.6 + (h - .4) * i / k, 1.6 + (h - .4) * (i + 1) / k
        m.tube(((r + 1.15) * math.cos(a), (r + 1.15) * math.sin(a), za), ((r + 1.15) * math.cos(b), (r + 1.15) * math.sin(b), zb), .05, 'yellow', 5, caps=False)
    m.grid([ring(r - .05, h + 1.05), ring(r + .05, h + 1.05), ring(r + .05, h + 1.15), ring(r - .05, h + 1.15)], 'yellow', close=True)
    for x, y, _ in ring(r, 0)[::4]:
        m.tube((x, y, h), (x, y, h + 1.1), .04, 'yellow', 5)
    m.tube((-r, 0, 1.2), (-r - 4, 0, 1.2), .3, 'unit', 10)
    m.tube((-r - 4, 0, 1.2), (-r - 4, 0, .2), .3, 'unit', 10)
    m.tube((-r - 1.6, 0, .9), (-r - 1.6, 0, 1.9), .12, 'red', 8)
    small.append(m.build('tank', 30))


# ---------------------------------------------------------------- houses, trees, lamps

def house(name, kind, wall=None):
    """A house of 10 x 8 m with walls of 6 m, a pitched roof with its ridge along y, windows, door and chimney."""
    wall = wall or ('brick' if kind else 'render')
    m = Kit().size(10, 8)
    W, D, H = 10, 8, 6
    m.box((5, 4, H / 2), (W, D, H), wall)
    top = 4.2
    for x0, x1 in ((-.45, 5), (10.45, 5)):
        q = [[(x0, y, H - .35), (x1, y, H + top)] for y in (-.4, D + .4)]
        m.grid(q, 'tint', flip=x0 > 5, flat=True)
        m.grid([[(x, y, z - .22) for x, y, z in row] for row in q], 'trim', flip=x0 < 5, flat=True)
        for y in (-.4, D + .4):
            a, b = (x0, y, H - .35), (x1, y, H + top)
            m.add([a, b, (b[0], y, b[2] - .3), (a[0], y, a[2] - .3)], [(0, 1, 2, 3), (3, 2, 1, 0)], 'trim', flat=True)
    for y in (0, D):
        m.fan([(0, y, H), (W, y, H), (5, y, H + top - .1)], wall, flip=y > 0)
    def win(side, s, z, w=1.3, h=1.4):
        m.slab(side, s - w / 2 - .12, s + w / 2 + .12, z - .12, z + h + .12, .07, .1, 'trim')
        m.pane(side, s - w / 2, s + w / 2, z, z + h, .09, 'facade' if rnd.random() < .7 else 'glass')
        m.slab(side, s - .04, s + .04, z, z + h, .12, .06, 'trim')
    for side in ('front', 'back'):
        for s in (1.8, 5, 8.2):
            win(side, s, 3.7)
            if side == 'back' or s != 5:
                win(side, s, .9, 1.7 if kind else 1.3)
        win(side, 5, 6.6, 1.1, 1.2)
    for side in ('left', 'right'):
        for s in (2.2, 5.8):
            win(side, s, .9)
            win(side, s, 3.7, 1.1, 1.2)
    m.slab('front', 4.35, 5.65, 0, 2.5, .08, .1, 'trim')
    m.slab('front', 4.5, 5.5, 0, 2.3, .13, .1, 'doorwood')
    m.box((5, -.5, .1), (1.8, 1, .2), 'concrete')
    m.box((7.6, 5.4, H + 2.9), (.8, .8, 3), 'brick')
    small.append(m.build(name, 30))


def gable(m, x0, x1, y0, y1, h, top, wall, over=.4):
    """Walls with a pitched roof, the ridge along y."""
    c = (x0 + x1) / 2
    m.box((c, (y0 + y1) / 2, h / 2), (x1 - x0, y1 - y0, h), wall)
    drop = over * top / (c - x0)
    for x in (x0 - over, x1 + over):
        q = [[(x, y, h - drop), (c, y, h + top)] for y in (y0 - over, y1 + over)]
        m.grid(q, 'tint', flip=x > c, flat=True)
        m.grid([[(a, y, z - .2) for a, y, z in row] for row in q], 'trim', flip=x < c, flat=True)
        for y in (y0 - over, y1 + over):
            a, b = (x, y, h - drop), (c, y, h + top)
            m.add([a, b, (b[0], y, b[2] - .3), (a[0], y, a[2] - .3)], [(0, 1, 2, 3), (3, 2, 1, 0)], 'trim', flat=True)
    for y in (y0, y1):
        m.fan([(x0, y, h), (x1, y, h), (c, y, h + top - .1)], wall, flip=y > y0)


def barn():
    """A farm shed of 14 x 26 m with big doors in both gables."""
    m = Kit().size(14, 26)
    gable(m, 0, 14, 0, 26, 4.6, 4.2, 'planks', .5)
    for side in ('front', 'back'):
        m.slab(side, 4.4, 9.6, 0, 4.2, .1, .12, 'trim')
        for a, b in ((4.6, 6.95), (7.05, 9.4)):
            m.slab(side, a, b, 0, 4, .16, .1, 'doorwood')
        m.pane(side, 6.3, 7.7, 5.6, 6.7, .08, 'glass')
    for side in ('left', 'right'):
        for k in range(5):
            m.pane(side, 2.4 + k * 4.8, 4.4 + k * 4.8, 2.7, 3.7, .08, 'glass')
    small.append(m.build('barn', 30))


def church():
    """A village church of 11 x 30 m: a nave with tall windows and a square tower with a spire at the front."""
    m = Kit().size(11, 30)
    gable(m, 0, 11, 6, 30, 7.5, 6.5, 'brick')
    m.box((5.5, 3, 11), (6, 6, 22), 'brick')
    for z in (7.4, 14.6, 21.8):
        m.box((5.5, 3, z), (6.4, 6.4, .45), 'trim')
    tip = (5.5, 3, 37)
    base = [(2.1, -.4, 22), (8.9, -.4, 22), (8.9, 6.4, 22), (2.1, 6.4, 22)]
    for i in range(4):
        m.add([base[i], base[(i + 1) % 4], tip], [(0, 1, 2)], 'tint', flat=True)
    m.box((5.5, 3, 37.6), (.14, .14, 2.4), 'frame')
    m.box((5.5, 3, 37.9), (1.1, .14, .14), 'frame')
    for x0, x1, y in ((3.7, 7.3, -.05), ):
        m.box((5.5, y, 1.7), (2.2, .2, 3.4), 'trim')
        m.box((5.5, y - .06, 1.6), (1.8, .2, 3.1), 'doorwood')
        m.box((5.5, y, 10.6), (1.1, .16, 3), 'glass')
        m.box((5.5, y, 18.2), (2.2, .16, 2.8), 'glass')
    for x in (2.45, 8.55):
        m.box((x, 3, 18.2), (.16, 2.2, 2.8), 'glass')
    for side in ('left', 'right'):
        for k in range(5):
            y = 9 + k * 4.4
            s = 30 - y if side == 'left' else y
            m.slab(side, s - .85, s + .85, 1.8, 6.4, .06, .1, 'trim')
            m.pane(side, s - .65, s + .65, 2, 6.2, .1)
            m.slab(side, s + 1.9, s + 2.5, 0, 6.6, .6, .7, 'brick')
    small.append(m.build('church', 30))


def lump(m, c, r, seed, detail, mat='tint', squash=.85):
    """A ball of leaves with an uneven outline."""
    bm = bpy.data.meshes.new('i')
    import bmesh
    b = bmesh.new()
    bmesh.ops.create_icosphere(b, subdivisions=detail, radius=1)
    b.to_mesh(bm)
    b.free()
    g = random.Random(seed)
    k = [(g.uniform(1.5, 3.4), g.uniform(0, 6.3), g.uniform(-1, 1), g.uniform(-1, 1), g.uniform(-1, 1)) for _ in range(5)]
    V = []
    for v in bm.vertices:
        p = v.co
        d = 1 + sum(.075 * math.sin(f * 1.7 * (a * p.x + q * p.y + w * p.z) + o) for f, o, a, q, w in k)
        V.append((c[0] + p.x * r * d, c[1] + p.y * r * d, c[2] + p.z * r * d * squash))
    m.add(V, [tuple(q.vertices) for q in bm.polygons], mat)


def tree(name, seed, clumps):
    """A broad-leaved tree with a crown of 1 m radius around z = 1.75 (scaled in the game)."""
    m = Kit()
    g = random.Random(seed)
    m.tube((0, 0, 0), (0, 0, 1.3), .1, 'bark', 6, r2=.055, caps=False)
    for i in range(3):
        a = i * 2.1 + g.random()
        m.tube((0, 0, .75), (.4 * math.cos(a), .4 * math.sin(a), 1.35), .045, 'bark', 5, r2=.02, caps=False)
    lump(m, (0, 0, 1.85), .72, seed, 2)
    for i in range(clumps):
        a = i * math.tau / clumps + g.uniform(-.3, .3)
        q = g.uniform(.4, .55)
        lump(m, (q * math.cos(a), q * math.sin(a), 1.5 + g.uniform(-.12, .5)), g.uniform(.42, .54), seed + 10 + i, 1)
    small.append(m.build(name, 80))


def wood_tree():
    """A very simple crown for the thousands of trees in the woods."""
    m = Kit()
    lump(m, (0, 0, 1.45), 1.05, 3, 1, squash=1.15)
    small.append(m.build('woodTree', 80))


def lamp():
    m = Kit()
    m.tube((0, 0, 0), (0, 0, 8.6), .11, 'unit', 7, r2=.07)
    m.tube((0, 0, 8.55), (1.7, 0, 8.95), .05, 'unit', 6)
    m.box((1.95, 0, 8.95), (.9, .32, .12), 'unit')
    m.box((1.95, 0, 8.87), (.75, .24, .05), 'sign')
    small.append(m.build('lamp', 30))


# ---------------------------------------------------------------- vehicles

def car(name, pts, glass, hood, y=.9, wheels=(-1.35, 1.35)):
    """A car from its side outline. `glass` is the outline of the windows; panes sit just outside the bodywork."""
    m = Kit()
    m.profile(pts, y, 'tint', (.95, .28))
    yy = lambda z: y - .28 * max(0, z - .95) + .012
    for q in glass:
        for s in (-1, 1):
            m.fan([(x, s * yy(z), z) for x, z in q], 'glass', flip=s > 0)
    # Front and rear windows.
    for (xa, za), (xb, zb) in hood:
        d = 1 if xa > xb else -1
        o = .015
        m.add([(xa + d * o, -yy(za) + .1, za + .02), (xa + d * o, yy(za) - .1, za + .02), (xb + d * o, yy(zb) - .1, zb), (xb + d * o, -yy(zb) + .1, zb)], [(0, 1, 2, 3) if d > 0 else (3, 2, 1, 0)], 'glass', flat=True)
    for x in wheels:
        for s in (-1, 1):
            m.wheel(x, s * (y + .01), .33, .24, 10)
    x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
    for s in (-1, 1):
        m.box((x1 - .02, s * (y - .28), .68), (.08, .36, .15), 'lampWhite')
        m.box((x0 + .02, s * (y - .24), .78), (.08, .3, .15), 'lampRed')
    m.box(((x0 + x1) / 2, 0, .3), (x1 - x0 - .3, y * 1.8, .16), 'dark')
    small.append(m.build(name, 30))


def cars():
    car('carA', [(-2.15, .35), (2.15, .35), (2.2, .72), (1.05, .95), (.3, 1.43), (-1.0, 1.45), (-1.75, 1.02), (-2.2, .95)],
        [[(-1.45, 1.0), (-.42, 1.0), (-.42, 1.38), (-.95, 1.38)], [(-.32, 1.0), (.86, 1.0), (.27, 1.37), (-.32, 1.38)]],
        [((1.0, .97), (.33, 1.41)), ((-1.7, 1.04), (-1.03, 1.42))])
    car('carB', [(-2.05, .4), (2.15, .4), (2.2, .85), (1.15, 1.08), (.45, 1.68), (-1.85, 1.7), (-2.12, 1.1)],
        [[(-1.8, 1.12), (-.72, 1.12), (-.72, 1.6), (-1.68, 1.6)], [(-.62, 1.12), (.98, 1.12), (.42, 1.6), (-.62, 1.6)]],
        [((1.1, 1.1), (.48, 1.66)), ((-2.1, 1.14), (-1.86, 1.66))], .93)
    car('carC', [(-2.4, .4), (2.35, .4), (2.4, .95), (1.75, 1.15), (1.1, 1.95), (-2.35, 2.0), (-2.42, 1.0)],
        [[(.2, 1.2), (1.5, 1.2), (1.02, 1.8), (.2, 1.8)]], [((1.7, 1.17), (1.13, 1.92))], .97, (-1.5, 1.5))


def axle(m, xs, y, r, w):
    for x in xs:
        for s in (-1, 1):
            m.wheel(x, s * y, r, w)


def cab(m, x0, x1, z0, z1, y, mat, slope=.35):
    """A lorry cab with a raked windscreen, side windows, mirrors and lamps."""
    mid = z0 + (z1 - z0) * .5
    m.profile([(x0, z0), (x1, z0), (x1 + .05, mid), (x1 - slope, z1), (x0, z1)], y, mat)
    m.add([(x1 + .055, -y + .12, mid + .05), (x1 + .055, y - .12, mid + .05), (x1 - slope + .06, y - .18, z1 - .14), (x1 - slope + .06, -y + .18, z1 - .14)], [(0, 1, 2, 3)], 'glass', flat=True)
    for s in (-1, 1):
        m.fan([(x0 + .35, s * (y + .012), mid + .05), (x1 - .12, s * (y + .012), mid + .05), (x1 - slope - .08, s * (y + .012), z1 - .18), (x0 + .35, s * (y + .012), z1 - .18)], 'glass', flip=s > 0)
        m.box((x1 - .05, s * (y + .22), mid + .45), (.12, .18, .5), 'dark')
        m.box((x1 + .04, s * (y - .3), z0 + .32), (.08, .4, .2), 'lampWhite')
    m.box((x1 + .08, 0, z0 + .05), (.2, y * 2, .32), 'dark')
    m.box(((x0 + x1) / 2, 0, z1 + .1), (.3, y * 1.2, .18), 'lampOrange')


def tender():
    """Airport crash tender, 6x6, about 12 m long."""
    m = Kit()
    y = 1.5
    m.profile([(-6.1, 1.0), (3.1, 1.0), (3.1, 3.45), (-5.6, 3.45), (-6.1, 2.7)], y, 'red')
    cabpts = [(3.1, 1.0), (5.6, 1.0), (6.1, 1.9), (5.2, 3.35), (3.1, 3.45)]
    m.profile(cabpts, y, 'red')
    m.add([(6.09, -1.4, 2.0), (6.09, 1.4, 2.0), (5.3, 1.3, 3.25), (5.3, -1.3, 3.25)], [(0, 1, 2, 3)], 'glass', flat=True)
    for s in (-1, 1):
        o = s * (y + .012)
        m.fan([(3.5, o, 2.0), (5.75, o, 2.0), (5.1, o, 3.15), (3.5, o, 3.2)], 'glass', flip=s > 0)
        m.box((-1.4, o, 1.62), (8.9, .03, .34), 'trim')
        m.box((-1.4, o, 1.36), (8.9, .03, .1), 'yellow')
        for k in range(4):
            x = -5.0 + k * 1.95
            m.box((x + .7, o, 2.6), (1.65, .05, 1.35), 'unit')
            for q in range(5):
                m.box((x + .7, s * (y + .045), 2.1 + q * .25), (1.55, .02, .05), 'frame')
        m.box((5.9, s * 1.2, 1.35), (.3, .4, .22), 'lampWhite')
        m.box((-6.05, s * 1.25, 1.5), (.15, .3, .5), 'lampRed')
        m.box((4.6, s * 1.05, 3.5), (.7, .5, .22), 'blue')
        for q in range(4):
            m.box((3.3, s * (y + .06), .75 + q * .32), (.45, .1, .05), 'frame')
    axle(m, (-4.1, -2.4, 4.3), y + .02, .78, .5)
    m.box((-1, 0, .85), (10, 2.3, .4), 'dark')
    # Roof: water cannon on an arm, hatches, rails; a second cannon on the bumper.
    m.box((-3.2, 0, 3.6), (4.4, 2, .28), 'unit')
    m.tube((1.8, 0, 3.4), (1.8, 0, 4.0), .34, 'frame', 12)
    m.tube((1.8, 0, 3.95), (4.6, 0, 4.25), .16, 'red', 10)
    m.tube((4.6, 0, 4.25), (5.7, 0, 4.2), .12, 'unit', 10, r2=.16)
    m.tube((6.05, 0, 1.2), (6.9, 0, 1.45), .1, 'unit', 10, r2=.14)
    m.box((6.1, 0, .95), (.5, 2.9, .45), 'trim')
    small.append(m.build('tender', 30))


def plough():
    """Runway plough: yellow lorry with a wide blade, towing a sweeper with a brush and blower."""
    m = Kit()
    cab(m, 2.6, 5.4, 1.0, 3.5, 1.25, 'yellow')
    m.box((-.9, 0, 1.05), (7.4, 1.1, .4), 'dark')
    m.profile([(-4.4, 1.3), (2.35, 1.3), (2.35, 2.9), (-4.7, 2.9)], 1.25, 'yellow')
    m.box((-1.1, 0, 3.0), (6.6, 2.1, .3), 'dark')
    for k in range(6):
        for s in (-1, 1):
            m.box((-4 + k * 1.15, s * 1.27, 2.1), (.1, .05, 1.5), 'orange')
    axle(m, (-3.2, -1.9, 3.9), 1.27, .62, .4)
    for s in (-1, 1):
        m.tube((5.4, s * .6, 1.1), (7.0, s * .8, .7), .1, 'dark', 8)
    # Curved blade, set at an angle.
    n, a = 9, .3
    pts = []
    for q in range(n):
        t = -.9 + 1.9 * q / (n - 1)
        pts.append([(7.5 + .55 * math.cos(t) - .55 - y * math.tan(a), y, .75 + .75 * math.sin(t)) for y in np.linspace(-4, 4, 9)])
    m.grid(pts, 'orange')
    m.grid([[(x - .12, y, z) for x, y, z in r] for r in pts], 'dark', flip=True)
    for y in (-4, 4):
        m.tube((7.5 - y * math.tan(a), y, 1.4), (7.5 - y * math.tan(a), y, 2.5), .05, 'red', 6)
    # Sweeper.
    m.tube((-4.6, 0, 1.1), (-6.6, 0, 1.1), .14, 'dark', 8)
    m.profile([(-12.2, 1.1), (-6.6, 1.1), (-6.3, 1.9), (-6.6, 3.1), (-11.8, 3.3), (-12.4, 2.4)], 1.45, 'yellow')
    for s in (-1, 1):
        for k in range(8):
            m.box((-9.6 + k * .28, s * 1.47, 2.3), (.12, .04, 1.1), 'dark')
        m.box((-12.35, s * 1.1, 2.0), (.1, .3, .3), 'lampRed')
    axle(m, (-11.2, -10.0), 1.47, .55, .35)
    b = math.tan(.3)
    m.tube((-13.6 - 2.6 * b, -2.6, .72), (-13.6 + 2.6 * b, 2.6, .72), .68, 'brush', 16)
    m.tube((-13.6 - 2.6 * b, -2.6, 1.05), (-13.6 + 2.6 * b, 2.6, 1.05), .7, 'orange', 10, caps=False)
    small.append(m.build('plough', 30))


def fuel_truck():
    """Refueller: cab, a long polished tank with a walkway, hose reels at the side."""
    m = Kit()
    cab(m, 3.2, 5.6, .95, 3.2, 1.22, 'trim')
    m.box((-1.4, 0, 1.0), (10.6, 1.1, .35), 'dark')
    n = 20
    ring = lambda x, k: [(x, 1.28 * k * math.copysign(abs(math.cos(t)) ** .8, math.cos(t)), 2.25 + .98 * k * math.copysign(abs(math.sin(t)) ** .8, math.sin(t))) for t in np.arange(n) * math.tau / n]
    m.grid([ring(x, k) for x, k in ((-6.75, .55), (-6.6, .9), (-6.3, 1), (-2.8, 1), (.8, 1), (1.1, .9), (1.25, .55))], 'tankTruck', close=True, flip=True)
    m.fan(ring(-6.75, .55), 'tankTruck')
    m.fan(ring(1.25, .55), 'tankTruck', flip=True)
    for x in (-5.2, -2.9, -.6):
        m.grid([[(x + d, y * 1.012, 2.25 + (z - 2.25) * 1.012) for _, y, z in ring(0, 1)] for d in (-.06, .06)], 'frame', close=True, flip=True)
    m.box((-2.8, 0, 3.27), (6.4, .7, .06), 'frame')
    for s in (-1, 1):
        m.tube((-5.9, s * .36, 3.8), (.3, s * .36, 3.8), .03, 'yellow', 5)
        for x in np.arange(-5.9, .4, 1.55):
            m.tube((x, s * .36, 3.25), (x, s * .36, 3.8), .03, 'yellow', 5)
        m.box((-2.75, s * 1.29, 2.25), (4.6, .03, .26), 'red')
        m.box((-6.8, s * .95, 1.15), (.12, .3, .3), 'lampRed')
    m.box((2.2, 0, 1.75), (1.5, 2.3, 1.4), 'unit')
    for s in (-1, 1):
        m.tube((2.2, s * 1.1, 1.8), (2.2, s * 1.24, 1.8), .52, 'dark', 16)
        m.tube((2.2, s * 1.22, 1.8), (2.2, s * 1.28, 1.8), .2, 'red', 10)
    axle(m, (-5.3, -4.0, 4.2), 1.24, .52, .36)
    m.box((-1.6, 0, .75), (2.6, 2.2, .55), 'unit')
    small.append(m.build('fuel', 30))


def catering():
    """Catering lorry with its box raised on a scissor lift."""
    m = Kit()
    cab(m, 3.0, 5.3, .95, 2.9, 1.2, 'blue')
    m.box((-.9, 0, 1.0), (9, 1.0, .35), 'dark')
    m.box((-1.4, 0, 1.28), (7.4, 2.3, .16), 'unit')
    for s in (-1, 1):
        for d in (-1, 1):
            m.tube((-1.4 - d * 2.7, s * .85, 1.4), (-1.4 + d * 2.7, s * .85, 4.2), .11, 'unit', 6)
        m.tube((-1.4, s * .95, 2.8), (-1.4, s * .75, 2.8), .16, 'dark', 8)
        for x in (-4.2, 1.6):
            m.box((x, s * 1.25, .55), (.2, .3, 1.0), 'yellow')
    m.box((-1.4, 0, 4.32), (7.7, 2.4, .2), 'frame')
    m.box((-1.5, 0, 5.75), (7.3, 2.45, 2.7), 'trim')
    for s in (-1, 1):
        m.box((-1.5, s * 1.235, 5.2), (7.3, .03, .5), 'blue')
        m.box((-1.5, s * 1.235, 4.85), (7.3, .03, .12), 'orange')
    m.box((3.1, 0, 4.4), (2.0, 2.2, .12), 'unit')
    m.box((2.16, 0, 5.6), (.05, 2.0, 2.2), 'unit')
    for s in (-1, 1):
        m.tube((2.2, s * 1.05, 5.4), (4.05, s * 1.05, 5.4), .035, 'yellow', 5)
        for x in (3.1, 4.05):
            m.tube((x, s * 1.05, 4.4), (x, s * 1.05, 5.4), .035, 'yellow', 5)
    axle(m, (-3.6, 4.1), 1.22, .5, .36)
    small.append(m.build('catering', 30))


def materials():
    C = dict(wall=('#dfe4e8', .6), panel=('#f1f3f5', .5), concrete=('#b9bdc0', .9), deck=('#c4c8cb', .85), trim=('#f4f6f8', .45), frame=('#596169', .5, .3), door=('#cfd6dc', .45, .2),
             shutter=('#9aa3ab', .5, .3), stripe=('#1c5fa8', .5), brick=('#bf7d64', .85), warm=('#d9cbb4', .8), bronze=('#8a6a45', .4, .5), dark=('#1b1e21', .85), inside=('#c9b98f', .9), floor=('#d8d2c0', .6),
             unit=('#ced4da', .5, .3), timber=('#c29a70', .85), timberDark=('#a27a52', .85), tank=('#f2f4f6', .4), tankTruck=('#eef1f4', .25, .1), leaf=('#6f9a55', .7), render=('#efe7da', .85), doorwood=('#3c5a48', .5),
             ochre=('#d9b98a', .9), planks=('#5b5148', .9), bark=('#6a5138', .9), red=('#d42a2a', .32), yellow=('#f5b915', .45), orange=('#f2711c', .45), blue=('#1f78d1', .4), glass=('#10181f', .06, .2), tyre=('#1c1f22', .9), hub=('#c3c9ce', .4, .5), brush=('#3a3f45', .95),
             lampWhite=('#fdfbf0', .2), lampRed=('#c21f1f', .3), lampOrange=('#ff9a1f', .3))
    C.update(brand=('#1c7ed6', .5), roof=('#8b939b', .9), roofdeck=('#9ba0a4', .9), sign=('#ffffff', .4), tint=('#ffffff', .4), facade=('#9cc4de', .06, .7))
    for k, v in C.items():
        material(k, *v)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    reset()
    materials()
    hangar()
    shed('cargo', 355, 70, 14, 'wall', 16, 'CARGO', True, 9)
    shed('cargoS', 240, 70, 14, 'wall', 16, 'CARGO', True, 6)
    fire_station('fireStation', 90)
    fire_station('fireStationS', 64)
    hotel()
    garage()
    kitchen()
    depot()
    lounge()
    tank()
    house('houseA', 0)
    house('houseB', 1)
    house('houseC', 0, 'ochre')
    house('houseD', 1, 'planks')
    barn()
    church()
    tree('treeA', 11, 6)
    tree('treeB', 27, 5)
    wood_tree()
    lamp()
    cars()
    tender()
    plough()
    fuel_truck()
    catering()
    bake_ao(big, samples=32, distance=4, floor=.6)
    bake_ao(small, samples=32, distance=1.2, floor=.35)
    # Wide flat roofs have too few points for soft shadows: keep them even.
    for o in big:
        plain = {i for i, k in enumerate(o.data.materials) if k.name in ('roof', 'roofdeck', 'floor')}
        col = o.data.color_attributes.active_color.data
        for q in o.data.polygons:
            if q.material_index in plain:
                for li in q.loop_indices:
                    col[li].color = (1, 1, 1, 1)
    for o in big + small:
        print(o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
    export(os.path.join(OUT, 'airport-scenery.glb'))
