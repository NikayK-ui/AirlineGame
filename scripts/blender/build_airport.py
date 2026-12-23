"""Building kit for the 3D airport view: facade pieces, passenger bridge and ground equipment.

    pip install bpy numpy && python scripts/blender/build_airport.py

The game (src/ui/airportModels.ts) repeats the facade pieces along every wall, so one small file fits every airport.
Pieces are in metres with the outside of a wall towards -y (towards +z in the game) and the ground at z = 0.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Mesh, bake_ao, export, material, reset  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'raw')  # pack.mjs turns these into public/models
BAY = 6.0
pieces = []


def piece(name, m):
    pieces.append(m.build(name, 30))


def glass_wall(m, z0, z1, floors):
    """Curtain wall between two heights: glass, thin posts and rails, dark floor edges behind the glass."""
    y = -.05
    m.add([(0, y, z0), (BAY, y, z0), (BAY, y, z1), (0, y, z1)], [(0, 1, 2, 3)], 'facade', [(0, 0), (1, 0), (1, 1), (0, 1)], flat=True)
    for k in range(1, 4):
        m.box((k * BAY / 4, -.12, (z0 + z1) / 2), (.07, .16, z1 - z0), 'mullion')
    rows = max(2, round((z1 - z0) / 2.3))
    for k in range(rows + 1):
        m.box((BAY / 2, -.1, z0 + (z1 - z0) * k / rows), (BAY, .12, .07), 'mullion')
    for z in floors:
        m.box((BAY / 2, -.1, z), (BAY, .14, .62), 'spandrel')


def fin(m, z0, z1):
    m.box((0, -.42, (z0 + z1) / 2), (.26, .84, z1 - z0), 'cladding')


def bay(kind):
    m = Mesh()
    # Ground floor (baggage halls and offices), then two floors of glass and a white band under the roof.
    m.box((BAY / 2, .1, 2.2), (BAY, .3, 4.4), 'plinth')
    if kind == 'door':
        m.box((BAY / 2, -.08, 1.9), (4.3, .12, 3.8), 'mullion')
        for k in range(9):
            m.box((BAY / 2, -.17, .25 + k * .41), (4.0, .07, .34), 'shutter')
        m.box((BAY / 2, -.5, 4.02), (4.6, .9, .12), 'mullion')
        for x in (.62, BAY - .62):
            m.tube((x, -.45, 0), (x, -.45, 1.1), .09, 'yellow', 8)
    else:
        m.add([(.6, -.07, .9), (BAY - .6, -.07, .9), (BAY - .6, -.07, 3.5), (.6, -.07, 3.5)], [(0, 1, 2, 3)], 'facade', [(0, 0), (1, 0), (1, .3), (0, .3)], flat=True)
        for x in (.6, 2.2, 3.8, BAY - .6):
            m.box((x, -.1, 2.2), (.09, .14, 2.6), 'mullion')
        for z in (.9, 3.5):
            m.box((BAY / 2, -.1, z), (BAY - 1.2, .14, .09), 'mullion')
    m.box((BAY / 2, -.3, 4.7), (BAY, .9, .6), 'cladding')
    glass_wall(m, 5.0, 14.4, (9.7,))
    fin(m, 5.0, 14.4)
    m.box((BAY / 2, -.2, 15.2), (BAY, .7, 1.6), 'cladding')
    m.box((BAY / 2, -.56, 14.55), (BAY, .06, .12), 'led')
    return m


def bay_top():
    m = Mesh()
    glass_wall(m, 0, 14.4, (4.8, 9.6))
    fin(m, 0, 14.4)
    m.box((BAY / 2, -.2, 15.2), (BAY, .7, 1.6), 'cladding')
    return m


def rotunda():
    """The fixed end of the bridge: a round room on a column. Floor at z = 0 (the game sets the height)."""
    m = Mesh()
    n = 20
    t = [k * 2 * math.pi / n for k in range(n)]
    ring = lambda r, z: [(r * math.cos(a), r * math.sin(a), z) for a in t]
    m.grid([ring(2.1, -.3), ring(2.3, -.1), ring(2.3, 1.0)], 'bridge', close=True)
    m.grid([ring(2.22, 1.0), ring(2.22, 2.1)], 'bridgeGlass', close=True)
    m.grid([ring(2.3, 2.1), ring(2.3, 2.9), ring(2.0, 3.15), ring(.05, 3.3)], 'bridge', close=True)
    m.grid([ring(.05, -.3), ring(2.1, -.3)], 'bridgeDark', close=True)
    for k in range(0, n, 2):
        m.box((2.26 * math.cos(t[k]), 2.26 * math.sin(t[k]), 1.55), (.1, .1, 1.1), 'mullion', rz=t[k])
    return m


def column():
    m = Mesh()
    m.tube((0, 0, 0), (0, 0, 1), .5, 'bridgeDark', 16)
    return m


def tunnel(w, h, mat):
    """One telescoping part, 10 m long along +x (stretched a little to fit), floor at z = 0."""
    m = Mesh()
    L = 10
    y = w / 2
    prof = [(-y, -.25), (y, -.25), (y, h - .25), (y - .3, h), (-y + .3, h), (-y, h - .25)]
    m.grid([[(0, a, b) for a, b in prof], [(L, a, b) for a, b in prof]], mat, close=True, flat=True)
    for x, fl in ((0, True), (L, False)):
        m.fan([(x, a, b) for a, b in prof], 'bridgeDark', flip=fl)
    for s in (1, -1):
        m.box((L / 2, s * (y + .01), h * .52), (L - .7, .05, h * .36), 'bridgeGlass')
        for k in range(8):
            m.box((.35 + k * (L - .7) / 7, s * (y + .035), h * .5), (.12, .07, h * .98), 'mullion')
        m.box((L / 2, s * (y + .04), .12), (L, .08, .3), 'bridgeDark')
    for k in range(4):
        m.box((L * (k + .5) / 4, 0, h + .05), (.12, w - .5, .12), 'bridgeDark')
    return m


def head():
    """The cab that docks at the door: opening towards +x with a dark folding canopy. Floor at z = 0."""
    m = Mesh()
    m.box((-.4, 0, 1.45), (3.4, 3.6, 3.2), 'bridge')
    m.box((-.4, 0, 3.12), (3.7, 3.9, .16), 'bridgeDark')
    for s in (1, -1):
        m.box((-.5, s * 1.82, 1.75), (2.4, .05, 1.1), 'bridgeGlass')
    # Folding canopy: ribs that step outwards.
    for k in range(5):
        x = 1.35 + k * .2
        g = 1 + (k % 2) * .05
        w, h = 1.62 * g, 2.95 * g
        for s in (1, -1):
            m.box((x, s * w, h / 2 - .1), (.19, .16, h), 'canopy')
        m.box((x, 0, h - .1), (.19, w * 2 + .16, .16), 'canopy')
    m.box((1.8, 0, .02), (1.2, 3.1, .12), 'canopy')
    m.box((1.36, 0, 1.4), (.04, 3.1, 2.7), 'bridgeDark')
    # Service stairs on the side.
    for k in range(9):
        m.box((-1.4 - k * .33, -2.35, -.18 - k * .42), (.36, .9, .06), 'mullion')
    for e in (-1.9, -2.8):
        m.tube((-1.2, e, .9), (-4.2, e, -2.9), .035, 'yellow', 6)
    m.box((-.6, -2.35, -.05), (1.4, .95, .08), 'mullion')
    return m


def legs():
    """Lifting legs with the wheels: top at z = 1 (stretched to the height of the tunnel)."""
    m = Mesh()
    for s in (1, -1):
        m.tube((0, s * 1.75, .12), (0, s * 1.75, 1.0), .19, 'bridgeDark', 10)
        m.tube((0, s * 1.75, .5), (0, s * 1.75, 1.1), .27, 'bridge', 10)
    return m


def bogie():
    m = Mesh()
    m.box((0, 0, .75), (.7, 3.9, .45), 'yellow')
    for s in (1, -1):
        for x in (-.45, .45):
            m.tube((x, s * 1.75 - .22, .5), (x, s * 1.75 + .22, .5), .5, 'tyre', 16)
            m.tube((x, s * 1.75 - .24, .5), (x, s * 1.75 + .24, .5), .22, 'bridge', 10)
    m.box((0, 0, 1.06), (.3, .3, .2), 'beacon')
    return m


def hvac():
    m = Mesh()
    m.box((0, 0, 1.1), (5.2, 2.6, 2.0), 'unit')
    m.box((0, 0, .08), (5.6, 3.0, .16), 'bridgeDark')
    for k in range(6):
        m.box((-2.0 + k * .8, -1.32, 1.1), (.5, .05, 1.5), 'bridgeDark')
        m.box((-2.0 + k * .8, 1.32, 1.1), (.5, .05, 1.5), 'bridgeDark')
    for x in (-1.5, 0, 1.5):
        m.tube((x, 0, 2.1), (x, 0, 2.4), .62, 'unit', 16)
        m.tube((x, 0, 2.38), (x, 0, 2.43), .52, 'bridgeDark', 16)
    m.tube((2.6, .6, .7), (4.4, .6, .7), .32, 'unit', 10)
    m.tube((4.4, .6, .75), (4.4, .6, 0), .32, 'unit', 10)
    return m


def wheels(m, xs, y, r, w=.26):
    for x in xs:
        for s in (1, -1):
            m.tube((x, s * y - w / 2, r), (x, s * y + w / 2, r), r, 'tyre', 14)
            m.tube((x, s * y - w / 2 - .01, r), (x, s * y + w / 2 + .01, r), r * .5, 'bridge', 8)


def pushback():
    """Low towbarless pushback tractor, front towards +x."""
    m = Mesh()
    prof = [(-3.6, .45), (3.6, .45), (3.6, 1.0), (3.2, 1.35), (-3.3, 1.45), (-3.6, 1.2)]
    m.grid([[(x, -1.35, z) for x, z in prof], [(x, 1.35, z) for x, z in prof]], 'gseWhite', close=True, flat=True, flip=True)
    m.fan([(x, -1.35, z) for x, z in prof], 'gseWhite')
    m.fan([(x, 1.35, z) for x, z in prof], 'gseWhite', flip=True)
    cab = [(.7, 1.3), (2.6, 1.3), (2.2, 2.35), (.9, 2.35)]
    m.grid([[(x, -1.1, z) for x, z in cab], [(x, 1.1, z) for x, z in cab]], 'bridgeGlass', close=True, flat=True, flip=True)
    m.fan([(x, -1.1, z) for x, z in cab], 'bridgeGlass')
    m.fan([(x, 1.1, z) for x, z in cab], 'bridgeGlass', flip=True)
    m.box((1.55, 0, 2.4), (1.5, 2.3, .1), 'gseWhite')
    m.box((1.2, 0, 2.52), (.2, .2, .18), 'beacon')
    for s in (1, -1):
        m.box((0, s * 1.36, .75), (6.6, .03, .28), 'yellow')
    wheels(m, (-2.3, 2.3), 1.2, .55, .4)
    return m


def baggage():
    """Baggage tug with three loaded carts, front towards +x."""
    m = Mesh()
    m.box((4.6, 0, .75), (2.5, 1.3, .6), 'gseWhite')
    m.box((5.35, 0, 1.12), (.95, 1.25, .2), 'gseWhite')
    m.box((4.05, 0, 1.85), (1.5, 1.35, .08), 'gseWhite')
    for x in (3.4, 4.7):
        for s in (1, -1):
            m.tube((x, s * .6, 1.0), (x, s * .6, 1.85), .04, 'mullion', 6)
    m.box((3.9, 0, 1.15), (.5, 1.0, .5), 'bridgeDark')
    wheels(m, (3.8, 5.4), .62, .32, .2)
    bags = ['bagA', 'bagB', 'bagC', 'bagD']
    for c in range(3):
        x = 1.6 - c * 3.1
        m.box((x, 0, .55), (2.6, 1.4, .12), 'mullion')
        m.box((x, 0, 1.95), (2.6, 1.45, .07), 'gseBlue')
        for dx in (-1.25, 1.25):
            m.box((x + dx, 0, 1.25), (.06, 1.4, 1.35), 'gseBlue')
        m.tube((x + 1.3, 0, .5), (x + 1.85, 0, .5), .04, 'mullion', 6)
        for i in range(8):
            a, b = i % 4, i // 4
            q = ((i * 7 + c * 3) % 5) / 5
            m.box((x - .9 + a * .6, (-.3 if (i + c) % 2 else .28), .61 + .22 + b * .47), (.5, .62 - q * .15, .42 - q * .08), bags[(i * 3 + c) % 4], rz=(q - .5) * .3)
        wheels(m, (x - .8, x + .8), .6, .26, .16)
    return m


def loader():
    """Belt loader reaching up to a cargo door, front towards +x."""
    m = Mesh()
    m.box((0, 0, .75), (5.2, 1.7, .55), 'gseWhite')
    m.box((-1.7, .5, 1.3), (.9, .7, .6), 'bridgeDark')
    m.box((.6, 0, 1.75), (8.0, .95, .22), 'mullion', ry=-.24)
    m.box((.6, 0, 1.88), (7.9, .72, .06), 'tyre', ry=-.24)
    for s in (1, -1):
        m.box((.6, s * .52, 1.92), (8.0, .06, .2), 'yellow', ry=-.24)
    wheels(m, (-1.7, 1.7), .75, .38, .24)
    return m


def cone():
    m = Mesh()
    m.box((0, 0, .03), (.5, .5, .06), 'tyre')
    m.tube((0, 0, .05), (0, 0, .75), .18, 'cone', 10, r2=.03)
    m.tube((0, 0, .32), (0, 0, .5), .118, 'gseWhite', 10, r2=.078, caps=False)
    return m


def materials():
    material('facade', '#3d6480', .06, .55)
    material('mullion', '#8d959d', .4, .6)
    material('spandrel', '#37444f', .35, .3)
    material('cladding', '#f3f5f7', .35)
    material('plinth', '#c3c9cf', .7)
    material('shutter', '#7d868f', .5, .4)
    material('led', '#ffffff', .5)
    material('bridge', '#e4e8ec', .4)
    material('bridgeGlass', '#26394a', .08, .4)
    material('bridgeDark', '#4a5159', .6, .2)
    material('canopy', '#262a2e', .9)
    material('yellow', '#fcc419', .45)
    material('tyre', '#1f2225', .9)
    material('beacon', '#fd7e14', .3)
    material('unit', '#b9c0c7', .5, .4)
    material('gseWhite', '#f1f3f5', .35)
    material('gseBlue', '#1c5fa8', .4)
    material('bagA', '#2b3035', .7)
    material('bagB', '#a3312e', .7)
    material('bagC', '#26466d', .7)
    material('bagD', '#6b4f3a', .7)
    material('cone', '#f76707', .6)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    reset()
    materials()
    piece('bayDoor', bay('door'))
    piece('bayWindow', bay('window'))
    piece('bayTop', bay_top())
    piece('rotunda', rotunda())
    piece('column', column())
    piece('tunnelA', tunnel(3.3, 3.05, 'bridge'))
    piece('tunnelB', tunnel(2.8, 2.7, 'bridge'))
    piece('head', head())
    piece('legs', legs())
    piece('bogie', bogie())
    piece('hvac', hvac())
    piece('pushback', pushback())
    piece('baggage', baggage())
    piece('loader', loader())
    piece('cone', cone())
    # Bake one by one: the pieces lie on top of each other at the origin.
    import bpy
    for ob in pieces:
        for o in pieces:
            o.hide_render = o is not ob
        bake_ao([ob], distance=2.0, floor=.4)
    for o in pieces:
        o.hide_render = False
    export(os.path.join(OUT, 'airport-kit.glb'))
