import { airport } from './data'
import type { AircraftType, Airport, Cabin, Catering, ClassKey, Config, GameState, Ife } from './types'

/** Approximate US consumer price index relative to 2020 (=1). */
const CPI: [number, number][] = [
  [1930, 0.065], [1940, 0.054], [1950, 0.093], [1960, 0.114], [1970, 0.15], [1980, 0.318],
  [1990, 0.503], [2000, 0.665], [2010, 0.845], [2020, 1.0], [2030, 1.25], [2050, 1.85],
]

export function cpi(year: number): number {
  if (year <= CPI[0][0]) return CPI[0][1]
  for (let i = 1; i < CPI.length; i++) {
    const [y1, v1] = CPI[i]
    if (year <= y1) {
      const [y0, v0] = CPI[i - 1]
      return v0 + ((v1 - v0) * (year - y0)) / (y1 - y0)
    }
  }
  return CPI[CPI.length - 1][1]
}

export const DAYS_PER_YEAR = 365

export function yearOf(s: GameState): number {
  return s.settings.startYear + Math.floor(s.day / DAYS_PER_YEAR)
}

export function yearFrac(s: GameState): number {
  return s.settings.startYear + s.day / DAYS_PER_YEAR
}

/** Converts 2020 dollars to dollars of the current game year. */
export function money2020(s: GameState, usd2020: number): number {
  return usd2020 * cpi(yearFrac(s))
}

/** New price in current-year dollars. */
export function newPrice(t: AircraftType, year: number): number {
  return t.price * 1e6 * (cpi(year) / cpi(t.from))
}

export function maintPerHour(t: AircraftType, year: number): number {
  return t.maint * (cpi(year) / cpi(t.from))
}

/** Seat space per class relative to one economy seat. */
export const SPACE: Record<ClassKey, number> = { Y: 1, W: 1.5, J: 3, F: 5 }

export function cabinSpace(c: Cabin): number {
  return c.Y * SPACE.Y + c.W * SPACE.W + c.J * SPACE.J + c.F * SPACE.F
}

export function defaultCabin(t: AircraftType): Cabin {
  return { Y: t.seats, W: 0, J: 0, F: 0 }
}

export function defaultConfig(t: AircraftType): Config {
  return { cabin: defaultCabin(t), ife: 'none', catering: 'none', newspapers: false, wifi: false }
}

// ---------- on-board product ----------

export const IFE_FROM: Record<Ife, number> = { none: 0, overhead: 1965, seatback: 1990, streaming: 2012 }
export const WIFI_FROM = 2005
export const IFE_OPTIONS: Ife[] = ['none', 'overhead', 'seatback', 'streaming']
export const CATERING_OPTIONS: Catering[] = ['none', 'snack', 'meal', 'premium']

/** One-off installation cost in current-year dollars. */
export function ifeInstallCost(s: GameState, ife: Ife, seats: number): number {
  if (ife === 'overhead') return money2020(s, 60_000)
  if (ife === 'seatback') return money2020(s, 2_500 * seats)
  if (ife === 'streaming') return money2020(s, 250_000)
  return 0
}

export function wifiInstallCost(s: GameState): number {
  return money2020(s, 300_000)
}

/** Service cost per passenger per flight in current-year dollars. */
export function serviceCostPerPax(s: GameState, c: Config, hours: number): number {
  let v = 0
  if (c.catering === 'snack') v += 3
  if (c.catering === 'meal') v += 8 + 2 * hours
  if (c.catering === 'premium') v += 16 + 4 * hours
  if (c.newspapers) v += 1
  if (c.wifi) v += 2
  if (c.ife !== 'none') v += 0.5 * hours
  return money2020(s, v)
}

/** Quality of the on-board product from 0 (nothing) to about 1, taking flight length into account. */
export function serviceScore(c: Config, hours: number): number {
  let v = 0
  v += { none: 0, overhead: 0.15, seatback: 0.35, streaming: 0.3 }[c.ife]
  v += { none: 0, snack: 0.15, meal: 0.35, premium: 0.45 }[c.catering]
  if (c.newspapers) v += 0.05
  if (c.wifi) v += 0.15
  // Passengers expect more on long flights.
  if (hours > 3 && (c.catering === 'none' || c.catering === 'snack')) v -= 0.25
  if (hours > 6 && c.ife === 'none') v -= 0.2
  if (hours < 1.5) v = Math.min(v, 0.5)
  return Math.max(-0.4, Math.min(1, v))
}

/** Standard turnaround for a type in minutes; bigger aircraft need longer on the ground. */
export function standardTurnaround(t: AircraftType): number {
  return Math.min(150, Math.max(30, Math.round((25 + t.seats * 0.14) / 5) * 5))
}

/** Gate fee per departure in current-year dollars, before terminal discount. */
export function gateFee(s: GameState, a: Airport, seats: number): number {
  return money2020(s, (a.size === 'L' ? 600 : 200) + seats * 1.5)
}

/** Fixed maintenance cost per day for having a type in the fleet (spares, tooling, trained engineers). */
export function typeBaseMaintPerDay(s: GameState, t: AircraftType): number {
  return money2020(s, 1000 + t.seats * 8)
}

/** Per-plane maintenance discount for fleet commonality: up to 30% with 10+ of a type. */
export function commonalityDiscount(count: number): number {
  return 0.3 * Math.min(1, Math.max(0, count - 1) / 9)
}

export function totalSeats(c: Cabin): number {
  return c.Y + c.W + c.J + c.F
}

const CLASS_FARE: Record<ClassKey, number> = { Y: 1, W: 1.6, J: 3.5, F: 6 }
const CLASS_SHARE: Record<ClassKey, number> = { Y: 0.8, W: 0.08, J: 0.09, F: 0.03 }
const ELASTICITY: Record<ClassKey, number> = { Y: 1.6, W: 1.2, J: 0.9, F: 0.7 }

/** Reference one-way fare in current-year dollars. */
/** Flying used to be far more expensive in real terms; fares fall towards today's level by 1990. */
function fareEra(year: number): number {
  return 1 + Math.max(0, (1990 - year) / 40) * 1.2
}

export function refFare(s: GameState, distance: number, cls: ClassKey): number {
  return Math.round(money2020(s, 40 + 0.12 * Math.pow(distance, 0.9)) * fareEra(yearFrac(s)) * CLASS_FARE[cls])
}

export function defaultPrices(s: GameState, distance: number): Cabin {
  return { Y: refFare(s, distance, 'Y'), W: refFare(s, distance, 'W'), J: refFare(s, distance, 'J'), F: refFare(s, distance, 'F') }
}

const CONTINENT_WEALTH: Record<string, number> = { EU: 1, NA: 1, OC: 0.9, AS: 0.75, SA: 0.6, AF: 0.45, AN: 0.05 }

function weight(a: Airport, year: number): number {
  const base = a.size === 'L' ? 100 : 12
  let w = CONTINENT_WEALTH[a.continent] ?? 0.6
  // Emerging regions catch up over time.
  if (a.continent === 'AS' || a.continent === 'SA' || a.continent === 'AF') {
    w *= 0.7 + 0.3 * Math.min(1, Math.max(0, (year - 1960) / 60))
  }
  return base * w
}

function distanceFactor(d: number): number {
  if (d < 150) return 0.1
  if (d < 800) return 0.1 + (0.9 * (d - 150)) / 650
  if (d <= 3000) return 1
  return 1 / (1 + (d - 3000) / 6000)
}

/** Overall growth of air travel. */
function growth(year: number): number {
  return 0.25 + 0.75 * Math.min(1.3, Math.max(0, (year - 1940) / 80))
}

/** Season factor for a given day of the year (holidays). */
function season(dayOfYear: number, a: Airport, b: Airport): number {
  const month = Math.floor(dayOfYear / 30.5)
  const north = (a.lat + b.lat) / 2 > 0
  const summer = north ? month >= 5 && month <= 7 : month === 11 || month <= 1
  const xmas = month === 11
  return 1 + (summer ? 0.18 : 0) + (xmas ? 0.08 : 0) - (!summer && (month === 0 || month === 1 || month === 10) ? 0.1 : 0)
}

/** Total market demand per day per direction for a class, before market share. */
export function marketDemand(s: GameState, fromIata: string, toIata: string, distance: number, cls: ClassKey): number {
  const a = airport(fromIata)
  const b = airport(toIata)
  const year = yearFrac(s)
  let d = 0.3 * weight(a, year) * weight(b, year) * distanceFactor(distance) * growth(year)
  d *= season(s.day % DAYS_PER_YEAR, a, b)
  for (const e of s.events) {
    if (e.kind === 'recession') d *= cls === 'Y' ? e.factor : e.factor * 0.85
    if (e.kind === 'boom' && e.region) {
      if (inRegion(a, e.region) || inRegion(b, e.region)) d *= e.factor
    }
  }
  return d * CLASS_SHARE[cls]
}

export function inRegion(a: Airport, r: { lat: number; lon: number; radius: number }): boolean {
  const dLat = (a.lat - r.lat) * 111
  const dLon = (a.lon - r.lon) * 111 * Math.cos((r.lat * Math.PI) / 180)
  return Math.sqrt(dLat * dLat + dLon * dLon) <= r.radius
}

/** Share of the market this airline wins, from 0 to ~1. */
export function marketShare(s: GameState, price: number, ref: number, cls: ClassKey, quality: number, weeklyFlights: number, service = 0): number {
  // Good service lets you charge more: it raises the price passengers accept.
  ref *= 1 + 0.2 * service * (cls === 'Y' ? 1 : 1.5)
  quality *= 0.9 + 0.2 * service
  const priceFactor = Math.pow(ref / Math.max(1, price), ELASTICITY[cls])
  const freqFactor = Math.min(1.2, 0.55 + 0.45 * Math.log10(1 + weeklyFlights))
  const competition = 0.6 - 0.03 * s.settings.difficulty
  const rep = 0.7 + 0.6 * (s.reputation / 100)
  return Math.min(1, competition * priceFactor * freqFactor * quality * rep)
}

/** Ticket income multiplier for difficulty 0 (x2) to 10 (x1). */
export function revenueMultiplier(s: GameState): number {
  return 2 - 0.1 * s.settings.difficulty
}

export function fuelPricePerKg(s: GameState): number {
  let p = money2020(s, 0.6)
  for (const e of s.events) if (e.kind === 'fuelCrisis') p *= e.factor
  return p
}

export function startCash(year: number, difficulty: number): number {
  return (60 - 3.5 * difficulty) * 1e6 * cpi(year)
}

export function runwayOf(a: Airport): number {
  return a.size === 'L' ? 3500 : 2400
}

export function weeklySlots(a: Airport): number {
  return a.size === 'L' ? 1500 : 250
}

export function blockHours(t: AircraftType, distance: number): number {
  return distance / (t.speed * 0.9) + 0.5
}
