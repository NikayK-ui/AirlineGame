import { milestonesDay, worldNews } from './milestones'
import { mailPlayer, proposeDeal } from './deals'
import { NEW_COSTS } from './balance'
import { CLEAN_SCORE, cleaningDay, legroomScore, routeCleanLevel, spareSpace, starterCleaning } from './comfort'
import { SHORT_CANCEL, crewCostFactor, crewShortage, staffDay, staffDelayFactor, strikeShare } from './staff'
import { cleanLivery } from './livery'
import { countByFamily, enterFamily, familyCrewDiscount, familyEntryFor, familyFixedPerDay, familyMaintDiscount, familyOfType } from './families'
import { AIRCRAFT, AIRPORTS, aircraft, airport, availableNew } from './data'
import {
  CATERING_OPTIONS, DAYS_PER_YEAR, IFE_FROM, IFE_OPTIONS, defaultClassProduct, WIFI_FROM, cabinSpace, defaultConfig, defaultPrices,
  gateFee, ifeInstallCost, EUR_PER_USD, cpi, inRegion, maintPerHour, attractiveness, bookingWillingness, marketDemand, marketFloor, marketShare, money2020, outsideWeight, newPrice, refFare, revenueMultiplier, salesShare,
  runwayOf, classService, dutyFreePerPax, shopShare, isHolidayAirport, standardTurnaround, startCash, starterPrice, starterType, weeklySlots, wifiInstallCost,
  yearFrac, yearOf,
} from './economy'
import { distanceKm } from './geo'
import { AGENTS, agentSalaryPerDay, contractProblem, effectiveFuelPrice, runFuelAgent, settleContracts, signContract, stepFuelMarket } from './fuel'
import { newStudy, stepResearch, studyProblem } from './research'
import { LEASE_YEARS, handOver, stepLeases } from './fleet'
import { SUB_COST_FACTOR, openSubRouteCheck, routeReputation, subReputationDay, subShareFactor } from './subsidiary'
import { MRO_CHECK_DAYS, MRO_MAINT, TRAINING_CREW, TRAINING_DELAY, TRAINING_REP, TRAINING_STAFF, facilityDay, kitchenOnRoute, retrofitFuelFactor, stepProjects } from './facilities'
import { ME, ALLIANCE_MIN_PLANES, FOUND_MIN_PLANES, FOUND_MIN_REP, allianceDailyIncome, allianceFoundCost, foundProblem, homeRival, inviteProblem, membersOf, allianceDailyFee, allianceJoinCost, allianceProblem, codeshareCost, codeshareProblem, rivalsOn, createAI, partnerFeed, partnerIds, stepAI } from './ai'
import { CARGO_DIVISION_PLANES, OUTSIZE_SHARE, SPECIAL_RATE, specialDemand, specialLevel, cargoDemand, cargoDivisionCost, cargoHandling, cargoShare, conversionInfo, flightCargoKg, isFreighter, refCargoRate, routeCargoRate, sizeOf } from './cargo'
import { bestFare, priceAgentDue, runPriceAgent } from './pricing'
import { campaignMarket, rivalSeats, rivalWeight, splitMarket, type Offer } from './market'
import { backfillHistory, recordDay } from './history'
import { CONNECT_DEMAND, CONNECT_FARE, CONNECT_MISS, addMissed, connectTimeOf, emptyMissed, missedConnections, missedCost, type MissedResult } from './connections'
import { MEGA_PER_YEAR, eventFor, LIVERY_NEW_EFFECT, liveryCost, repaintCost, liveryChangeBoosts, liveryNewFactor, runMarketingAgent, campaignBoost, campaignProblem, loungeBuildCost, loungeDailyCost, loungeLevel, loyaltyDay, loyaltyLaunchCost, loyaltyShareFactor, loyaltyStrength, newCampaign, reputationBoost } from './marketing'
import { weeklyStars } from './stars'
import { WEATHER_IMPACT, monthOf, moveStorms, rollWeather, weatherOf } from './weather'
import { rainAtAirport, routeBlockHours, showersOnRoute } from './winds'
import { SNOW_CANCEL, SNOW_DELAY, WINTER_DAYS, WINTER_LEFT, snowTrouble, winterAt, winterCost, winterDay } from './winter'

/** Extra hours per flight to steer around thunderstorms (cumulonimbus) on the route. */
export const ITCZ_DETOUR_H = 0.25
/** Extra delay chance from rain at the departure or arrival airport (slower approaches and landings). */
export const APPROACH_RAIN_DELAY = 0.1
import { baseProblem, historicActive, noDutyFree, routeRightsProblem, runHistoric, skipPastHistoric } from './rules'
import {
  CLASSES, type ActiveEvent, type AircraftType, type Airport, type Base, type Cabin, type Config, type EventKind, type GameState,
  type AgentKind, type CampaignKind, type EventSize, type LedgerDay, type Livery, type NewsItem, type Plane, type Route, type RouteStats, type Settings, type UpgradeKind,
  type Upgrade,
} from './types'

export const SAVE_VERSION = 10
export const TAX_RATE = 0.25

// ---------- helpers ----------

function rng(s: GameState): number {
  // mulberry32
  s.seed = (s.seed + 0x6d2b79f5) | 0
  let t = s.seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

function nid(s: GameState, prefix: string): string {
  return prefix + s.nextId++
}

function news(s: GameState, key: string, params?: NewsItem['params'], scope: NewsItem['scope'] = 'own') {
  // World news comes in a few wordings (see translate): pick one.
  if (scope === 'world' && params?.v === undefined) params = { ...params, v: (s.day * 7 + key.length) % 4 }
  s.news.unshift({ day: s.day, key, params, scope })
  if (s.news.length > 300) s.news.length = 300
}

const REG_PREFIX: Record<string, string> = {
  NL: 'PH', BE: 'OO', DE: 'D', FR: 'F', GB: 'G', IE: 'EI', US: 'N', CA: 'C', ES: 'EC', IT: 'I', CH: 'HB', AT: 'OE',
  SE: 'SE', NO: 'LN', DK: 'OY', FI: 'OH', PT: 'CS', PL: 'SP', AU: 'VH', NZ: 'ZK', JP: 'JA', CN: 'B', IN: 'VT',
  BR: 'PR', MX: 'XA', RU: 'RA', TR: 'TC', AE: 'A6', SG: '9V', ZA: 'ZS', GR: 'SX', LU: 'LX', IS: 'TF',
}

export function defaultRegPrefix(country: string): string {
  return REG_PREFIX[country] ?? 'PH'
}

/** Registration number n as three letters: 0 = AAA, 1 = AAB, ... */
function regSuffix(n: int): string {
  const a = Math.floor(n / 676) % 26
  const b = Math.floor(n / 26) % 26
  const c = n % 26
  return String.fromCharCode(65 + a, 65 + b, 65 + c)
}
type int = number

function suffixIndex(letters: string): number {
  const l = letters.padEnd(3, 'A')
  return (l.charCodeAt(0) - 65) * 676 + (l.charCodeAt(1) - 65) * 26 + (l.charCodeAt(2) - 65)
}

/** Next free registration. A type whose family has its own series (see setRegSeries) takes the next one of that series. */
export function nextReg(s: GameState, typeId?: string): string {
  const series = typeId ? s.regSeries?.[familyOfType(typeId)] : undefined
  for (let i = 0; i < 17576; i++) {
    const reg = s.regPrefix + '-' + (series ? regSuffix((suffixIndex(series.start) + series.n++) % 17576) : regSuffix(s.regCounter++))
    if (!s.planes.some((p) => p.reg === reg)) return reg
  }
  return s.regPrefix + '-' + regSuffix(s.regCounter++) + (s.planes.length % 10)
}

/** First registration a family's series hands out, e.g. "N-BAA" (for the settings preview). */
export function regSeriesExample(s: GameState, letters: string): string {
  return s.regPrefix + '-' + regSuffix(suffixIndex(letters))
}

export class GameError extends Error {
  key: string
  params?: Record<string, string | number>
  constructor(key: string, params?: Record<string, string | number>) {
    super(key)
    this.key = key
    this.params = params
  }
}

export function planeAgeYears(s: GameState, p: Plane): number {
  return Math.max(0, (s.day - p.builtDay) / DAYS_PER_YEAR)
}

export function baseOf(s: GameState, iata: string): Base | undefined {
  return s.bases.find((b) => b.iata === iata)
}

// In a multiplayer world runways belong to the airport: what any player built there counts for everyone.
export const MAX_RUNWAY_BONUS = 1000
export const MAX_EXTRA_RUNWAYS = 2

export function runwayBonusAt(s: GameState, iata: string): number {
  return Math.min(MAX_RUNWAY_BONUS, (baseOf(s, iata)?.runwayBonus ?? 0) + (s.sharedWorks?.[iata]?.runwayBonus ?? 0))
}

export function extraRunwaysAt(s: GameState, iata: string): number {
  return Math.min(MAX_EXTRA_RUNWAYS, (baseOf(s, iata)?.extraRunways ?? 0) + (s.sharedWorks?.[iata]?.extraRunways ?? 0))
}

export function effectiveRunway(s: GameState, a: Airport): number {
  return runwayOf(a) + runwayBonusAt(s, a.iata)
}

export function slotsAt(s: GameState, a: Airport): number {
  return Math.round(weeklySlots(a) * (1 + 0.5 * extraRunwaysAt(s, a.iata)))
}

/** Weekly departures this airline uses at an airport. */
export function slotsUsed(s: GameState, iata: string): number {
  let n = 0
  for (const p of s.planes) {
    for (const a of p.schedule) {
      const r = s.routes.find((x) => x.id === a.routeId)
      if (r && (r.from === iata || r.to === iata)) n += isFreighter(p) ? a.weekly / 2 : a.weekly
    }
  }
  return n + (s.otherSlots?.[iata] ?? 0)
}

export function planeHoursPerWeek(s: GameState, p: Plane): number {
  const t = aircraft(p.typeId)
  let h = 0
  for (const a of p.schedule) {
    const r = s.routes.find((x) => x.id === a.routeId)
    if (r) {
      const b = routeBlockHours(t, r, null)
      h += a.weekly * (b.out + b.back + (2 * p.turnaround) / 60)
    }
  }
  return h
}

export function maxExtraWeekly(s: GameState, p: Plane, r: Route): number {
  const t = aircraft(p.typeId)
  const free = 168 - planeHoursPerWeek(s, p)
  const b = routeBlockHours(t, r, null)
  return Math.max(0, Math.floor(free / (b.out + b.back + (2 * p.turnaround) / 60)))
}

/** Chance per flight of a delay, 0..1. */
export function delayChance(s: GameState, p: Plane, turnaround = p.turnaround): number {
  const t = aircraft(p.typeId)
  const std = standardTurnaround(t)
  // How busy the plane is, counted at the standard turnaround: extra minutes on the ground are slack, not work.
  const old = p.turnaround
  p.turnaround = Math.min(turnaround, std)
  const util = planeHoursPerWeek(s, p) / 168
  p.turnaround = old
  let c = 0.03 + Math.max(0, util - 0.55) * 0.35
  if (turnaround < std) c += ((std - turnaround) / std) * 0.4
  c += (100 - p.condition) / 600
  // A turnaround longer than needed is a buffer: a late arrival can still leave on time.
  if (turnaround > std) c *= 1 - Math.min(0.5, ((turnaround - std) / std) * 0.6)
  if (s.training) c *= TRAINING_DELAY
  return Math.min(0.9, c)
}

export function minTurnaround(t: AircraftType): number {
  return Math.max(20, Math.round((standardTurnaround(t) * 0.6) / 5) * 5)
}

// ---------- new game ----------

export function newGame(settings: Settings): GameState {
  const s: GameState = {
    version: SAVE_VERSION,
    settings,
    day: 0,
    cash: startCash(settings.startYear, settings.difficulty, settings.homeIata),
    loan: 0,
    financeState: 'ok',
    financeDeadline: 0,
    reputation: 50,
    planes: [],
    routes: [],
    bases: [{ iata: settings.homeIata, openedDay: 0, runwayBonus: 0, extraRunways: 0, terminal: false, hub: false, upgrade: null }],
    usedMarket: [],
    events: [],
    news: [],
    ledger: [],
    firstPlaneDeal: true,
    regPrefix: defaultRegPrefix(airport(settings.homeIata).country),
    regCounter: 0,
    templates: [],
    fuelIndex: 1,
    fuelHistory: [],
    fuelContracts: [],
    agents: {},
    historicDone: [],
    campaigns: [],
    loyalty: null,
    cargoDivision: null,
    ai: [],
    alliances: [],
    playerAlliance: null,
    codeshares: [],
    studies: [],
    nextId: 1,
    lastTickAt: Date.now(),
    paused: false,
    seed: Math.floor(Math.random() * 2 ** 31),
  }
  skipPastHistoric(s)
  createAI(s, () => rng(s))
  news(s, 'news.founded', { name: settings.airlineName, iata: settings.homeIata }, 'world')
  s.news.unshift({ day: 0, key: 'news.playerStartup', params: { name: settings.airlineName, hub: settings.homeIata }, scope: 'world' })
  starterCleaning(s)
  return s
}

// ---------- purchases ----------

export function firstPlaneCap(s: GameState): number {
  return starterPrice(s.foundedYear ?? s.settings.startYear, s.settings.difficulty)
}

/** The starter deal covers passenger planes up to the size of the starter 737 of the start year. */
export function firstDealMaxSeats(s: GameState): number {
  return starterType(s.foundedYear ?? s.settings.startYear).seats
}

export function dealApplies(s: GameState, typeId: string): boolean {
  const t = aircraft(typeId)
  return s.firstPlaneDeal && !t.freighter && t.seats <= firstDealMaxSeats(s)
}

export function buyPrice(s: GameState, typeId: string): number {
  const p = newPrice(aircraft(typeId), yearFrac(s))
  return dealApplies(s, typeId) ? Math.min(p, firstPlaneCap(s)) : p
}

/** A new lease is paid this many months up front in cash; the lessor then sends no bill for those months. */
export const LEASE_PREPAY_MONTHS = 6

/** Cash needed to sign a lease for `count` planes of a type. */
export function leasePrepay(s: GameState, typeId: string, count = 1): number {
  return leaseMonthly(s, typeId) * (1 - bulkDiscount(count)) * LEASE_PREPAY_MONTHS * count
}

export function leaseMonthly(s: GameState, typeId: string): number {
  return newPrice(aircraft(typeId), yearFrac(s)) * 0.009
}

function assertCanSpend(s: GameState, amount: number) {
  if (s.financeState === 'administration' || s.financeState === 'bankrupt') throw new GameError('err.administration')
  if (s.cash < amount) throw new GameError('err.noCash')
}

export function makePlane(s: GameState, typeId: string, base: string, builtDay: number, owned: boolean, value: number, lease: number, deliveryDays: number, condition = 100): Plane {
  const t = aircraft(typeId)
  return {
    id: nid(s, 'p'),
    typeId,
    reg: nextReg(s, typeId),
    builtDay,
    owned,
    leaseMonthly: lease,
    value,
    config: defaultConfig(t),
    condition,
    turnaround: standardTurnaround(t),
    status: deliveryDays > 0 ? 'delivery' : 'active',
    statusUntil: s.day + deliveryDays,
    base,
    schedule: [],
  }
}

/** Wide-body (twin-aisle) families, plus the An-124. Everything else is built as a narrow-body. */
const WIDEBODY = /\b(A300|A310|A330|A340|A350|A380|747|767|777|787|DC-10|MD-11|L-1011|Il-86|Il-96|An-124)/

export function isWidebody(t: AircraftType): boolean {
  return WIDEBODY.test(t.name)
}

/** Small regional aircraft (turboprops, regional jets, BAe 146/Avro, Fokker 70/100): at most 45 t take-off weight and
 *  shorter range than 4,000 km. They are built faster. */
export function isSmallAircraft(t: AircraftType): boolean {
  return !isWidebody(t) && (t.mtow ?? Infinity) <= 45_000 && t.range < 4000
}

/**
 * Delivery pace: the first plane of an order needs a lead time, the next planes of the same order follow at a fixed gap.
 * Small regional: first after 2 weeks, then one every week. Narrow-body: first after 3 weeks, then one every 2 weeks.
 * Wide-body: first after 4 weeks, then one every 3 weeks.
 */
export function deliveryPace(t: AircraftType): { lead: number; gap: number } {
  if (isWidebody(t)) return { lead: 28, gap: 21 }
  return isSmallAircraft(t) ? { lead: 14, gap: 7 } : { lead: 21, gap: 14 }
}

/** Production line of a type: variants of one family share a line ("Boeing 737-800" -> "Boeing 737"). */
export function productionLine(t: AircraftType): string {
  const cut = t.name.replace(/-[^-\s]*$/, '')
  return /\d/.test(cut) ? cut : t.name
}

/** Game day the last plane already on order on this type's production line arrives, or undefined if the line is free. */
export function lineBusyUntil(s: GameState, typeId: string): number | undefined {
  const line = productionLine(aircraft(typeId))
  let last: number | undefined
  for (const p of s.planes) {
    if (p.status === 'delivery' && productionLine(aircraft(p.typeId)) === line) last = Math.max(last ?? 0, p.statusUntil)
  }
  return last
}

/**
 * Days until a newly ordered plane of this type would arrive. The very first plane of the airline comes at once.
 * `prevInOrder` is the arrival day of the previous plane in the same order: then only the gap applies.
 * A separate order queues behind everything already on order on the same production line and needs the full lead
 * time again after that, so one big order is faster than several small ones.
 */
export function deliveryDays(s: GameState, typeId: string, prevInOrder?: number): number {
  const { lead, gap } = deliveryPace(aircraft(typeId))
  if (prevInOrder !== undefined) return Math.max(prevInOrder, s.day) - s.day + gap
  if (s.planes.length === 0) return 0
  const busy = lineBusyUntil(s, typeId)
  return (busy !== undefined ? Math.max(busy, s.day) - s.day : 0) + lead
}

/** Arrival in days for each plane of an order of `count` planes of this type, if ordered now. */
export function orderSchedule(s: GameState, typeId: string, count: number): number[] {
  const out: number[] = []
  for (let i = 0; i < count; i++) out.push(i === 0 ? deliveryDays(s, typeId) : deliveryDays(s, typeId, s.day + out[i - 1]))
  return out
}

/** Most planes of one type in one order on the buy screen. */
export const MAX_ORDER = 100

/** Small discount for ordering several aircraft of one type at once. */
export function bulkDiscount(count: number): number {
  if (count >= 10) return 0.06
  if (count >= 5) return 0.04
  if (count >= 2) return 0.02
  return 0
}

function order(s: GameState, typeId: string, base: string, owned: boolean, templateId?: string, discount = 0, prevInOrder?: number): Plane {
  const t = aircraft(typeId)
  if (!availableNew(t, yearOf(s))) throw new GameError('err.notAvailable')
  if (t.freighter && !s.cargoDivision) throw new GameError('err.needCargoDivision')
  const days = deliveryDays(s, typeId, prevInOrder)
  let p: Plane
  if (owned) {
    const deal = dealApplies(s, typeId)
    const price = deal ? buyPrice(s, typeId) : buyPrice(s, typeId) * (1 - discount)
    assertCanSpend(s, price + familyEntryFor(s, typeId))
    s.cash -= price
    enterFamily(s, typeId)
    p = makePlane(s, typeId, base, s.day + days, true, price, 0, days)
    if (deal) {
      news(s, 'news.firstDeal')
      s.firstPlaneDeal = false
    }
  } else {
    const monthly = leaseMonthly(s, typeId) * (1 - discount)
    assertCanSpend(s, monthly * LEASE_PREPAY_MONTHS + familyEntryFor(s, typeId))
    s.cash -= monthly * LEASE_PREPAY_MONTHS // the first months are paid in cash up front
    enterFamily(s, typeId)
    p = makePlane(s, typeId, base, s.day + days, false, 0, monthly, days)
    p.leaseEnd = s.day + days + LEASE_YEARS * DAYS_PER_YEAR
    p.leasePaidUntil = s.day + days + LEASE_PREPAY_MONTHS * 30
  }
  s.planes.push(p)
  const tpl = templateId ? s.templates.find((x) => x.id === templateId && x.typeId === typeId) : undefined
  if (tpl) {
    try {
      setConfig(s, p.id, { ...tpl, templateName: tpl.name })
    } catch {
      // keep the default layout if the template cannot be paid or is not available yet
    }
  }
  return p
}

/** Orders `count` planes and reports them in one news item (a plane that arrives at once gets its own). */
function orderMany(s: GameState, typeId: string, base: string, owned: boolean, templateId: string | undefined, count: number) {
  const d = bulkDiscount(count)
  const made: Plane[] = []
  try {
    for (let i = 0; i < count; i++) made.push(order(s, typeId, base, owned, templateId, d, made[i - 1]?.statusUntil))
  } finally {
    // Also when a later plane could not be paid: the ones before it are really on order.
    const type = aircraft(typeId).name
    const later = made.filter((p) => p.statusUntil > s.day)
    for (const p of made) if (p.statusUntil <= s.day) news(s, 'news.deliveredNow', { type, reg: p.reg })
    const key = owned ? 'news.ordered' : 'news.leased'
    if (later.length === 1) news(s, key, { type, reg: later[0].reg, days: later[0].statusUntil - s.day })
    else if (later.length > 1) news(s, key + 'Many', { type, n: later.length, first: later[0].statusUntil - s.day, last: later[later.length - 1].statusUntil - s.day })
  }
}

/** Total price of ordering `count` new aircraft at once, including the bulk discount. */
export function orderTotal(s: GameState, typeId: string, count: number): number {
  const d = bulkDiscount(count)
  let total = 0
  for (let i = 0; i < count; i++) total += i === 0 && dealApplies(s, typeId) ? buyPrice(s, typeId) : newPrice(aircraft(typeId), yearFrac(s)) * (1 - d)
  return total + familyEntryFor(s, typeId)
}

/** Multiplayer: world news for every player (yourself too) that a player bought or leased aircraft (shown with 👤). */
function orderNews(s: GameState, how: 'bought' | 'leased' | 'boughtUsed', typeId: string, count: number) {
  if (!s.playerId) return // only in online worlds
  const key = 'news.player.' + how + (count > 1 ? 'Many' : '')
  s.news.unshift({ day: s.day, key, params: { name: s.settings.airlineName, n: count, type: aircraft(typeId).name }, scope: 'world', bcast: true })
}

export function buyNew(s: GameState, typeId: string, base: string, templateId?: string, count = 1) {
  if (orderTotal(s, typeId, count) > s.cash) throw new GameError('err.noCash')
  orderMany(s, typeId, base, true, templateId, count)
  orderNews(s, 'bought', typeId, count)
}

export function leaseNew(s: GameState, typeId: string, base: string, templateId?: string, count = 1) {
  if (leasePrepay(s, typeId, count) + familyEntryFor(s, typeId) > s.cash) throw new GameError('err.noLeaseCash', { n: LEASE_PREPAY_MONTHS })
  orderMany(s, typeId, base, false, templateId, count)
  orderNews(s, 'leased', typeId, count)
}

export function buyUsed(s: GameState, offerId: string, base: string) {
  const o = s.usedMarket.find((x) => x.id === offerId)
  if (!o) throw new GameError('err.gone')
  assertCanSpend(s, o.price + familyEntryFor(s, o.typeId))
  s.cash -= o.price
  enterFamily(s, o.typeId)
  s.usedMarket = s.usedMarket.filter((x) => x.id !== offerId)
  const p = makePlane(s, o.typeId, base, o.builtDay, true, o.price, 0, 3, o.condition)
  s.planes.push(p)
  s.firstPlaneDeal = false
  news(s, 'news.boughtUsed', { type: aircraft(o.typeId).name })
  orderNews(s, 'boughtUsed', o.typeId, 1)
  return p
}

export function sellPlane(s: GameState, planeId: string) {
  const p = s.planes.find((x) => x.id === planeId)
  if (!p) return
  if (p.owned) {
    s.cash += p.value * 0.9
  } else {
    s.cash -= p.leaseMonthly * 3 // early return fee
  }
  // A planned replacement falls through when either plane leaves.
  for (const x of s.planes) {
    if (x.replaces === planeId) delete x.replaces
    if (x.replacedBy === planeId) delete x.replacedBy
  }
  s.planes = s.planes.filter((x) => x.id !== planeId)
}

/** The used market opens after half a year and grows over time. */
export const USED_MARKET_FROM_DAY = 180

function refreshUsedMarket(s: GameState) {
  s.usedMarket = []
  if (s.day < USED_MARKET_FROM_DAY) return
  const year = yearOf(s)
  const pool = AIRCRAFT.filter((t) => t.from <= year - 2 && (t.until === null || t.until >= year - 30))
  const count = Math.min(12, 2 + Math.floor((s.day - USED_MARKET_FROM_DAY) / 90))
  for (let i = 0; i < count && pool.length; i++) {
    const t = pool[Math.floor(rng(s) * pool.length)]
    const maxAge = Math.max(2, Math.min(30, year - t.from))
    const age = 2 + Math.floor(rng(s) * (maxAge - 1))
    const base = newPrice(t, yearFrac(s))
    s.usedMarket.push({
      id: nid(s, 'u'),
      typeId: t.id,
      builtDay: s.day - age * DAYS_PER_YEAR - Math.floor(rng(s) * 300),
      price: Math.round(base * Math.pow(0.92, age)),
      condition: Math.round(55 + rng(s) * 40),
    })
  }
  s.usedMarket.sort((a, b) => a.price - b.price)
}

// ---------- plane management ----------

function plane(s: GameState, id: string): Plane {
  const p = s.planes.find((x) => x.id === id)
  if (!p) throw new GameError('err.gone')
  return p
}

export function validateConfig(s: GameState, typeId: string, c: Config) {
  const t = aircraft(typeId)
  if (cabinSpace(c.cabin) > t.seats + 0.001) throw new GameError('err.cabinFull')
  if (CLASSES.some((k) => c.cabin[k] < 0)) throw new GameError('err.cabinFull')
  const year = yearOf(s)
  if (year < IFE_FROM[c.ife]) throw new GameError('err.notYet', { year: IFE_FROM[c.ife] })
  if (c.wifi && year < WIFI_FROM) throw new GameError('err.notYet', { year: WIFI_FROM })
  if (!s.bases.some((b) => b.kitchen) && CLASSES.some((k) => c.cabin[k] > 0 && (c.product[k].catering === 'chef' || c.product[k].catering === 'multiCourse'))) throw new GameError('fac.needKitchen')
}

/** Installation cost of moving from one configuration to another. */
export function configCost(s: GameState, from: Config, to: Config): number {
  let v = 0
  const seats = to.cabin.Y + to.cabin.W + to.cabin.J + to.cabin.F
  if (to.ife !== from.ife) v += ifeInstallCost(s, to.ife, seats)
  if (to.wifi && !from.wifi) v += wifiInstallCost(s)
  return v
}

export function setConfig(s: GameState, planeId: string, c: Config) {
  const p = plane(s, planeId)
  validateConfig(s, p.typeId, c)
  const cost = configCost(s, p.config, c)
  if (cost > 0) {
    assertCanSpend(s, cost)
    s.cash -= cost
  }
  p.config = cloneConfig(c)
}

export function cloneConfig(c: Config): Config {
  return {
    cabin: { ...c.cabin },
    ife: c.ife,
    wifi: c.wifi,
    dutyFree: c.dutyFree,
    shop: c.shop ? { ...c.shop } : undefined,
    product: {
      Y: { ...c.product.Y, menu: c.product.Y.menu && { ...c.product.Y.menu } },
      W: { ...c.product.W, menu: c.product.W.menu && { ...c.product.W.menu } },
      J: { ...c.product.J, menu: c.product.J.menu && { ...c.product.J.menu } },
      F: { ...c.product.F, menu: c.product.F.menu && { ...c.product.F.menu } },
    },
    templateName: c.templateName,
  }
}

/** Creates or updates a template. Returns its id. */
export function saveTemplate(s: GameState, name: string, typeId: string, c: Config, id?: string, turnaround?: number): string {
  validateConfig(s, typeId, c)
  name = name.trim() || 'Sjabloon'
  const existing = id ? s.templates.find((x) => x.id === id) : s.templates.find((x) => x.name === name && x.typeId === typeId)
  const t = aircraft(typeId)
  const turn = turnaround === undefined ? existing?.turnaround : Math.max(minTurnaround(t), Math.min(180, Math.round(turnaround)))
  const cfg = { ...cloneConfig(c), templateName: name, turnaround: turn }
  if (existing) {
    Object.assign(existing, cfg, { name })
    return existing.id
  }
  const tid = nid(s, 't')
  s.templates.push({ id: tid, name, typeId, ...cfg })
  return tid
}

/** Applies a template to several planes; returns how many succeeded. */
export function applyTemplateToPlanes(s: GameState, templateId: string, planeIds: string[]): number {
  let n = 0
  for (const id of planeIds) {
    applyTemplate(s, id, templateId)
    n++
  }
  return n
}

export function deleteTemplate(s: GameState, id: string) {
  s.templates = s.templates.filter((x) => x.id !== id)
}

export function applyTemplate(s: GameState, planeId: string, templateId: string) {
  const tpl = s.templates.find((x) => x.id === templateId)
  if (!tpl) throw new GameError('err.gone')
  setConfig(s, planeId, { ...tpl, templateName: tpl.name })
  // The turnaround comes along when the plane's schedule still fits; otherwise the plane keeps its own.
  if (tpl.turnaround !== undefined) {
    try {
      setTurnaround(s, planeId, tpl.turnaround)
    } catch {
      /* schedule too full for the shorter or longer turnaround */
    }
  }
}

export function setReg(s: GameState, planeId: string, reg: string) {
  const p = plane(s, planeId)
  reg = reg.trim().toUpperCase()
  if (!/^[A-Z0-9-]{2,10}$/.test(reg)) throw new GameError('err.badReg')
  if (s.planes.some((x) => x.id !== planeId && x.reg === reg)) throw new GameError('err.regTaken')
  p.reg = reg
}

export function setRegPrefix(s: GameState, prefix: string) {
  prefix = prefix.trim().toUpperCase()
  if (!/^[A-Z0-9]{1,3}$/.test(prefix)) throw new GameError('err.badReg')
  if (prefix !== s.regPrefix) {
    s.regCounter = 0
    for (const series of Object.values(s.regSeries ?? {})) series.n = 0
  }
  s.regPrefix = prefix
}

/**
 * Gives a fleet family its own registration series: planes of that family get prefix + start letters onwards
 * (start "B" -> N-BAA, N-BAB, ...). Empty letters = back to the shared series. With renumber, the family's planes
 * already in the fleet get new registrations from the series too (oldest first).
 */
export function setRegSeries(s: GameState, family: string, letters: string, renumber = false) {
  letters = letters.trim().toUpperCase()
  if (letters && !/^[A-Z]{1,3}$/.test(letters)) throw new GameError('err.badReg')
  s.regSeries ??= {}
  if (!letters) delete s.regSeries[family]
  else if (s.regSeries[family]?.start !== letters.padEnd(3, 'A')) s.regSeries[family] = { start: letters.padEnd(3, 'A'), n: 0 }
  if (!renumber) return
  const own = s.planes.filter((p) => familyOfType(p.typeId) === family).sort((a, b) => a.builtDay - b.builtDay || a.id.localeCompare(b.id))
  for (const p of own) p.reg = ''
  if (s.regSeries[family]) s.regSeries[family].n = 0
  for (const p of own) p.reg = nextReg(s, p.typeId)
}

export function setTurnaround(s: GameState, planeId: string, minutes: number) {
  const p = plane(s, planeId)
  const old = p.turnaround
  p.turnaround = Math.max(minTurnaround(aircraft(p.typeId)), Math.min(180, Math.round(minutes)))
  if (planeHoursPerWeek(s, p) > 168) {
    p.turnaround = old
    throw new GameError('err.noHours')
  }
}

export function setReserve(s: GameState, planeId: string, reserve: boolean) {
  const p = plane(s, planeId)
  if (reserve) {
    if (p.status !== 'active') throw new GameError('err.notActive')
    p.schedule = []
    p.status = 'reserve'
  } else if (p.status === 'reserve') {
    p.status = 'active'
  }
}

/** Days a plane is away for heavy maintenance (shorter at your own maintenance base). */
export const CHECK_DAYS = 7
/** Condition points a plane loses per flight hour. */
export const WEAR_PER_HOUR = 0.012

/** Chance per day that a plane in service breaks down. */
export function breakdownChance(age: number, condition: number): number {
  return 0.0015 * (1 + age / 8) * (1.6 - condition / 100)
}

export function startCheck(s: GameState, planeId: string) {
  const p = plane(s, planeId)
  if (p.status !== 'active' && p.status !== 'reserve') throw new GameError('err.notActive')
  const cost = checkCost(s, p)
  assertCanSpend(s, cost)
  s.cash -= cost
  if (p.status === 'reserve') p.backToReserve = true
  p.status = 'check'
  p.statusUntil = s.day + (baseOf(s, p.base)?.mro ? MRO_CHECK_DAYS : CHECK_DAYS)
}

export function checkCost(s: GameState, p: Plane): number {
  // A level 3 maintenance manager negotiates 10% off.
  return newPrice(aircraft(p.typeId), yearFrac(s)) * 0.02 * (s.agents.maintenance?.level === 3 ? 0.9 : 1) * (baseOf(s, p.base)?.mro ? MRO_MAINT : 1)
}

// ---------- maintenance manager ----------

export const MAINT_AT_ONCE = [1, 3, 99]

export function setMaintThreshold(s: GameState, pct: number) {
  s.maintThreshold = Math.max(20, Math.min(95, Math.round(pct)))
}

/** Sends worn planes to heavy maintenance by itself. Level 1: one at a time. Level 2: three, and waits for a free reserve
 *  at the base when the plane is only just under the limit. Level 3: no limit and 10% cheaper. */
function runMaintAgent(s: GameState) {
  const a = s.agents.maintenance
  // In administration nothing may be bought, so the manager waits (startCheck would refuse and stop the whole day).
  if (!a || s.financeState === 'administration' || s.financeState === 'bankrupt') return
  const limit = s.maintThreshold ?? 60
  let busy = s.planes.filter((p) => p.status === 'check').length
  const worn = s.planes.filter((p) => (p.status === 'active' || p.status === 'reserve') && p.condition < limit).sort((x, y) => x.condition - y.condition)
  for (const p of worn) {
    if (busy >= MAINT_AT_ONCE[a.level - 1]) break
    if (a.level >= 2 && p.status === 'active' && p.condition > limit - 8) {
      const reserve = s.planes.some((x) => x.status === 'reserve' && x.base === p.base && x.id !== p.id)
      if (!reserve && p.condition > limit - 3) continue // not urgent yet: wait for a quieter moment
    }
    if (checkCost(s, p) > s.cash) break
    startCheck(s, p.id)
    busy++
    news(s, 'news.maintAgent', { reg: p.reg, pct: Math.round(p.condition) })
  }
}

// ---------- routes ----------

export function openRoute(s: GameState, from: string, to: string, sub = false): Route {
  if (from === to) throw new GameError('err.sameAirport')
  if (sub) openSubRouteCheck(s)
  if (!baseOf(s, from)) throw new GameError('err.needBase')
  const rights = routeRightsProblem(s, from, to)
  if (rights) throw new GameError(rights.key, rights.params)
  if (s.routes.some((r) => (r.from === from && r.to === to) || (r.from === to && r.to === from))) throw new GameError('err.routeExists')
  const a = airport(from)
  const b = airport(to)
  const distance = Math.round(distanceKm(a.lat, a.lon, b.lat, b.lon))
  const r: Route = {
    id: nid(s, 'r'), from, to, distance, prices: defaultPrices(s, distance, from, to), openedDay: s.day,
    stats: { pax: 0, seats: 0, revenue: 0, cost: 0, onTime: 1, cancelled: 0 },
  }
  if (sub) r.sub = true
  s.routes.push(r)
  return r
}

export function closeRoute(s: GameState, routeId: string) {
  for (const p of s.planes) p.schedule = p.schedule.filter((a) => a.routeId !== routeId)
  s.routes = s.routes.filter((r) => r.id !== routeId)
}

export function setManualPrice(s: GameState, routeId: string, manual: boolean) {
  const r = s.routes.find((x) => x.id === routeId)
  if (!r) return
  if (manual) r.manualPrice = true
  else delete r.manualPrice
}

export { LOGO_MAX_CHARS } from './livery'

export function setLivery(s: GameState, l: Livery) {
  const next = cleanOrThrow(l)
  if (JSON.stringify(next) === JSON.stringify(s.livery ?? null)) return
  const cost = liveryCost(s)
  assertCanSpend(s, cost)
  s.cash -= cost
  // A fresh look makes people curious, but only if the old one had been around for a while. Either way the
  // familiarity that frequent flyers had with the old livery starts again from nothing.
  if (liveryChangeBoosts(s)) s.liveryNew = { start: s.day, effect: LIVERY_NEW_EFFECT }
  s.liveryFrom = s.day
  s.livery = next
}

/** Library: at most this many saved designs, together at most this big (they travel with the save). */
export const LIBRARY_MAX = 10
export const LIBRARY_MAX_CHARS = 300_000
/** Special liveries on single planes: one more at each of these fleet sizes. */
export const SPECIAL_AT = [25, 75, 150]

function cleanOrThrow(l: Livery): Livery {
  try {
    return cleanLivery(l)
  } catch (e) {
    const m = String((e as Error).message)
    throw new GameError(m === 'logo' ? 'err.logo' : m === 'size' ? 'err.liverySize' : 'err.livery')
  }
}

/** Saves a design in the library (free). With an id, the design is replaced. Returns its id. */
export function saveDesign(s: GameState, name: string, l: Livery, id?: string): string {
  const livery = cleanOrThrow(l)
  const lib = (s.liveryLibrary ??= [])
  const title = String(name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 30) || 'Livery'
  const old = id ? lib.find((d) => d.id === id) : undefined
  if (!old && lib.length >= LIBRARY_MAX) throw new GameError('err.libraryFull', { n: LIBRARY_MAX })
  const others = lib.filter((d) => d !== old)
  if (JSON.stringify(others).length + JSON.stringify(livery).length > LIBRARY_MAX_CHARS) throw new GameError('err.librarySize')
  if (old) {
    old.name = title
    old.livery = livery
    return old.id
  }
  let n = lib.length + 1
  while (lib.some((d) => d.id === 'd' + n)) n++
  lib.push({ id: 'd' + n, name: title, livery })
  return 'd' + n
}

export function deleteDesign(s: GameState, id: string) {
  if (s.planes.some((p) => p.special === id)) throw new GameError('err.designInUse')
  s.liveryLibrary = (s.liveryLibrary ?? []).filter((d) => d.id !== id)
}

export function specialSlots(s: GameState): number {
  const n = s.planes.filter((p) => p.status !== 'delivery').length
  return SPECIAL_AT.filter((x) => n >= x).length
}

/** Paints one plane in a special livery from the library (null: back to the normal livery). Costs one repaint. */
export function paintSpecial(s: GameState, planeId: string, designId: string | null) {
  const p = s.planes.find((x) => x.id === planeId)
  if (!p) throw new GameError('err.gone')
  if ((p.special ?? null) === designId) return
  if (designId) {
    if (!(s.liveryLibrary ?? []).some((d) => d.id === designId)) throw new GameError('err.gone')
    const used = s.planes.filter((x) => x.special && x.id !== p.id).length
    if (used >= specialSlots(s)) throw new GameError('err.noSpecialSlot')
  }
  const cost = repaintCost(s, p.typeId)
  assertCanSpend(s, cost)
  s.cash -= cost
  if (designId) p.special = designId
  else delete p.special
}

/** The subsidiary's own livery: design plus repainting its planes. */
export function setSubLivery(s: GameState, l: Livery | null) {
  const sub = s.subsidiary
  if (!sub) throw new GameError('err.gone')
  const next = l ? cleanOrThrow(l) : undefined
  if (JSON.stringify(next ?? null) === JSON.stringify(sub.livery ?? null)) return
  const cost = liveryCost(s, true)
  assertCanSpend(s, cost)
  s.cash -= cost
  if (next) {
    sub.livery = next
    sub.color = next.tail
  } else delete sub.livery
}

export function setMarketingBudget(s: GameState, share: number) {
  s.marketingBudget = Math.min(0.05, Math.max(0.005, share))
}

export function setPrices(s: GameState, routeId: string, prices: Cabin) {
  const r = s.routes.find((x) => x.id === routeId)
  if (!r) return
  for (const c of CLASSES) r.prices[c] = Math.max(1, Math.round(prices[c]))
}

/** Puts the ticket prices of one route, or of every route, back on the suggested fare. */
export function resetPrices(s: GameState, routeId?: string) {
  for (const r of s.routes) {
    if (routeId && r.id !== routeId) continue
    for (const c of CLASSES) r.prices[c] = refFare(s, r.distance, c, r.from, r.to)
  }
}

/** Version 1.6.1.2: long flights got new suggested fares (premium classes much dearer). Once per airline, fares on routes
 *  over 4,000 km go to the new suggested fare (Nikay, 2026-12-18). */
export const LONG_RESET_KM = 4000
export function resetLongHaulOnce(s: GameState) {
  if (s.longHaulReset) return
  s.longHaulReset = true
  let n = 0
  for (const r of s.routes) {
    if (r.distance <= LONG_RESET_KM) continue
    for (const c of CLASSES) r.prices[c] = refFare(s, r.distance, c, r.from, r.to)
    n++
  }
  if (n) (s.news ??= []).unshift({ day: s.day, key: 'news.longHaulReset', params: { n }, scope: 'own' })
}

export function suggestedPrice(s: GameState, r: Route, cls: (typeof CLASSES)[number]) {
  return refFare(s, r.distance, cls, r.from, r.to)
}

/** The best free reserve at the plane's base that can fly ALL of its routes today: same type first, then another type
 *  with enough range and a short enough runway (a 737 cannot take over a 777 flight to San Francisco). Among those, the
 *  one whose seat count is closest; a smaller reserve simply carries fewer passengers. Freighters only cover freighters. */
export function pickReserve(s: GameState, p: Plane, free: Plane[]): Plane | null {
  const routes = p.schedule.map((a) => s.routes.find((r) => r.id === a.routeId)).filter((r): r is Route => !!r)
  const seats = (x: Plane) => CLASSES.reduce((v, c) => v + x.config.cabin[c], 0)
  const want = seats(p)
  let best: Plane | null = null
  let bestScore = Infinity
  for (const x of free) {
    if (x.base !== p.base || isFreighter(x) !== isFreighter(p)) continue
    if (routes.some((r) => routeProblem(s, x, r))) continue
    // Same type first, then the same family (same crews), then anything else that fits.
    const score = (x.typeId === p.typeId ? 0 : familyOfType(x.typeId) === familyOfType(p.typeId) ? 500 : 1000) + Math.abs(seats(x) - want)
    if (score < bestScore) {
      best = x
      bestScore = score
    }
  }
  return best
}

/** Share of late flights that are late only because the plane came in late from the flight before. */
export const KNOCK_ON = 0.45
/** Hours a day a free reserve can spend on taking over next flights. */
const RESCUE_HOURS = 16

interface LateFlights { p: Plane; agg: { delayP: number }; late: number; chance: number; hours: number }

/** Free reserves take over the next flight of planes that run late (weather detour, sick crew, a slow turnaround), so
 *  the delay does not carry on through the day. The first late flight itself stays late. The routes with the most
 *  trouble go first. Returns the number of flights that now leave on time. */
export function rescueLate(s: GameState, list: LateFlights[], reserves: Plane[]): number {
  const left = new Map(reserves.map((r) => [r, RESCUE_HOURS]))
  let saved = 0
  for (const x of list.sort((a, b) => b.chance - a.chance)) {
    if (!left.size) break
    let need = x.late * KNOCK_ON
    while (need > 0.001) {
      const r = pickReserve(s, x.p, [...left.keys()])
      if (!r) break
      const n = Math.min(need, left.get(r)! / x.hours)
      need -= n
      saved += n
      x.agg.delayP -= n
      const rest = left.get(r)! - n * x.hours
      if (rest > 0.001) left.set(r, rest)
      else left.delete(r)
    }
  }
  return saved
}

/** Why a plane cannot fly a route, or null if it can. */
export function routeProblem(s: GameState, p: Plane, r: Route): string | null {
  const t = aircraft(p.typeId)
  if (!!p.sub !== !!r.sub) return p.sub ? 'sub.planeIsSub' : 'sub.routeIsSub'
  if (t.range < r.distance) return 'err.range'
  if (t.runway > effectiveRunway(s, airport(r.from)) || t.runway > effectiveRunway(s, airport(r.to))) return 'err.runway'
  return null
}

export function assign(s: GameState, planeId: string, routeId: string, weekly: number) {
  setFlights(s, planeId, routeId, weekly, false)
}

/** Another plane takes over existing flights: they keep their slots, also where the airport is over its limit. */
export function takeOverFlights(s: GameState, planeId: string, routeId: string, weekly: number) {
  setFlights(s, planeId, routeId, weekly, true)
}

function setFlights(s: GameState, planeId: string, routeId: string, weekly: number, keepsSlots: boolean) {
  const p = plane(s, planeId)
  const r = s.routes.find((x) => x.id === routeId)
  if (!r) throw new GameError('err.gone')
  if (p.status === 'reserve') throw new GameError('err.isReserve')
  const problem = routeProblem(s, p, r)
  if (problem) throw new GameError(problem)
  const existing = p.schedule.find((a) => a.routeId === routeId)
  const before = existing ? existing.weekly : 0
  weekly = Math.max(0, Math.round(weekly))
  if (existing) existing.weekly = weekly
  else p.schedule.push({ routeId, weekly })
  if (planeHoursPerWeek(s, p) > 168.0001) {
    if (existing) existing.weekly = before
    else p.schedule.pop()
    throw new GameError('err.noHours')
  }
  // Fewer flights is always allowed, also at an airport over its limit.
  if (!keepsSlots && weekly > before) for (const iata of [r.from, r.to]) {
    if (slotsUsed(s, iata) > slotsAt(s, airport(iata))) {
      if (existing) existing.weekly = before
      else p.schedule.pop()
      throw new GameError('err.noSlots', { iata })
    }
  }
  p.schedule = p.schedule.filter((a) => a.weekly > 0)
}

// ---------- bases ----------

export function baseCost(s: GameState, iata: string): number {
  return money2020(s, airport(iata).size === 'L' ? 8e6 : 2e6)
}

export function openBase(s: GameState, iata: string) {
  if (baseOf(s, iata)) return
  const rights = baseProblem(s, iata)
  if (rights) throw new GameError(rights.key, rights.params)
  const cost = baseCost(s, iata)
  assertCanSpend(s, cost)
  s.cash -= cost
  s.bases.push({ iata, openedDay: s.day, runwayBonus: 0, extraRunways: 0, terminal: false, hub: false, upgrade: null })
  news(s, 'news.baseOpened', { iata })
}

/** Planes you need before you can open a hub. */
export const HUB_MIN_PLANES = 40

export function deliveredCount(s: GameState): number {
  return s.planes.filter((p) => p.status !== 'delivery').length
}

/** A hub costs about ten days of profit, with a minimum. */
export function hubCost(s: GameState, iata: string): number {
  const days = s.ledger.slice(-30)
  const profit = days.length ? days.reduce((v, l) => v + ledgerIncome(l) - ledgerCosts(l), 0) / days.length : 0
  const min = money2020(s, airport(iata).size === 'L' ? 40e6 : 15e6)
  return Math.max(min, profit * 10)
}

export function upgradeCost(s: GameState, kind: UpgradeKind, iata: string): number {
  const big = airport(iata).size === 'L'
  if (kind === 'hub') return hubCost(s, iata)
  if (kind === 'lounge') return loungeBuildCost(s, iata, Math.min(3, (baseOf(s, iata)?.lounge ?? 0) + 1))
  if (kind === 'winter') return winterCost(s, iata)
  if (kind === 'runway') return money2020(s, big ? 300e6 : 180e6)
  if (kind === 'terminal') return money2020(s, big ? 450e6 : 90e6)
  return money2020(s, big ? 900e6 : 600e6)
}

export function upgradeDays(kind: UpgradeKind): number {
  if (kind === 'hub') return 90
  if (kind === 'lounge') return 60
  if (kind === 'winter') return WINTER_DAYS
  return kind === 'extraRunway' ? 4 * DAYS_PER_YEAR : 2 * DAYS_PER_YEAR
}

/** Share of the normal gate fee you pay at an airport. Your own terminal cuts it to 25%. */
export function gateFactor(s: GameState, iata: string): number {
  return baseOf(s, iata)?.terminal ? 0.25 : 1
}

/** Works on the runways, as opposed to buildings and services. */
const isRunwayWork = (kind: UpgradeKind) => kind === 'runway' || kind === 'extraRunway'

/** Everything under construction at a base. */
export function worksOf(b: Base): Upgrade[] {
  return [b.upgrade, b.upgrade2].filter((w): w is Upgrade => !!w)
}

/** The work that keeps this kind from starting: one runway work and one building can run side by side at a base. */
export function blockingWork(b: Base, kind: UpgradeKind): Upgrade | undefined {
  return worksOf(b).find((w) => isRunwayWork(w.kind) === isRunwayWork(kind))
}

export function startUpgrade(s: GameState, iata: string, kind: UpgradeKind) {
  const b = baseOf(s, iata)
  if (!b) throw new GameError('err.needBase')
  if (blockingWork(b, kind)) throw new GameError('err.upgradeBusy')
  const shared = s.sharedWorks?.[iata]
  if ((kind === 'runway' || kind === 'extraRunway' || kind === 'winter') && shared?.building?.includes(kind)) throw new GameError('err.otherBuilding')
  if (kind === 'runway' && runwayBonusAt(s, iata) >= MAX_RUNWAY_BONUS) throw new GameError('err.maxUpgrade')
  if (kind === 'extraRunway' && extraRunwaysAt(s, iata) >= MAX_EXTRA_RUNWAYS) throw new GameError('err.maxUpgrade')
  if (kind === 'winter' && shared?.winter) throw new GameError('err.winterOther', { name: shared.winter })
  if (kind === 'terminal' && b.terminal) throw new GameError('err.maxUpgrade')
  if (kind === 'hub' && b.hub) throw new GameError('err.maxUpgrade')
  if (kind === 'lounge' && (b.lounge ?? 0) >= 3) throw new GameError('err.maxUpgrade')
  if (kind === 'winter' && b.winter) throw new GameError('err.maxUpgrade')
  if (kind === 'hub' && deliveredCount(s) < HUB_MIN_PLANES) throw new GameError('err.hubPlanes', { n: HUB_MIN_PLANES })
  const cost = upgradeCost(s, kind, iata)
  assertCanSpend(s, cost)
  s.cash -= cost
  b[b.upgrade ? 'upgrade2' : 'upgrade'] = { kind, readyDay: s.day + upgradeDays(kind) }
  news(s, 'news.upgradeStarted', { iata })
}

// ---------- finance ----------

export function repayLoan(s: GameState, amount: number) {
  amount = Math.min(amount, s.loan, Math.max(0, s.cash))
  s.cash -= amount
  s.loan -= amount
}

function checkFinances(s: GameState) {
  if (s.financeState === 'bankrupt') return
  if (s.cash < 0) {
    const need = -s.cash * 1.1 + money2020(s, 1e6)
    s.loan += need
    s.cash += need
    if (s.financeState === 'ok') {
      s.financeState = 'warning'
      s.financeDeadline = s.day + 30
      news(s, 'news.emergencyLoan')
    }
  }
  const net = s.cash - s.loan
  if (s.financeState === 'warning' && s.day >= s.financeDeadline) {
    if (s.loan <= 0 || net > 0) {
      s.financeState = 'ok'
    } else {
      s.financeState = 'administration'
      s.financeDeadline = s.day + 60
      news(s, 'news.administration')
    }
  } else if (s.financeState === 'warning' && s.loan <= 0) {
    s.financeState = 'ok'
    news(s, 'news.recovered')
  } else if (s.financeState === 'administration') {
    if (net > 0 || s.loan <= 0) {
      s.financeState = 'ok'
      news(s, 'news.recovered')
    } else if (s.day >= s.financeDeadline) {
      s.financeState = 'bankrupt'
      news(s, 'news.bankrupt')
      s.news.unshift({ day: s.day, key: 'news.playerBankrupt', params: { name: s.settings.airlineName }, scope: 'world', bcast: true })
    }
  }
}

// ---------- events ----------

const EVENT_CHANCE: Record<EventKind, number> = { fuelCrisis: 1 / 2500, recession: 1 / 3500, storm: 1 / 150, boom: 1 / 120, strike: 1 / 900, closure: 0 }

function maybeEvents(s: GameState) {
  s.events = s.events.filter((e) => {
    if (e.endDay <= s.day) {
      news(s, 'event.end.' + (e.kind === 'storm' ? weatherOf(e) : e.kind), { region: e.region?.name ?? '' }, e.kind === 'strike' ? 'own' : 'world')
      return false
    }
    return true
  })
  runHistoric(s, (prefix) => nid(s, prefix), (key, params) => news(s, key, params, 'world'))
  moveStorms(s)
  for (const e of rollWeather(s, () => rng(s), () => nid(s, 'e'))) {
    s.events.push(e)
    news(s, 'event.start.' + weatherOf(e), { region: e.region!.name, until: e.endDay }, 'world')
  }
  for (const kind of Object.keys(EVENT_CHANCE) as EventKind[]) {
    if (EVENT_CHANCE[kind] === 0) continue
    // With real history switched on, the big crises come from history instead of chance.
    if (historicActive(s) && (kind === 'fuelCrisis' || kind === 'recession')) continue
    if (s.events.some((e) => e.kind === kind && kind !== 'storm' && kind !== 'boom')) continue
    if (rng(s) > EVENT_CHANCE[kind]) continue
    const big = AIRPORTS.filter((a) => a.size === 'L')
    const center = big[Math.floor(rng(s) * big.length)]
    let e: ActiveEvent
    switch (kind) {
      case 'fuelCrisis':
        e = { id: nid(s, 'e'), kind, startDay: s.day, endDay: s.day + 60 + Math.floor(rng(s) * 120), factor: 1.5 + rng(s) * 0.5 }
        break
      case 'recession':
        e = { id: nid(s, 'e'), kind, startDay: s.day, endDay: s.day + 180 + Math.floor(rng(s) * 240), factor: 0.75 + rng(s) * 0.1 }
        break
      case 'storm':
        e = { id: nid(s, 'e'), kind, startDay: s.day, endDay: s.day + 1 + Math.floor(rng(s) * 3), factor: 1, region: { lat: center.lat, lon: center.lon, radius: 600, name: center.city } }
        break
      case 'boom':
        e = { id: nid(s, 'e'), kind, startDay: s.day, endDay: s.day + 5 + Math.floor(rng(s) * 10), factor: 1.4 + rng(s) * 0.4, region: { lat: center.lat, lon: center.lon, radius: 150, name: center.city } }
        break
      case 'closure':
        continue
      case 'strike':
        if (s.planes.length < 3) continue
        e = { id: nid(s, 'e'), kind, startDay: s.day, endDay: s.day + 2 + Math.floor(rng(s) * 5), factor: 0.25 }
        break
    }
    s.events.push(e)
    news(s, 'event.start.' + kind, { region: e.region?.name ?? '', pct: Math.round((e.factor - 1) * 100), until: e.endDay }, kind === 'strike' ? 'own' : 'world')
  }
}

// ---------- the daily simulation ----------

/** The part of a day that belongs to the whole world: the calendar, events, weather, fuel market, used market and the
 *  computer airlines. In multiplayer the server runs this once on the world and then each airline's day. */
export function worldDay(s: GameState) {
  const prevYear = yearOf(s)
  s.day++
  const year = yearOf(s)
  if (year !== prevYear) {
    for (const t of AIRCRAFT) {
      if (t.from === year) news(s, 'news.newType', { type: t.name }, 'world')
      if (t.until === year - 1) news(s, 'news.endType', { type: t.name }, 'world')
    }
  }
  if (s.day % 30 === 0 || s.day === USED_MARKET_FROM_DAY) {
    const was = s.usedMarket.length
    refreshUsedMarket(s)
    if (was === 0 && s.usedMarket.length > 0) news(s, 'news.usedOpen', undefined, 'world')
  }
  maybeEvents(s)
}

/** One game day. With world = false only the airline's own day runs (multiplayer: the server did the world part). */
/** Weather news (storms, snow, fog, ...) disappears after this many days, so more important news stays in view. */
export const WEATHER_NEWS_DAYS = 14
const WEATHER_NEWS = /^(event\.(start|end)\.(storm|hurricane|typhoon|cyclone|sandstorm|snow|fog|ice|monsoon|thunder|wind|heat|smoke)|news\.snow)$/

export function pruneWeatherNews(s: { day: number; news: NewsItem[] }) {
  if (s.news.some((n) => s.day - n.day > WEATHER_NEWS_DAYS && WEATHER_NEWS.test(n.key))) {
    s.news = s.news.filter((n) => s.day - n.day <= WEATHER_NEWS_DAYS || !WEATHER_NEWS.test(n.key))
  }
}

export function simulateDay(s: GameState, world = true) {
  if (s.financeState === 'bankrupt') return
  pruneWeatherNews(s)
  if (world) worldDay(s)

  // statuses
  for (const p of s.planes) {
    if (p.status === 'convert' && s.day >= p.statusUntil) {
      p.freighter = true
      p.status = 'active'
      news(s, 'news.converted', { reg: p.reg })
    }
    if (p.status === 'retrofit' && s.day >= p.statusUntil) {
      p.status = p.backToReserve ? 'reserve' : 'active'
      delete p.backToReserve
      news(s, 'fac.retrofitDone', { reg: p.reg })
    }
    if ((p.status === 'delivery' || p.status === 'check' || p.status === 'broken') && s.day >= p.statusUntil) {
      const delivered = p.status === 'delivery'
      if (delivered) news(s, 'news.delivered', { type: aircraft(p.typeId).name, reg: p.reg })
      if (p.status === 'check') p.condition = Math.max(p.condition, 95 - planeAgeYears(s, p))
      p.status = p.backToReserve ? 'reserve' : 'active'
      delete p.backToReserve
      if (delivered) handOver(s, p)
    }
  }
  stepProjects(s)
  stepLeases(s)
  for (const b of s.bases) {
    for (const slot of ['upgrade', 'upgrade2'] as const) {
      const work = b[slot]
      if (!work || s.day < work.readyDay) continue
      if (work.kind === 'runway') b.runwayBonus += 500
      else if (work.kind === 'terminal') b.terminal = true
      else if (work.kind === 'hub') b.hub = true
      else if (work.kind === 'lounge') b.lounge = (b.lounge ?? 0) + 1
      else if (work.kind === 'winter') b.winter = true
      else b.extraRunways += 1
      news(s, 'news.upgradeDone', { iata: b.iata })
      b[slot] = null
    }
  }

  // technical failures and reserves
  const strike = s.events.find((e) => e.kind === 'strike')
  const reservesFree = s.planes.filter((p) => p.status === 'reserve')
  // Broken plane id -> the reserve that flies its schedule today.
  const covered = new Map<string, Plane>()
  const brokenToday: string[] = []
  for (const p of s.planes) {
    if (p.status !== 'active' || p.schedule.length === 0) continue
    if (rng(s) < breakdownChance(planeAgeYears(s, p), p.condition)) {
      p.status = 'broken'
      p.statusUntil = s.day + 1 + Math.floor(rng(s) * 3)
      brokenToday.push(p.reg)
    }
  }
  // One news item per day, so a big fleet does not flood the news.
  if (brokenToday.length === 1) {
    const p = s.planes.find((x) => x.reg === brokenToday[0])!
    news(s, 'news.broken', { reg: p.reg, type: aircraft(p.typeId).name })
  } else if (brokenToday.length > 1) news(s, 'news.brokenMany', { n: brokenToday.length, regs: brokenToday.slice(0, 5).join(', ') + (brokenToday.length > 5 ? ', …' : '') })
  // The maintenance manager works before the reserves are handed out, so a plane it sends away today is covered at once.
  runMaintAgent(s)
  for (let i = reservesFree.length - 1; i >= 0; i--) if (reservesFree[i].status !== 'reserve') reservesFree.splice(i, 1)
  // Broken planes first, then planes in heavy maintenance or in the hangar for a retrofit (planned, so a spare can stand in).
  const out = (['broken', 'check', 'retrofit'] as const).flatMap((st) => s.planes.filter((p) => p.status === st))
  for (const p of out) {
    if (p.schedule.length === 0) continue
    const sub = pickReserve(s, p, reservesFree)
    if (sub) {
      reservesFree.splice(reservesFree.indexOf(sub), 1)
      covered.set(p.id, sub)
    }
  }

  if (world) {
    stepFuelMarket(s, () => rng(s))
    for (const n of stepAI(s, () => rng(s))) news(s, n.key, n.params, n.scope)
  }
  for (const st of stepResearch(s, () => rng(s))) news(s, 'news.studyDone', { from: st.from, to: st.to })
  for (const c of runFuelAgent(s, () => nid(s, 'f'))) {
    news(s, 'news.fuelAgent', { pct: Math.round(c.share * 100), months: Math.round((c.endDay - c.startDay) / 30.4) })
  }
  const fuelPrice = effectiveFuelPrice(s)
  const revMult = revenueMultiplier(s)
  const L: LedgerDay = { day: s.day, revenue: 0, fuel: 0, maintenance: 0, crew: 0, fees: 0, gates: 0, service: 0, onboardSales: 0, compensation: 0, leases: 0, overhead: 0, interest: 0, pax: 0 }
  type Agg = {
    seats: Cabin // per direction per day
    weekly: number
    quality: number
    qn: number
    score: Cabin // seat-weighted service score per class
    svcCost: Cabin // seat-weighted service cost per pax per class
    svcRev: Cabin // seat-weighted paid-item revenue per pax per class
    dutyFree: number // seats on planes with a shop
    hours: number
    delayP: number
    cancelled: number
    flights: number
    cost: number
    cargoCap: number // kg per direction per day
    specialCap: number // of which on big freighters that take special cargo
    outsizeCap: number // of which on the biggest freighters that also take outsize pieces
    snowCancelled: number // flights per day cancelled because of snow
    snowAt: string // the snowiest end of the route today
    snow: number // snow trouble at that end (0..1)
    cargoWeekly: number
    spare: number // seat-weighted unused cabin space (economy-type classes)
    spareN: number
  }
  const zero = (): Cabin => ({ Y: 0, W: 0, J: 0, F: 0 })
  const routeAgg = new Map<string, Agg>()
  for (const r of s.routes) {
    routeAgg.set(r.id, { seats: zero(), weekly: 0, quality: 0, qn: 0, score: zero(), svcCost: zero(), svcRev: zero(), dutyFree: 0, hours: 0, delayP: 0, cancelled: 0, flights: 0, cost: 0, cargoCap: 0, specialCap: 0, outsizeCap: 0, cargoWeekly: 0, snowCancelled: 0, snowAt: '', snow: 0, spare: 0, spareN: 0 })
  }

  let cancelledTotal = 0
  let flightsTotal = 0
  let delayedTotal = 0
  // Late flights per plane and route, for the reserves that are still free.
  const lateToday: LateFlights[] = []
  let serviceRep = 0
  let serviceRepN = 0
  let missedTotal = 0

  // Fleet families: a fixed cost per family (parts, engineers, recurrent crew training), and per plane a maintenance
  // and crew cost that drops as the family grows.
  const famCount = countByFamily(s)
  const crewPay = crewCostFactor(s)
  for (const fam of famCount.keys()) {
    const fx = familyFixedPerDay(s, fam)
    L.maintenance += fx.maint
    L.crew += fx.crew * crewPay
  }
  // Your own staff: crew falling ill without a reserve to step in, and strikes.
  const short = crewShortage(s)
  const ownStrike = strikeShare(s)

  for (const p of s.planes) {
    const t = aircraft(p.typeId)
    const age = planeAgeYears(s, p)
    if (p.status === 'delivery') continue
    p.value *= 1 - 0.05 / DAYS_PER_YEAR
    if (!p.owned && !(p.leasePaidUntil !== undefined && s.day < p.leasePaidUntil)) L.leases += p.leaseMonthly / 30
    const famN = famCount.get(familyOfType(p.typeId)) ?? 1
    const discount = (1 - familyMaintDiscount(famN)) * (baseOf(s, p.base)?.mro ? MRO_MAINT : 1)
    const crewFam = (1 - familyCrewDiscount(famN)) * crewPay
    L.maintenance += maintPerHour(t, yearFrac(s)) * 0.5 * discount
    const flying = p.status === 'active' || covered.has(p.id)
    // A reserve of another type flies with its own seats, fuel burn and crew.
    const fly = covered.get(p.id) ?? p
    const ft = aircraft(fly.typeId)
    for (const a of p.schedule) {
      const r = s.routes.find((x) => x.id === a.routeId)
      const agg = r && routeAgg.get(r.id)
      if (!r || !agg) continue
      const flightsToday = (a.weekly * 2) / 7
      flightsTotal += flightsToday
      if (!flying) {
        agg.cancelled += flightsToday
        cancelledTotal += flightsToday
        continue
      }
      let opShare = 1 - short * SHORT_CANCEL - ownStrike
      if (strike) opShare -= strike.factor
      const storm = s.events.find((e) => e.kind === 'storm' && e.region && (inRegion(airport(r.from), e.region) || inRegion(airport(r.to), e.region)))
      // Ice and snow storms hurt less where you run your own winter service.
      const iceGuard = (k: string) => (k === 'ice' || k === 'snow') && (winterAt(s, r.from) || winterAt(s, r.to)) ? WINTER_LEFT : 1
      if (storm) opShare -= WEATHER_IMPACT[weatherOf(storm)].cancel * iceGuard(weatherOf(storm))
      // Snow on the airports at either end.
      const snowFrom = snowTrouble(s, r.from)
      const snowTo = snowTrouble(s, r.to)
      const snow = Math.max(snowFrom, snowTo)
      if (snow > 0) {
        const before = Math.max(0, opShare)
        opShare -= SNOW_CANCEL * Math.min(1, snow)
        agg.snowCancelled += flightsToday * (before - Math.max(0, opShare))
        if (snow > agg.snow) {
          agg.snow = snow
          agg.snowAt = snowFrom >= snowTo ? r.from : r.to
        }
      }
      if (s.events.some((e) => e.kind === 'closure' && e.region && (inRegion(airport(r.from), e.region) || inRegion(airport(r.to), e.region)))) opShare = 0
      opShare = Math.max(0, opShare)
      agg.cancelled += flightsToday * (1 - opShare)
      cancelledTotal += flightsToday * (1 - opShare)
      const flown = flightsToday * opShare
      agg.flights += flown
      // Today's winds make one direction faster than the other; thunderstorms on the route (drawn on the map) add a
      // little detour and more delays. Ordinary rain is flown through and only slows the approach at a wet airport.
      const bhDir = routeBlockHours(ft, r, monthOf(s.day))
      const rain = showersOnRoute(s, r)
      const wetField = Math.max(rainAtAirport(s, r.from), rainAtAirport(s, r.to))
      const bh = (bhDir.out + bhDir.back) / 2 + (rain > 0 ? ITCZ_DETOUR_H * Math.min(1, rain * 1.5) : 0)
      const kitchen = kitchenOnRoute(s, r.from, r.to)
      agg.hours = bh
      const spare = spareSpace(fly.typeId, fly.config)
      const cleanScore = CLEAN_SCORE[routeCleanLevel(s, r.from, r.to)]
      for (const c of CLASSES) {
        const seatsC = (a.weekly / 7) * opShare * fly.config.cabin[c]
        if (seatsC <= 0) continue
        agg.seats[c] += seatsC
        const sv = classService(s, fly.config, c, bh, kitchen)
        sv.score += legroomScore(spare, c, bh) + cleanScore
        if (c === 'Y' || c === 'W') {
          agg.spare += spare * seatsC
          agg.spareN += seatsC
        }
        agg.score[c] += sv.score * seatsC
        agg.svcCost[c] += sv.cost * seatsC
        agg.svcRev[c] += sv.revenue * seatsC
        serviceRep += sv.score * seatsC
        serviceRepN += seatsC
        if (fly.config.dutyFree) agg.dutyFree += seatsC * shopShare(fly.config, yearFrac(s), isHolidayAirport(airport(r.from)) || isHolidayAirport(airport(r.to)))
      }
      const freighter = isFreighter(fly)
      if (!freighter) agg.weekly += a.weekly * opShare
      const ckg = (a.weekly / 7) * opShare * flightCargoKg(fly, r.distance)
      agg.cargoCap += ckg
      const lvl = specialLevel(fly)
      if (lvl >= 1) agg.specialCap += ckg
      if (lvl === 2) agg.outsizeCap += ckg
      agg.cargoWeekly += a.weekly * opShare
      const q = (1 - Math.min(0.35, age * 0.012)) * (0.8 + (0.2 * p.condition) / 100)
      agg.quality += q * flown
      agg.qn += flown
      const dp = Math.min(0.95, delayChance(s, fly) * staffDelayFactor(s) + short * (1 - SHORT_CANCEL) + (storm ? WEATHER_IMPACT[weatherOf(storm)].delay * iceGuard(weatherOf(storm)) : 0) + (rain > 0 ? 0.03 + 0.1 * rain : 0) + APPROACH_RAIN_DELAY * Math.min(1, wetField) + SNOW_DELAY * Math.min(1, snow))
      agg.delayP += dp * flown
      delayedTotal += dp * flown
      if (!covered.has(p.id)) lateToday.push({ p, agg, late: dp * flown, chance: dp, hours: bh + p.turnaround / 60 })

      const hours = flown * bh
      const fuel = ft.fuel * hours * (1 + age * 0.005) * fuelPrice * retrofitFuelFactor(fly)
      const maint = maintPerHour(ft, yearFrac(s)) * (1 + age / 10) * hours * discount * (r.sub ? SUB_COST_FACTOR : 1)
      const size = sizeOf(ft)
      const cheap = r.sub ? SUB_COST_FACTOR : 1 // the subsidiary flies on cheaper contracts
      const crew = hours * money2020(s, 350 + size * (freighter ? 0.5 : 2.5)) * (s.training ? TRAINING_CREW : 1) * cheap * crewFam
      const landing = (big: boolean) => money2020(s, (150 + 2 * size) * (big ? 1.5 : 1))
      const fees = (flown / 2) * (landing(airport(r.from).size === 'L') + landing(airport(r.to).size === 'L')) * cheap
      const gates = (flown / 2) * (gateFee(s, airport(r.from), size) * gateFactor(s, r.from) + gateFee(s, airport(r.to), size) * gateFactor(s, r.to)) * cheap
      L.fuel += fuel
      L.maintenance += maint
      L.crew += crew
      L.fees += fees
      L.gates += gates
      agg.cost += fuel + maint + crew + fees + gates
      fly.condition = Math.max(0, fly.condition - hours * WEAR_PER_HOUR)
    }
  }

  delayedTotal -= rescueLate(s, lateToday, reservesFree)

  // 1. Local passengers: travel only on this route.
  const carried = new Map<string, Cabin>() // per direction per day
  const left = new Map<string, Cabin>()
  const ticketRev = new Map<string, number>()
  const wanted = new Map<string, Partial<Cabin>>() // passengers who wanted a seat, per seat offered
  const marketInfo = new Map<string, NonNullable<RouteStats['market']>>()
  const marketByClass = new Map<string, Cabin>() // per direction per day
  const onTime = new Map<string, number>()
  const cancelShare = new Map<string, number>()
  const quality = new Map<string, number>()
  const avgScore = (agg: Agg, c: (typeof CLASSES)[number]) => (agg.seats[c] > 0 ? agg.score[c] / agg.seats[c] : 0)
  const loyal = loyaltyStrength(s)
  const fresh = liveryNewFactor(s)
  const partners = partnerIds(s)
  const outside = outsideWeight(s)
  const floor = marketFloor(s)
  // The price agent and the marketing manager work from the same sums: what would other fares, or a campaign, have earned?
  const priceDue = priceAgentDue(s)
  const adPlans = !!s.agents.marketing
  const bestFares = new Map<string, Partial<Cabin>>()
  const adGains = new Map<string, number>()
  const noCompete = s.alliances.find((a) => a.id === s.playerAlliance?.id)?.rule === 'noCompete'
  for (const r of s.routes) {
    const agg = routeAgg.get(r.id)!
    const q = agg.qn ? agg.quality / agg.qn : 1
    const boost = campaignBoost(s, r)
    const feed = partnerFeed(s, r, partners)
    const rivals = rivalsOn(s, r.from, r.to)
    quality.set(r.id, q)
    const got = zero()
    const rest = zero()
    let rev = 0
    let marketTotal = 0
    const marketC = zero()
    const rivalPax = rivals.map(() => 0)
    for (const c of CLASSES) {
      const perDir = agg.seats[c]
      // The route's travellers in this class, shared by every airline that flies it.
      const market = marketDemand(s, r.from, r.to, r.distance, c) * feed
      const rivalOffers: Offer[] = rivals.map((x) => ({
        w: rivalWeight(x.ai, x.weekly, x.fare, c) * (partners.has(x.ai.id) ? (noCompete ? 0.1 : 0.25) : 1),
        seats: rivalSeats(x.ai, x.weekly, c, x.seats),
      }))
      const base = attractiveness(r.prices[c], refFare(s, r.distance, c, r.from, r.to), c, q, agg.weekly, avgScore(agg, c), routeReputation(s, r)) * loyaltyShareFactor(s, r, c, loyal) * subShareFactor(s, r, c) * fresh
      const seats = Math.max(0, perDir)
      const draw = (w: number, factor: number) => {
        const m = campaignMarket(market, w, rivalOffers, outside, floor, factor)
        return splitMarket(m.market, [{ w: m.w, seats }, ...rivalOffers], outside, floor)
      }
      const split = draw(base, boost.factor)
      const grown = campaignMarket(market, base, rivalOffers, outside, floor, boost.factor).market
      marketTotal += grown
      marketC[c] = grown
      rivals.forEach((_, i) => (rivalPax[i] += split.pax[i + 1]))
      if (perDir <= 0) continue
      // Some of those who chose you drop out when the fare climbs high above normal (gradually, not all at once).
      const will = bookingWillingness(r.prices[c], refFare(s, r.distance, c, r.from, r.to), c, avgScore(agg, c))
      got[c] = split.pax[0] * will
      if (!wanted.has(r.id)) wanted.set(r.id, {})
      wanted.get(r.id)![c] = (split.want[0] * will) / perDir
      if (boost.by.length) {
        const without = draw(base, 1).pax[0] * will
        const extra = (got[c] - without) * 2
        for (const cmp of boost.by) cmp.extraPax += extra / boost.by.length
      }
      if (adPlans || (priceDue && !r.manualPrice)) {
        const ref = refFare(s, r.distance, c, r.from, r.to)
        const score = avgScore(agg, c)
        const pull = (fare: number) => attractiveness(fare, ref, c, q, agg.weekly, score, routeReputation(s, r))
        const appeal = base / pull(r.prices[c])
        // What is left of a ticket after sales costs, handling and service on board.
        const margin = (fare: number) => fare * revMult * (1 - salesShare(s)) - money2020(s, PAX_HANDLING) - (agg.svcCost[c] - agg.svcRev[c]) / perDir
        if (priceDue && !r.manualPrice) {
          const best = bestFare(ref, (fare) => draw(appeal * pull(fare), boost.factor).pax[0] * bookingWillingness(fare, ref, c, score) * margin(fare))
          bestFares.set(r.id, { ...bestFares.get(r.id), [c]: best })
        }
        if (adPlans) {
          const more = draw(base, boost.factor * 1.15).pax[0] * will - got[c]
          adGains.set(r.id, (adGains.get(r.id) ?? 0) + more * 2 * margin(r.prices[c]))
        }
      }
      rest[c] = perDir - got[c]
      rev += got[c] * 2 * r.prices[c] * revMult
    }
    marketByClass.set(r.id, marketC)
    marketInfo.set(r.id, { total: marketTotal * 2, you: CLASSES.reduce((v, c) => v + got[c], 0) * 2, rivals: rivals.map((x, i) => ({ id: x.ai.id, pax: rivalPax[i] * 2 })) })
    carried.set(r.id, got)
    left.set(r.id, rest)
    ticketRev.set(r.id, rev)
    onTime.set(r.id, agg.flights ? 1 - agg.delayP / agg.flights : 1)
    cancelShare.set(r.id, agg.cancelled / Math.max(1e-9, agg.flights + agg.cancelled))
  }

  // 2. Transfer passengers: only through your hubs, using seats left over on both legs.
  const transfer = new Map<string, number>()
  const missed = new Map<string, number>()
  const missedHow = new Map<string, MissedResult>()
  for (const hub of s.bases.filter((b) => b.hub)) {
    const legs = s.routes.filter((r) => (r.from === hub.iata || r.to === hub.iata) && routeAgg.get(r.id)!.flights > 0)
    for (let i = 0; i < legs.length; i++) {
      for (let j = i + 1; j < legs.length; j++) {
        const r1 = legs[i]
        const r2 = legs[j]
        const A = r1.from === hub.iata ? r1.to : r1.from
        const B = r2.from === hub.iata ? r2.to : r2.from
        if (A === B) continue
        const a = airport(A)
        const b = airport(B)
        const dAB = distanceKm(a.lat, a.lon, b.lat, b.lon)
        if (dAB < 300) continue
        const detour = (r1.distance + r2.distance) / dAB
        if (detour > 1.8) continue
        const hasDirect = s.routes.some((r) => (r.from === A && r.to === B) || (r.from === B && r.to === A))
        const ct = connectTimeOf(hub)
        const factor = Math.max(0, 1 - (detour - 1) * 1.1) * (hasDirect ? 0.3 : 0.6) * (1 + 0.05 * loungeLevel(s, hub.iata)) * CONNECT_DEMAND[ct]
        const agg1 = routeAgg.get(r1.id)!
        const agg2 = routeAgg.get(r2.id)!
        const l1 = left.get(r1.id)!
        const l2 = left.get(r2.id)!
        const q = (quality.get(r1.id)! + quality.get(r2.id)!) / 2
        let paxConn = 0
        for (const c of CLASSES) {
          if (l1[c] <= 0 || l2[c] <= 0) continue
          const fare = refFare(s, dAB, c, A, B) * 0.9 * CONNECT_FARE[ct] // through fare, a bit cheaper than flying direct
          const svc = (avgScore(agg1, c) + avgScore(agg2, c)) / 2
          const share = marketShare(s, fare, refFare(s, dAB, c, A, B), c, q * 0.9, Math.min(agg1.weekly, agg2.weekly), svc)
          const pax = Math.min(marketDemand(s, A, B, dAB, c) * factor * share, l1[c], l2[c])
          if (pax <= 0) continue
          l1[c] -= pax
          l2[c] -= pax
          carried.get(r1.id)![c] += pax
          carried.get(r2.id)![c] += pax
          const rev = pax * 2 * fare * revMult
          const w1 = r1.distance / (r1.distance + r2.distance)
          ticketRev.set(r1.id, ticketRev.get(r1.id)! + rev * w1)
          ticketRev.set(r2.id, ticketRev.get(r2.id)! + rev * (1 - w1))
          paxConn += pax * 2
        }
        if (paxConn <= 0) continue
        transfer.set(r1.id, (transfer.get(r1.id) ?? 0) + paxConn)
        transfer.set(r2.id, (transfer.get(r2.id) ?? 0) + paxConn)
        // Half travel A -> hub -> B (first flight r1, onward r2), half the other way. A late first flight breaks the
        // connection if it is later than the hub's connection time allows; a cancelled one always does.
        const year = yearFrac(s)
        for (const [first, onward, origin] of [[r1, r2, A], [r2, r1, B]] as const) {
          const missRate = Math.min(1, (1 - onTime.get(first.id)!) * CONNECT_MISS[ct] + cancelShare.get(first.id)!)
          const m = (paxConn / 2) * missRate
          if (m <= 0) continue
          const aggOn = routeAgg.get(onward.id)!
          const res = missedConnections(s, m, aggOn.weekly / 7, refFare(s, dAB, 'Y', A, B), dAB, airport(origin).country, airport(hub.iata).country, year)
          missed.set(onward.id, (missed.get(onward.id) ?? 0) + m)
          missedHow.set(onward.id, addMissed(missedHow.get(onward.id) ?? emptyMissed(), res))
          missedTotal += m
        }
      }
    }
  }

  // 2b. Freight: belly cargo and freighters, local first, then through hubs.
  const cargoGot = new Map<string, number>() // kg per direction per day
  const cargoLeft = new Map<string, number>()
  const cargoRev = new Map<string, number>()
  const specialGot = new Map<string, number>()
  for (const r of s.routes) {
    const agg = routeAgg.get(r.id)!
    if (agg.cargoCap <= 0) {
      cargoGot.set(r.id, 0)
      cargoLeft.set(r.id, 0)
      cargoRev.set(r.id, 0)
      continue
    }
    const price = routeCargoRate(s, r)
    const share = cargoShare(s, price, refCargoRate(s, r.distance), agg.cargoWeekly, onTime.get(r.id)!)
    // Special cargo first: only big freighters take it, at a much higher rate.
    // Outsize pieces only fit the biggest freighters; the rest (pharma, animals, dangerous goods) any big freighter.
    let special = 0
    if (agg.specialCap > 0) {
      const dem = specialDemand(s, r.from, r.to, r.distance) * share
      const outsize = Math.min(agg.outsizeCap, dem * OUTSIZE_SHARE)
      special = outsize + Math.min(agg.specialCap - outsize, dem * (1 - OUTSIZE_SHARE))
    }
    const got = Math.min(agg.cargoCap - special, cargoDemand(s, r.from, r.to, r.distance) * share)
    cargoGot.set(r.id, got + special)
    cargoLeft.set(r.id, agg.cargoCap - got - special)
    cargoRev.set(r.id, (got + special * SPECIAL_RATE) * 2 * price)
    specialGot.set(r.id, special)
  }
  for (const hub of s.bases.filter((b) => b.hub)) {
    const legs = s.routes.filter((r) => (r.from === hub.iata || r.to === hub.iata) && cargoLeft.get(r.id)! > 0)
    for (let i = 0; i < legs.length; i++) {
      for (let j = i + 1; j < legs.length; j++) {
        const r1 = legs[i]
        const r2 = legs[j]
        const A = r1.from === hub.iata ? r1.to : r1.from
        const B = r2.from === hub.iata ? r2.to : r2.from
        if (A === B) continue
        const a = airport(A)
        const b = airport(B)
        const dAB = distanceKm(a.lat, a.lon, b.lat, b.lon)
        if (dAB < 300) continue
        const detour = (r1.distance + r2.distance) / dAB
        if (detour > 2) continue
        const rate = refCargoRate(s, dAB) * 0.9
        const share = cargoShare(s, rate, refCargoRate(s, dAB), Math.min(routeAgg.get(r1.id)!.cargoWeekly, routeAgg.get(r2.id)!.cargoWeekly), 0.9)
        const kg = Math.min(cargoDemand(s, A, B, dAB) * share * Math.max(0, 1 - (detour - 1) * 0.8) * 0.6, cargoLeft.get(r1.id)!, cargoLeft.get(r2.id)!)
        if (kg <= 0) continue
        cargoLeft.set(r1.id, cargoLeft.get(r1.id)! - kg)
        cargoLeft.set(r2.id, cargoLeft.get(r2.id)! - kg)
        cargoGot.set(r1.id, cargoGot.get(r1.id)! + kg)
        cargoGot.set(r2.id, cargoGot.get(r2.id)! + kg)
        const rev = kg * 2 * rate
        const w1 = r1.distance / (r1.distance + r2.distance)
        cargoRev.set(r1.id, cargoRev.get(r1.id)! + rev * w1)
        cargoRev.set(r2.id, cargoRev.get(r2.id)! + rev * (1 - w1))
      }
    }
  }

  // 3. Totals per route: tickets, on-board sales and service, fees.
  const snowByAirport = new Map<string, number>() // flights cancelled by snow today, by airport
  for (const r of s.routes) {
    const agg = routeAgg.get(r.id)!
    const got = carried.get(r.id)!
    let pax = 0
    let seats = 0
    let svcCost = 0
    let svcRev = 0
    const mkC = marketByClass.get(r.id)!
    const classes: NonNullable<RouteStats['classes']> = {}
    for (const c of CLASSES) {
      seats += agg.seats[c] * 2
      const n = got[c] * 2
      pax += n
      if (agg.seats[c] > 0 || mkC[c] > 0) classes[c] = { pax: n, seats: agg.seats[c] * 2, market: mkC[c] * 2 }
      if (agg.seats[c] > 0) {
        svcCost += n * (agg.svcCost[c] / agg.seats[c])
        svcRev += n * (agg.svcRev[c] / agg.seats[c])
      }
    }
    const seatsAll = agg.seats.Y + agg.seats.W + agg.seats.J + agg.seats.F
    const shopPart = seatsAll ? agg.dutyFree / seatsAll : 0
    const holiday = isHolidayAirport(airport(r.from)) || isHolidayAirport(airport(r.to))
    const shop = pax * shopPart * dutyFreePerPax(s, holiday, agg.hours, noDutyFree(airport(r.from).country, airport(r.to).country, yearFrac(s)))
    const paxFees = pax * money2020(s, PAX_HANDLING)
    const miss = missed.get(r.id) ?? 0
    const how = missedHow.get(r.id)
    const connCost = how ? missedCost(how) : 0
    L.connections = (L.connections ?? 0) + connCost
    const compensation = agg.cancelled * (seats / Math.max(1, agg.flights + agg.cancelled)) * 0.7 * money2020(s, 120)
    const tickets = ticketRev.get(r.id)!
    const sales = tickets * salesShare(s)
    L.sales = (L.sales ?? 0) + sales
    L.fees += paxFees
    L.service += svcCost
    L.compensation = (L.compensation ?? 0) + compensation
    L.onboardSales += svcRev + shop
    r.stats = {
      pax, seats, revenue: tickets + svcRev + shop, cost: agg.cost + paxFees + compensation + connCost + svcCost + sales,
      onTime: onTime.get(r.id)!, cancelled: agg.cancelled, service: seatsAll ? (agg.score.Y + agg.score.W + agg.score.J + agg.score.F) / seatsAll : 0,
      transfer: transfer.get(r.id) ?? 0, missed: miss, ratio: wanted.get(r.id), ...(how ? { missedHow: how } : {}),
      market: marketInfo.get(r.id),
      ...(bestFares.has(r.id) ? { bestFare: bestFares.get(r.id) } : {}),
      ...(adGains.has(r.id) ? { adGain: Math.round(adGains.get(r.id)!) } : {}),
      classes,
      legroom: agg.spareN ? agg.spare / agg.spareN : undefined,
      clean: routeCleanLevel(s, r.from, r.to),
      ...(agg.snow > 0.02 ? { snow: { at: agg.snowAt, level: agg.snow, cancelled: agg.snowCancelled } } : {}),
    }
    if (agg.snowCancelled > 0) snowByAirport.set(agg.snowAt, (snowByAirport.get(agg.snowAt) ?? 0) + agg.snowCancelled)
    const ckg = cargoGot.get(r.id)! * 2
    const crev = cargoRev.get(r.id)!
    const ccost = ckg * cargoHandling(s)
    L.cargoRevenue = (L.cargoRevenue ?? 0) + crev
    L.cargoCosts = (L.cargoCosts ?? 0) + ccost
    r.stats.cargo = ckg
    r.stats.cargoCap = agg.cargoCap * 2
    if (specialGot.get(r.id)) r.stats.cargoSpecial = specialGot.get(r.id)! * 2
    r.stats.cargoRevenue = crev
    r.stats.revenue += crev
    r.stats.cost += ccost
    L.revenue += tickets
    L.pax += pax
  }

  const extraBases = s.bases.filter((b) => b.iata !== s.settings.homeIata).length
  // Organisation: office, sales, IT and ground staff. A bigger airline needs more people per aircraft.
  L.overhead = staffCount(s) * money2020(s, STAFF_COST_PER_DAY) * (s.training ? TRAINING_STAFF : 1) + extraBases * money2020(s, 3000) + s.bases.filter((b) => b.hub).length * money2020(s, 20000)
  L.interest = (s.loan * 0.15) / DAYS_PER_YEAR
  L.cleaning = cleaningDay(s, () => rng(s))
  // One news line a day when snow grounded some of your flights, with the worst airports.
  const snowTotal = [...snowByAirport.values()].reduce((v, n) => v + n, 0)
  if (snowTotal >= 1) {
    const list = [...snowByAirport.entries()].filter(([, n]) => n >= 0.5).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([iata, n]) => `${iata} ${Math.round(n)}`).join(', ')
    news(s, 'news.snow', { n: Math.round(snowTotal), list })
  }
  L.agents = agentSalaryPerDay(s)
  const loyaltyToday = loyaltyDay(s, L.pax, L.revenue)
  L.loyalty = loyaltyToday.cost
  L.pointsSales = loyaltyToday.income
  L.lounges = loungeDailyCost(s)
  L.alliance = allianceDailyFee(s)
  L.allianceIncome = allianceDailyIncome(s)
  L.marketing = L.marketing ?? 0
  if (fuelPrice > 0) settleContracts(s, L.fuel / fuelPrice)
  facilityDay(s, L)
  winterDay(s, L)
  // Profit tax: a quarter of each day's profit. Losses are not taxed.
  L.tax = Math.max(0, ledgerIncome(L) - ledgerCosts(L)) * TAX_RATE
  s.cash += ledgerIncome(L) - ledgerCosts(L)
  backfillHistory(s)
  s.ledger.push(L)
  if (s.ledger.length > 400) s.ledger.shift()
  recordDay(s, L)
  runPriceAgent(s)
  const ads = runMarketingAgent(s, () => nid(s, 'c'))
  if (ads.length) news(s, 'news.marketingAgent', { n: ads.length })

  // reputation
  if (flightsTotal > 0) {
    const onTimeAll = 1 - delayedTotal / Math.max(1, flightsTotal - cancelledTotal)
    const cancelRate = cancelledTotal / flightsTotal
    const service = serviceRepN ? serviceRep / serviceRepN : 0
    const missRate = L.pax ? missedTotal / L.pax : 0
    const target = Math.max(0, Math.min(100, 25 + 65 * onTimeAll - 200 * cancelRate + 15 * service - 100 * missRate + reputationBoost(s) + (s.playerAlliance ? 4 : 0) + (s.training ? TRAINING_REP : 0)))
    s.reputation += (target - s.reputation) * 0.03
    subReputationDay(s, reputationBoost(s) + (s.playerAlliance ? 4 : 0) + (s.training ? TRAINING_REP : 0))
    staffDay(s, L, onTimeAll, cancelRate)
  } else staffDay(s, L, 1, 0)
  if (s.day % 7 === 0) weeklyStars(s, () => rng(s), (key, params) => news(s, key, params))
  milestonesDay(s)

  checkFinances(s)
}

/** Simulates the days that passed in real time since the last tick. Returns days simulated. */
/** Most days a game makes up for in one go after you were away. */
export const MAX_CATCH_UP = 400

/** How many game days have passed since the last simulated one. */
export function daysBehind(s: GameState, now: number, maxDays = MAX_CATCH_UP): number {
  if (s.paused) return 0
  return Math.min(maxDays, Math.max(0, Math.floor((now - s.lastTickAt) / (s.settings.minutesPerDay * 60_000))))
}

export function catchUp(s: GameState, now: number, maxDays = MAX_CATCH_UP): number {
  if (s.paused) {
    s.lastTickAt = now
    return 0
  }
  const ms = s.settings.minutesPerDay * 60_000
  let n = 0
  while (now - s.lastTickAt >= ms && n < maxDays) {
    simulateDay(s)
    s.lastTickAt += ms
    n++
  }
  if (n >= maxDays) s.lastTickAt = now
  return n
}

export function isOver(s: GameState): boolean {
  return yearOf(s) > s.settings.endYear
}

export function dayFraction(s: GameState, now: number): number {
  if (s.paused) return 0.5
  const ms = s.settings.minutesPerDay * 60_000
  return Math.min(1, Math.max(0, (now - s.lastTickAt) / ms))
}

export function ledgerCosts(L: LedgerDay): number {
  return (
    L.fuel + L.maintenance + L.crew + L.fees + L.gates + L.service + (L.compensation ?? 0) + (L.connections ?? 0) + (L.agents ?? 0) +
    (L.marketing ?? 0) + (L.loyalty ?? 0) + (L.lounges ?? 0) + (L.cargoCosts ?? 0) + (L.alliance ?? 0) + (L.facilities ?? 0) + (L.cleaning ?? 0) + (L.sales ?? 0) + (L.tax ?? 0) + L.leases + L.overhead + L.interest
  )
}

/** Everything that came in: tickets, on-board sales, cargo, points, alliance and facility income. */
export function ledgerIncome(L: LedgerDay): number {
  return L.revenue + (L.onboardSales ?? 0) + (L.pointsSales ?? 0) + (L.cargoRevenue ?? 0) + (L.allianceIncome ?? 0) + (L.facilityIncome ?? 0)
}

/** Delivered planes per type. */
export function countByType(s: GameState): Map<string, number> {
  const m = new Map<string, number>()
  for (const p of s.planes) if (p.status !== 'delivery') m.set(p.typeId, (m.get(p.typeId) ?? 0) + 1)
  return m
}

export function companyValue(s: GameState): number {
  return s.cash - s.loan + s.planes.reduce((v, p) => v + (p.owned ? p.value : 0), 0)
}

/** Brings an older save up to date. Returns null if it cannot be read. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function migrate(raw: any): GameState | null {
  if (!raw || typeof raw !== 'object') return null
  if (raw.version === 1) {
    for (const p of raw.planes ?? []) {
      p.config = { cabin: p.cabin, ife: 'none', catering: 'none', newspapers: false, wifi: false }
      delete p.cabin
    }
    for (const b of raw.bases ?? []) b.terminal = false
    for (const n of raw.news ?? []) n.scope = n.key.startsWith('event.') || n.key === 'news.newType' || n.key === 'news.endType' ? 'world' : 'own'
    for (const l of raw.ledger ?? []) {
      l.gates = 0
      l.service = 0
    }
    raw.regPrefix = defaultRegPrefix(airport(raw.settings.homeIata).country)
    raw.regCounter = 0
    raw.templates = []
    raw.version = 2
  }
  if (raw.version === 2) {
    // Round 2: on-board product per class, duty free and hubs.
    const conv = (c: any) => {
      const oldCat: Record<string, string> = { snack: 'snack', meal: 'hotMeal', premium: 'multiCourse' }
      const prod = { ...defaultClassProduct(), catering: oldCat[c.catering] ?? 'none', newspapers: !!c.newspapers }
      if (!CATERING_OPTIONS.includes(prod.catering as never)) prod.catering = 'none'
      const ife = IFE_OPTIONS.includes(c.ife) ? c.ife : 'none'
      return {
        cabin: c.cabin,
        ife,
        wifi: !!c.wifi,
        dutyFree: false,
        product: { Y: { ...prod }, W: { ...prod }, J: { ...prod }, F: { ...prod } },
        templateName: c.templateName,
      }
    }
    for (const p of raw.planes ?? []) p.config = conv(p.config)
    raw.templates = (raw.templates ?? []).map((t: any) => ({ id: t.id, name: t.name, typeId: t.typeId, ...conv(t), templateName: t.name }))
    for (const b of raw.bases ?? []) b.hub = false
    for (const l of raw.ledger ?? []) {
      l.onboardSales = 0
      l.compensation = 0
    }
    raw.version = 3
  }
  if (raw.version === 3) {
    // Round 3, block A: traffic rights, historic events, fuel market and agents.
    raw.settings.trafficRights = 'off' // existing worlds keep their freedom; new worlds choose
    raw.settings.openSkies = true
    raw.settings.historicEvents = false
    raw.fuelIndex = 1
    raw.fuelHistory = []
    raw.fuelContracts = []
    raw.agents = {}
    raw.historicDone = []
    raw.version = 4
  }
  if (raw.version === 4) {
    raw.campaigns = []
    raw.loyalty = null
    raw.version = 5
  }
  if (raw.version === 5) {
    raw.cargoDivision = null
    raw.version = 6
  }
  if (raw.version === 6) {
    raw.playerAlliance = null
    raw.codeshares = []
    createAI(raw as GameState, () => rng(raw as GameState))
    raw.version = 7
  }
  if (raw.version === 7) {
    // Round 4: a bigger, living market. The computer airlines are created anew; your alliance membership stays if it still can.
    const had = raw.playerAlliance as { id: string; since: number } | null
    createAI(raw as GameState, () => rng(raw as GameState))
    raw.codeshares = []
    raw.playerAlliance = had && !allianceProblemIgnoringSize(raw as GameState, had.id) ? had : null
    raw.version = 8
  }
  if (raw.version === 8) {
    raw.studies = []
    raw.version = 9
  }
  if (raw.version === 9) {
    // Round 7: money in today's euros instead of dollars of the game year. Scale every amount once.
    rescaleMoney(raw as GameState, EUR_PER_USD / cpi(yearFrac(raw as GameState)))
    raw.version = 10
  }
  // Paid food and drink moved to the trolley menu: food served for a fee becomes menu items at a normal price.
  if (raw.version === SAVE_VERSION) {
    for (const c of [...(raw.planes ?? []).map((p: { config: Config }) => p.config), ...(raw.templates ?? [])]) if (c?.product) paidCateringToMenu(c)
  }
  // Version 1.2: leases get an end date. Planes leased long ago keep at least half a year.
  if (raw.version === SAVE_VERSION) {
    for (const p of raw.planes ?? []) if (!p.owned && p.leaseEnd === undefined) p.leaseEnd = Math.max(p.builtDay + LEASE_YEARS * DAYS_PER_YEAR, raw.day + 365)
  }
  // Version 1.2: the chef menu and the multi-course menu need your own catering kitchen. Tell older saves once.
  if (raw.version === SAVE_VERSION && !raw.menuNotice) {
    raw.menuNotice = true
    const fancy = (raw.planes ?? []).some((p: Plane) => CLASSES.some((k) => ['chef', 'multiCourse'].includes(p.config?.product?.[k]?.catering)))
    if (fancy && !(raw.bases ?? []).some((b: Base) => b.kitchen)) (raw.news ??= []).unshift({ day: raw.day, key: 'fac.menuDowngraded', scope: 'own' })
  }
  // Version 1.5: fleet families. Families already in the fleet count as trained.
  if (raw.version === SAVE_VERSION && !raw.families) {
    raw.families = [...new Set((raw.planes ?? []).map((p: Plane) => familyOfType(p.typeId)))]
    // Version 1.5: cleaning contracts. Every base starts with a basic one-year contract, so nothing gets dirty at once.
    for (const b of raw.bases ?? []) if (!b.cleaning) b.cleaning = { level: 1, years: 1, start: raw.day, until: raw.day + 365 }
  }
  if (raw.version === SAVE_VERSION) resetLongHaulOnce(raw as GameState)
  return raw.version === SAVE_VERSION ? (raw as GameState) : null
}

/** Food and drink is either served free (catering) or sold from the trolley (menu); converts the old 'paid catering'. */
export function paidCateringToMenu(c: Config) {
  for (const k of CLASSES) {
    const p = c.product[k]
    if (!p || p.cateringFree !== false) continue
    const menu = { ...p.menu }
    const lvl = p.catering
    if (lvl !== 'none') {
      menu.softDrinks ??= 'normal'
      menu.coffee ??= 'normal'
    }
    if (lvl === 'snack' || lvl === 'sandwich') menu.snacks ??= 'normal'
    if (lvl === 'hotMeal' || lvl === 'multiCourse' || lvl === 'chef') menu.meal ??= 'normal'
    p.menu = menu
    p.catering = 'none'
    p.cateringFree = true
  }
}

// ---------- fuel contracts and agents ----------

export function buyFuelContract(s: GameState, share: number, months: number) {
  const problem = contractProblem(s, share)
  if (problem) throw new GameError(problem)
  signContract(s, share, months, nid(s, 'f'))
  news(s, 'news.fuelContract', { pct: Math.round(share * 100), months })
}

export function hireAgent(s: GameState, kind: AgentKind, level: 1 | 2 | 3) {
  const def = AGENTS.find((a) => a.kind === kind)
  if (!def || !def.available) throw new GameError('err.notAvailable')
  if (deliveredCount(s) < def.minPlanes) throw new GameError('err.agentPlanes', { n: def.minPlanes })
  if (s.financeState === 'administration' || s.financeState === 'bankrupt') throw new GameError('err.administration')
  const had = s.agents[kind]
  s.agents[kind] = { level, since: had?.since ?? s.day }
  news(s, had ? 'news.agentLevel' : 'news.agentHired', { agent: kind, level })
}

export function fireAgent(s: GameState, kind: AgentKind) {
  if (!s.agents[kind]) return
  delete s.agents[kind]
  news(s, 'news.agentFired', { agent: kind })
}

// ---------- marketing and loyalty ----------

export function startCampaign(s: GameState, kind: CampaignKind, target?: string, size?: EventSize) {
  const problem = campaignProblem(s, kind, target, size)
  if (problem) throw new GameError(problem, { n: MEGA_PER_YEAR })
  const c = newCampaign(s, nid(s, 'c'), kind, target, size)
  assertCanSpend(s, c.cost)
  s.cash -= c.cost
  const last = s.ledger[s.ledger.length - 1]
  if (last) last.marketing = (last.marketing ?? 0) + c.cost
  s.campaigns.unshift(c)
  if (s.campaigns.length > 60) s.campaigns.length = 60
  if (kind === 'event') {
    // The event belongs to the world: in multiplayer every airline flying there gets the extra travellers.
    const e = eventFor(s, c, nid(s, 'e'))
    s.events.push(e)
    news(s, 'news.eventOrganised', { name: s.settings.airlineName, region: e.region!.name, pct: Math.round(c.effect * 100), size: size ?? 'small' }, 'world')
    return
  }
  news(s, 'news.campaign', { kind })
}

export function launchLoyalty(s: GameState, name: string) {
  if (s.loyalty) return
  const cost = loyaltyLaunchCost(s)
  assertCanSpend(s, cost)
  s.cash -= cost
  s.loyalty = { name: name.trim() || s.settings.airlineName + ' Miles', startedDay: s.day, members: 0 }
  news(s, 'news.loyalty', { name: s.loyalty.name })
}

// ---------- cargo ----------

export function openCargoDivision(s: GameState, name: string) {
  if (s.cargoDivision) return
  if (deliveredCount(s) < CARGO_DIVISION_PLANES) throw new GameError('err.cargoPlanes', { n: CARGO_DIVISION_PLANES })
  const cost = cargoDivisionCost(s)
  assertCanSpend(s, cost)
  s.cash -= cost
  s.cargoDivision = { name: name.trim() || s.settings.airlineName + ' Cargo', openedDay: s.day }
  news(s, 'news.cargoDivision', { name: s.cargoDivision.name })
}

export function convertPlane(s: GameState, planeId: string) {
  const p = plane(s, planeId)
  const info = conversionInfo(s, p, yearOf(s), planeAgeYears(s, p))
  if (info.problem) throw new GameError(info.problem, { year: aircraft(p.typeId).convert?.from ?? 0 })
  assertCanSpend(s, info.cost)
  s.cash -= info.cost
  p.status = 'convert'
  p.statusUntil = s.day + info.days
  p.schedule = []
  p.config = { ...cloneConfig(p.config), cabin: { Y: 0, W: 0, J: 0, F: 0 }, ife: 'none', wifi: false, dutyFree: false, templateName: undefined }
  news(s, 'news.converting', { reg: p.reg, days: info.days })
}

export function setCargoPrice(s: GameState, routeId: string, price: number) {
  const r = s.routes.find((x) => x.id === routeId)
  if (!r) throw new GameError('err.gone')
  r.cargoPrice = Math.max(0.01, price)
}

// ---------- alliances and codeshares ----------

function bookAlliance(s: GameState, cost: number) {
  const last = s.ledger[s.ledger.length - 1]
  if (last) last.alliance = (last.alliance ?? 0) + cost
}

export function joinAlliance(s: GameState, id: string) {
  const problem = allianceProblem(s, id, deliveredCount(s))
  if (problem) throw new GameError(problem, { n: ALLIANCE_MIN_PLANES, rep: 55 })
  const cost = allianceJoinCost(s)
  assertCanSpend(s, cost)
  s.cash -= cost
  bookAlliance(s, cost)
  s.playerAlliance = { id, since: s.day }
  // Codeshares with airlines from other alliances end when you join.
  const al = s.alliances.find((a) => a.id === id)!
  s.codeshares = s.codeshares.filter((c) => {
    const ai = s.ai.find((x) => x.id === c.aiId)
    return ai && !ai.alliance
  })
  news(s, 'news.allianceJoined', { name: s.settings.airlineName, alliance: al.name }, 'world')
}

export function leaveAlliance(s: GameState) {
  if (!s.playerAlliance) return
  const al = s.alliances.find((a) => a.id === s.playerAlliance!.id)
  s.playerAlliance = null
  if (al && al.leader === ME(s)) {
    const next = membersOf(s, al.id).sort((a, b) => b.routes.length - a.routes.length)[0]
    if (next) {
      al.leader = next.human ?? next.id
      if (next.human) mailPlayer(s, next.human, 'news.deal.nowLeader', { alliance: al.name })
    }
    else s.alliances = s.alliances.filter((a) => a.id !== al.id)
    s.deals = s.deals?.filter((d) => d.alliance !== al.id)
  }
  worldNews(s, 'news.allianceLeft', { name: s.settings.airlineName, alliance: al?.name ?? '' })
}

export function signCodeshare(s: GameState, aiId: string) {
  const problem = codeshareProblem(s, aiId, deliveredCount(s))
  if (problem) throw new GameError(problem, { n: 10 })
  const human = s.ai.find((a) => a.id === aiId)!.human
  if (human) return proposeDeal(s, human, 'codeshare')
  const cost = codeshareCost(s)
  assertCanSpend(s, cost)
  s.cash -= cost
  bookAlliance(s, cost)
  s.codeshares.push({ aiId, since: s.day })
  news(s, 'news.codeshare', { name: s.ai.find((a) => a.id === aiId)!.name })
}

export function endCodeshare(s: GameState, aiId: string) {
  s.codeshares = s.codeshares.filter((c) => c.aiId !== aiId)
}

function allianceProblemIgnoringSize(s: GameState, id: string): boolean {
  const rival = homeRival(s)
  return !!rival && rival.alliance === id
}

export function foundAlliance(s: GameState, name: string) {
  const problem = foundProblem(s, deliveredCount(s))
  if (problem) throw new GameError(problem, { n: FOUND_MIN_PLANES, rep: FOUND_MIN_REP })
  const cost = allianceFoundCost(s)
  assertCanSpend(s, cost)
  s.cash -= cost
  bookAlliance(s, cost)
  const id = nid(s, 'al')
  const al = { id, name: name.trim() || s.settings.airlineName + ' Alliance', color: '#2b8a3e', leader: ME(s), fee: 'normal' as const, rule: 'free' as const }
  s.alliances.push(al)
  s.playerAlliance = { id, since: s.day }
  // Codeshare partners without an alliance become members straight away.
  for (const c of s.codeshares) {
    const ai = s.ai.find((a) => a.id === c.aiId)
    if (ai && !ai.alliance && !inviteProblem(s, ai.id, 9999)) ai.alliance = id
  }
  s.codeshares = s.codeshares.filter((c) => s.ai.find((a) => a.id === c.aiId)?.alliance !== id)
  news(s, 'news.allianceFounded', { name: s.settings.airlineName, alliance: al.name }, 'world')
}

function myAlliance(s: GameState) {
  const al = s.alliances.find((a) => a.leader === ME(s))
  if (!al) throw new GameError('err.notLeader')
  return al
}

export function inviteToAlliance(s: GameState, aiId: string) {
  const al = myAlliance(s)
  const problem = inviteProblem(s, aiId, deliveredCount(s))
  if (problem) throw new GameError(problem)
  const ai = s.ai.find((a) => a.id === aiId)!
  if (ai.human) return proposeDeal(s, ai.human, 'alliance', al.id)
  ai.alliance = al.id
  s.codeshares = s.codeshares.filter((c) => c.aiId !== aiId)
  news(s, 'news.aiJoined', { name: ai.name, alliance: al.name }, 'world')
}

export function expelFromAlliance(s: GameState, aiId: string) {
  const al = myAlliance(s)
  const ai = s.ai.find((a) => a.id === aiId && a.alliance === al.id)
  if (!ai) return
  ai.alliance = null
  if (ai.human) {
    for (const x of s.ai) if (x.human === ai.human) x.alliance = null
    mailPlayer(s, ai.human, 'news.deal.expelled', { alliance: al.name }, true)
  }
  news(s, 'news.memberExpelled', { name: ai.name, alliance: al.name }, 'world')
}

export function setAllianceFee(s: GameState, fee: 'low' | 'normal' | 'high') {
  myAlliance(s).fee = fee
}

export function setAllianceRule(s: GameState, rule: 'free' | 'noCompete') {
  myAlliance(s).rule = rule
}

export function renameAlliance(s: GameState, name: string) {
  if (name.trim()) myAlliance(s).name = name.trim()
}

/** Leaving your own alliance hands it to the biggest member, or ends it. */
export function allianceMembers(s: GameState, id: string) {
  return membersOf(s, id)
}

// ---------- organisation ----------

/** Passenger handling per passenger (check-in, baggage, airport passenger charge), 2020 dollars. */
export const PAX_HANDLING = NEW_COSTS ? 12 : 6
export const STAFF_COST_PER_DAY = 165 // 2020 dollars per employee

/** Office and ground staff (not crew): grows faster than the fleet, because a big airline needs departments. */
export function staffCount(s: GameState): number {
  const n = deliveredCount(s)
  if (n === 0) return 0
  if (!NEW_COSTS) return Math.round(5 + 8 * n * (1 + n / 35))
  // About 40 people per 737-sized aircraft (check-in, sales, office); a turboprop needs fewer, a jumbo more.
  // Departments come on top as the airline grows.
  let size = 0
  for (const p of s.planes) if (p.status !== 'delivery') size += Math.min(3, Math.max(0.35, sizeOf(aircraft(p.typeId)) / 130))
  return Math.round(5 + 40 * size + (8 * n * n) / 35)
}

// ---------- market research ----------

export function startStudy(s: GameState, from: string, to: string) {
  const problem = studyProblem(s, from, to)
  if (problem) throw new GameError(problem)
  s.studies.push(newStudy(s, nid(s, 'st'), from, to))
}

/** Multiply every stored amount of money by f (used once when the currency changed). */
function rescaleMoney(s: GameState, f: number) {
  s.cash *= f
  s.loan *= f
  for (const p of s.planes) {
    p.value *= f
    p.leaseMonthly *= f
  }
  for (const r of s.routes) {
    for (const c of CLASSES) r.prices[c] = Math.round(r.prices[c] * f)
    if (r.cargoPrice) r.cargoPrice *= f
    r.stats.revenue *= f
    r.stats.cost *= f
    if (r.stats.cargoRevenue) r.stats.cargoRevenue *= f
  }
  for (const d of s.ledger) {
    const rec = d as unknown as Record<string, number>
    for (const k of Object.keys(rec)) if (k !== 'day' && k !== 'pax' && typeof rec[k] === 'number') rec[k] *= f
  }
  for (const o of s.usedMarket) o.price *= f
  for (const c of s.fuelContracts) {
    c.price *= f
    c.result *= f
  }
  if (s.fuelRule) s.fuelRule.below *= f
  s.fuelHistory = s.fuelHistory.map((v) => v * f)
  for (const c of s.campaigns) c.cost *= f
  for (const ai of s.ai) {
    ai.cash *= f
    if (ai.monthProfit) ai.monthProfit *= f
    if (ai.monthRevenue) ai.monthRevenue *= f
    for (const r of ai.routes) {
      r.profit *= f
      if (r.revenue) r.revenue *= f
    }
  }
}
