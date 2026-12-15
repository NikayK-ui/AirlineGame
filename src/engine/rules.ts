import { airport } from './data'
import { DAYS_PER_YEAR, yearOf } from './economy'
import type { ActiveEvent, EventKind, GameState } from './types'

// ---------- calendar ----------

const MONTH_START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]

/** Game day of a calendar date (365-day years, like the rest of the game). */
export function dayOfDate(s: GameState, year: number, month: number, day: number): number {
  return (year - s.settings.startYear) * DAYS_PER_YEAR + MONTH_START[month - 1] + day - 1
}

// ---------- traffic rights ----------

/**
 * Members of the European single aviation market with the year they joined (EU, plus Norway, Iceland and
 * Switzerland through their agreements). The UK left on 1 January 2021.
 */
const EU_MARKET: Record<string, [number, number?]> = {
  NL: [1997], BE: [1997], LU: [1997], FR: [1997], DE: [1997], IT: [1997], ES: [1997], PT: [1997], GR: [1997],
  DK: [1997], IE: [1997], GB: [1997, 2021], AT: [1997], FI: [1997], SE: [1997], NO: [1997], IS: [1997], LI: [1997],
  CH: [2002],
  PL: [2004], CZ: [2004], HU: [2004], SK: [2004], SI: [2004], EE: [2004], LV: [2004], LT: [2004], MT: [2004], CY: [2004],
  RO: [2007], BG: [2007], HR: [2013],
}

/** Open skies agreements of a market with a single country: from that year, airlines from anywhere in the market may fly there. */
const MARKET_AGREEMENTS: { market: 'EU'; country: string; from: number }[] = [{ market: 'EU', country: 'US', from: 2008 }]

function homeCountry(s: GameState): string {
  return airport(s.settings.homeIata).country
}

/** Is the country inside the European common aviation area in that year (EU plus Norway, Iceland, Switzerland)? */
export function inEuAviation(country: string, year: number): boolean {
  return marketOf(country, year) === 'EU'
}

function marketOf(country: string, year: number): 'EU' | null {
  const m = EU_MARKET[country]
  if (!m) return null
  return year >= m[0] && (m[1] === undefined || year < m[1]) ? 'EU' : null
}

/** First year two countries are in the same open market, if ever (from the current year on). */
function sameMarketFrom(a: string, b: string, year: number): number | null {
  const ma = EU_MARKET[a]
  const mb = EU_MARKET[b]
  if (!ma || !mb) return null
  const from = Math.max(ma[0], mb[0], year)
  const until = Math.min(ma[1] ?? 9999, mb[1] ?? 9999)
  return from < until ? from : null
}

export interface RightsProblem {
  key: string
  params: Record<string, string | number>
}

/** Why you may not open a base at this airport, or null if you may. */
export function baseProblem(s: GameState, iata: string): RightsProblem | null {
  const rules = s.settings.trafficRights
  if (rules === 'off') return null
  const home = homeCountry(s)
  const country = airport(iata).country
  if (country === home) return null
  const year = yearOf(s)
  if (s.settings.openSkies && marketOf(home, year) && marketOf(home, year) === marketOf(country, year)) return null
  const from = s.settings.openSkies ? sameMarketFrom(home, country, year) : null
  return from
    ? { key: 'rights.baseFrom', params: { home, country, year: from } }
    : { key: 'rights.base', params: { home, country } }
}

/** Why you may not fly this route, or null if you may. `from` must be one of your bases. */
export function routeRightsProblem(s: GameState, fromIata: string, toIata: string): RightsProblem | null {
  if (s.settings.trafficRights !== 'realistic') return null
  const home = homeCountry(s)
  const fromC = airport(fromIata).country
  const toC = airport(toIata).country
  // From your own country you may fly anywhere, as often as you like.
  if (fromC === home || toC === home) return null
  const year = yearOf(s)
  const market = s.settings.openSkies ? marketOf(fromC, year) : null
  if (market && marketOf(toC, year) === market) return null
  const deal = s.settings.openSkies ? MARKET_AGREEMENTS.find((a) => a.market === market && a.country === toC) : undefined
  if (deal && year >= deal.from) return null
  if (deal) return { key: 'rights.routeFrom', params: { country: fromC, to: toC, year: deal.from } }
  const later = s.settings.openSkies ? sameMarketFrom(fromC, toC, year) : null
  if (later) return { key: 'rights.routeFrom', params: { country: fromC, to: toC, year: later } }
  return { key: 'rights.route', params: { country: fromC, to: toC } }
}

// ---------- historic events ----------

interface Historic {
  id: string
  date: [number, number, number]
  kind: EventKind | 'news'
  days: number
  factor: number
  region?: { lat: number; lon: number; radius: number; name: string }
  key: string // world news
  openSkies?: boolean // belongs to the open skies checkbox instead of historic events
}

const US = { lat: 39, lon: -96, radius: 2600, name: 'VS' }
const EUROPE = { lat: 51, lon: 6, radius: 1700, name: 'Europa' }
const MIDEAST = { lat: 26, lon: 46, radius: 1800, name: 'Midden-Oosten' }
const EAST_ASIA = { lat: 25, lon: 114, radius: 2500, name: 'Oost-Azië' }

const HISTORIC: Historic[] = [
  { id: 'oil1973', date: [1973, 10, 17], kind: 'fuelCrisis', days: 170, factor: 2.6, key: 'hist.oil1973' },
  { id: 'dereg1978', date: [1978, 10, 24], kind: 'boom', days: 3 * 365, factor: 1.2, region: US, key: 'hist.dereg1978' },
  { id: 'oil1979', date: [1979, 4, 1], kind: 'fuelCrisis', days: 400, factor: 2.0, key: 'hist.oil1979' },
  { id: 'gulf1990', date: [1990, 8, 2], kind: 'fuelCrisis', days: 180, factor: 1.7, key: 'hist.gulf1990' },
  { id: 'gulf1990b', date: [1990, 8, 2], kind: 'recession', days: 240, factor: 0.6, region: MIDEAST, key: '' },
  { id: 'sep2001', date: [2001, 9, 11], kind: 'closure', days: 3, factor: 1, region: US, key: 'hist.sep2001' },
  { id: 'sep2001b', date: [2001, 9, 11], kind: 'recession', days: 365, factor: 0.8, key: '' },
  { id: 'sars2003', date: [2003, 3, 15], kind: 'recession', days: 110, factor: 0.55, region: EAST_ASIA, key: 'hist.sars2003' },
  { id: 'crisis2008', date: [2008, 9, 15], kind: 'recession', days: 450, factor: 0.85, key: 'hist.crisis2008' },
  { id: 'ash2010', date: [2010, 4, 15], kind: 'closure', days: 6, factor: 1, region: EUROPE, key: 'hist.ash2010' },
  { id: 'covid2020a', date: [2020, 3, 15], kind: 'recession', days: 90, factor: 0.12, key: 'hist.covid2020' },
  { id: 'covid2020b', date: [2020, 6, 13], kind: 'recession', days: 200, factor: 0.35, key: '' },
  { id: 'covid2020c', date: [2020, 12, 30], kind: 'recession', days: 365, factor: 0.6, key: 'hist.covid2021' },
  { id: 'covid2020d', date: [2021, 12, 30], kind: 'recession', days: 180, factor: 0.85, key: '' },
  { id: 'ukraine2022', date: [2022, 2, 24], kind: 'fuelCrisis', days: 200, factor: 1.6, key: 'hist.ukraine2022' },
  // Open skies (own checkbox)
  { id: 'eu1997', date: [1997, 4, 1], kind: 'news', days: 0, factor: 1, key: 'hist.eu1997', openSkies: true },
  { id: 'ch2002', date: [2002, 6, 1], kind: 'news', days: 0, factor: 1, key: 'hist.ch2002', openSkies: true },
  { id: 'eu2004', date: [2004, 5, 1], kind: 'news', days: 0, factor: 1, key: 'hist.eu2004', openSkies: true },
  { id: 'eu2007', date: [2007, 1, 1], kind: 'news', days: 0, factor: 1, key: 'hist.eu2007', openSkies: true },
  { id: 'euus2008', date: [2008, 3, 30], kind: 'news', days: 0, factor: 1, key: 'hist.euus2008', openSkies: true },
  { id: 'hr2013', date: [2013, 7, 1], kind: 'news', days: 0, factor: 1, key: 'hist.hr2013', openSkies: true },
  { id: 'brexit2021', date: [2021, 1, 1], kind: 'news', days: 0, factor: 1, key: 'hist.brexit2021', openSkies: true },
]

/** True if historic events replace the random fuel crises and recessions. */
export function historicActive(s: GameState): boolean {
  return s.settings.historicEvents
}

/** Fuel crises that start within `days` days (used by the best fuel buyer). */
export function fuelCrisisSoon(s: GameState, days: number): boolean {
  if (!s.settings.historicEvents) return false
  return HISTORIC.some((h) => {
    if (h.kind !== 'fuelCrisis' || s.historicDone.includes(h.id)) return false
    const d = dayOfDate(s, ...h.date)
    return d > s.day && d - s.day <= days
  })
}

/** Starts the historic events whose date has come. Events from before the start year are skipped. */
export function runHistoric(
  s: GameState,
  nid: (prefix: string) => string,
  news: (key: string, params?: Record<string, string | number>) => void,
) {
  for (const h of HISTORIC) {
    if (s.historicDone.includes(h.id)) continue
    if (h.openSkies ? !s.settings.openSkies : !s.settings.historicEvents) continue
    const start = dayOfDate(s, ...h.date)
    if (start > s.day) continue
    s.historicDone.push(h.id)
    if (h.key) news(h.key, h.kind === 'news' ? undefined : { until: s.day + h.days })
    if (h.kind === 'news') continue
    const e: ActiveEvent = { id: nid('e'), kind: h.kind, startDay: s.day, endDay: s.day + h.days, factor: h.factor, region: h.region }
    s.events.push(e)
  }
}

/** Marks events from before the start year as done, so they never fire. */
export function skipPastHistoric(s: GameState) {
  for (const h of HISTORIC) if (dayOfDate(s, ...h.date) < 0) s.historicDone.push(h.id)
}

/** EU member states (customs union) with the year they joined, and left. */
const EU_CUSTOMS: Record<string, [number, number?]> = {
  NL: [1958], BE: [1958], LU: [1958], FR: [1958], DE: [1958], IT: [1958], DK: [1973], IE: [1973], GB: [1973, 2021], GR: [1981],
  ES: [1986], PT: [1986], AT: [1995], FI: [1995], SE: [1995], PL: [2004], CZ: [2004], HU: [2004], SK: [2004], SI: [2004],
  EE: [2004], LV: [2004], LT: [2004], MT: [2004], CY: [2004], RO: [2007], BG: [2007], HR: [2013],
}

/** Duty free inside the EU was abolished on 1 July 1999: from then on a flight between two member states only sells at normal prices. */
export function noDutyFree(a: string, b: string, year: number): boolean {
  if (year < 1999.5) return false
  const inEu = (c: string) => {
    const m = EU_CUSTOMS[c]
    return !!m && year >= m[0] && (m[1] === undefined || year < m[1])
  }
  return inEu(a) && inEu(b)
}
