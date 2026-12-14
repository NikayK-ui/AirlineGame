"""Belly cargo with a full cabin per passenger type -> /mnt/project-files/data/vracht_buik.xlsx (+ csv)."""
import csv, json, sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter
sys.path.insert(0, 'scripts')
from cargo_data import D, FREIGHTERS, CONVERSIONS

PAX_KG = 100          # passenger + checked bag (IATA standard ~95-100 kg)
BAG_M3 = 0.06         # hold volume taken by bags per passenger
LOADABLE = 0.7        # share of the hold you can actually fill with cargo
DENSITY = 160         # kg per m3 of average air cargo

def fuel_kg(t, km):
    return t['fuel'] * (km / t['speed'] + 0.75)   # trip + taxi/reserves

def belly(t, oew, mtow, hold, km):
    vol = max(0.0, hold - BAG_M3 * t['seats']) * LOADABLE * DENSITY
    weight = mtow - oew - t['seats'] * PAX_KG - fuel_kg(t, km)
    return max(0.0, min(vol, weight)), vol, weight

types = json.load(open('src/data/aircraft.json'))
rows = []
for t in types:
    if t.get('freighter'):
        continue
    oew, mtow, hold, src = D[t['name']]
    c1000, vol, _ = belly(t, oew, mtow, hold, min(1000, t['range']))
    crange, _, _ = belly(t, oew, mtow, hold, t['range'])
    rows.append([t['name'], t['seats'], oew, mtow, hold, round(vol / 1000, 1), round(c1000 / 1000, 1), t['range'], round(crange / 1000, 1),
                 'Wikipedia' if src.startswith('wiki:') else 'Schatting', src.replace('wiki:', 'en.wikipedia.org/wiki/')])

head = ['Type', 'Stoelen (vol)', 'Leeggewicht OEW (kg)', 'Max startgewicht MTOW (kg)', 'Laadruim (m3)', 'Vracht past in ruim (ton)',
        'Vracht bij vol toestel, 1000 km (ton)', 'Bereik (km)', 'Vracht bij vol toestel, max bereik (ton)', 'Bron', 'Bronpagina / opmerking']
out = '/mnt/project-files/data/vracht_buik'
with open(out + '.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f); w.writerow(head); w.writerows(rows)
wb = Workbook(); ws = wb.active; ws.title = 'Vracht in de buik'
ws.append(head)
for c in ws[1]:
    c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='1C7ED6')
for r in rows:
    ws.append(r)
for i, wdt in enumerate([34, 12, 18, 22, 13, 18, 22, 11, 24, 11, 60], 1):
    ws.column_dimensions[get_column_letter(i)].width = wdt
ws.freeze_panes = 'B2'
n = ws.max_row + 2
for line in [
    'Uitleg: vracht bij vol toestel = het kleinste van (1) wat er in het ruim past na de bagage en (2) wat er nog kan zonder het maximale startgewicht te overschrijden.',
    f'Aannames: passagier met bagage {PAX_KG} kg, bagage {BAG_M3} m3 per passagier, {int(LOADABLE*100)}% van het ruim bruikbaar, vracht gemiddeld {DENSITY} kg per m3, brandstof = verbruik x (vliegtijd + 45 min).',
    'Bron Wikipedia = gewichten en ruimvolume uit de specificatietabel op Engelse Wikipedia (opgehaald 14 dec 2026); "est" in de opmerking = dat getal is een schatting.',
]:
    ws.cell(row=n, column=1, value=line); n += 1

def sheet(title, head, data, widths):
    ws = wb.create_sheet(title)
    ws.append(head)
    for c in ws[1]:
        c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='1C7ED6')
    for r in data:
        ws.append(list(r))
    for i, wdt in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = wdt
    ws.freeze_panes = 'B2'

sheet('Vrachttoestellen', ['Type', 'Fabrikant', 'Vanaf', 'Tot', 'Laadvermogen (kg)', 'Volume (m3)', 'Bereik (km)', 'Snelheid (km/u)', 'Brandstof (kg/u)', 'Baan (m)', 'Prijs (mln $ 2020)', 'MTOW (kg)', 'Opmerking'],
      FREIGHTERS, [36, 12, 8, 8, 16, 12, 11, 14, 14, 9, 16, 12, 30])
sheet('Ombouw', ['Passagierstype', 'Laadvermogen na ombouw (kg)', 'Volume (m3)', 'Kosten (mln $ 2020)', 'Duur (dagen)', 'Programma vanaf'],
      [(k, *v) for k, v in CONVERSIONS.items()], [36, 24, 12, 18, 12, 16])
wb.save(out + '.xlsx')
print(len(rows), 'rows')
for r in rows:
    if r[0] in ('Boeing 737-800', 'Airbus A320neo', 'Boeing 777-300ER', 'Boeing 747-400', 'Concorde', 'Fokker F 100', 'ATR 72-600', 'Boeing 787-9', 'Embraer EMB 190 STD / LR'):
        print(r[:9])
print('wiki', sum(r[9] == 'Wikipedia' for r in rows))
