"""Aircraft models for the 3D airport view, made from real dimensions.

    pip install bpy numpy && python scripts/blender/build_planes.py [737 747]

One recipe (SPECS) per aircraft: fuselage outline, wing and tail plan, engines and landing gear, all in metres with
the nose at x = 0 and the plane pointing to +x in the file. Everything here is our own work: no downloaded models.

UVs: `body` is a side projection (u along the length from the nose, v up), with the left (port) side in the top half
of the picture and the right side in the bottom half, so the game can paint a livery on it. `tail` and `engine` work
the same way over the fin and over one nacelle.
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Mesh, bake_ao, export, material, reset  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/models')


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
    '737': dict(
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
        engines=[(4.83, 11.75, -1.86, 1.03, 4.6)], flat=.86,
        nose_gear=(4.1, .34, .34), main_gear=[(20.0, 2.86, 1, .56)],
        # arc distance from the middle of the nose: d0, d1, and the heights (bottom, top) at both ends
        glass=[(.06, .9, .8, 1.3, .77, 1.34), (.99, 1.55, .76, 1.34, .68, 1.34), (1.64, 2.05, .67, 1.33, .84, 1.28)],
    ),
    '747': dict(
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
        engines=[(11.7, 22.4, -3.15, 1.38, 6.6), (20.8, 30.4, -2.05, 1.38, 6.6)], flat=1,
        nose_gear=(8.0, .62, .55), main_gear=[(32.2, 5.5, 2, .62), (35.4, 1.9, 2, .62)],
        glass=[(.05, 1.0, 3.12, 3.62, 3.08, 3.66), (1.08, 1.75, 3.07, 3.66, 3.02, 3.68), (1.83, 2.45, 3.02, 3.68, 3.08, 3.62)],
    ),
}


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
        y = w * np.sqrt(np.clip(1 - q * q, 0, 1))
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
            self.loft([s['wing'][-1], *s['winglet']], 'winglet', side, uv=None)
            self.loft(self.dense(s['stab'], half / 5), 'stab', side)
            # Panel lines on the skin: flaps, spoilers, ailerons and slats.
            y0, y1 = s['wing'][1][0] * 1.08, half * .97
            k = s['wing'][2][0]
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
            for z, le, te, th in secs[3:]:
                c = te - le
                f = .7
                t = 5 * (.2969 * math.sqrt(f) - .126 * f - .3516 * f**2 + .2843 * f**3 - .1036 * f**4) * th * c
                P.append([(le + f * c - .03, side * (t + .012), z), (le + f * c + .03, side * (t + .012), z)])
            self.m.grid(P, 'line')

    # ---- engines ----
    def engine(self, y, x0, zc, r, ln, side):
        flat = self.s['flat']
        n = 28
        t = np.arange(n) * 2 * math.pi / n
        half = ln * .72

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
        blades = 22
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
        # Pylon: from the top of the nacelle back to under the wing.
        le, c, z, th = self.wing_at(y)
        _, _, zl = self.wing_top(y, .3)
        w = r * .17
        stations = [(x0 + half * .3, zc + r * .93, zc + r * .985), (x0 + half * .65, zc + r * .8, max(zc + r * 1.18, z - .1)), (le + c * .06, zc + r * .55, z + .02), (le + c * .45, zc + r * .5, zl + .1), (le + c * .72, zl - r * .12, zl + .06)]
        P = []
        for i, (x, b, tt) in enumerate(stations):
            ww = w * (.35, 1, 1, .8, .1)[i]
            tt = max(tt, b + .02)
            P.append([(x, y * side + ww * .2, tt), (x, y * side + ww, tt - (tt - b) * .2), (x, y * side + ww, b), (x, y * side - ww, b), (x, y * side - ww, tt - (tt - b) * .2), (x, y * side - ww * .2, tt)])
        self.m.grid(P, 'pylon', close=True, flat=False)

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
        x, r, sp = s['nose_gear']
        _, b, _ = self.sect(x)
        self.m.tube((x, 0, g + r), (x - .15, 0, b + .3), r * .24, 'gear', 10)
        self.m.tube((x, 0, g + r * 2), (x + r * 2.6, 0, b + .15), r * .13, 'gear', 6)
        self.m.tube((x, -sp * .6, g + r), (x, sp * .6, g + r), r * .16, 'gear', 8)
        for e in (-1, 1):
            self.wheel(x, e * sp * .62, r, r * .62)
            self.m.box((x + r * 1.2, e * r * 1.25, b - r * .55), (r * 4.4, .04, r * 1.5), 'white')
        self.m.box((x - r * .35, 0, g + r * 3.4), (.12, r * 1.1, r * .5), 'lamp')
        for x, y, axles, r in s['main_gear']:
            top = self.wing_at(y)[2] if y > 2.2 else self.sect(x)[1] + .4
            for e in (-1, 1):
                self.m.tube((x, e * y, g + r), (x - .1, e * y, top), r * .22, 'gear', 10)
                self.m.tube((x, e * y, g + r * 1.8), (x - .1, e * y * .45, max(top, g + r * 3)), r * .12, 'gear', 6)
                xs = [x] if axles == 1 else [x - r * 1.2, x + r * 1.2]
                if axles > 1:
                    self.m.tube((xs[0], e * y, g + r), (xs[-1], e * y, g + r), r * .2, 'gear', 8)
                for xx in xs:
                    self.m.tube((xx, e * y - r * .95, g + r), (xx, e * y + r * .95, g + r), r * .15, 'gear', 8)
                    for o in (-1, 1):
                        self.wheel(xx, e * y + o * r * .82, r, r * .72)
                self.m.box((x, e * (y + r * 1.45), (g + r * 1.9 + top) / 2 + .1), (r * 2.6, .05, max(.3, (top - g - r * 1.9) * .75)), 'white')

    def details(self):
        s = self.s
        c = s['crown']
        _, _, _ = self.sect(c)
        for x, sgn in ((c, 1), (c * 1.9, 1), (c * 1.15, -1), (c * 2.2, -1)):
            top, bot, _ = self.sect(x)
            z = top if sgn > 0 else bot
            h = .42 * sgn
            self.m.add([(x, -.03, z - .05 * sgn), (x + .5, -.03, z - .05 * sgn), (x + .62, 0, z + h), (x + .36, 0, z + h), (x, .03, z - .05 * sgn), (x + .5, .03, z - .05 * sgn)],
                       [(0, 1, 2, 3), (4, 3, 2, 5), (0, 3, 4), (1, 5, 2)], 'white', flat=True)
        for x in (c * 1.35, s['fairing'][0] + 6):
            top, bot, _ = self.sect(x)
            self.m.box((x, 0, top + .04), (.22, .16, .14), 'beacon')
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
                self.engine(*e, side)
        self.gear()
        self.details()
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
    material('beacon', '#e03131', .3)
    material('navRed', '#ff2b2b', .3)
    material('navGreen', '#1fd655', .3)
    material('lamp', '#fff7dd', .2)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or SPECS:
        reset()
        materials()
        p = Plane(name)
        ob = p.build()
        bake_ao([ob], distance=5.0, floor=.35)
        export(os.path.join(OUT, f'plane-{name}.glb'))
        print('PAINT', name, dict(z0=round(p.z0, 3), z1=round(p.z1, 3), fin=[round(q, 2) for q in p.finbox], fusL=p.L))
