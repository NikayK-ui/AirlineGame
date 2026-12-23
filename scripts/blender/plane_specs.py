"""Every aircraft model of the game from its real measurements.

`plane()` turns a handful of published dimensions (length, span, height, fuselage width, engine size ...) into the full
recipe that build_planes.py models. x runs back from the nose, y to the side, z up from the middle of the fuselage.
MODELS lists the shapes, MATCH says which aircraft of src/data/aircraft.json flies which shape.
"""
import math

import numpy as np

# Nose outline in shares: x / width, top and bottom / half height, half width / half width.
NOSES = {
    'boeing': [(0, -.27, -.29, .005), (.04, -.1, -.46, .19), (.133, .03, -.61, .36), (.266, .165, -.735, .52), (.425, .32, -.83, .66), (.585, .56, -.89, .765), (.77, .79, -.93, .86), (1.01, .92, -.97, .935), (1.33, .98, -.99, .985), (1.73, 1, -1, 1)],
    'round': [(0, -.2, -.22, .005), (.04, .0, -.44, .22), (.133, .15, -.6, .42), (.266, .3, -.74, .6), (.425, .44, -.84, .73), (.585, .64, -.9, .83), (.77, .82, -.945, .91), (1.01, .94, -.98, .965), (1.33, .99, -1, .995), (1.6, 1, -1, 1)],
    'needle': [(0, -.3, -.32, .004), (.12, -.2, -.42, .07), (.5, -.04, -.55, .19), (1.1, .14, -.69, .36), (1.8, .32, -.81, .55), (2.4, .5, -.88, .7), (2.75, .68, -.91, .77), (3.1, .84, -.94, .84), (3.7, .95, -.98, .93), (4.6, 1, -1, 1)],
}
# Tail outline: share of the tail's length, then as above.
TAIL = [(0, 1, -1, 1), (.143, 1, -.94, .995), (.286, 1, -.75, .957), (.43, .99, -.485, .86), (.57, .965, -.175, .7), (.714, .925, .135, .52), (.857, .85, .41, .32), (.957, .775, .55, .16), (1, .71, .61, .053)]


def plane(L, W, span, height, H=None, nose='boeing', nl=1.0, tail=3.7, up=1.0, sweep=28, AR=9.2, mac=.44, wing='low', dihedral=6, winglet=None,
          taper=None, eng=(), hang=1.1, belly=None, ttail=False, cruci=0, stab=.38, stabsweep=34, fins=None, finsweep=40, dorsal=True, gear=None, axles=1, wheel=None,
          win=(.26, .38, .508), doors=2, deck=None, centre=None, lobe=None, camber=0, drag=0, delta=False, strut=False, square=False, sponson=False, noseprop=None, exits=1):
    """eng: (kind, y, diameter, length) per pair; kind fan, slim, rear, slimrear, prop, radial, buried, box.
    centre: engine in the tail: 'duct' (air intake before the fin) or 'fin' (nacelle through the fin)."""
    H = H or W * 1.05
    hw, hh = W / 2, H / 2
    fusL = L * (.965 if not ttail else .94) if not delta else L * .985
    lt = min(tail * W, fusL * .5)
    fus = [(x * W * nl, t * hh, b * hh, w * hw) for x, t, b, w in NOSES[nose]]
    ln = fus[-1][0]
    x0 = max(fusL - lt, ln + .5)
    lt = fusL - x0
    for q, t, b, w in TAIL:
        # `up` above 1 is a freighter's upswept rear, below 1 a straight cone.
        b2 = -1 + (b + 1) * up if up < 1 else -1 + (b + 1) * (1 + (up - 1) * math.sin(math.pi * q))
        fus.append((x0 + q * lt, t * hh, min(b2, t - .06) * hh, w * hw))
    if camber:
        # The Constellation's dolphin back: nose and tail bend.
        fus = [(x, t + o, b + o, w) for x, t, b, w in fus for o in [camber * (1.5 * max(0, x / fusL - .6) ** 1.5 * 2 - .9 * max(0, .28 - x / fusL) ** 1.2 * 2) * H]]

    b2 = span / 2
    cm = span / AR
    tan = math.tan(math.radians(sweep))
    k0, k1, k2 = taper or ((1.95, 1.17, .42) if sweep > 12 else (1.22, 1.18, .62))
    xq = mac * L
    xw = xq - .4 * b2 * tan - .29 * cm
    zw = {'low': -.62 * hh, 'high': .9 * hh, 'mid': 0}[wing]
    dz = math.tan(math.radians(dihedral))
    kink = .35
    if delta:
        w = [(0, L * .29, L * .56, zw, .03), (hw, L * .31, L * .54, zw, .032), (b2 * .3, L * .43, L * .42, zw, .034), (b2 * .55, L * .575, L * .275, zw - .05, .034), (b2 * .85, L * .7, L * .14, zw - .15, .03), (b2, L * .8, L * .025, zw - .25, .03)]
    else:
        th = .125 if sweep > 12 else .15
        w = [(0, xw, k0 * cm, zw - (hw * dz if wing == 'low' else 0), th), (hw, xw + hw * tan, (k0 + (k1 - k0) * hw / (kink * b2)) * cm, zw, th),
             (kink * b2, xw + kink * b2 * tan, k1 * cm, zw + (kink * b2 - hw) * dz, th - .01), (b2, xw + b2 * tan, k2 * cm, zw + (b2 - hw) * dz, th - .025)]
        if kink * b2 < hw * 1.25:
            w.pop(1)
    arr = np.array(w)
    at = lambda y: [float(np.interp(y, arr[:, 0], arr[:, k])) for k in range(1, 5)]
    _, xt, ct, zt, _ = w[-1]
    tips = []
    if winglet == 'blend':
        h = min(2.5, span * .066)
        tips = [(b2 + h * .14, xt + ct * .19, ct * .93, zt + h * .06, .09), (b2 + h * .25, xt + ct * .4, ct * .82, zt + h * .2, .08), (b2 + h * .31, xt + ct * .7, ct * .66, zt + h * .48, .08), (b2 + h * .38, xt + ct * 1.2, ct * .36, zt + h, .08)]
    elif winglet == 'split':
        h = 2.2
        tips = [(b2 + .3, xt + ct * .19, ct * .93, zt + .15, .09), (b2 + .55, xt + ct * .45, ct * .75, zt + .6, .08), (b2 + .95, xt + ct * 1.15, ct * .32, zt + h, .08)]
    elif winglet == 'cant':
        h = span * .028
        tips = [(b2 + h * .25, xt + ct * .15, ct * .88, zt + h * .12, .08), (b2 + h * .5, xt + ct * .33, ct * .72, zt + h * .35, .08), (b2 + h * .85, xt + ct * .8, ct * .35, zt + h, .08)]
    elif winglet == 'rake':
        h = span * .035
        tips = [(b2 + h * .5, xt + ct * .5, ct * .75, zt + h * .1, .08), (b2 + h, xt + ct * 1.15, ct * .3, zt + h * .24, .07)]
    elif winglet == 'curve':
        h = span * .035
        tips = [(b2 + h * .4, xt + ct * .3, ct * .85, zt + h * .1, .08), (b2 + h * .75, xt + ct * .7, ct * .65, zt + h * .4, .08), (b2 + h * .95, xt + ct * 1.3, ct * .3, zt + h * 1.0, .07)]
    elif not delta:
        tips = [(b2 + ct * .1, xt + ct * .12, ct * .72, zt + .02, .07)]

    # Engines: place, then find how high the plane must stand.
    out = []
    low = -hh - (belly if belly is not None else .36 * H if eng and eng[0][0] in ('fan', 'slim') else .27 * H if wing == 'low' else .22 * H)
    for kind, y, d, ln_ in eng:
        r = d / 2
        if kind in ('fan', 'slim'):
            le, c, z, _ = at(y)
            zc = z - r * hang
            out.append(dict(kind=kind, y=y, x=le - .78 * ln_, z=zc, r=r, ln=ln_))
            low = min(low, zc - r - max(.42, .22 * d))
        elif kind in ('rear', 'slimrear', 'twinrear'):
            out.append(dict(kind=kind, y=hw * .93 + r * 1.22, x=y * L, z=hh * .38, r=r, ln=ln_))
        elif kind in ('prop', 'radial'):
            le, c, z, _ = at(y)
            out.append(dict(kind=kind, y=y, x=le - ln_ * .5, z=z + (0 if wing == 'low' else -r * .35), r=r, ln=ln_, end=le + c * (1.02 if kind == 'prop' else .85)))
        else:
            out.append(dict(kind=kind, y=y, x=0, z=zw, r=r, ln=ln_))
    props = [e for e in out if e['kind'] in ('prop', 'radial')]
    prop = 0
    for e in props:
        # Propellers as big as the gap to the fuselage and the next engine allow.
        gap = e['y'] - hw - .25
        near = [abs(e['y'] - f['y']) / 2 - .1 for f in props if f is not e]
        e['prop'] = min([gap, e['r'] * (3.4 if e['kind'] == 'prop' else 2.75)] + near)
        low = min(low, e['z'] - e['prop'] - .3)
        prop = max(prop, e['prop'])
    ground = low
    zt_ = ground + height
    if drag:
        zt_ = hh + height * .52

    # Fin and tailplane.
    bs = stab * span
    ts = math.tan(math.radians(stabsweep))
    c0, c1 = bs * .31, bs * (.115 if stabsweep > 12 else .17)
    hf = zt_ - hh * .9
    tf = math.tan(math.radians(finsweep))
    if delta:
        fin = [(hh * .8, L * .74, L * .955, .04), (hh + 1.2, L * .78, L * .965, .04), (zt_, L * .895, L * .955, .035)]
        st = None
    else:
        if ttail:
            ctip = max(hf * .55, c0 * .8)
            tipTE = L - bs / 2 * ts * .55
            fin = [(hh * .8, tipTE - ctip - hf * tf * 1.02, tipTE - hf * .28, .1), (zt_, tipTE - ctip, tipTE, .1)]
        else:
            tipTE = L - (.0 if fins is None else .25)
            ctip = hf * (.32 if finsweep > 20 else .42)
            croot = max(hf * .78, 2.0 * ctip) if finsweep > 20 else hf * .72
            rootTE = min(fusL * .985, tipTE - ctip - hf * tf + croot)
            fin = [(hh * .76, tipTE - ctip - hf * tf, rootTE, .1), (zt_, tipTE - ctip, tipTE, .095)]
        if dorsal:
            (za, la, ta, _), (zb, lb, tb, _) = fin
            q = .16
            z1, l1, t1 = za + (zb - za) * q, la + (lb - la) * q, ta + (tb - ta) * q
            fin = [(za, la - hf * .62, ta, .05), (za + (z1 - za) * .5, la - hf * .28, (ta + t1) / 2, .07), (z1, l1, t1, .1), fin[1]]
        zs = zt_ if ttail else hh * .42 + (cruci * hf)
        if ttail:
            xs = fin[-1][1] - .05 * c0
        elif fins:
            xs = L - c0 * 1.05 - bs / 2 * ts * .5
        else:
            xs = min(L - .02 * L - c1 - bs / 2 * ts, fusL - c0 * .92)
        if cruci:
            xs = fin[-1][1] - (1 - cruci) * hf * tf * .85
        ds = math.tan(math.radians(0 if ttail or fins else 6))
        st = [(0, xs, c0, zs, .1), (hw * .4, xs + hw * .4 * ts, c0 - (c0 - c1) * .8 * hw / bs, zs + hw * .4 * ds, .1), (bs / 2, xs + bs / 2 * ts, c1, zs + bs / 2 * ds, .09)]
        if fins:
            ch = hf * .85
            z0 = zs - hf * .22
            fin = [(z0, xs + c0 * .1, xs + c0 * 1.05, .08), (zs + hf * .15, xs - c0 * .04, xs + c0 * 1.1, .1), (zs + ch * .72, xs + c0 * .28, xs + c0 * 1.02, .09)]

    # Landing gear.
    wr = wheel or (.2 + .07 * W + (.05 if axles > 1 else 0))
    if gear is None:
        if props and wing == 'low' or (props and wing == 'high' and not sponson and not square):
            gear = [(at(props[0]['y'])[0] + at(props[0]['y'])[1] * .72, props[0]['y'], 1, wr)]
        elif sponson or wing == 'high':
            gear = [(xq + cm * .35, hw * 1.02, axles, wr)]
        else:
            gear = [(xq + cm * .62, max(hw * 1.18, min(b2 * .2, W * .86)), axles, wr)]
    lnose = 1.08 * W * (nl if nose != 'needle' else 2.8)

    # Cabin: doors, windows.
    dw, dh = (.86, 1.83) if W < 4.5 else (1.07, 1.95)
    sill = -.12 * H if W < 4.5 else -.17 * H
    if W < 3.6:
        dw, dh = min(.8, W * .27), min(1.75, H * .56)
        sill = -.24 * H
    front = max(1.2 * W * (nl if nose != 'needle' else 2.9), dw)
    if W > 4.5:
        front = 1.02 * W * nl
    aft = x0 + lt * (.5 if W < 4.5 else .32)
    if ttail and eng and 'rear' in eng[0][0]:
        aft = min(aft, eng[0][1] * L - 1.2)
    zwin = .155 * H if W < 4.5 else .1 * H
    D = [dict(x=front, w=dw, z0=sill, z1=sill + dh)]
    if doors > 1:
        D.append(dict(x=aft, w=dw, z0=sill, z1=sill + dh * .97))
    for i in range(1, doors - 1):
        D.append(dict(x=front + (aft - front) * i / (doors - 1), w=dw, z0=sill, z1=sill + dh))
    if doors == 2 and exits and W > 3.2 and wing == 'low' and L > 24:
        for i in range(exits):
            D.append(dict(x=xw + hw * tan + cm * .55 + i * 1.0, w=.55, z0=zwin - .55, z1=zwin + .4))
    if W > 2.6:
        cw = min(2.7, .3 * W + .2)
        D += [dict(x=front + W * 1.1, w=cw, z0=-.39 * H, z1=-.15 * H, side='right'), dict(x=aft - W * 1.6, w=cw, z0=-.37 * H, z1=-.15 * H, side='right')]
    ww, whh, pitch = win
    rows = [dict(z=zwin, **{'from': front * .82 if W > 4.5 else front + dw + .35}, to=aft + (dw + 1.6 if W > 4.5 else -.2), pitch=pitch, w=ww, h=whh)]
    if deck:
        rows.append(dict(z=deck[0], **{'from': deck[1]}, to=deck[2] * L if deck[2] < 1 else deck[2], pitch=pitch, w=ww, h=whh))
    # Cockpit glass: arc from the middle of the nose, bottom and top at both ends.
    s, q = min(1.35, (W / 3.76) ** .75), hh / 2.005
    m = 1.05 * q if nose != 'needle' else .72 * hh
    v = .27 * (min(1.3, (H / 4) ** .6))
    if nose == 'round':
        m = 1.0 * q
    if nose == 'needle':
        glass = [(.03, .5, m - .16, m + .12, m - .18, m + .14), (.55, 1.15, m - .18, m + .14, m - .12, m + .12)]
    else:
        glass = [(.06 * s, .9 * s, m - v, m + v * .95, m - v * 1.1, m + v * 1.1), (.99 * s, 1.55 * s, m - v * 1.1, m + v * 1.1, m - v * 1.4, m + v * 1.1), (1.64 * s, 2.05 * s, m - v * 1.45, m + v * 1.05, m - v * .8, m + v * .85)]
    if camber:
        o = fus[5][1] - NOSES[nose][5][1] * hh
        glass = [(a, b, *(z + o for z in zs)) for a, b, *zs in glass]
    fairing = None
    if wing == 'low' and not props and not delta and sweep > 12:
        c = w[0][2]
        fairing = (xw + hw * tan - c * .1, xw + hw * tan + c * 1.05, hw * 1.04, -hh - .1 * H * (1 if W > 3.4 else .6), -.35 * hh)
    tracks = [] if props and sweep < 12 or delta else [(b2 * f, cm * g) for f, g in ((.26, .78), (.45, .72), (.63, .6))]
    if W > 4.8 and tracks:
        tracks.append((b2 * .16, cm * .8))
    return dict(length=L, ground=ground, fus=fus, crown=min(9, fusL * .24), lobe=lobe, fairing=fairing, wing=w, winglet=tips, fairings=tracks, stab=st, fin=fin, fins=fins, engines=out, centre=centre,
                nose_gear=None if drag else (lnose, wr * .62, wr * .62), main_gear=gear, glass=glass, doors=D, rows=rows, W=W, H=H, hh=hh, drag=drag, delta=delta, strut=strut, square=square, sponson=sponson,
                noseprop=noseprop, high=wing == 'high', dome=W > 3 and sweep > 20, prop=prop, small=W < 2.6)


M = {}


def add(names, **base):
    """Several lengths of one family: names maps the model name to what differs."""
    for n, v in names.items():
        M[n] = plane(**{**base, **v})


# ---- Airbus ----
A320 = dict(W=3.95, H=4.14, span=33.9, height=11.8, nose='round', sweep=27, AR=9.4, eng=[('fan', 5.75, 2.1, 4.4)], belly=1.75, tail=3.6)
add({'a318': dict(L=31.4, height=12.6), 'a319': dict(L=33.8), 'a320': dict(L=37.6, exits=2), 'a321': dict(L=44.5, doors=4)}, **A320)
add({'a319neo': dict(L=33.8), 'a320neo': dict(L=37.6, exits=2), 'a321neo': dict(L=44.5, doors=4)}, **{**A320, 'eng': [('fan', 5.75, 2.45, 4.6)], 'winglet': 'blend', 'hang': 1.02})
A300 = dict(W=5.64, span=44.8, height=16.5, nose='round', sweep=31, AR=7.8, eng=[('fan', 7.9, 2.75, 6.2)], axles=2, doors=4, wheel=.6)
add({'a300': dict(L=53.9), 'a310': dict(L=46.7, span=43.9, height=15.8, AR=8.8, doors=3)}, **A300)
A330 = dict(W=5.64, span=58.6, height=17.0, nose='round', sweep=32, AR=9.6, eng=[('fan', 9.4, 3.05, 6.6)], axles=2, doors=4, winglet='cant', wheel=.68)
add({'a332': dict(L=58.8), 'a333': dict(L=63.7), 'a339': dict(L=63.7, winglet='curve', eng=[('fan', 9.4, 3.35, 6.6)])}, **A330)
A340 = {**A330, 'eng': [('fan', 9.4, 2.25, 5.4), ('fan', 19.3, 2.25, 5.4)]}
add({'a342': dict(L=59.4), 'a343': dict(L=63.7), 'a345': dict(L=67.9, span=61.8, eng=[('fan', 9.4, 2.8, 6.2), ('fan', 19.3, 2.8, 6.2)]), 'a346': dict(L=75.4, span=61.8, doors=5, eng=[('fan', 9.4, 2.8, 6.2), ('fan', 19.3, 2.8, 6.2)])}, **A340)
A350 = dict(W=5.96, H=6.09, span=61.5, height=17.05, nose='round', nl=.95, sweep=34, AR=9.3, eng=[('fan', 10.5, 3.55, 7)], axles=2, doors=4, winglet='curve', wheel=.7)
add({'a359': dict(L=66.8), 'a35k': dict(L=73.8), 'a35f': dict(L=70.8)}, **A350)
add({'a380': dict(L=72.7)}, W=7.14, H=8.41, span=78.4, height=24.1, nose='round', nl=1.05, tail=3.5, sweep=36, AR=7.6, eng=[('fan', 14.9, 3.35, 6.8), ('fan', 25.7, 3.35, 6.8)], axles=2, wheel=.7,
    doors=5, deck=(2.35, 8.2, .8), winglet='cant', gear=[(35.8, 6.2, 2, .7), (39.2, 2.6, 2, .7)])
add({'a221': dict(L=35.0), 'a223': dict(L=38.7)}, W=3.5, H=3.7, span=33.4, height=11.5, nose='round', sweep=28, AR=10.4, eng=[('fan', 5.6, 2.25, 4.1)], winglet='blend', hang=1.0, belly=1.6, win=(.3, .44, .53))

# ---- Boeing ----
B737 = dict(W=3.76, H=4.01, height=11.2, belly=1.3)
add({'731': dict(L=28.6), '732': dict(L=30.5)}, **{**B737, 'span': 28.4, 'sweep': 29, 'AR': 8.8, 'eng': [('slim', 4.8, 1.2, 6.4)], 'hang': .75})
add({'735': dict(L=31.0), '733': dict(L=33.4), '734': dict(L=36.5, exits=2)}, **{**B737, 'span': 28.9, 'sweep': 29, 'AR': 8.9, 'eng': [('fan', 4.85, 1.9, 4.5)], 'hang': .86})
NG = {**B737, 'span': 34.0, 'height': 12.5, 'sweep': 27.5, 'AR': 9.45, 'eng': [('fan', 4.83, 2.06, 4.6)], 'hang': .84, 'winglet': 'blend'}
add({'736': dict(L=31.2, winglet=None), '737': dict(L=33.6), '739': dict(L=42.1, exits=2)}, **NG)
add({'7m8': dict(L=39.5, exits=2), '7m9': dict(L=42.2, exits=2)}, **{**NG, 'eng': [('fan', 4.95, 2.35, 4.7)], 'hang': .72, 'winglet': 'split', 'belly': 1.45})
add({'752': dict(L=47.3, doors=4), '753': dict(L=54.4, doors=4)}, W=3.76, H=4.01, span=38.0, height=13.6, sweep=28, AR=7.9, eng=[('fan', 6.5, 2.6, 5.4)], belly=2.25, axles=2, wheel=.5)
B767 = dict(W=5.03, H=5.41, span=47.6, height=15.8, sweep=34, AR=8, eng=[('fan', 7.9, 2.75, 5.9)], axles=2, doors=3, wheel=.6)
add({'762': dict(L=48.5), '763': dict(L=54.9, doors=4), '764': dict(L=61.4, span=50.0, winglet='rake', height=16.8, doors=4)}, **B767)
B777 = dict(W=6.2, span=60.9, height=18.5, sweep=35, AR=8.7, eng=[('fan', 9.6, 3.6, 7.2)], axles=3, doors=4, wheel=.68, tail=3.4)
add({'772': dict(L=63.7), '773': dict(L=73.9, doors=5), '77l': dict(L=63.7, winglet='rake', eng=[('fan', 9.6, 3.95, 7.4)]), '77w': dict(L=73.9, doors=5, winglet='rake', eng=[('fan', 9.6, 3.95, 7.4)]), '778f': dict(L=70.9, span=68, winglet='rake', height=19.5, eng=[('fan', 10.2, 4.1, 7.4)])}, **B777)
B787 = dict(W=5.77, H=5.94, span=56.2, height=17.0, nose='round', nl=1.08, sweep=35, AR=9.7, eng=[('fan', 9.9, 3.35, 6.6)], axles=2, doors=4, winglet='rake', wheel=.65, win=(.3, .5, .56), dihedral=8)
add({'788': dict(L=56.7), '789': dict(L=62.8), '78x': dict(L=68.3)}, **B787)
B707 = dict(W=3.76, H=4.33, height=12.9, sweep=38, AR=7.3, axles=2, wheel=.5, exits=2)
add({'707': dict(L=46.6, span=44.4), '701': dict(L=44.1, span=39.9), '720': dict(L=41.5, span=39.9)}, eng=[('slim', 8.6, 1.4, 5.2), ('slim', 14.6, 1.4, 5.2)], hang=1.75, **B707)
add({'721': dict(L=40.6), '722': dict(L=46.7, exits=2)}, W=3.76, H=4.1, span=32.9, height=10.4, sweep=36, AR=7.1, mac=.53, ttail=True, centre='duct', eng=[('slimrear', .7, 1.25, 5.6)], stab=.33, finsweep=50, belly=1.35)
add({'717': dict(L=37.8, eng=[('rear', .7, 1.75, 4.6)])}, W=3.34, H=3.56, span=28.4, height=8.9, sweep=27, AR=8.7, mac=.52, ttail=True, stab=.38, finsweep=44, belly=1.1)

# ---- Douglas, McDonnell Douglas, Lockheed and Convair jets ----
DC9 = dict(W=3.34, H=3.56, span=28.4, height=8.5, sweep=27, AR=8.7, mac=.52, ttail=True, stab=.39, finsweep=44, belly=1.1, eng=[('slimrear', .7, 1.1, 5.2)])
add({'d91': dict(L=31.8, mac=.51), 'd93': dict(L=36.4), 'd94': dict(L=38.3), 'd95': dict(L=40.7)}, **DC9)
MD80 = {**DC9, 'span': 32.8, 'height': 9.0, 'mac': .55, 'exits': 2, 'eng': [('slimrear', .74, 1.4, 5.9)]}
add({'m80': dict(L=45.1), 'm87': dict(L=39.7, mac=.54), 'm90': dict(L=46.5, eng=[('rear', .73, 1.95, 5.2)])}, **MD80)
DC8 = dict(W=3.73, H=4.1, span=43.4, height=12.9, sweep=33, AR=7.3, axles=2, wheel=.5, exits=2, hang=1.75, eng=[('slim', 8.3, 1.4, 5.2), ('slim', 14.3, 1.4, 5.2)])
add({'d8s': dict(L=45.9), 'd86': dict(L=57.1, doors=4), 'd62': dict(L=47.9, span=45.2)}, **DC8)
add({'d72': dict(L=47.9, span=45.2), 'd73': dict(L=57.1, span=45.2, doors=4)}, **{**DC8, 'hang': 1.4, 'eng': [('fan', 8.3, 2.1, 5), ('fan', 14.3, 2.1, 5)]})
DC10 = dict(W=6.02, span=47.3, height=17.7, sweep=37, AR=7.2, eng=[('fan', 8.2, 2.75, 6.2)], centre='fin', axles=2, doors=4, wheel=.66, tail=3.3)
add({'d10': dict(L=55.5), 'd13': dict(L=55.5, span=50.4), 'm11': dict(L=61.2, span=50.0, winglet='cant', stab=.35)}, **DC10)
add({'l10': dict(L=54.2, span=47.3), 'l15': dict(L=50.0, span=50.1)}, W=5.97, height=16.9, sweep=37, AR=7, eng=[('fan', 8.4, 2.75, 5.8)], centre='duct', axles=2, doors=4, wheel=.66, tail=3.2, stab=.45)
add({'c88': dict(L=39.4), 'c99': dict(L=42.5)}, W=3.5, H=3.76, span=36.6, height=11.4, sweep=39, AR=7, axles=2, wheel=.48, hang=1.75, eng=[('slim', 7.9, 1.3, 4.9), ('slim', 13, 1.3, 4.9)])

# ---- British and French jets ----
add({'com': dict(L=34.0)}, W=3.05, span=35.0, height=9.0, nose='round', sweep=24, AR=6.8, mac=.45, eng=[('buried', 2.6, 1.0, 6)], stab=.38, finsweep=30, axles=2, wheel=.42, belly=1.0, win=(.36, .36, .95))
add({'crv': dict(L=32.0)}, W=3.2, span=34.3, height=8.7, nose='round', sweep=23, AR=8, mac=.5, eng=[('slimrear', .67, 1.15, 5)], stab=.31, cruci=.32, finsweep=38, axles=2, wheel=.42, belly=1.1, win=(.36, .32, .9))
add({'b11': dict(L=28.5)}, W=3.4, span=27.0, height=7.5, sweep=24, AR=8, mac=.52, ttail=True, eng=[('slimrear', .68, 1.15, 4.8)], stab=.33, finsweep=42, belly=1.0)
add({'trd': dict(L=35.0)}, W=3.7, span=28.9, height=8.3, sweep=38, AR=6.5, mac=.55, ttail=True, centre='duct', eng=[('slimrear', .72, 1.15, 4.8)], stab=.36, finsweep=46, belly=1.1)
add({'vc1': dict(L=48.4)}, W=3.76, H=4.1, span=44.6, height=12.0, sweep=36, AR=7.4, mac=.53, ttail=True, eng=[('twinrear', .69, 1.35, 5.2)], stab=.31, finsweep=44, axles=2, wheel=.5, exits=2)
F28 = dict(W=3.3, span=24.4, height=8.5, nose='round', sweep=19, AR=7.8, mac=.52, ttail=True, eng=[('slimrear', .66, 1.25, 3.9)], stab=.34, finsweep=42, belly=1.0)
add({'f28': dict(L=27.4), 'f2l': dict(L=29.6), 'f70': dict(L=30.9, span=28.1, AR=8.4, eng=[('slimrear', .68, 1.5, 4.8)]), 'f10': dict(L=35.5, span=28.1, AR=8.4, eng=[('slimrear', .7, 1.5, 4.8)], exits=2)}, **F28)
BAE = dict(W=3.56, span=26.3, height=8.6, nose='round', sweep=17, AR=9, mac=.44, wing='high', dihedral=-3, ttail=True, eng=[('fan', 4.4, 1.4, 2.7), ('fan', 8.0, 1.4, 2.7)], hang=1.3, stab=.42, finsweep=38, sponson=True, belly=.75, wheel=.48)
add({'141': dict(L=26.2), '142': dict(L=28.6), '143': dict(L=31.0)}, **BAE)
add({'con': dict(L=61.7, span=25.6, height=12.2)}, W=2.88, H=3.3, nose='needle', delta=True, tail=5, up=.75, eng=[('box', 6.1, 1.5, 9.5)], belly=3.0, gear=[(34.5, 3.9, 2, .6)], win=(.14, .2, .5), exits=0)
add({'t44': dict(L=65.7, span=28.8, height=12.8)}, W=3.3, H=3.5, nose='needle', delta=True, tail=4.5, up=.75, eng=[('box', 4.1, 1.6, 10)], belly=3.0, gear=[(38, 3.6, 2, .5)], win=(.2, .24, .5), exits=0)

# ---- Regional jets ----
CRJ = dict(W=2.69, span=21.2, height=6.3, nl=1.5, sweep=27, AR=8.6, mac=.55, ttail=True, eng=[('rear', .7, 1.25, 3.2)], stab=.3, finsweep=43, belly=.62, winglet='blend')
add({'cr2': dict(L=26.8), 'cr7': dict(L=32.5, span=23.2, height=7.6, eng=[('rear', .72, 1.4, 3.7)], belly=1.0), 'cr9': dict(L=36.4, span=24.0, height=7.5, eng=[('rear', .74, 1.4, 3.7)], belly=1.0), 'crk': dict(L=39.1, span=25.3, height=7.5, eng=[('rear', .75, 1.4, 3.7)], belly=1.0)}, **CRJ)
add({'er3': dict(L=26.3), 'erd': dict(L=28.5), 'er4': dict(L=29.9), 'erx': dict(L=29.9, winglet='blend')}, W=2.28, span=20.0, height=6.8, nl=1.75, sweep=26, AR=7.9, mac=.55, ttail=True, eng=[('rear', .71, 1.35, 3.6)], stab=.37, finsweep=40, belly=.75)
EJ = dict(W=3.01, H=3.35, height=9.8, nl=1.2, sweep=27, AR=9, belly=1.3, winglet='blend', win=(.3, .42, .8))
add({'e70': dict(L=29.9, span=25.2, eng=[('fan', 4.3, 1.7, 3.5)]), 'e75': dict(L=31.7, span=25.2, eng=[('fan', 4.3, 1.7, 3.5)]), 'e90': dict(L=36.2, span=27.9, eng=[('fan', 4.7, 1.8, 3.8)], height=10.6), 'e95': dict(L=38.7, span=27.9, eng=[('fan', 4.7, 1.8, 3.8)], height=10.6),
     '290': dict(L=36.2, span=33.7, AR=11, winglet='rake', eng=[('fan', 5.3, 2.25, 4)], height=11, hang=1), '295': dict(L=41.5, span=35.1, AR=11.5, winglet='rake', eng=[('fan', 5.3, 2.25, 4)], height=10.9, hang=1)}, **EJ)
add({'d3j': dict(L=21.3)}, W=2.42, span=21.0, height=7.2, nl=1.4, sweep=3, AR=11, wing='high', dihedral=0, ttail=True, eng=[('fan', 3.7, 1.15, 2.6)], hang=1.5, stab=.32, finsweep=33, sponson=True, belly=.6)
add({'su9': dict(L=29.9)}, W=3.4, H=3.5, span=27.8, height=10.3, sweep=27, AR=9.6, eng=[('fan', 4.7, 1.65, 3.9)], belly=1.5)
add({'arj': dict(L=33.5)}, W=3.14, H=3.33, span=26.4, height=8.4, nl=1.1, sweep=27, AR=8.7, mac=.53, ttail=True, eng=[('rear', .7, 1.5, 3.9)], stab=.38, finsweep=43, winglet='blend', belly=1.1)
add({'919': dict(L=38.9)}, W=3.96, H=4.17, span=34.0, height=11.95, nose='round', sweep=27, AR=9.8, eng=[('fan', 5.8, 2.4, 4.6)], winglet='blend', hang=1.02, belly=1.75, exits=2)

# ---- Soviet and Russian ----
add({'t04': dict(L=38.9)}, W=3.5, span=34.5, height=11.9, nl=1.15, sweep=38, AR=6.6, eng=[('buried', 2.5, 1.5, 7.5)], axles=2, wheel=.5, stab=.35, belly=1.3, win=(.34, .34, .9), taper=(1.75, 1.15, .5))
add({'t34': dict(L=37.0)}, W=2.9, span=29.0, height=9.1, nl=1.3, sweep=37, AR=7, mac=.54, ttail=True, eng=[('slimrear', .68, 1.2, 5)], stab=.36, finsweep=42, axles=2, wheel=.42, belly=1.3, dihedral=-1.5, win=(.3, .3, .8))
add({'t54': dict(L=47.9)}, W=3.8, H=3.95, span=37.6, height=11.4, sweep=38, AR=7, mac=.56, ttail=True, centre='duct', eng=[('slimrear', .73, 1.5, 6)], stab=.36, finsweep=46, axles=3, wheel=.46, belly=1.5, dihedral=-1, exits=2)
add({'t20': dict(L=46.1)}, W=3.8, H=4.1, span=40.6, height=13.9, sweep=30, AR=9.2, eng=[('fan', 6.4, 2.4, 6)], winglet='blend', axles=2, wheel=.5, belly=2.0, doors=4)
add({'i62': dict(L=53.1)}, W=3.75, H=4.1, span=43.2, height=12.35, sweep=36, AR=6.7, mac=.56, ttail=True, eng=[('twinrear', .71, 1.35, 5.6)], stab=.28, finsweep=44, axles=2, wheel=.55, exits=2)
add({'i86': dict(L=59.5, span=48.1)}, W=6.08, height=15.8, sweep=37, AR=7.2, eng=[('slim', 6.2, 1.75, 5.6), ('slim', 11.6, 1.75, 5.6)], hang=1.5, axles=2, doors=4, wheel=.62, tail=3.3)
add({'i96': dict(L=55.3), 'i9t': dict(L=63.9, doors=5)}, W=6.08, span=57.7, height=17.5, sweep=33, AR=9.5, eng=[('fan', 8.6, 2.4, 6), ('fan', 16.5, 2.4, 6)], winglet='cant', axles=2, doors=4, wheel=.65, tail=3.3)
add({'y40': dict(L=20.4)}, W=2.4, span=25.0, height=6.5, nose='round', sweep=2, AR=9, mac=.5, ttail=True, centre='duct', eng=[('slimrear', .62, .85, 2.6)], stab=.3, finsweep=44, belly=.8, win=(.34, .34, .8))
add({'y42': dict(L=36.4)}, W=3.8, span=34.9, height=9.8, nose='round', sweep=25, AR=8.1, mac=.53, ttail=True, centre='duct', eng=[('rear', .7, 1.45, 4)], stab=.31, finsweep=46, axles=2, wheel=.45, belly=1.3)
add({'148': dict(L=29.1)}, W=3.35, span=28.9, height=8.2, nose='round', sweep=26, AR=9.5, wing='high', dihedral=-4, ttail=True, eng=[('fan', 4.6, 1.75, 4)], hang=1.35, stab=.32, finsweep=40, sponson=True, winglet='blend', belly=.75)
add({'i76': dict(L=46.6)}, W=4.8, span=50.5, height=14.8, sweep=28, AR=8.5, mac=.45, wing='high', dihedral=-3, ttail=True, up=1.25, eng=[('slim', 6.4, 1.75, 6), ('slim', 10.6, 1.75, 6)], hang=1.5, stab=.34, finsweep=42, sponson=True, axles=2, wheel=.6, belly=1.1, doors=1, win=(0, 0, 9))
add({'124': dict(L=69.1)}, W=7.3, H=7.8, span=73.3, height=20.8, sweep=33, AR=8.6, mac=.46, wing='high', dihedral=-3, up=1.25, eng=[('fan', 12.6, 2.8, 6), ('fan', 21.5, 2.8, 6)], hang=1.45, stab=.34, sponson=True, axles=4, wheel=.63, belly=1.3, doors=1, win=(0, 0, 9), tail=3.6)

# ---- Propeller airliners ----
P = dict(nose='round', sweep=5, AR=9.5, mac=.42, stab=.36, stabsweep=10, finsweep=26, dihedral=6, win=(.36, .42, .95), exits=0)
add({'dc3': dict(L=19.7, W=2.35, span=29.0, height=5.2, eng=[('radial', 2.85, 1.35, 3)], mac=.33, sweep=12, drag=10.5, finsweep=30)}, **P)
DC4 = dict(W=3.18, span=35.8, height=8.6, eng=[('radial', 4.3, 1.35, 3.4), ('radial', 8.9, 1.35, 3.4)], axles=1, belly=1.5)
add({'dc4': dict(L=28.6), 'dc6': dict(L=30.9), 'd6a': dict(L=32.5), 'dc7': dict(L=33.2)}, **{**P, **DC4})
CON = dict(W=3.4, span=37.5, height=7.4, eng=[('radial', 4.7, 1.45, 3.6), ('radial', 9.7, 1.45, 3.6)], camber=.42, fins=(0, 1), stab=.41, belly=2.0, sweep=7)
add({'l49': dict(L=29.0), 'l74': dict(L=29.7), 'l10x': dict(L=34.6), 'l16': dict(L=35.4, span=45.7, AR=12)}, **{**P, **CON})
add({'cv2': dict(L=22.8, span=28.0), 'cv3': dict(L=24.1, span=32.1, AR=12), 'm44': dict(L=22.7, span=28.4)}, **{**P, 'W': 2.9, 'height': 8.4, 'AR': 10, 'eng': [('radial', 3.95, 1.4, 3.6)], 'belly': 1.3, 'finsweep': 32})
add({'377': dict(L=33.6)}, **{**P, 'W': 3.8, 'H': 5.2, 'span': 43.0, 'height': 11.7, 'AR': 11.5, 'eng': [('radial', 5.6, 1.6, 4.2), ('radial', 11, 1.6, 4.2)], 'belly': 1.4, 'win': (.4, .4, .9)})
add({'vis': dict(L=26.1)}, **{**P, 'W': 3.25, 'span': 28.6, 'height': 8.15, 'eng': [('prop', 4.1, .9, 3.8), ('prop', 7.7, .9, 3.8)], 'belly': 1.1, 'win': (.48, .66, 1.0), 'stabsweep': 8})
add({'l88': dict(L=31.8)}, **{**P, 'W': 3.45, 'span': 30.2, 'height': 10.0, 'AR': 7.5, 'eng': [('prop', 4.4, 1.1, 4.2), ('prop', 9.0, 1.1, 4.2)], 'belly': 1.4})
add({'bri': dict(L=37.9), 'cl4': dict(L=41.7)}, **{**P, 'W': 3.66, 'span': 43.4, 'height': 11.5, 'sweep': 8, 'eng': [('prop', 5.2, 1.2, 4.6), ('prop', 10.4, 1.2, 4.6)], 'belly': 1.5, 'axles': 2, 'wheel': .5})
add({'t14': dict(L=54.1)}, **{**P, 'W': 4.2, 'span': 51.1, 'height': 15.4, 'sweep': 35, 'AR': 8.4, 'eng': [('prop', 6.4, 1.4, 7), ('prop', 12.8, 1.4, 7)], 'belly': 2.6, 'axles': 2, 'wheel': .65, 'stabsweep': 35, 'finsweep': 40, 'nose': 'boeing'})
add({'i12': dict(L=21.3), 'i14': dict(L=22.3)}, **{**P, 'W': 2.8, 'span': 31.7, 'height': 7.9, 'AR': 10, 'eng': [('radial', 3.9, 1.4, 3.4)], 'belly': 1.2})
add({'i18': dict(L=35.9)}, **{**P, 'W': 3.5, 'span': 37.4, 'height': 10.2, 'AR': 10, 'eng': [('prop', 4.6, 1.15, 4.6), ('prop', 9.8, 1.15, 4.6)], 'belly': 1.5, 'axles': 2, 'wheel': .42})
AN = dict(W=4.1, span=38.0, AR=11.8, wing='high', dihedral=-1, eng=[('prop', 5.0, 1.15, 4.4), ('prop', 9.9, 1.15, 4.4)], sponson=True, axles=2, wheel=.5, belly=.8)
add({'a10': dict(L=34.0, height=9.8), 'a12': dict(L=33.1, height=10.5, up=1.2, doors=1, win=(0, 0, 9))}, **{**P, **AN})
H2 = dict(wing='high', dihedral=1, sweep=3)
AN24 = dict(W=2.9, span=29.2, height=8.3, AR=11.7, eng=[('prop', 3.95, 1.1, 4)], belly=1.0)
add({'a24': dict(L=23.5), 'a26': dict(L=23.8, up=1.2, doors=1, win=(0, 0, 9)), 'm60': dict(L=24.7, height=8.9)}, **{**P, **H2, **AN24})
F27 = dict(W=2.7, span=29.0, AR=12, eng=[('prop', 3.6, .95, 3.8)], belly=1.0, win=(.42, .56, .95))
add({'f27': dict(L=23.6, height=8.5), 'f50': dict(L=25.3, height=8.3, win=(.3, .4, .76))}, **{**P, **H2, **F27})
add({'748': dict(L=20.4, W=2.67, span=30.0, height=7.6, eng=[('prop', 3.75, .95, 4)]), 'ys1': dict(L=26.3, W=2.88, span=32.0, height=9.0, eng=[('prop', 4.15, 1.0, 4.2)]), 'atp': dict(L=26.0, W=2.67, span=30.6, height=7.6, eng=[('prop', 4.0, 1.0, 4.2)], win=(.27, .4, .72))}, **{**P, 'AR': 11.5, 'belly': 1.2})
add({'vik': dict(L=19.9)}, **{**P, 'W': 2.7, 'span': 27.2, 'height': 5.9, 'mac': .36, 'eng': [('radial', 3.3, 1.35, 3)], 'drag': 9})
add({'amb': dict(L=24.9)}, **{**P, **H2, 'W': 3.2, 'span': 35.0, 'height': 6.6, 'AR': 11, 'eng': [('radial', 4.4, 1.45, 4)], 'fins': (0, 1), 'stab': .33, 'belly': 1.0})
ATR = dict(W=2.87, AR=11.4, ttail=True, eng=[('prop', 4.05, .95, 3.5)], sponson=True, belly=.62, stab=.29, finsweep=28, win=(.27, .36, .76), nl=1.15, dihedral=0)
add({'at4': dict(L=22.7, span=24.6, height=7.6), 'at7': dict(L=27.2, span=27.0, height=7.65)}, **{**P, **H2, **ATR})
DASH = dict(W=2.69, AR=12, ttail=True, eng=[('prop', 3.95, .95, 4.4)], belly=.95, stab=.31, finsweep=30, win=(.28, .4, .8), nl=1.3)
add({'dh1': dict(L=22.3, span=25.9, height=7.5), 'dh3': dict(L=25.7, span=27.4, height=7.5), 'dh4': dict(L=32.8, span=28.4, height=8.3, eng=[('prop', 4.4, 1.15, 5)]), 'dh7': dict(L=24.5, span=28.4, height=8.0, AR=10, eng=[('prop', 3.9, .85, 3.6), ('prop', 7.9, .85, 3.6)])}, **{**P, **H2, **DASH})
add({'sf3': dict(L=19.7, W=2.31, span=21.4, height=7.0, eng=[('prop', 3.35, .8, 3.2)]), 's20': dict(L=27.3, W=2.31, span=24.8, height=7.7, eng=[('prop', 4.1, .95, 3.8)], mac=.47)}, **{**P, 'AR': 11, 'belly': 1.0, 'nl': 1.35, 'win': (.27, .36, .76), 'finsweep': 34, 'stabsweep': 14})
add({'em2': dict(L=20.0, W=2.28, span=19.8, height=6.35, eng=[('prop', 3.3, .8, 3.2)])}, **{**P, 'AR': 9.9, 'belly': 1.0, 'nl': 1.5, 'ttail': True, 'stab': .35, 'finsweep': 36, 'win': (.27, .36, .8)})
add({'j31': dict(L=14.4, W=1.98, span=15.9, height=5.3, eng=[('prop', 2.6, .7, 2.8)]), 'j41': dict(L=19.3, W=1.98, span=18.3, height=5.7, eng=[('prop', 2.75, .75, 3)])}, **{**P, 'AR': 10, 'belly': .7, 'nl': 1.5, 'cruci': .3, 'win': (.3, .36, .76), 'doors': 1, 'finsweep': 38})
add({'b19': dict(L=17.6, W=1.6, span=17.2, height=4.7, eng=[('prop', 2.6, .75, 3)])}, **{**P, 'AR': 9.8, 'belly': .6, 'nl': 1.8, 'ttail': True, 'stab': .33, 'finsweep': 36, 'win': (.28, .36, .76), 'doors': 1})
add({'sw4': dict(L=18.1, W=1.7, span=17.4, height=5.1, eng=[('prop', 2.5, .7, 3)])}, **{**P, 'AR': 10.6, 'belly': .7, 'nl': 2, 'cruci': .28, 'win': (.26, .36, .76), 'doors': 1, 'finsweep': 40})
SH = dict(W=2.24, H=2.3, span=22.8, AR=12.3, square=True, strut=True, eng=[('prop', 2.95, .75, 2.6)], sponson=True, belly=.5, win=(.36, .46, .85), nl=1.4, doors=1)
add({'sh3': dict(L=17.7, height=5.0, fins=(1,), stab=.25), 'sh6': dict(L=21.6, height=7.3, stab=.32)}, **{**P, **H2, **SH})
add({'d32': dict(L=21.1, W=2.42, span=21.0, height=7.2, eng=[('prop', 3.35, .85, 3.2)])}, **{**P, **H2, 'AR': 11, 'ttail': True, 'nl': 1.4, 'sponson': True, 'belly': .6, 'stab': .32, 'finsweep': 33, 'win': (.28, .38, .78)})
add({'dht': dict(L=15.8, W=1.7, span=19.8, height=5.9, eng=[('prop', 2.75, .65, 2.2)])}, **{**P, **H2, 'AR': 10, 'sweep': 0, 'strut': True, 'sponson': True, 'belly': .75, 'nl': 1.7, 'stab': .32, 'win': (.4, .4, .8), 'doors': 1, 'taper': (1, 1, 1), 'wheel': .4})
add({'c08': dict(L=12.7, W=1.62, span=15.9, height=4.5, noseprop=1.33)}, **{**P, **H2, 'AR': 9.6, 'sweep': 1, 'strut': True, 'sponson': True, 'belly': .75, 'nl': 1.6, 'stab': .39, 'win': (0, 0, 9), 'doors': 1, 'taper': (1.15, 1.1, .75), 'wheel': .33, 'tail': 3})
add({'l30': dict(L=34.4)}, **{**P, 'W': 4.3, 'span': 40.4, 'height': 11.7, 'AR': 10, 'wing': 'high', 'dihedral': 1, 'eng': [('prop', 4.95, 1.1, 4.4), ('prop', 10.2, 1.1, 4.4)], 'sponson': True, 'axles': 2, 'wheel': .7, 'belly': .75, 'up': 1.2, 'doors': 1, 'win': (0, 0, 9), 'stab': .39})

# Which aircraft flies which shape: the first text found in the aircraft's name counts.
MATCH = [
    ('DC-3', 'dc3'), ('DC-4', 'dc4'), ('DC-6A', 'd6a'), ('DC-6', 'dc6'), ('DC-7', 'dc7'), ('L-049', 'l49'), ('L-749', 'l74'), ('L-1049', 'l10x'), ('L-1649', 'l16'), ('Convair 240', 'cv2'), ('Convair 340', 'cv3'), ('Convair 440', 'cv3'),
    ('Martin', 'm44'), ('Boeing 377', '377'), ('Viscount', 'vis'), ('L-188', 'l88'), ('F-27', 'f27'), ('F-50', 'f50'), ('707-120', '701'), ('707', '707'), ('Boeing 720', '720'), ('DC-8-61', 'd86'), ('DC-8-62', 'd62'), ('DC-8-63', 'd86'), ('DC-8-72', 'd72'), ('DC-8-73', 'd73'), ('DC-8', 'd8s'),
    ('727-100', '721'), ('727-200', '722'), ('DC-9-10', 'd91'), ('DC-9-20', 'd91'), ('DC-9-30', 'd93'), ('DC-9-40', 'd94'), ('DC-9-50', 'd95'), ('MD-87', 'm87'), ('MD-8', 'm80'), ('MD-90', 'm90'), ('717', '717'), ('BAC 1-11', 'b11'),
    ('737-100', '731'), ('737-200', '732'), ('737-300', '733'), ('737-400', '734'), ('737-500', '735'), ('737-600', '736'), ('737-700', '737'), ('737-800', '738'), ('737-900', '739'), ('MAX 8', '7m8'), ('MAX 9', '7m9'),
    ('Mk1000', 'f28'), ('Mk3000', 'f28'), ('Mk2000', 'f2l'), ('Mk4000', 'f2l'), ('F 100', 'f10'), ('F 70', 'f70'), ('747SP', '74s'), ('747-8', '748i'), ('747-400', '744'), ('747-300', '743'), ('747', '742'),
    ('Metro', 'sw4'), ('DC-10-10', 'd10'), ('DC-10-15', 'd10'), ('DC-10', 'd13'), ('MD-11', 'm11'), ('L-1011-500', 'l15'), ('L-1011', 'l10'), ('A300', 'a300'), ('A310', 'a310'), ('Shorts 330', 'sh3'), ('Shorts 360', 'sh6'), ('Concorde', 'con'), ('Tu-144', 't44'),
    ('757-300', '753'), ('757', '752'), ('767-200', '762'), ('767-300', '763'), ('767-400', '764'), ('J-31', 'j31'), ('J-41', 'j41'), ('146-100', '141'), ('146-200', '142'), ('146-300', '143'), ('RJ70', '141'), ('RJ85', '142'), ('RJ100', '143'),
    ('Q100', 'dh1'), ('Q200', 'dh1'), ('Q300', 'dh3'), ('Q400', 'dh4'), ('Dash 7', 'dh7'), ('SF-340', 'sf3'), ('Saab 2000', 's20'), ('EMB-120', 'em2'), ('ATR 42', 'at4'), ('ATR 72', 'at7'), ('Beech 1900', 'b19'), ('ATP', 'atp'),
    ('A318', 'a318'), ('A319neo', 'a319neo'), ('A319', 'a319'), ('A320neo', 'a320neo'), ('A320', 'a320'), ('A321neo', 'a321neo'), ('A321LR', 'a321neo'), ('A321XLR', 'a321neo'), ('A321', 'a321'), ('A330-200', 'a332'), ('A330neo', 'a339'), ('A330', 'a333'),
    ('A340-200', 'a342'), ('A340-300', 'a343'), ('A340-500', 'a345'), ('A340-600', 'a346'), ('A350F', 'a35f'), ('A350-900', 'a359'), ('A350-1000', 'a35k'), ('A380', 'a380'), ('A220-100', 'a221'), ('A220-300', 'a223'),
    ('CRJ-200', 'cr2'), ('CRJ-705', 'cr9'), ('CRJ-700', 'cr7'), ('CRJ-900', 'cr9'), ('CRJ-1000', 'crk'), ('328 JET', 'd3j'), ('Dornier 328', 'd32'), ('ERJ-135', 'er3'), ('ERJ-140', 'erd'), ('ERJ-145XR', 'erx'), ('ERJ-145', 'er4'),
    ('EMB 170', 'e70'), ('EMB 175', 'e75'), ('EMB 190', 'e90'), ('EMB 195', 'e95'), ('E190-E2', '290'), ('E195-E2', '295'), ('777-200LR', '77l'), ('777F', '77l'), ('777-8F', '778f'), ('777-300ER', '77w'), ('777-300', '773'), ('777', '772'), ('787-8', '788'), ('787-9', '789'), ('787-10', '78x'),
    ('Viking', 'vik'), ('Ambassador', 'amb'), ('Britannia', 'bri'), ('Caravelle', 'crv'), ('CL-44', 'cl4'), ('Tu-114', 't14'), ('Trident', 'trd'), ('Il-12', 'i12'), ('Il-14', 'i14'), ('Tu-104', 't04'), ('An-10', 'a10'), ('An-124', '124'), ('An-12', 'a12'), ('Il-18', 'i18'), ('An-24', 'a24'), ('Y-7', 'a24'),
    ('Il-62', 'i62'), ('Tu-134', 't34'), ('Yak-40', 'y40'), ('Tu-154', 't54'), ('Il-86', 'i86'), ('Yak-42', 'y42'), ('Il-96-300', 'i96'), ('Il-96-400', 'i9t'), ('Tu-204', 't20'), ('Tu-214', 't20'), ('An-148', '148'), ('Superjet', 'su9'), ('MA60', 'm60'), ('ARJ21', 'arj'), ('C919', '919'),
    ('Comet', 'com'), ('Convair 880', 'c88'), ('Convair 990', 'c99'), ('HS 748', '748'), ('VC10', 'vc1'), ('YS-11', 'ys1'), ('Twin Otter', 'dht'), ('An-26', 'a26'), ('L-100', 'l30'), ('Il-76', 'i76'), ('Cessna 208', 'c08'),
]
