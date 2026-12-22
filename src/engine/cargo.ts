import { aircraft } from './data'
import { CLASSES, type AircraftType, type GameState, type Plane, type Route } from './types'
import { inRegion, marketDemand, money2020 } from './economy'
import { airport } from './data'

// Assumptions, also used for the researched table in /mnt/project-files/data/vracht_buik.xlsx
const PAX_KG = 100 // passenger with checked bag
const BAG_M3 = 0.06 // hold volume taken by bags per passenger
const LOADABLE = 0.7 // share of a hold you can actually fill
const DENSITY = 160 // kg per m3 of average air cargo

/** "Seat equivalent" size of a type, so freighters can use the same cost formulas. */
export function sizeOf(t: AircraftType): number {
  // A freighter costs about as much to run as a passenger jet of similar size: ~300 kg payload per seat.
  return t.seats || Math.round((t.payload ?? 0) / 300)
}

export function isFreighter(p: Plane): boolean {
  return !!p.freighter || !!aircraft(p.typeId).freighter
}

function fuelKg(t: AircraftType, km: number): number {
  return t.fuel * (km / t.speed + 0.75)
}

/** Belly cargo (kg) one passenger flight can carry with all its seats filled, without passing the MTOW. */
export function bellyKg(t: AircraftType, seats: number, km: number): number {
  if (!t.hold || !t.mtow || !t.oew) return 0
  const vol = Math.max(0, t.hold - BAG_M3 * seats) * LOADABLE * DENSITY
  const weight = t.mtow - t.oew - seats * PAX_KG - fuelKg(t, km)
  return Math.max(0, Math.min(vol, weight))
}

/** Cargo (kg) one flight of this plane can carry over this distance. */
export function flightCargoKg(p: Plane, km: number): number {
  const t = aircraft(p.typeId)
  if (t.freighter) return t.payload ?? 0
  if (p.freighter) {
    const conv = t.convert
    return conv ? Math.min(conv.payload, conv.volume * LOADABLE * DENSITY) : 0
  }
  const seats = CLASSES.reduce((v, c) => v + p.config.cabin[c], 0)
  return bellyKg(t, seats, km)
}

/** Daily cargo demand in kg per direction between two airports. Long routes and big cities carry more freight. */
export function cargoDemand(s: GameState, from: string, to: string, distance: number): number {
  let pax = 0
  for (const c of CLASSES) pax += marketDemand(s, from, to, distance, c)
  let kg = pax * 60 * Math.min(1, 0.1 + distance / 2500) * (1 + distance / 3000)
  // Recessions hit freight harder than passengers.
  for (const e of s.events) {
    if (e.kind === 'recession' && (!e.region || inRegion(airport(from), e.region) || inRegion(airport(to), e.region))) kg *= e.factor
  }
  return kg
}

// ---------- special cargo ----------
// Outsize and heavy pieces (machines, engines, cars), live animals, pharmaceuticals at controlled temperatures,
// dangerous goods and valuables need a main deck with a big cargo door, special handling and care. Only big freighters
// carry them, and they pay far more per kg than general freight.

/** Smallest payload (kg) of a freighter that takes special cargo (pharma, animals, dangerous goods): the 767-300F
 *  class and bigger. Outsize pieces need the biggest freighters (747F, 777F, MD-11F, An-124 and the like). */
export const SPECIAL_MIN_PAYLOAD = 50_000
export const OUTSIZE_MIN_PAYLOAD = 90_000
/** Share of special cargo that is outsize. */
export const OUTSIZE_SHARE = 0.4
/** Special cargo per kg pays this many times the general rate. */
export const SPECIAL_RATE = 2

/** Payload of a freighter (built or converted), 0 for a passenger plane. */
function freighterPayload(p: Plane): number {
  const t = aircraft(p.typeId)
  if (t.freighter) return t.payload ?? 0
  if (p.freighter && t.convert) return Math.min(t.convert.payload, t.convert.volume * LOADABLE * DENSITY)
  return 0
}

/** What special cargo a plane takes: 0 none, 1 special, 2 special and outsize. */
export function specialLevel(p: Plane): 0 | 1 | 2 {
  const kg = freighterPayload(p)
  return kg >= OUTSIZE_MIN_PAYLOAD ? 2 : kg >= SPECIAL_MIN_PAYLOAD ? 1 : 0
}

export function typeSpecialLevel(t: AircraftType): 0 | 1 | 2 {
  const kg = t.freighter ? t.payload ?? 0 : 0
  return kg >= OUTSIZE_MIN_PAYLOAD ? 2 : kg >= SPECIAL_MIN_PAYLOAD ? 1 : 0
}

/** Daily special cargo in kg per direction: a slice of the freight market, mostly on long routes. */
export function specialDemand(s: GameState, from: string, to: string, distance: number): number {
  return cargoDemand(s, from, to, distance) * 0.13 * Math.min(1, distance / 4000)
}

/** Market rate per kg. */
export function refCargoRate(s: GameState, distance: number): number {
  return money2020(s, 0.4 + 0.00025 * distance)
}

/** Share of the freight market you win: price, frequency and punctuality count, service does not. */
export function cargoShare(s: GameState, price: number, ref: number, weekly: number, onTime: number): number {
  const priceFactor = Math.pow(ref / Math.max(0.01, price), 1.3)
  const freq = Math.min(1.2, 0.55 + 0.45 * Math.log10(1 + weekly))
  const competition = 0.6 - 0.03 * s.settings.difficulty
  return Math.min(1, competition * priceFactor * freq * (0.6 + 0.4 * onTime))
}

/** Handling cost per kg. */
export function cargoHandling(s: GameState): number {
  return money2020(s, 0.12)
}

// ---------- cargo division ----------

export const CARGO_DIVISION_PLANES = 25

export function cargoDivisionCost(s: GameState): number {
  return money2020(s, 5_000_000)
}

/** Conversion of an old passenger plane to a freighter: cost, days, or the reason it cannot be done. */
export function conversionInfo(s: GameState, p: Plane, year: number, ageYears: number): { cost: number; days: number; problem: string | null } {
  const t = aircraft(p.typeId)
  const c = t.convert
  if (!c || t.freighter) return { cost: 0, days: 0, problem: 'err.noConversion' }
  const cost = money2020(s, c.cost * 1e6)
  let problem: string | null = null
  if (p.freighter) problem = 'err.alreadyFreighter'
  else if (!s.cargoDivision) problem = 'err.needCargoDivision'
  else if (year < c.from) problem = 'err.conversionFrom'
  else if (ageYears < 10) problem = 'err.conversionAge'
  else if (p.status !== 'active' && p.status !== 'reserve') problem = 'err.notActive'
  return { cost, days: c.days, problem }
}

export function routeCargoRate(s: GameState, r: Route): number {
  return r.cargoPrice ?? refCargoRate(s, r.distance)
}

/** Most extra weekly flights of plane p on route r for which all cargo space on the route (bellies of passenger
 *  planes and freighters, own flights only) is still sold out. Same sums as the daily sim, without hub transfers. */
export function fillableCargoWeekly(s: GameState, r: Route, p: Plane, maxWeekly: number): number {
  let cap = 0
  let weekly = 0
  let special = specialLevel(p) >= 1
  for (const q of s.planes) {
    for (const a of q.schedule) {
      if (a.routeId !== r.id) continue
      cap += (a.weekly / 7) * flightCargoKg(q, r.distance)
      weekly += a.weekly
      if (specialLevel(q) >= 1) special = true
    }
  }
  const per = flightCargoKg(p, r.distance) / 7
  if (per <= 0) return 0
  const price = routeCargoRate(s, r)
  const ref = refCargoRate(s, r.distance)
  const onTime = weekly > 0 && r.stats?.onTime ? r.stats.onTime : 0.8
  const dem = cargoDemand(s, r.from, r.to, r.distance) + (special ? specialDemand(s, r.from, r.to, r.distance) : 0)
  let best = 0
  for (let n = 1; n <= maxWeekly; n++) {
    const got = dem * cargoShare(s, price, ref, weekly + n, onTime)
    if (got >= (cap + n * per) * 0.99) best = n
    else break
  }
  return best
}
