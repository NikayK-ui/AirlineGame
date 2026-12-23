import { AIRCRAFT, AIRPORTS, airport, availableNew } from './data'
import { NEW_COSTS, NEW_PRICES } from './balance'
import { distanceKm } from './geo'
import { AIRPORT_PAX, realDepartures } from './airportTraffic'
import { CLASSES, type AircraftType, type Airport, type Cabin, type Catering, type ClassKey, type ClassProduct, type Config, type GameState, type Ife, type PriceLevel, type SaleItem, type ShopItem } from './types'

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
/**
 * The game shows all money in euros at today's value (2020 price level), in every game year.
 * So a ticket in 1970 costs what that trip would cost in today's money. EUR_PER_USD converts the 2020-dollar data.
 */
export const EUR_PER_USD = 0.9

/**
 * Share of ticket revenue that goes to selling tickets: travel agent commission and booking systems. About 9% until
 * the mid-1990s; then airlines cut commissions and people start booking online, down to 3% from 2005.
 */
export function salesShare(s: GameState): number {
  if (!NEW_COSTS) return 0
  const y = yearFrac(s)
  return y <= 1995 ? 0.09 : y >= 2005 ? 0.03 : 0.09 - ((y - 1995) / 10) * 0.06
}

export function money2020(_s: GameState, usd2020: number): number {
  return usd2020 * EUR_PER_USD
}

/** New price in today's euros (the data has the price in dollars of the year the type came out). */
export function newPrice(t: AircraftType, _year: number): number {
  return ((t.price * 1e6) / cpi(t.from)) * EUR_PER_USD
}

/** The table holds all-in maintenance per flight hour; in the game it is scaled so that fuel, not maintenance,
 *  is the biggest running cost, like at a real airline. */
const MAINT_SCALE = 0.45

export function maintPerHour(t: AircraftType, _year: number): number {
  return (t.maint / cpi(t.from)) * EUR_PER_USD * MAINT_SCALE
}

/** Seat space per class relative to one economy seat. */
export const SPACE: Record<ClassKey, number> = { Y: 1, W: 1.5, J: 3, F: 5 }

export function cabinSpace(c: Cabin): number {
  return c.Y * SPACE.Y + c.W * SPACE.W + c.J * SPACE.J + c.F * SPACE.F
}

export function defaultCabin(t: AircraftType): Cabin {
  return { Y: t.seats, W: 0, J: 0, F: 0 }
}

export function defaultClassProduct(): ClassProduct {
  return { catering: 'none', cateringFree: true, ifeFree: true, wifiFree: true, newspapers: false, amenityKit: false }
}

export function defaultConfig(t: AircraftType): Config {
  return {
    cabin: defaultCabin(t),
    ife: 'none',
    wifi: false,
    dutyFree: false,
    product: { Y: defaultClassProduct(), W: defaultClassProduct(), J: defaultClassProduct(), F: defaultClassProduct() },
  }
}

// ---------- on-board product ----------

export const IFE_OPTIONS: Ife[] = ['none', 'audio', 'overhead', 'seatback', 'seatbackHd', 'streaming']
export const IFE_FROM: Record<Ife, number> = { none: 0, audio: 1960, overhead: 1965, seatback: 1990, seatbackHd: 2005, streaming: 2012 }
const IFE_SCORE: Record<Ife, number> = { none: 0, audio: 0.08, overhead: 0.15, seatback: 0.32, seatbackHd: 0.4, streaming: 0.28 }
const IFE_FEE: Record<Ife, number> = { none: 0, audio: 3, overhead: 4, seatback: 6, seatbackHd: 8, streaming: 5 }
export const WIFI_FROM = 2005

export const CATERING_OPTIONS: Catering[] = ['none', 'water', 'drinks', 'snack', 'sandwich', 'hotMeal', 'multiCourse', 'chef']
const CATERING_SCORE: Record<Catering, number> = { none: 0, water: 0.03, drinks: 0.08, snack: 0.14, sandwich: 0.2, hotMeal: 0.32, multiCourse: 0.42, chef: 0.5 }

/** Cost of one serving in 2020 dollars. */
function cateringCost(c: Catering, hours: number): number {
  switch (c) {
    case 'water': return 0.3
    case 'drinks': return 1.5
    case 'snack': return 3
    case 'sandwich': return 5
    case 'hotMeal': return 8 + 2 * hours
    case 'multiCourse': return 18 + 4 * hours
    case 'chef': return 35 + 6 * hours
    default: return 0
  }
}

/** Share of passengers that buys something when it is not free. */
const TAKE_RATE: Record<ClassKey, number> = { Y: 0.35, W: 0.3, J: 0.2, F: 0.15 }

/** One-off installation cost in current-year dollars. */
export function ifeInstallCost(s: GameState, ife: Ife, seats: number): number {
  switch (ife) {
    case 'audio': return money2020(s, 20_000)
    case 'overhead': return money2020(s, 60_000)
    case 'seatback': return money2020(s, 2_500 * seats)
    case 'seatbackHd': return money2020(s, 4_000 * seats)
    case 'streaming': return money2020(s, 250_000)
    default: return 0
  }
}

export function wifiInstallCost(s: GameState): number {
  return money2020(s, 300_000)
}

export interface ClassService {
  score: number // 0..1, can be negative when expectations are not met
  cost: number // per passenger, current-year dollars
  revenue: number // per passenger from paid items, current-year dollars
}

// ---------- buy on board (trolley) ----------

export const SALE_ITEMS: SaleItem[] = ['coffee', 'softDrinks', 'alcohol', 'snacks', 'meal']
export const PRICE_LEVELS: PriceLevel[] = ['low', 'normal', 'high']
/** Average spend per buyer at a normal price, in 2020 dollars, and the share of it that is cost. */
const SALE: Record<SaleItem, { spend: number; cost: number; rate: number }> = {
  coffee: { spend: 3, cost: 0.25, rate: 0.3 },
  softDrinks: { spend: 3, cost: 0.3, rate: 0.28 },
  alcohol: { spend: 7, cost: 0.35, rate: 0.14 },
  snacks: { spend: 4, cost: 0.4, rate: 0.22 },
  meal: { spend: 10, cost: 0.5, rate: 0.12 },
}
/** Cheaper sells more, dearer earns more per sale but fewer buy and passengers grumble a little. */
const PRICE: Record<PriceLevel, { rate: number; price: number; score: number }> = {
  low: { rate: 1.4, price: 0.75, score: 0.01 },
  normal: { rate: 1, price: 1, score: 0 },
  high: { rate: 0.6, price: 1.35, score: -0.015 },
}
/** How much more business and first class passengers spend than economy (they rarely buy). */
const SALE_CLASS: Record<ClassKey, number> = { Y: 1, W: 0.8, J: 0.25, F: 0.15 }

export interface SaleResult {
  item: SaleItem
  revenue: number // per passenger, current-year money
  cost: number
}

/** What each item on the trolley earns per passenger of this class on a flight of this length. */
export function menuSales(s: GameState, p: ClassProduct, cls: ClassKey, hours: number): SaleResult[] {
  const out: SaleResult[] = []
  const free = p.cateringFree ? CATERING_SCORE[p.catering] : 0
  const longer = Math.min(1.6, 0.4 + hours / 2.5)
  for (const item of SALE_ITEMS) {
    const level = p.menu?.[item]
    if (!level) continue
    const d = SALE[item]
    let rate = d.rate * PRICE[level].rate * SALE_CLASS[cls] * longer
    // Nobody pays for what is already handed out for free.
    if ((item === 'coffee' || item === 'softDrinks') && free >= CATERING_SCORE.drinks) rate *= 0.15
    if (item === 'snacks' && free >= CATERING_SCORE.snack) rate *= 0.2
    if (item === 'meal' && free >= CATERING_SCORE.hotMeal) rate *= 0.05
    if (item === 'meal' && hours < 1.5) rate *= 0.4
    rate = Math.min(0.9, rate)
    const spend = d.spend * PRICE[level].price
    out.push({ item, revenue: money2020(s, rate * spend), cost: money2020(s, rate * d.spend * d.cost) })
  }
  return out
}

// ---------- duty free shop ----------

export const SHOP_ITEMS: ShopItem[] = ['perfume', 'liquor', 'tobacco', 'watches', 'souvenirs']
/** Share of shop sales per item; souvenirs and toys sell better to holiday destinations. */
const SHOP_SHARE: Record<ShopItem, number> = { perfume: 0.35, liquor: 0.2, tobacco: 0.2, watches: 0.15, souvenirs: 0.1 }
/** Cigarettes left the trolley as smoking was banned and rules tightened. */
export const TOBACCO_UNTIL = 2010

export function shopItemAllowed(item: ShopItem, year: number): boolean {
  return item !== 'tobacco' || year < TOBACCO_UNTIL
}

/** Share (0..1+) of a full shop's sales that this plane's assortment brings in. */
export function shopShare(c: Config, year: number, holiday: boolean): number {
  if (!c.dutyFree) return 0
  let share = 0
  for (const item of SHOP_ITEMS) {
    if (!shopItemAllowed(item, year) || c.shop?.[item] === false) continue
    share += SHOP_SHARE[item] * (item === 'souvenirs' && holiday ? 1.8 : 1)
  }
  return share
}

/** What the on-board product of one class is worth to passengers, and what it costs and earns per passenger. */
/** The chef menu and the multi-course menu need your own catering kitchen. Without it they are served as a hot meal. */
export function servedCatering(c: Catering, kitchen: boolean): Catering {
  return !kitchen && (c === 'chef' || c === 'multiCourse') ? 'hotMeal' : c
}

/** kitchen: the meals come from your own catering kitchen (a little cheaper and better). Leave it out for a plan
 *  view that ignores where the plane flies. */
export function classService(s: GameState, c: Config, cls: ClassKey, hours: number, kitchen?: boolean): ClassService {
  const p0 = c.product[cls]
  const p = kitchen === undefined ? p0 : { ...p0, catering: servedCatering(p0.catering, kitchen) }
  const take = TAKE_RATE[cls]
  let score = 0
  let cost = 0
  let revenue = 0
  // Food and drink
  const cc = cateringCost(p.catering, hours) * (kitchen ? 0.95 : 1)
  const cs = CATERING_SCORE[p.catering] * (kitchen ? 1.1 : 1)
  if (p.catering !== 'none') {
    if (p.cateringFree) {
      score += cs
      cost += cc
    } else {
      score += cs * 0.35
      cost += cc * take * 1.15 // what is sold plus some waste
      revenue += cc * 1.8 * take
    }
  }
  // Entertainment
  if (c.ife !== 'none') {
    cost += 0.5 * hours
    if (p.ifeFree) score += IFE_SCORE[c.ife]
    else {
      score += IFE_SCORE[c.ife] * 0.4
      revenue += IFE_FEE[c.ife] * take
    }
  }
  if (c.wifi) {
    if (p.wifiFree) {
      score += 0.15
      cost += 2
    } else {
      score += 0.05
      revenue += 8 * take * 0.5
    }
  }
  if (p.newspapers) {
    score += 0.04
    cost += 1
  }
  if (p.amenityKit) {
    score += cls === 'Y' ? 0.03 : 0.07
    cost += cls === 'Y' ? 3 : 8
  }
  // The trolley: a bit of choice is appreciated, high prices a little less.
  for (const item of SALE_ITEMS) {
    const level = p.menu?.[item]
    if (level) score += 0.015 + PRICE[level].score
  }
  // Expectations grow with flight length and class.
  const freeFood = p.cateringFree ? CATERING_SCORE[p.catering] : CATERING_SCORE[p.catering] * 0.35
  if (hours > 3 && freeFood < 0.14) score -= 0.2
  if (hours > 6 && c.ife === 'none') score -= 0.2
  if ((cls === 'J' || cls === 'F') && hours > 2 && !(p.cateringFree && CATERING_SCORE[p.catering] >= 0.32)) score -= 0.25
  if (cls === 'F' && !(p.cateringFree && CATERING_SCORE[p.catering] >= 0.42)) score -= 0.2
  if (hours < 1.5) score = Math.min(score, 0.5)
  let menuRev = 0
  let menuCost = 0
  for (const m of menuSales(s, p, cls, hours)) {
    menuRev += m.revenue
    menuCost += m.cost
  }
  return { score: Math.max(-0.5, Math.min(1, score)), cost: money2020(s, cost) + menuCost, revenue: money2020(s, revenue) + menuRev }
}

/** Seat-weighted service score and costs of a whole configuration. */
export function configService(s: GameState, c: Config, hours: number): ClassService {
  let seats = 0
  const out = { score: 0, cost: 0, revenue: 0 }
  for (const k of CLASSES) {
    const n = c.cabin[k]
    if (n <= 0) continue
    const v = classService(s, c, k, hours)
    out.score += v.score * n
    out.cost += v.cost * n
    out.revenue += v.revenue * n
    seats += n
  }
  if (seats) {
    out.score /= seats
    out.cost /= seats
    out.revenue /= seats
  }
  return out
}

const HOLIDAY = new Set(['ES', 'PT', 'GR', 'TR', 'HR', 'CY', 'MT', 'EG', 'TN', 'MA', 'MX', 'DO', 'CU', 'JM', 'BS', 'BB', 'AW', 'CW', 'TH', 'MV', 'MU', 'SC', 'CV', 'BG', 'ME', 'AL'])

export function isHolidayAirport(a: Airport): boolean {
  return HOLIDAY.has(a.country)
}

/** Duty-free margin per passenger: more on holiday flights and longer flights. */
export function dutyFreePerPax(s: GameState, holiday: boolean, hours: number, taxed = false): number {
  const sales = (holiday ? 14 : 5) * Math.min(1, hours / 2) * (taxed ? 0.45 : 1)
  return money2020(s, sales * 0.45)
}

/** Standard turnaround for a type in minutes; bigger aircraft need longer on the ground. */
export function standardTurnaround(t: AircraftType): number {
  return Math.min(150, Math.max(30, Math.round((25 + (t.seats || (t.payload ?? 0) / 300) * 0.14) / 5) * 5))
}

/** Gate fee per departure in current-year dollars, before terminal discount. */
export function gateFee(s: GameState, a: Airport, seats: number): number {
  return money2020(s, (a.size === 'L' ? 600 : 200) + seats * 1.5)
}

/** Fixed maintenance cost per day for having a type in the fleet (spares, tooling, trained engineers). */
export function typeBaseMaintPerDay(s: GameState, t: AircraftType): number {
  return money2020(s, 1000 + (t.seats || (t.payload ?? 0) / 300) * 8)
}

/** Per-plane maintenance discount for fleet commonality: up to 30% with 10+ of a type. */
export function commonalityDiscount(count: number): number {
  return 0.3 * Math.min(1, Math.max(0, count - 1) / 9)
}

export function totalSeats(c: Cabin): number {
  return c.Y + c.W + c.J + c.F
}

const CLASS_FARE: Record<ClassKey, number> = { Y: 1, W: 1.6, J: 3.5, F: 6 }
export const CLASS_SHARE: Record<ClassKey, number> = { Y: 0.8, W: 0.08, J: 0.09, F: 0.03 }
/** On long flights more travellers want a premium seat and they pay relatively more for it (a flat bed matters on a
 *  night flight, not on a hop to London). Full effect from 6,000 km, none below 2,000 km. */
const LONG_FARE: Record<ClassKey, number> = { Y: 1, W: 2, J: 5.5, F: 9 }
const LONG_SHARE: Record<ClassKey, number> = { Y: 0.74, W: 0.09, J: 0.13, F: 0.04 }
function longHaul(distance: number): number {
  return Math.max(0, Math.min(1, (distance - 2000) / 4000))
}
export function classFare(cls: ClassKey, distance: number): number {
  const k = longHaul(distance)
  return CLASS_FARE[cls] + (LONG_FARE[cls] - CLASS_FARE[cls]) * k
}
export function classShare(cls: ClassKey, distance: number): number {
  const k = longHaul(distance)
  return CLASS_SHARE[cls] + (LONG_SHARE[cls] - CLASS_SHARE[cls]) * k
}
export const ELASTICITY: Record<ClassKey, number> = { Y: 1.6, W: 1.2, J: 0.9, F: 0.7 }
/** Highest fare travellers accept, as a share above the normal fare: 20%, plus up to 50% more with full service. */
export const PRICE_CAP_BASE = 0.2
export const PRICE_CAP_SERVICE = 0.5
/** Share of would-be travellers still booking at that fare, and how sharply it falls past it. */
export const PRICE_CAP_KEEP = 0.97
export const PRICE_CAP_EXP = 7
/** Extra price sensitivity for fares above the reference fare. */
export const ABOVE_REF = 1.6

/** Reference one-way fare in current-year dollars. */
/** Flying used to be far more expensive in real terms; fares fall towards today's level by 1990. */
function fareEra(year: number): number {
  return 1 + Math.max(0, (1990 - year) / 40) * 1.2
}

/** Fare level by continent: flying in Africa and South America costs much more per km (little competition, high
 *  costs), Asia has many cheap airlines. A route uses the average of its two ends. */
const REGION_FARE: Record<string, number> = { AF: 2.0, SA: 1.3, OC: 1.0, NA: 0.93, EU: 0.93, AS: 0.9, AN: 1 }

export function regionFare(from?: string, to?: string): number {
  if (!from || !to) return 1
  return ((REGION_FARE[airport(from).continent] ?? 1) + (REGION_FARE[airport(to).continent] ?? 1)) / 2
}

/** Overall level of normal fares: lowered so that a fare at the top of what travellers accept (+20%) earns about what
 *  the normal fare used to (Nikay, 2026-12-17). */
export const FARE_LEVEL = NEW_PRICES ? 0.95 : 1

export function refFare(s: GameState, distance: number, cls: ClassKey, from?: string, to?: string): number {
  return Math.round(FARE_LEVEL * money2020(s, 40 + 0.12 * Math.pow(distance, 0.9)) * fareEra(yearFrac(s)) * classFare(cls, distance) * regionFare(from, to))
}

export function defaultPrices(s: GameState, distance: number, from?: string, to?: string): Cabin {
  return { Y: refFare(s, distance, 'Y', from, to), W: refFare(s, distance, 'W', from, to), J: refFare(s, distance, 'J', from, to), F: refFare(s, distance, 'F', from, to) }
}

const CONTINENT_WEALTH: Record<string, number> = { EU: 1, NA: 1, OC: 0.9, AS: 0.75, SA: 0.6, AF: 0.45, AN: 0.05 }

/** Size of an airport for demand: real traffic for the busier airports, else by category. */
export function airportScale(a: Airport): number {
  const pax = AIRPORT_PAX[a.iata]
  if (pax !== undefined) return 100 * Math.min(1.8, Math.max(0.2, Math.pow(pax / 35, 0.5)))
  return a.size === 'L' ? 28 : 12
}

/** How far an emerging region had grown towards its 2019 traffic in a given year (1 for Europe, North America and
 *  Oceania, whose growth the general growth curve already covers). Asia, South America and Africa grew much faster. */
function catchUp(a: Airport, year: number): number {
  if (a.continent !== 'AS' && a.continent !== 'SA' && a.continent !== 'AF') return 1
  return 0.4 + 0.6 * Math.min(1, Math.max(0, (year - 1960) / 60))
}

function weight(a: Airport, year: number): number {
  // Real traffic already shows how rich a place is, so wealth only counts for airports without real numbers.
  const real = AIRPORT_PAX[a.iata] !== undefined
  const wealth = real ? 1 : (CONTINENT_WEALTH[a.continent] ?? 0.6)
  return airportScale(a) * wealth * catchUp(a, year)
}

/** Countries where flying is the normal way to travel at home: islands, huge distances or poor roads and rail. */
const FLYING_COUNTRIES = new Set(['ID', 'PH', 'BR', 'IN', 'AU', 'NZ', 'CO', 'PE', 'MX', 'CL', 'AR', 'NG', 'KE', 'TZ', 'ET', 'ZA', 'VN', 'MY', 'CA', 'RU', 'NO', 'KZ', 'EC', 'BO', 'VE', 'CD', 'AO', 'MZ', 'MG', 'PK', 'SA', 'IR', 'DZ', 'GR', 'TR', 'JP', 'CN', 'US'])

/** Domestic trips: no border or visa, and in many big countries flying is the only fast way. */
function domesticFactor(a: Airport, b: Airport): number {
  if (a.country !== b.country) return 1
  if (a.country === 'US' || a.country === 'CN') return 1.15 // already large in the airport numbers
  return FLYING_COUNTRIES.has(a.country) ? 2.6 : 1.2
}

function distanceFactor(d: number): number {
  if (d < 150) return 0.1
  if (d < 800) return 0.1 + (0.9 * (d - 150)) / 650
  // Long-haul markets between big cities stay busy; only very long trips thin out.
  if (d <= 5000) return 1
  return 1 / (1 + (d - 5000) / 9000)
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

/** Overall size of the demand; tuned with the bot test runs. */
const DEMAND_K = 0.21

/** Total market demand per day per direction for a class, before market share. */
export function marketDemand(s: GameState, fromIata: string, toIata: string, distance: number, cls: ClassKey): number {
  const a = airport(fromIata)
  const b = airport(toIata)
  const year = yearFrac(s)
  let d = DEMAND_K * weight(a, year) * weight(b, year) * domesticFactor(a, b) * distanceFactor(distance) * growth(year)
  d *= season(s.day % DAYS_PER_YEAR, a, b)
  for (const e of s.events) {
    if (e.kind === 'recession' && (!e.region || inRegion(a, e.region) || inRegion(b, e.region))) d *= cls === 'Y' ? e.factor : e.factor * 0.85
    if (e.kind === 'boom' && e.region) {
      if (inRegion(a, e.region) || inRegion(b, e.region)) d *= e.factor
    }
  }
  return d * classShare(cls, distance)
}

export function inRegion(a: Airport, r: { lat: number; lon: number; radius: number }): boolean {
  const dLat = (a.lat - r.lat) * 111
  const dLon = (a.lon - r.lon) * 111 * Math.cos((r.lat * Math.PI) / 180)
  return Math.sqrt(dLat * dLat + dLon * dLon) <= r.radius
}

/** Share of the travellers who chose you that still book at your fare. Up to the most travellers will pay (20% over
 *  normal, more with good service on board) almost all of them do (97% at that mark), so profit rises slowly up to it;
 *  past it they drop out fast: about 85% at 1.25x that mark-up, 60% at 1.5x, nearly nobody at 2x. */
export function bookingWillingness(price: number, ref: number, cls: ClassKey, service = 0): number {
  if (!NEW_PRICES) return 1
  const room = PRICE_CAP_BASE + PRICE_CAP_SERVICE * Math.max(0, service) * (cls === 'Y' ? 1 : 1.5)
  const x = Math.max(0, price / ref - 1) / room
  return Math.pow(PRICE_CAP_KEEP, Math.pow(x, PRICE_CAP_EXP))
}

/** How attractive an airline's offer on a route is to travellers (about 1 for a normal offer): price, frequency,
 *  quality, service and reputation. Used to split a route's travellers between all airlines that fly it. */
export function attractiveness(price: number, ref: number, cls: ClassKey, quality: number, weeklyFlights: number, service = 0, reputation = 50): number {
  // Good service lets you charge more: it raises the price passengers accept.
  ref *= 1 + 0.2 * service * (cls === 'Y' ? 1 : 1.5)
  quality *= 0.9 + 0.2 * service
  // Above the normal fare people drop out faster: they take another airline, the train or stay at home.
  const r = ref / Math.max(1, price)
  let priceFactor = Math.pow(r, r < 1 ? ELASTICITY[cls] * ABOVE_REF : ELASTICITY[cls])
  const freqFactor = Math.min(1.2, 0.55 + 0.45 * Math.log10(1 + weeklyFlights))
  const rep = 0.7 + 0.6 * (reputation / 100)
  return priceFactor * freqFactor * quality * rep
}

/** Travellers who fly none of the airlines on a route (train, car, staying home), as a weight next to the airlines'
 *  attractiveness. Small: the airlines on the route are the market's real choices, so with a normal product nearly
 *  the whole market flies. Only when the offer on the route is poor (high fares, few flights, weak product) do
 *  travellers stay away: the airlines' total attractiveness is then measured against `marketFloor`. */
export function outsideWeight(_s: GameState): number {
  return 0.05
}

/** What a normal offer is worth (attractiveness about 1, a bit more in harder games). When all airlines on a route
 *  together offer less than this, only that part of the market flies. */
export function marketFloor(s: GameState): number {
  return 1 + 0.02 * s.settings.difficulty
}

/** Share of the market this airline wins, from 0 to ~1, if it were alone on the route. */
export function marketShare(s: GameState, price: number, ref: number, cls: ClassKey, quality: number, weeklyFlights: number, service = 0, reputation = s.reputation): number {
  const competition = 0.6 - 0.03 * s.settings.difficulty
  return Math.min(1, competition * attractiveness(price, ref, cls, quality, weeklyFlights, service, reputation))
}

/** Ticket income multiplier for difficulty 0 (x1.6) to 10 (x1). */
export function revenueMultiplier(s: GameState): number {
  return (1.6 - 0.06 * s.settings.difficulty) * 0.88
}

export function fuelPricePerKg(s: GameState): number {
  let p = money2020(s, 0.85) * (s.fuelIndex ?? 1)
  for (const e of s.events) if (e.kind === 'fuelCrisis') p *= e.factor
  return p
}

/** The plane a new airline is built around: the newest Boeing 737 on sale in the start year (cheapest of the newest
 *  generation). Before the 737 existed: the newest airliner of 60-190 seats with some range. */
export function starterType(year: number): AircraftType {
  const avail = AIRCRAFT.filter((t) => !t.freighter && t.seats > 0 && availableNew(t, year))
  let c = avail.filter((t) => t.name.startsWith('Boeing 737'))
  if (!c.length) c = avail.filter((t) => t.seats >= 60 && t.seats <= 190 && t.range >= 1500)
  if (!c.length) c = avail
  const newest = Math.max(...c.map((t) => t.from))
  c = c.filter((t) => t.from >= newest - 2)
  return c.sort((a, b) => newPrice(a, year) - newPrice(b, year))[0]
}

/** How big the home market of a base is: travellers per day (economy, one direction) to its 10 biggest destinations
 *  within 3,500 km, in a given year. Used to give small bases more pocket money at the start. */
export function homeMarket(year: number, iata: string): number {
  const s = { settings: { startYear: year }, day: 182, events: [] } as unknown as GameState
  const h = airport(iata)
  const list: number[] = []
  for (const a of AIRPORTS) {
    if (a.iata === iata) continue
    const d = distanceKm(h.lat, h.lon, a.lat, a.lon)
    if (d < 300 || d > 3500) continue
    list.push(marketDemand(s, iata, a.iata, d, 'Y'))
  }
  return list.sort((x, y) => y - x).slice(0, 10).reduce((v, x) => v + x, 0)
}

/** Small home markets get more pocket money: x0.5 at the biggest hubs up to x8 at the smallest bases. */
export function pocketFactor(year: number, iata?: string): number {
  if (!iata) return 1
  return Math.min(8, Math.max(0.5, Math.pow(3000 / Math.max(1, homeMarket(year, iata)), 0.7)))
}

/** Starter discount on the first plane. */
export const STARTER_DISCOUNT = 0.2

/** Pocket money left after buying the starter plane, for losses in the first days: 3.7% of the starter price at
 *  difficulty 0 down to 1.2% at 10 (EUR 0.5M at difficulty 5 in 1970), times the home-market factor. */
export function pocketMoney(difficulty: number, year: number, iata?: string): number {
  return starterPrice(year) * (0.037 - 0.0025 * difficulty) * pocketFactor(year, iata)
}

/** The most the first plane costs: the newest 737 with the starter discount. */
export function starterPrice(year: number, _difficulty?: number): number {
  return newPrice(starterType(year), year) * (1 - STARTER_DISCOUNT)
}

/** Enough to buy the newest 737 with the starter discount, plus a little pocket money. Nothing more: you grow from what that plane earns. */
export function startCash(year: number, difficulty: number, homeIata?: string): number {
  return starterPrice(year, difficulty) + pocketMoney(difficulty, year, homeIata)
}

/** Longest real runway; a typical length by size where it is unknown. */
export function runwayOf(a: Airport): number {
  return a.runway ?? (a.size === 'L' ? 3500 : 2400)
}

/** Slots a week: what the airport really handles, with a minimum so small airports still have room to grow. */
export function weeklySlots(a: Airport): number {
  return Math.max(a.size === 'L' ? 600 : 250, Math.round(realDepartures(a.iata) / 50) * 50)
}

export function blockHours(t: AircraftType, distance: number): number {
  return distance / (t.speed * 0.9) + 0.5
}
