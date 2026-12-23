"""Aircraft models for the 3D airport view, made from real dimensions.

    pip install bpy numpy && python scripts/blender/build_planes.py [738 a320 ...]

One recipe per shape: fuselage outline, wing and tail plan, engines and landing gear, all in metres with the nose at
x = 0 and the plane pointing to +x in the file. The 737-800 and the 747s are written out here (SPECS), the others come
from their measurements in plane_specs.py. Everything here is our own work: no downloaded models.

Also writes src/data/planeSkins.json: where doors, windows and engines are (for the livery painter in
src/ui/planePaint.tsx), and src/data/planeShapes.json: the shape and length of every aircraft type. The files land in scripts/blender/raw;
afterwards run scripts/blender/pack.mjs to shrink them into public/models. ONLY_SKINS=1 skips the models.

UVs: `body` is a side projection (u along the length from the nose, v up), with the left (port) side in the top half
of the picture and the right side in the bottom half, so the game can paint a livery on it. `tail` and `engine` work
the same way over the fin and over one nacelle.
"""
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Mesh, bake_ao, export, material, reset  # noqa: E402
from plane_specs import M, MATCH  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'raw')  # pack.mjs turns these into public/models


def pchip(xs, ys, x):
    """Smooth curve through points without overshoot."""
    xs, ys, x = np.asarray(xs, float), np.asarray(ys, float), np.asarray(x, float)
    h, d = np.diff(xs), np.diff(ys) / np.diff(xs)
    m = np.zeros(len(xs))
    for i in range(1, len(xs) - 1):
        if d[i - 1] * d[i] > 0:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    m[0], m[-1] = d[0], d[-1]
    i = np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2)
    t = (np.clip(x, xs[0], xs[-1]) - xs[i]) / h[i]
    return ((2 * t**3 - 3 * t**2 + 1) * ys[i] + (t**3 - 2 * t**2 + t) * h[i] * m[i]
            + (-2 * t**3 + 3 * t**2) * ys[i + 1] + (t**3 - t**2) * h[i] * m[i + 1])


SPECS = {
    '738': dict(
        length=39.5, ground=-3.35,
        # x, top, bottom, half width
        fus=[(0, -.55, -.57, .01), (.15, -.2, -.92, .36), (.5, .06, -1.22, .68), (1, .33, -1.47, .98), (1.6, .64, -1.66, 1.24), (2.2, 1.12, -1.78, 1.44),
             (2.9, 1.58, -1.87, 1.62), (3.8, 1.84, -1.94, 1.76), (5, 1.96, -1.99, 1.85), (6.5, 2.0, -2.01, 1.88), (24, 2.0, -2.01, 1.88), (26, 2.0, -1.88, 1.87),
             (28, 2.0, -1.5, 1.8), (30, 1.98, -.97, 1.62), (32, 1.93, -.35, 1.32), (34, 1.85, .27, .98), (36, 1.7, .82, .6), (37.4, 1.55, 1.1, .3), (38, 1.42, 1.22, .1)],
        crown=9, lobe=None,
        fairing=(11.6, 23.6, 2.0, -2.42, -.7),
        # y, leading edge x, chord, z, thickness
        wing=[(0, 12.7, 8.8, -1.35, .13), (1.88, 13.75, 7.75, -1.22, .13), (5.8, 16.0, 4.75, -.86, .115), (11.4, 19.1, 3.15, -.27, .105), (17.0, 22.2, 1.62, .42, .1)],
        winglet=[(17.35, 22.5, 1.5, .52, .09), (17.62, 22.85, 1.33, .82, .08), (17.78, 23.35, 1.1, 1.45, .08), (17.95, 24.15, .62, 2.75, .08)],
        fairings=[(4.3, 2.7), (7.6, 2.5), (10.6, 2.2)],
        stab=[(0, 32.6, 4.4, 1.0, .1), (.9, 33.2, 4.0, 1.1, .1), (7.1, 37.5, 1.5, 1.9, .09)],
        # z, leading edge x, trailing edge x, thickness
        fin=[(1.55, 27.0, 36.5, .05), (2.15, 28.6, 36.7, .06), (2.7, 30.4, 36.85, .08), (3.3, 31.5, 37.0, .1), (9.1, 36.3, 38.6, .095)],
        engines=[dict(kind='fan', y=4.83, x=11.75, z=-1.86, r=1.03, ln=4.6)], flat=.86,
        nose_gear=(4.1, .34, .34), main_gear=[(20.0, 2.86, 1, .56)],
        # arc distance from the middle of the nose: d0, d1, and the heights (bottom, top) at both ends
        glass=[(.06, .9, .8, 1.3, .77, 1.34), (.99, 1.55, .76, 1.34, .68, 1.34), (1.64, 2.05, .67, 1.33, .84, 1.28)],
        W=3.76, H=4.01, dome=True,
        rows=[{'z': .62, 'from': 6.3, 'to': 31.2, 'pitch': .508, 'w': .26, 'h': .38}],
        doors=[dict(x=4.55, w=.86, z0=-.45, z1=1.38), dict(x=31.6, w=.78, z0=-.45, z1=1.32), dict(x=17.2, w=.55, z0=.05, z1=1.02), dict(x=18.2, w=.55, z0=.05, z1=1.02),
               dict(x=9.2, w=1.22, z0=-1.55, z1=-.68, side='right'), dict(x=26.2, w=1.22, z0=-1.5, z1=-.68, side='right')],
    ),
    '744': dict(
        length=70.7, ground=-5.5,
        fus=[(0, -.78, -.82, .01), (.3, -.15, -1.45, .68), (1, .62, -2.05, 1.27), (2, 1.5, -2.52, 1.82), (3.2, 2.42, -2.83, 2.3), (4.4, 3.2, -3.03, 2.65), (5.6, 3.92, -3.16, 2.9),
             (7, 4.36, -3.25, 3.1), (9, 4.52, -3.3, 3.22), (11, 4.55, -3.3, 3.25), (22.5, 4.55, -3.3, 3.25), (26, 4.2, -3.3, 3.25), (29, 3.68, -3.3, 3.25), (31.5, 3.45, -3.3, 3.25), (46, 3.45, -3.3, 3.25), (50, 3.45, -2.95, 3.2),
             (54, 3.45, -2.08, 2.95), (58, 3.45, -.95, 2.42), (62, 3.38, .28, 1.7), (65.5, 3.18, 1.35, .95), (67.6, 2.92, 2.0, .45), (68.6, 2.6, 2.3, .12)],
        crown=13, lobe=(3.45, 1.7, 2.62),
        fairing=(18.5, 41.5, 3.35, -3.85, -1.3),
        wing=[(0, 17.6, 17.4, -2.35, .125), (3.25, 20.3, 15.0, -2.05, .125), (12, 28.0, 8.6, -1.1, .1), (21, 35.9, 6.1, .0, .09), (30, 43.7, 4.0, 1.35, .085)],
        winglet=[(30.5, 44.3, 3.5, 1.5, .08), (30.9, 44.9, 3.0, 1.85, .08), (31.6, 46.5, 1.5, 3.35, .08)],
        fairings=[(6.6, 4.8), (10.2, 4.4), (15.5, 4.0), (19.0, 3.7)],
        stab=[(0, 57.2, 9.8, 1.15, .1), (1.9, 58.8, 8.8, 1.35, .1), (11.05, 67.2, 2.6, 2.75, .09)],
        fin=[(2.6, 49.5, 64.6, .05), (3.6, 52.0, 64.9, .07), (4.6, 54.4, 65.3, .09), (13.85, 65.5, 69.9, .095)],
        engines=[dict(kind='fan', y=11.7, x=22.4, z=-3.15, r=1.38, ln=6.6), dict(kind='fan', y=20.8, x=30.4, z=-2.05, r=1.38, ln=6.6)], flat=1,
        nose_gear=(8.0, .62, .55), main_gear=[(32.2, 5.5, 2, .62), (35.4, 1.9, 2, .62)],
        glass=[(.05, 1.0, 3.12, 3.62, 3.08, 3.66), (1.08, 1.75, 3.07, 3.66, 3.02, 3.68), (1.83, 2.45, 3.02, 3.68, 3.08, 3.62)],
        W=6.5, H=6.75, dome=True,
        rows=[{'z': .72, 'from': 5.4, 'to': 58.5, 'pitch': .508, 'w': .27, 'h': .4}, {'z': 3.02, 'from': 9.4, 'to': 24.5, 'pitch': .508, 'w': .27, 'h': .4}],
        doors=[*(dict(x=x, w=1.1, z0=-.62, z1=1.36) for x in (9.2, 18.8, 29.6, 42.5, 55.6)), dict(x=15.6, w=1, z0=2.15, z1=3.75),
               dict(x=13.4, w=2.6, z0=-2.75, z1=-1.2, side='right'), dict(x=46.5, w=2.6, z0=-2.75, z1=-1.2, side='right')],
    ),
}


def jumbo(front=0.0, back=0.0, hump=0.0, tip=True, span=0.0, eng=None, fin=0.0):
    """Another 747 from the -400: metres added before and behind the wing, and to the length of the upper deck."""
    b = SPECS['744']
    mid, rear = 20, 40

    def mv(x):
        return x + (front if x > mid else front * max(0, (x - 12) / (mid - 12))) + (back if x > rear else back * max(0, (x - 34) / (rear - 34)))

    s = dict(b)
    s['length'] = b['length'] + front + back
    s['fus'] = [((mv(x) if not 20 < x < 32 else x + front + hump * (1 if x > 22 else .9)), t, bo, w) for x, t, bo, w in b['fus']]
    s['fairing'] = (b['fairing'][0] + front, b['fairing'][1] + front, *b['fairing'][2:])
    k = 1 + span
    s['wing'] = [(y if y < 4 else y * k, x + front + (y * span * .87 if y > 4 else 0), c, z, th) for y, x, c, z, th in b['wing']]
    _, xt, ct, zt, _ = s['wing'][-1]
    s['winglet'] = [(y * k, x + front + 30 * span * .87, c, z, th) for y, x, c, z, th in b['winglet']] if tip is True else [(30 * k - .2 + .5, xt + .5, ct * .75, zt + .04, .08)] if not tip else [(30 * k + 1.2, xt + 1.5, ct * .7, zt + .2, .08), (30 * k + 2.4, xt + 3.6, ct * .28, zt + .45, .07)]
    s['fairings'] = [(y * k, c) for y, c in b['fairings']]
    s['stab'] = [(y, x + front + back, c, z, th) for y, x, c, z, th in b['stab']]
    s['fin'] = [(z + (fin if z > 5 else 0), le + front + back, te + front + back, th) for z, le, te, th in b['fin']]
    s['engines'] = [dict(e, x=e['x'] + front + e['y'] * span * .87, y=e['y'] * k, **(eng or {})) for e in b['engines']]
    s['main_gear'] = [(x + front, *g) for x, *g in b['main_gear']]
    s['rows'] = [dict(b['rows'][0], to=mv(58.5)), dict(b['rows'][1], to=24.5 + front + hump)]
    if hump < -5:
        s['rows'][1]['from'] = 8.4
    s['doors'] = [dict(d, x=mv(d['x'])) for d in b['doors']]
    if hump < -5:
        s['doors'] = [d for d in s['doors'] if d['z0'] < 2]
    return s


SPECS['743'] = jumbo(tip=False)
SPECS['742'] = jumbo(tip=False, hump=-7.5)
SPECS['74s'] = jumbo(front=-5, back=-9.4, hump=-2.5, tip=False, fin=1.0)
SPECS['748i'] = jumbo(front=4.1, back=1.5, hump=4, tip='rake', span=.06, eng=dict(r=1.6, ln=6.6))
SPECS.update(M)


def airfoil(n=9):
    """Closed outline of a wing section with chord 1 and thickness 1, from the trailing edge over the top."""
    x = (1 - np.cos(np.linspace(0, math.pi, n))) / 2
    t = 5 * (.2969 * np.sqrt(x) - .126 * x - .3516 * x**2 + .2843 * x**3 - .1036 * x**4)
    return np.concatenate([x[::-1], x[1:-1]]), np.concatenate([t[::-1], -t[1:-1] * .75])


class Plane:
    def __init__(self, name):
        self.name = name
        self.s = SPECS[name]
        a = np.array(self.s['fus'], float)
        self.u = np.sqrt(a[:, 0])
        self.a = a
        self.L = a[-1, 0]
        self.m = Mesh()
        z = a[:, 1:3]
        self.z0, self.z1 = z.min(), z.max()

    # ---- fuselage surface: half width as a function of (x, z) ----
    def sect(self, x):
        u = np.sqrt(np.clip(x, 0, self.L))
        return [pchip(self.u, self.a[:, k], u) for k in (1, 2, 3)]

    def Y(self, x, z):
        top, bot, w = self.sect(x)
        lobe = self.s['lobe']
        mt = np.minimum(top, lobe[0]) if lobe else top
        c = bot + (mt - bot) * .5
        q = np.where(z > c, (z - c) / np.maximum(1e-6, mt - c), (c - z) / np.maximum(1e-6, c - bot))
        y = w * (np.clip(1 - q ** 8, 0, 1) ** .25 if self.s.get('square') else np.sqrt(np.clip(1 - q * q, 0, 1)))
        if lobe:
            zc = lobe[1]
            hh = np.maximum(1e-6, top - zc)
            # The upper deck grows out of the nose gradually.
            wu = lobe[2] * w / 3.25 * np.sqrt(np.clip(hh / 2.85, 0, 1))
            up = wu * np.sqrt(np.clip(1 - np.clip((z - zc) / hh, 0, 1) ** 2, 0, 1)) * (top > zc)
            y = np.maximum(y, np.where(z > zc, up, 0))
        return y

    def uv(self, x, z, port):
        v = (z - self.z0) / (self.z1 - self.z0)
        v = .004 + np.clip(v, 0, 1) * .492
        return np.stack([np.clip(x / self.s['length'], 0, 1), v + (.5 if port else 0)], -1)

    def fuselage(self, rings=26):
        L = self.L
        xs = np.concatenate([np.linspace(0, 1, 16) ** 2 * 7, self.a[(self.a[:, 0] > 7.5) & (self.a[:, 0] < L * .6), 0], np.linspace(L * .62, L, 18)])
        if self.s['lobe']:
            xs = np.concatenate([xs, np.linspace(22, 32, 9), [14, 18]])
        xs = np.unique(np.round(xs, 3))
        t = np.linspace(0, math.pi, rings)
        for side in (1, -1):
            P, U = [], []
            for x in xs:
                top, bot, _ = self.sect(x)
                z = (top + bot) / 2 - (top - bot) / 2 * np.cos(t)
                y = self.Y(x, z)
                y[0] = y[-1] = 0
                P.append(np.stack([np.full_like(z, x), y * side, z], -1))
                U.append(self.uv(np.full_like(z, x), z, side > 0))
            self.m.grid(P, 'body', U, flip=side < 0)
        # APU exhaust at the very end.
        top, bot, w = self.sect(L)
        self.m.tube((L - .02, 0, (top + bot) / 2), (L + .12, 0, (top + bot) / 2), w * 1.1, 'dark', 12)

    def fairing(self):
        if not self.s['fairing']:
            return
        x0, x1, w, zb, zt = self.s['fairing']
        xs = np.linspace(x0, x1, 17)
        t = np.linspace(0, math.pi, 21)
        P, U = [], []
        for x in xs:
            k = max(0, 1 - abs(2 * (x - x0) / (x1 - x0) - 1) ** 3.2) ** .6
            _, bot, _ = self.sect(x)
            b = bot + .06 + (zb - bot) * k
            ww = w * (.55 + .45 * k)
            z = zt - (zt - b) * np.sin(t) ** .8
            y = ww * np.cos(t)
            y = np.sign(y) * np.abs(y / ww) ** .7 * ww
            P.append(np.stack([np.full_like(z, x), y, z], -1))
            U.append(np.where((y > 0)[:, None], self.uv(np.full_like(z, x), np.maximum(z, self.z0 + .15), True), self.uv(np.full_like(z, x), np.maximum(z, self.z0 + .15), False)))
        self.m.grid(P, 'belly', U)

    # ---- a point at arc distance d from the middle of the nose, at height z ----
    def contour(self, d, z):
        x = np.linspace(0, 1, 6000) ** 2 * 10
        y = self.Y(x, np.full_like(x, z))
        i0 = int(np.argmax(y > 0))
        x, y = np.concatenate([[x[i0]], x[i0:]]), np.concatenate([[0], y[i0:]])
        s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])
        return np.interp(d, s, x), np.interp(d, s, y)

    def glass(self):
        for d0, d1, b0, t0, b1, t1 in self.s['glass']:
            for side in (1, -1):
                for mat, grow, out in (('frame', .055, .012), ('glass', 0, .024)):
                    P = []
                    for i in range(7):
                        a = i / 6
                        d = d0 - grow + (d1 - d0 + 2 * grow) * a
                        row = []
                        for j in range(6):
                            c = j / 5
                            z = (b0 + (b1 - b0) * a) * (1 - c) + (t0 + (t1 - t0) * a) * c + grow * (2 * c - 1)
                            x, y = self.contour(max(d, .01), z)
                            row.append((x - out * .8, (y + out * .7) * side, z + out * .5))
                        P.append(row)
                    self.m.grid(P, mat, flip=side < 0)

    # ---- wings ----
    def loft(self, secs, mat, side=1, cap=True, vertical=False, uv=None, n=9):
        ax, at = airfoil(n)
        P, U = [], []
        for s in secs:
            if vertical:
                z, le, te, th = s
                c = te - le
                p = np.stack([le + ax * c, at * th * c * side, np.full_like(ax, z)], -1)
            else:
                y, le, c, z, th = s
                p = np.stack([le + ax * c, np.full_like(ax, y * side), z + at * th * c], -1)
            P.append(p)
            if uv:
                U.append(uv(p))
        self.m.grid(P, mat, U or None, close=True, flip=(side > 0) != vertical)
        if cap:
            self.m.fan(P[-1], mat, flip=(side < 0) != vertical, uv=U[-1] if U else None)
        return P

    @staticmethod
    def dense(secs, step):
        out = [secs[0]]
        for a, b in zip(secs, secs[1:]):
            n = max(1, int(round(abs(b[0] - a[0]) / step)))
            for i in range(1, n + 1):
                out.append(tuple(p + (q - p) * i / n for p, q in zip(a, b)))
        return out

    def wing_at(self, y):
        w = self.s['wing']
        c = np.array(w, float)
        return [np.interp(y, c[:, 0], c[:, k]) for k in range(1, 5)]

    def wing_top(self, y, f):
        """Height of the wing's upper and lower skin at chord share f."""
        le, c, z, th = self.wing_at(y)
        t = 5 * (.2969 * math.sqrt(f) - .126 * f - .3516 * f**2 + .2843 * f**3 - .1036 * f**4) * th * c
        return le + f * c, z + t, z - t * .75

    def wings(self):
        s = self.s
        half = s['wing'][-1][0]
        wing = self.dense(s['wing'], half / 7)
        for side in (1, -1):
            self.loft(wing, 'wing', side, cap=False)
            if s['winglet']:
                # Upright winglets fly in the tail colour, plain tips stay wing grey.
                up = s['winglet'][-1][3] - s['wing'][-1][3] > .8
                self.loft([s['wing'][-1], *s['winglet']], 'winglet' if up else 'wing', side, uv=None)
            if s['stab']:
                self.loft(self.dense(s['stab'], half / 5), 'stab', side)
            if s.get('strut'):
                x, _, zl = self.wing_top(half * .48, .35)
                self.m.tube((x, s['W'] * .45 * side, -s['H'] * .42), (x, half * .48 * side, zl), .07, 'wing', 6)
            if s.get('delta'):
                continue
            # Panel lines on the skin: flaps, spoilers, ailerons and slats.
            y0, y1 = s['W'] / 2 * 1.08, half * .97
            k = max(s['wing'][1][0], half * .33)
            self.line([(y, .7 if y < k else .72) for y in np.linspace(y0, half * .76, 9)], side)
            self.line([(y, .56 if y < k else .58) for y in np.linspace(k * .75, half * .7, 7)], side, only_top=True)
            self.line([(y, .76) for y in np.linspace(half * .78, y1, 4)], side)
            self.line([(y, .12) for y in np.linspace(k, y1, 9)], side)
            for y in (k, half * .76, half * .78, y1):
                self.line([(y, f) for f in np.linspace(.72, .985, 4)], side)
            for y in np.linspace(k * .75, half * .7, 6):
                self.line([(y, f) for f in np.linspace(.57, .7, 3)], side, only_top=True)
            for y in np.linspace(k, y1, 5):
                self.line([(y, f) for f in np.linspace(.015, .12, 3)], side, only_top=True)
            # Flap track fairings.
            for y, ln in s['fairings']:
                x, _, zl = self.wing_top(y, .62)
                le, c, z, _ = self.wing_at(y)
                end = le + c + ln * .22
                q = np.linspace(0, 1, 9)
                P = []
                for a in q:
                    r = ln * .075 * math.sin(math.pi * min(1, a * .97 + .03)) ** .55
                    xx = end - ln + a * ln
                    cz = zl - ln * .04 + (z - zl) * .35 * a
                    P.append([(xx, y * side + r * .8 * math.cos(t), cz + r * 1.25 * math.sin(t)) for t in np.arange(8) * math.pi / 4])
                self.m.grid(P, 'wing', close=True)
            # Navigation light and static wicks.
            tip = s['wing'][-1]
            self.m.box((tip[1] + .12, tip[0] * side, tip[3] + .02), (.22, .3, .08), 'navRed' if side > 0 else 'navGreen')

    def line(self, pts, side, only_top=False, w=.035):
        w *= self.s['length'] / 45
        for up in ((1,) if only_top else (1, -1)):
            P = []
            for i, (y, f) in enumerate(pts):
                a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
                along = abs(b[0] - a[0]) > 1e-6
                row = []
                for o in (-w, w):
                    yy = y if along else y + o
                    x, zt, zl = self.wing_top(yy, f)
                    row.append((x + (o if along else 0), yy * side, (zt + .012) if up > 0 else (zl - .012)))
                P.append(row)
            self.m.grid(P, 'line')

    def fin(self):
        s = self.s
        base = self.m
        spots = s.get('fins')
        if spots:
            # Double or triple tail: the same fin on the ends (1) and in the middle (0) of the tailplane.
            bs = s['stab'][-1][0]
            self.m = Mesh()
            self.one_fin()
            for q in spots:
                for y in ((bs * .97, -bs * .97) if q else (0,)):
                    o = len(base.v)
                    base.v += [(a, b + y, c) for a, b, c in self.m.v]
                    base.f += [[i + o for i in f] for f in self.m.f]
                    base.m += self.m.m
                    base.uv += self.m.uv
                    base.flat += self.m.flat
            self.m = base
        else:
            self.one_fin()
        if s.get('centre') == 'duct':
            self.duct()
        elif s.get('centre') == 'fin':
            e = s['engines'][0]
            z, le, te, _ = s['fin'][-1]
            zc = s['H'] / 2 + e['r'] * 1.25
            x = s['fin'][0][2] - e['ln'] * 1.02
            self.engine(dict(kind='fan', y=0, x=x, z=zc, r=e['r'] * .95, ln=e['ln'] * 1.12, pylon=False), 1)

    def duct(self):
        """Air intake in front of the fin (727, TriStar, Tu-154 ...) and the exhaust in the tail cone."""
        s = self.s
        r = s['W'] * (.17 if s['W'] < 5 else .22)
        x = s['fin'][0][1] + (0 if s['W'] > 5 else -.2 * s['W'])
        top = s['H'] / 2
        n = 20
        t = np.arange(n) * 2 * math.pi / n
        ring = lambda xx, rr, z: [(xx, rr * math.cos(a), z + rr * math.sin(a)) for a in t]
        z = top + r * .72
        self.m.grid([ring(x + .1 * r, .84 * r, z), ring(x, .92 * r, z), ring(x + .15 * r, r, z)], 'metal', close=True)
        self.m.grid([ring(x + .15 * r, r, z), ring(x + 1.4 * r, 1.02 * r, z), ring(x + 4 * r, .85 * r, z - r * .25), ring(x + 7 * r, .4 * r, z - r * .6)], 'white', close=True)
        self.m.grid([ring(x + 1.3 * r, .72 * r, z), ring(x + .1 * r, .84 * r, z)], 'intake', close=True)
        self.m.fan(ring(x + 1.2 * r, .74 * r, z), 'dark')
        t2, b2, w2 = self.sect(self.L * .985)
        zc = (t2 + b2) / 2
        self.m.grid([ring(self.L * .955, r * .82, zc), ring(self.L + .15, r * .72, zc)], 'exhaust', close=True)
        self.m.fan(ring(self.L + .02, r * .7, zc), 'dark')

    def one_fin(self):
        s = self.s
        z0, z1 = s['fin'][0][0], s['fin'][-1][0]
        x0, x1 = s['fin'][0][1], max(f[2] for f in s['fin'])
        self.finbox = (x0, x1, z0, z1)

        def uv(p):
            u = (p[:, 0] - x0) / (x1 - x0)
            v = (p[:, 2] - z0) / (z1 - z0) * .49 + .005
            return [(a, b + (.5 if y >= 0 else 0)) for a, b, y in zip(u, v, p[:, 1])]

        secs = self.dense(s['fin'], (z1 - z0) / 6)
        # Two half skins, so the left and the right side each get their own part of the picture.
        ax, at = airfoil(11)
        k = len(ax) // 2 + 1
        for side in (1, -1):
            P, U = [], []
            for z, le, te, th in secs:
                c = te - le
                p = np.stack([le + ax[:k] * c, np.abs(at[:k]) * th * c * side, np.full(k, z)], -1)
                P.append(p)
                q = p.copy()
                q[:, 1] = side
                U.append(uv(np.where(True, q, q)) if side > 0 else [(a, b - .5 if b >= .5 else b) for a, b in uv(q)])
            self.m.grid(P, 'tail', U, flip=side < 0)
        z, le, te, th = secs[-1]
        c = te - le
        self.m.fan(np.stack([le + ax * c, at * th * c / np.where(at < 0, .75, 1), np.full_like(ax, z)], -1), 'tail', uv=[(.8, .97)] * len(ax))
        # Rudder hinge line.
        for side in (1, -1):
            P = []
            for z, le, te, th in secs[min(3, len(secs) - 3):]:
                c = te - le
                f = .7
                t = 5 * (.2969 * math.sqrt(f) - .126 * f - .3516 * f**2 + .2843 * f**3 - .1036 * f**4) * th * c
                P.append([(le + f * c - .03, side * (t + .012), z), (le + f * c + .03, side * (t + .012), z)])
            self.m.grid(P, 'line')

    # ---- engines ----
    def engine(self, e, side):
        kind = e['kind']
        if kind in ('prop', 'radial'):
            return self.propeller(e, side)
        if kind == 'buried':
            return self.buried(e, side)
        if kind == 'box':
            return self.boxes(e, side)
        if kind == 'twinrear':
            self.engine(dict(e, kind='slimrear'), side)
            self.engine(dict(e, kind='slimrear', y=e['y'] + 2.16 * e['r'], pylon=False), side)
            return
        y, x0, zc, r, ln = e['y'], e['x'], e['z'], e['r'], e['ln']
        pylon = e.get('pylon', True)
        slim = kind.startswith('slim')
        flat = self.s.get('flat', 1) if kind == 'fan' else 1
        n = 28
        t = np.arange(n) * 2 * math.pi / n
        half = ln * (.86 if slim else .72)

        def ring(x, rr, f=1.0):
            zz = np.sin(t)
            zz = np.where(zz < 0, zz * (1 - (1 - flat) * f), zz)
            return np.stack([np.full(n, x0 + x), y * side + rr * np.cos(t), zc + rr * zz], -1)

        def uv(P):
            P = np.asarray(P)
            out = []
            for R in P:
                u = (R[:, 0] - x0) / half
                v = np.clip((R[:, 2] - (zc - r)) / (2 * r), 0, 1) * .49 + .005
                out.append([(a, b + (.5 if q >= y * side else 0)) for a, b, q in zip(u, v, R[:, 1])])
            return out

        lip = [ring(.16 * r, .8 * r), ring(.04 * r, .83 * r), ring(0, .875 * r), ring(.05 * r, .92 * r), ring(.2 * r, .955 * r)]
        self.m.grid(lip, 'metal', close=True)
        cowl = [ring(x * half, k * r, 1 if x < .75 else .4) for x, k in ((.2 * r / half, .955), (.22, .985), (.38, 1), (.6, .985), (.8, .92), (1, .81))]
        self.m.grid(cowl, 'engine', uv(cowl), close=True)
        inner = [ring(.75 * r, .77 * r), ring(.16 * r, .8 * r)]
        self.m.grid(inner, 'intake', close=True)
        # Fan: disc, twisted blades and the spinner with its white swirl.
        fx = .75 * r
        self.m.fan(ring(fx + .12 * r, .78 * r, .8), 'dark')
        blades = 22 if not slim else 16
        for i in range(blades):
            a = i * 2 * math.pi / blades
            P = []
            for q in np.linspace(.24, .755, 4):
                tw = .12 + .3 * q
                row = []
                for e in (-1, 1):
                    b = a + e * .115 / (q + .35) * .8
                    row.append((x0 + fx + e * tw * .11 * r, y * side + q * r * math.cos(b), zc + q * r * math.sin(b) * (flat if math.sin(b) < 0 else 1)))
                P.append(row)
            self.m.grid(P, 'fan')
        sp = [ring(fx - .42 * r * math.cos(k), .25 * r * math.sin(k), 0) for k in np.linspace(.01, math.pi / 2, 5)]
        self.m.grid(sp, 'spinner', close=True)
        # Back: bypass opening, core cowl, nozzle and plug.
        self.m.grid([ring(half, .81 * r, .4), ring(half * .93, .76 * r, 0), ring(half * .9, .52 * r, 0)], 'dark', close=True)
        core = [ring(half * .88, .56 * r, 0), ring(half * 1.08, .52 * r, 0), ring(ln * .93, .37 * r, 0)]
        self.m.grid(core, 'exhaust', close=True)
        self.m.grid([ring(ln * .93, .37 * r, 0), ring(ln * .9, .24 * r, 0)], 'dark', close=True)
        self.m.grid([ring(ln * .88, .25 * r, 0), ring(ln * .97, .2 * r, 0), ring(ln * 1.07, .02, 0)], 'exhaust', close=True)
        if not pylon:
            return
        if 'rear' in kind:
            # A short stub to the side of the fuselage.
            hw = self.s['W'] / 2
            P = [[(x0 + a * ln, yy * side, zc + dz) for a, dz in ((.18, 0), (.35, .13 * r), (.7, .13 * r), (.88, 0), (.7, -.13 * r), (.35, -.13 * r))] for yy in (hw * .6, y - r * .8)]
            self.m.grid(P, 'white', close=True)
            return
        # Pylon: from the top of the nacelle back to under the wing.
        le, c, z, th = self.wing_at(y)
        _, _, zl = self.wing_top(y, .3)
        w = r * .17
        stations = [(x0 + half * .3, zc + r * .93, zc + r * .985), (x0 + half * .65, zc + r * .8, max(zc + r * 1.18, z - .1)), (le + c * .05, zc + r * .72, z + .02), (le + c * .3, min(zl - r * .3, zl - .1), zl + .1), (le + c * .52, zl - r * .04, zl + .06)]
        P = []
        for i, (x, b, tt) in enumerate(stations):
            ww = w * (.35, 1, 1, .8, .1)[i]
            tt = max(tt, b + .02)
            P.append([(x, y * side + ww * .2, tt), (x, y * side + ww, tt - (tt - b) * .2), (x, y * side + ww, b), (x, y * side - ww, b), (x, y * side - ww, tt - (tt - b) * .2), (x, y * side - ww * .2, tt)])
        self.m.grid(P, 'pylon', close=True, flat=False)

    def blades(self, x, y, z, R, n, wide):
        """A propeller standing still ('prop') and the blur of a turning one ('disc'); the game shows one of the two."""
        for i in range(n):
            a = i * 2 * math.pi / n + .4
            P = []
            for q in np.linspace(.12, 1, 6):
                w = wide * R * (.6 + 1.5 * q - 1.55 * q * q * (1 if q < .99 else 1.05))
                tw = 1.05 - .75 * q
                row = []
                for e in (-1, 1):
                    side, fwd = e * w * math.cos(tw), e * w * math.sin(tw)
                    row.append((x + fwd, y + q * R * math.cos(a) - side * math.sin(a), z + q * R * math.sin(a) + side * math.cos(a)))
                P.append(row)
            self.m.grid(P, 'prop')
        t = np.arange(24) * 2 * math.pi / 24
        self.m.fan([(x, y + R * math.cos(k), z + R * math.sin(k)) for k in t], 'disc')

    def propeller(self, e, side):
        x0, y, zc, r, end = e['x'], e['y'] * side, e['z'], e['r'], e['end']
        radial = e['kind'] == 'radial'
        n = 20
        t = np.arange(n) * 2 * math.pi / n
        ln = end - x0
        # Shares of the nacelle's length, width, height and drop of the middle.
        prof = ([(0, .82, .82, 0), (.02, .95, .95, 0), (.09, 1, 1, 0), (.26, .98, .98, 0), (.3, .86, .9, 0), (.6, .72, .8, 0), (.85, .42, .5, .05), (1, .06, .1, .1)] if radial
                else [(0, .42, .5, 0), (.03, .6, .7, -.03), (.12, .78, .95, -.08), (.35, .92, 1.12, -.12), (.6, .86, 1.05, -.08), (.85, .5, .62, .06), (1, .08, .12, .16)])
        P, U = [], []
        for a, w, h, d in prof:
            x = x0 + a * ln
            P.append([(x, y + r * w * math.cos(k), zc + r * d + r * h * math.sin(k)) for k in t])
            U.append([(a, (math.sin(k) + 1) / 2 * .49 + .005 + (.5 if math.cos(k) * side * side >= 0 else 0)) for k in t])
        self.m.grid(P, 'engine', U, close=True)
        if radial:
            # Open cowling with the cylinders inside.
            self.m.grid([[(x0 + .3 * r, y + .8 * r * math.cos(k), zc + .8 * r * math.sin(k)) for k in t], P[0]], 'intake', close=True)
            self.m.fan([(x0 + .28 * r, y + .8 * r * math.cos(k), zc + .8 * r * math.sin(k)) for k in t], 'dark')
            for i in range(9):
                k = i * 2 * math.pi / 9
                self.m.tube((x0 + .2 * r, y + .3 * r * math.cos(k), zc + .3 * r * math.sin(k)), (x0 + .2 * r, y + .74 * r * math.cos(k), zc + .74 * r * math.sin(k)), .11 * r, 'gear', 6)
            self.m.tube((x0 + .35 * r, y, zc), (x0 - .15 * r, y, zc), .28 * r, 'gear', 10)
        else:
            # Chin intake and the exhaust on the side.
            self.m.box((x0 + .05 * ln, y, zc - .62 * r), (.03 * ln, .62 * r, .24 * r), 'dark')
            self.m.tube((x0 + .4 * ln, y + .8 * r * side, zc + .15 * r), (x0 + .52 * ln, y + 1.12 * r * side, zc + .2 * r), .17 * r, 'exhaust', 8)
        sr = r * (.2 if radial else .42)
        xs = x0 - (.35 * r if radial else .02)
        self.m.grid([[(xs - 1.9 * sr * math.cos(q), y + sr * math.sin(q) * math.cos(k), zc + sr * math.sin(q) * math.sin(k)) for k in t] for q in np.linspace(.01, math.pi / 2, 5)], 'spinner', close=True)
        self.blades(xs - .7 * sr, y, zc, e['prop'], 3 if radial else 4 if self.s['length'] > 24 and len(self.s['engines']) > 1 else 6 if self.s.get('sponson') else 4, .055 if radial else .07)

    def buried(self, e, side):
        """Engines in the wing root (Comet, Tu-104): intakes in the leading edge, pipes behind."""
        two = 1 if self.s['H'] > 3.4 else 2
        for i in range(two):
            r = e['r'] / 2
            y = (self.s['W'] / 2 + r * 1.15 + i * 2.15 * r)
            le, c, z, _ = self.wing_at(y)
            z += .1 * r
            n = 16
            t = np.arange(n) * 2 * math.pi / n
            ring = lambda x, k: [(x, y * side + r * k * math.cos(a), z + r * k * math.sin(a)) for a in t]
            self.m.grid([ring(le - .3, .84), ring(le - .38, .92), ring(le - .2, 1)], 'metal', close=True)
            self.m.grid([ring(le - .2, 1), ring(le + c * .3, 1.08), ring(le + c * .8, .95), ring(le + c * 1.06, .78)], 'wing', close=True)
            self.m.fan(ring(le + .3, .86), 'dark')
            self.m.grid([ring(le + .32, .84), ring(le - .3, .84)], 'intake', close=True)
            self.m.fan(ring(le + c * 1.05, .74), 'dark', flip=True)
            self.m.grid([ring(le + c * 1.0, .8), ring(le + c * 1.09, .72)], 'exhaust', close=True)

    def boxes(self, e, side):
        """Concorde: two engines side by side in a long box under the wing."""
        L = self.s['length']
        y, w, h = e['y'] * side, e['r'] * 1.75, e['r'] * 1.7
        z = e['z'] - .1
        x0, x1 = L * .845 - e['ln'], L * .85
        sec = lambda x, a, b, o=0: [(x, y - w * a, z - o), (x, y + w * a, z - o), (x, y + w * a, z - h * b), (x, y - w * a, z - h * b)]
        self.m.grid([sec(x0, .96, .95, .12), sec(x0 + 1.5, 1, 1.05), sec(x0 + e['ln'] * .8, 1, 1.05), sec(x1, .9, .92)], 'engine', [[(q, .3)] * 4 for q in (0, .2, .7, 1)], close=True, flat=True)
        for o in (-.48, .48):
            self.m.box((x0 + .02, y + o * w, z - h * .55), (.1, w * .84, h * .72), 'dark')
            self.m.tube((x1 - .2, y + o * w, z - h * .45), (x1 + .9, y + o * w, z - h * .45), h * .42, 'exhaust', 14)
            self.m.tube((x1 + .7, y + o * w, z - h * .45), (x1 + .93, y + o * w, z - h * .45), h * .36, 'dark', 14)

    # ---- landing gear ----
    def wheel(self, x, y, r, w):
        g = self.s['ground']
        n = 18
        t = np.arange(n) * 2 * math.pi / n
        prof = [(-.5, .55), (-.5, .86), (-.32, 1), (.32, 1), (.5, .86), (.5, .55)]
        P = [[(x + r * k * math.cos(a), y + o * w, g + r + r * k * math.sin(a)) for a in t] for o, k in prof]
        self.m.grid(P, 'tyre', close=True, flip=True)
        for e in (-1, 1):
            self.m.fan([(x + r * .56 * math.cos(a), y + e * w * .42, g + r + r * .56 * math.sin(a)) for a in t], 'hub', flip=e > 0)

    def gear(self):
        s, g = self.s, self.s['ground']
        if s.get('drag'):
            # Tail wheel under the rear fuselage (the plane is tipped back onto it at the end of build).
            _, b, _ = self.sect(self.L * .9)
            x = self.L * .9
            self.m.tube((x, 0, b + .2), (x + .15, 0, b - .35), .06, 'gear', 6)
            self.m.tube((x + .15, -.09, b - .38), (x + .15, .09, b - .38), .2, 'tyre', 14)
            self.main()
            return
        x, r, sp = s['nose_gear']
        _, b, _ = self.sect(x)
        self.m.tube((x, 0, g + r), (x - .15, 0, b + .3), r * .24, 'gear', 10)
        self.m.tube((x, 0, g + r * 2), (x + r * 2.6, 0, b + .15), r * .13, 'gear', 6)
        self.m.tube((x, -sp * .6, g + r), (x, sp * .6, g + r), r * .16, 'gear', 8)
        for e in (-1, 1):
            self.wheel(x, e * sp * .62, r, r * .62)
            self.m.box((x + r * 1.2, e * r * 1.25, b - r * .55), (r * 4.4, .04, r * 1.5), 'white')
        self.m.box((x - r * .35, 0, g + r * 3.4), (.12, r * 1.1, r * .5), 'lamp')
        self.main()

    def main(self):
        s, g = self.s, self.s['ground']
        for x, y, axles, r in s['main_gear']:
            top = self.wing_at(y)[2] if y > s['W'] / 2 * 1.05 and not s.get('sponson') else self.sect(x)[1] + s['H'] * .18
            for e in (-1, 1):
                self.m.tube((x, e * y, g + r), (x - .1, e * y, top), r * .22, 'gear', 10)
                self.m.tube((x, e * y, g + r * 1.8), (x - .1, e * y * .45, max(top, g + r * 3)), r * .12, 'gear', 6)
                xs = [x + r * 2.4 * (i - (axles - 1) / 2) for i in range(axles)]
                if axles > 1:
                    self.m.tube((xs[0], e * y, g + r), (xs[-1], e * y, g + r), r * .2, 'gear', 8)
                for xx in xs:
                    self.m.tube((xx, e * y - r * .95, g + r), (xx, e * y + r * .95, g + r), r * .15, 'gear', 8)
                    for o in (-1, 1):
                        self.wheel(xx, e * y + o * r * .82, r, r * .72)
                if s.get('sponson'):
                    # The wheels fold into a bulge on the side of the fuselage.
                    hw, hh = s['W'] / 2, s['H'] / 2
                    ll = max(r * (4 + 3 * axles), s['W'] * 1.7)
                    P = []
                    for a in np.linspace(0, 1, 11):
                        k = math.sin(math.pi * a) ** .5
                        P.append([(x + (a - .5) * ll, e * (hw * .72 + hw * .42 * k * math.cos(q)), -hh * .8 + hh * .36 * k * math.sin(q)) for q in np.arange(10) * math.pi / 5])
                    self.m.grid(P, 'white', close=True)
                    continue
                self.m.box((x, e * (y + r * 1.45), (g + r * 1.9 + top) / 2 + .1), (r * 2.6, .05, max(.3, (top - g - r * 1.9) * .75)), 'white')

    def details(self):
        s = self.s
        c = s['crown']
        for x, sgn in ((c, 1), (c * 1.9, 1), (c * 1.15, -1), (c * 2.2, -1)):
            top, bot, _ = self.sect(x)
            z = top if sgn > 0 else bot
            h = .42 * sgn
            self.m.add([(x, -.03, z - .05 * sgn), (x + .5, -.03, z - .05 * sgn), (x + .62, 0, z + h), (x + .36, 0, z + h), (x, .03, z - .05 * sgn), (x + .5, .03, z - .05 * sgn)],
                       [(0, 1, 2, 3), (4, 3, 2, 5), (0, 3, 4), (1, 5, 2)], 'white', flat=True)
        for x in (c * 1.35, s['wing'][0][1] + s['wing'][0][2] * .7):
            top, bot, _ = self.sect(x)
            self.m.box((x, 0, top + .04), (.22, .16, .14), 'beacon')
        if not s.get('dome'):
            return
        # Satellite dome on the crown.
        x = c * 2.55
        top, _, _ = self.sect(x)
        t = np.arange(14) * 2 * math.pi / 14
        P = [[(x + 1.5 * k * math.cos(a), .55 * k * math.sin(a), top - .06 + .34 * h) for a in t] for k, h in ((1, 0), (.9, .55), (.6, .88), (.02, 1))]
        self.m.grid(P, 'white', close=True)

    def build(self):
        self.fuselage()
        self.fairing()
        self.glass()
        self.wings()
        self.fin()
        for e in self.s['engines']:
            for side in (1, -1):
                self.engine(e, side)
        if self.s.get('noseprop'):
            R = self.s['noseprop']
            t = np.arange(16) * 2 * math.pi / 16
            z = -.22 * self.s['H'] / 2
            self.m.grid([[(-.45 * math.cos(q) + .1, .2 * math.sin(q) * math.cos(k), z + .2 * math.sin(q) * math.sin(k)) for k in t] for q in np.linspace(.01, math.pi / 2, 5)], 'spinner', close=True)
            self.blades(-.05, 0, z, R, 3, .07)
        self.gear()
        self.details()
        if self.s.get('drag'):
            a = math.radians(self.s['drag'])
            gx, gz = self.s['main_gear'][0][0], self.s['ground'] + self.s['main_gear'][0][3]
            self.m.v = [(gx + (x - gx) * math.cos(a) + (z - gz) * math.sin(a), y, gz - (x - gx) * math.sin(a) + (z - gz) * math.cos(a)) for x, y, z in self.m.v]
        # Nose towards +x, middle of the plane at the origin, wheels on the ground; 1 unit = 1 metre.
        L, g = self.s['length'], self.s['ground']
        self.m.v = [(L / 2 - x, y, z - g) for x, y, z in self.m.v]
        # Turning x round is a mirror: +y becomes the left side, and every face has to be turned over.
        self.m.f = [f[::-1] for f in self.m.f]
        self.m.uv = [u[::-1] for u in self.m.uv]
        return self.m.build('plane')


def materials():
    material('body', '#ffffff', .28)
    material('belly', '#ffffff', .35)
    material('tail', '#1c7ed6', .28)
    material('engine', '#d0d5da', .3)
    material('winglet', '#f1f3f5', .3)
    material('stab', '#c9ced4', .38)
    material('wing', '#b4bac1', .36, .25)
    material('pylon', '#c3c8cd', .4)
    material('line', '#6f777f', .7)
    material('metal', '#e8ebee', .16, 1)
    material('exhaust', '#8b8279', .34, .9)
    material('intake', '#9aa1a8', .5, .3)
    material('fan', '#5a6168', .3, .8)
    material('spinner', '#2b3035', .35)
    material('dark', '#15181b', .8)
    material('glass', '#0d141b', .06, .2)
    material('frame', '#3a4148', .5)
    material('gear', '#ced4da', .35, .5)
    material('hub', '#dfe3e7', .4, .4)
    material('tyre', '#1f2225', .9)
    material('white', '#eef1f4', .4)
    material('prop', '#2f3439', .5)
    material('disc', '#6b737b', .8)
    material('beacon', '#e03131', .3)
    material('navRed', '#ff2b2b', .3)
    material('navGreen', '#1fd655', .3)
    material('lamp', '#fff7dd', .2)


def skin(p):
    """What the livery painter needs to know about a shape (metres; see Skin in src/ui/planePaint.tsx)."""
    s, r = p.s, lambda v: round(float(v), 3)
    x0, x1, z0, z1 = p.finbox
    top = s['fin'][-1]
    low = next((f for f in s['fin'] if f[3] >= .08), s['fin'][0])
    zc = low[0] + (top[0] - low[0]) * .45
    le, te = (np.interp(zc, [f[0] for f in s['fin']], [f[k] for f in s['fin']]) for k in (1, 2))
    e = s['engines'][0] if s['engines'] else None
    d = s['doors'][0]
    return dict(
        length=r(s['length']), z0=r(p.z0), z1=r(p.z1), crown=r(s['lobe'][0] if s['lobe'] else s['H'] / 2 if not s.get('hh') else s['hh']),
        windows=[{k: r(v) for k, v in w.items()} for w in s['rows'] if w['w'] > 0], doors=[{k: v if k == 'side' else r(v) for k, v in q.items()} for q in s['doors']],
        fin=[r(x0), r(x1), r(z0), r(z1)], finLogo=dict(x=r((le + te) / 2), z=r(zc), height=r(min(top[0] - low[0], (te - le) * 1.7))),
        engine=dict(len=r(e['ln'] * .72), dia=r(e['r'] * 2)) if e else dict(len=3, dia=1.5),
        door=dict(x=r(d['x'] + d['w'] / 2), sill=r(d['z0'] - s['ground']), half=r(s['W'] / 2 * .96)), **({'props': True} if s.get('prop') or s.get('noseprop') else {}))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    data = os.path.join(OUT, '../../../src/data')
    fleet = json.load(open(os.path.join(data, 'aircraft.json')))
    types = {t['id']: next((m for text, m in MATCH if text in t['name']), None) for t in fleet}
    if None in types.values() or set(types.values()) - set(SPECS):
        sys.exit(f"No shape for {[k for k, v in types.items() if v not in SPECS]}")
    for name in sys.argv[1:] or [n for n in SPECS if n in types.values()]:
        reset()
        materials()
        p = Plane(name)
        ob = p.build()
        json.dump(skin(p), open(os.path.join(OUT, f'plane-{name}.json'), 'w'))
        if os.environ.get('ONLY_SKINS'):
            continue
        bake_ao([ob], samples=32, distance=5.0, floor=.35)
        export(os.path.join(OUT, f'plane-{name}.glb'))
    # Every run gathers all shapes made so far, so the work can be spread over a few runs at the same time.
    skins = {f[6:-5]: json.load(open(os.path.join(OUT, f))) for f in sorted(os.listdir(OUT)) if f.endswith('.json')}
    json.dump(skins, open(os.path.join(data, 'planeSkins.json'), 'w'), separators=(',', ':'))
    json.dump({k: [v, skins[v]['length']] for k, v in types.items() if v in skins}, open(os.path.join(data, 'planeShapes.json'), 'w'), separators=(',', ':'))
