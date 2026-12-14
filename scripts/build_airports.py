"""Maak een compacte vliegveldlijst uit OurAirports-data (publiek domein, via npm-pakket airports-json)."""
import json
import sys

src, out = sys.argv[1], sys.argv[2]
d = json.load(open(src, encoding="utf-8"))
rows = []
for a in d:
    if not a["iata_code"]:
        continue
    if a["type"] == "large_airport":
        size = "L"
    elif a["type"] == "medium_airport" and a["scheduled_service"] == "yes":
        size = "M"
    else:
        continue
    rows.append([a["iata_code"], a["name"], a["municipality"], a["iso_country"], a["continent"],
                 round(float(a["latitude_deg"]), 4), round(float(a["longitude_deg"]), 4), size])
rows.sort(key=lambda r: r[0])
with open(out, "w", encoding="utf-8") as f:
    json.dump(rows, f, ensure_ascii=False, separators=(",", ":"))
print(len(rows), "airports ->", out)
