"""Builds public/runways.json (and src/data/runwayLengths.json, the longest runway per airport in metres) from OurAirports (airports.csv + runways.csv, public domain).

Usage: python3 scripts/build_runways.py /path/to/ourairports
Per game airport (IATA): [lat, lon, [[lat1, lon1, lat2, lon2, width_m, ident1, ident2], ...]].
Runways without end coordinates are placed from the airport centre, heading and length."""
import csv, json, math, sys

src = sys.argv[1]
game = json.load(open('src/data/airports.json'))
want = {a[0]: a for a in game}
rank = {'large_airport': 0, 'medium_airport': 1, 'small_airport': 2}
best = {}
for r in csv.DictReader(open(f'{src}/airports.csv', encoding='utf-8')):
    i = r['iata_code']
    if i not in want or r['type'] not in rank:
        continue
    if i not in best or rank[r['type']] < rank[best[i]['type']]:
        best[i] = r
by_ident = {r['ident']: i for i, r in best.items()}
runways = {}
for r in csv.DictReader(open(f'{src}/runways.csv', encoding='utf-8')):
    i = by_ident.get(r['airport_ident'])
    if not i or r['closed'] == '1':
        continue
    if r['le_ident'].upper().startswith('H') or not r['length_ft']:
        continue
    runways.setdefault(i, []).append(r)

def f(v):
    try:
        return float(v)
    except ValueError:
        return None

def heading(r):
    h = f(r['le_heading_degT'])
    if h is not None:
        return h
    digits = ''.join(c for c in r['le_ident'] if c.isdigit())
    return int(digits) * 10 if digits else None

out = {}
longest = {}
missing = 0
for i, a in want.items():
    ap = best.get(i)
    lat, lon = (float(ap['latitude_deg']), float(ap['longitude_deg'])) if ap else (a[5], a[6])
    rws = []
    placed = 0
    for r in sorted(runways.get(i, []), key=lambda r: -float(r['length_ft'] or 0)):
        length = float(r['length_ft']) * 0.3048
        if length < 400:
            continue
        longest[i] = max(longest.get(i, 0), int(round(length / 10)) * 10)
        width = max(18, min(80, float(r['width_ft'] or 0) * 0.3048 or 45))
        la1, lo1, la2, lo2 = (f(r[k]) for k in ('le_latitude_deg', 'le_longitude_deg', 'he_latitude_deg', 'he_longitude_deg'))
        if None in (la1, lo1, la2, lo2):
            h = heading(r)
            if h is None:
                continue
            # Unknown position: spread such runways side by side around the centre.
            off = placed * 300
            placed += 1
            dn, de = math.cos(math.radians(h)) * length / 2, math.sin(math.radians(h)) * length / 2
            pn, pe = -math.sin(math.radians(h)) * off, math.cos(math.radians(h)) * off
            k = 111320
            la1, lo1 = lat + (pn - dn) / k, lon + (pe - de) / (k * math.cos(math.radians(lat)))
            la2, lo2 = lat + (pn + dn) / k, lon + (pe + de) / (k * math.cos(math.radians(lat)))
        rws.append([round(la1, 5), round(lo1, 5), round(la2, 5), round(lo2, 5), round(width), r['le_ident'], r['he_ident']])
        if len(rws) >= 6:
            break
    if not rws:
        missing += 1
    out[i] = [round(lat, 5), round(lon, 5), rws]
json.dump(out, open('public/runways.json', 'w'), separators=(',', ':'))
json.dump(dict(sorted(longest.items())), open('src/data/runwayLengths.json', 'w'), separators=(',', ':'))
print(len(out), 'airports,', missing, 'without runways')
