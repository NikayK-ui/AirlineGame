# Airline Game

Een airline-managementspel in de browser. Bouw vanaf één vliegveld een luchtvaartmaatschappij op, met echte vliegtuigen van 1937 tot nu.

**Status:** stap 2, speelbaar prototype voor één speler (opslag in de browser). Samen spelen met inloggen volgt in stap 3.

## Spelen

Online via GitHub Pages, of lokaal:

```bash
npm install
npm run dev
```

## Structuur

- `src/engine/` – het rekenmodel (vraag, prijzen, kosten, veroudering, events, faillissement). Puur TypeScript, zodat het later naar een server kan.
- `src/ui/` – de schermen en de kaart (MapLibre).
- `src/i18n.ts` – Nederlands en Engels. `DEFAULT_LANG` bepaalt de standaardtaal.
- `src/data/` – gegenereerde data:
  - `aircraft.json` uit `scripts/build_aircraft.py` (`python3 scripts/build_aircraft.py src/data/aircraft.json --json`)
  - `airports.json` uit OurAirports via het npm-pakket `airports-json` (`python3 scripts/build_airports.py node_modules/airports-json/data/airports.json src/data/airports.json`)
- `scripts/balance.ts` – snelle balanstest (`npx tsx scripts/balance.ts`).

## Bronnen

- Vliegvelden: [OurAirports](https://ourairports.com/data/) (publiek domein)
- Landkaart: [Natural Earth](https://www.naturalearthdata.com/) via `world-atlas`
- Lettertypen voor kaartlabels: OpenFreeMap
