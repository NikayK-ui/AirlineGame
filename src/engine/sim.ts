import { AIRCRAFT, AIRPORTS, aircraft, airport, availableNew } from './data'
import {
  DAYS_PER_YEAR, blockHours, cabinSpace, defaultCabin, defaultPrices, fuelPricePerKg, inRegion, maintPerHour,
  marketDemand, marketShare, money2020, newPrice, refFare, revenueMultiplier, runwayOf, startCash, weeklySlots, yearFrac, yearOf,
} from './economy'
import { distanceKm } from './geo'
import {
  CLASSES, type ActiveEvent, type Airport, type Base, type Cabin, type EventKind, type GameState, type LedgerDay,
  type NewsItem, type Plane, type Route, type Settings,
} from './types'

export const SAVE_VERSION = 1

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

function news(s: GameState, key: string, params?: NewsItem['params']) {
  s.news.unshift({ day: s.day, key, params })
  if (s.news.length > 200) s.news.length = 200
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

export function effectiveRunway(s: GameState, a: Airport): number {
  const b = baseOf(s, a.iata)
  return runwayOf(a) + (b ? b.runwayBonus : 0)
}

export function slotsAt(s: GameState, a: Airport): number {
  const b = baseOf(s, a.iata)
  return Math.round(weeklySlots(a) * (1 + 0.5 * (b ? b.extraRunways : 0)))
}

/** Weekly departures this airline uses at an airport. */
export function slotsUsed(s: GameState, iata: string): number {
  let n = 0
  for (const p of s.planes) {
    for (const a of p.schedule) {
      const r = s.routes.find((x) => x.id === a.routeId)
      if (r && (r.from === iata || r.to === iata)) n += a.weekly
    }
  }
  return n
}

export function planeHoursPerWeek(s: GameState, p: Plane): number {
  const t = aircraft(p.typeId)
  let h = 0
  for (const a of p.schedule) {
    const r = s.routes.find((x) => x.id === a.routeId)
    if (r) h += a.weekly * 2 * (blockHours(t, r.distance) + p.turnaround / 60)
  }
  return h
}

export function maxExtraWeekly(s: GameState, p: Plane, r: Route): number {
  const t = aircraft(p.typeId)
  const free = 168 - planeHoursPerWeek(s, p)
  return Math.max(0, Math.floor(free / (2 * (blockHours(t, r.distance) + p.turnaround / 60))))
}

/** Chance per flight of a delay, 0..1. */
export function delayChance(s: GameState, p: Plane): number {
  const util = planeHoursPerWeek(s, p) / 168
  let c = 0.03 + Math.max(0, util - 0.55) * 0.35
  if (p.turnaround < 45) c += (45 - p.turnaround) * 0.004
  c += (100 - p.condition) / 600
  return Math.min(0.9, c)
}

// ---------- new game ----------

export function newGame(settings: Settings): GameState {
  const s: GameState = {
    version: SAVE_VERSION,
    settings,
    day: 0,
    cash: startCash(settings.startYear, settings.difficulty),
    loan: 0,
    financeState: 'ok',
    financeDeadline: 0,
    reputation: 50,
    planes: [],
    routes: [],
    bases: [{ iata: settings.homeIata, openedDay: 0, runwayBonus: 0, extraRunways: 0, upgrade: null }],
    usedMarket: [],
    events: [],
    news: [],
    ledger: [],
    firstPlaneDeal: true,
    nextId: 1,
    lastTickAt: Date.now(),
    paused: false,
    seed: Math.floor(Math.random() * 2 ** 31),
  }
  refreshUsedMarket(s)
  news(s, 'news.founded', { name: settings.airlineName, iata: settings.homeIata })
  return s
}

// ---------- purchases ----------

export function firstPlaneCap(s: GameState): number {
  return startCash(s.settings.startYear, s.settings.difficulty) * 0.5
}

export function buyPrice(s: GameState, typeId: string): number {
  const p = newPrice(aircraft(typeId), yearFrac(s))
  return s.firstPlaneDeal ? Math.min(p, firstPlaneCap(s)) : p
}

export function leaseMonthly(s: GameState, typeId: string): number {
  return newPrice(aircraft(typeId), yearFrac(s)) * 0.009
}

function assertCanSpend(s: GameState, amount: number) {
  if (s.financeState === 'administration' || s.financeState === 'bankrupt') throw new GameError('err.administration')
  if (s.cash < amount) throw new GameError('err.noCash')
}

function makePlane(s: GameState, typeId: string, base: string, builtDay: number, owned: boolean, value: number, lease: number, deliveryDays: number, condition = 100): Plane {
  const t = aircraft(typeId)
  return {
    id: nid(s, 'p'),
    typeId,
    reg: 'PH-' + String.fromCharCode(65 + ((s.nextId * 7) % 26), 65 + ((s.nextId * 13) % 26), 65 + ((s.nextId * 3) % 26)),
    builtDay,
    owned,
    leaseMonthly: lease,
    value,
    cabin: defaultCabin(t),
    condition,
    turnaround: 60,
    status: deliveryDays > 0 ? 'delivery' : 'active',
    statusUntil: s.day + deliveryDays,
    base,
    schedule: [],
  }
}

export function buyNew(s: GameState, typeId: string, base: string) {
  const t = aircraft(typeId)
  if (!availableNew(t, yearOf(s))) throw new GameError('err.notAvailable')
  const price = buyPrice(s, typeId)
  assertCanSpend(s, price)
  s.cash -= price
  const days = 20 + Math.round(t.seats / 8)
  const p = makePlane(s, typeId, base, s.day + days, true, price, 0, days)
  s.planes.push(p)
  if (s.firstPlaneDeal) news(s, 'news.firstDeal')
  s.firstPlaneDeal = false
  news(s, 'news.ordered', { type: t.name, days })
  return p
}

export function leaseNew(s: GameState, typeId: string, base: string) {
  const t = aircraft(typeId)
  if (!availableNew(t, yearOf(s))) throw new GameError('err.notAvailable')
  const monthly = leaseMonthly(s, typeId)
  assertCanSpend(s, monthly * 2)
  s.cash -= monthly * 2 // deposit
  const p = makePlane(s, typeId, base, s.day + 7, false, 0, monthly, 7)
  s.planes.push(p)
  s.firstPlaneDeal = false
  news(s, 'news.leased', { type: t.name })
  return p
}

export function buyUsed(s: GameState, offerId: string, base: string) {
  const o = s.usedMarket.find((x) => x.id === offerId)
  if (!o) throw new GameError('err.gone')
  assertCanSpend(s, o.price)
  s.cash -= o.price
  s.usedMarket = s.usedMarket.filter((x) => x.id !== offerId)
  const p = makePlane(s, o.typeId, base, o.builtDay, true, o.price, 0, 3, o.condition)
  s.planes.push(p)
  s.firstPlaneDeal = false
  news(s, 'news.boughtUsed', { type: aircraft(o.typeId).name })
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
  s.planes = s.planes.filter((x) => x.id !== planeId)
}

function refreshUsedMarket(s: GameState) {
  const year = yearOf(s)
  const pool = AIRCRAFT.filter((t) => t.from <= year - 2 && (t.until === null || t.until >= year - 30))
  s.usedMarket = []
  for (let i = 0; i < 12 && pool.length; i++) {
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

export function setCabin(s: GameState, planeId: string, cabin: Cabin) {
  const p = plane(s, planeId)
  const t = aircraft(p.typeId)
  if (cabinSpace(cabin) > t.seats + 0.001) throw new GameError('err.cabinFull')
  p.cabin = cabin
}

export function setTurnaround(s: GameState, planeId: string, minutes: number) {
  const p = plane(s, planeId)
  const old = p.turnaround
  p.turnaround = Math.max(30, Math.min(180, Math.round(minutes)))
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

export function startCheck(s: GameState, planeId: string) {
  const p = plane(s, planeId)
  if (p.status !== 'active' && p.status !== 'reserve') throw new GameError('err.notActive')
  const cost = checkCost(s, p)
  assertCanSpend(s, cost)
  s.cash -= cost
  p.status = 'check'
  p.statusUntil = s.day + 7
}

export function checkCost(s: GameState, p: Plane): number {
  return newPrice(aircraft(p.typeId), yearFrac(s)) * 0.02
}

// ---------- routes ----------

export function openRoute(s: GameState, from: string, to: string): Route {
  if (from === to) throw new GameError('err.sameAirport')
  if (!baseOf(s, from)) throw new GameError('err.needBase')
  if (s.routes.some((r) => (r.from === from && r.to === to) || (r.from === to && r.to === from))) throw new GameError('err.routeExists')
  const a = airport(from)
  const b = airport(to)
  const distance = Math.round(distanceKm(a.lat, a.lon, b.lat, b.lon))
  const r: Route = {
    id: nid(s, 'r'), from, to, distance, prices: defaultPrices(s, distance), openedDay: s.day,
    stats: { pax: 0, seats: 0, revenue: 0, cost: 0, onTime: 1, cancelled: 0 },
  }
  s.routes.push(r)
  return r
}

export function closeRoute(s: GameState, routeId: string) {
  for (const p of s.planes) p.schedule = p.schedule.filter((a) => a.routeId !== routeId)
  s.routes = s.routes.filter((r) => r.id !== routeId)
}

export function setPrices(s: GameState, routeId: string, prices: Cabin) {
  const r = s.routes.find((x) => x.id === routeId)
  if (!r) return
  for (const c of CLASSES) r.prices[c] = Math.max(1, Math.round(prices[c]))
}

export function suggestedPrice(s: GameState, r: Route, cls: (typeof CLASSES)[number]) {
  return refFare(s, r.distance, cls)
}

/** Why a plane cannot fly a route, or null if it can. */
export function routeProblem(s: GameState, p: Plane, r: Route): string | null {
  const t = aircraft(p.typeId)
  if (t.range < r.distance) return 'err.range'
  if (t.runway > effectiveRunway(s, airport(r.from)) || t.runway > effectiveRunway(s, airport(r.to))) return 'err.runway'
  return null
}

export function assign(s: GameState, planeId: string, routeId: string, weekly: number) {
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
  for (const iata of [r.from, r.to]) {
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
  const cost = baseCost(s, iata)
  assertCanSpend(s, cost)
  s.cash -= cost
  s.bases.push({ iata, openedDay: s.day, runwayBonus: 0, extraRunways: 0, upgrade: null })
  news(s, 'news.baseOpened', { iata })
}

export function upgradeCost(s: GameState, kind: 'runway' | 'extraRunway', iata: string): number {
  const big = airport(iata).size === 'L'
  if (kind === 'runway') return money2020(s, big ? 300e6 : 180e6)
  return money2020(s, big ? 900e6 : 600e6)
}

export function upgradeDays(kind: 'runway' | 'extraRunway'): number {
  return kind === 'runway' ? 2 * DAYS_PER_YEAR : 4 * DAYS_PER_YEAR
}

export function startUpgrade(s: GameState, iata: string, kind: 'runway' | 'extraRunway') {
  const b = baseOf(s, iata)
  if (!b) throw new GameError('err.needBase')
  if (b.upgrade) throw new GameError('err.upgradeBusy')
  if (kind === 'runway' && b.runwayBonus >= 1000) throw new GameError('err.maxUpgrade')
  if (kind === 'extraRunway' && b.extraRunways >= 2) throw new GameError('err.maxUpgrade')
  const cost = upgradeCost(s, kind, iata)
  assertCanSpend(s, cost)
  s.cash -= cost
  b.upgrade = { kind, readyDay: s.day + upgradeDays(kind) }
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
    }
  }
}

// ---------- events ----------

const EVENT_CHANCE: Record<EventKind, number> = { fuelCrisis: 1 / 2500, recession: 1 / 3500, storm: 1 / 60, boom: 1 / 120, strike: 1 / 900 }

function maybeEvents(s: GameState) {
  s.events = s.events.filter((e) => {
    if (e.endDay <= s.day) {
      news(s, 'event.end.' + e.kind, { region: e.region?.name ?? '' })
      return false
    }
    return true
  })
  for (const kind of Object.keys(EVENT_CHANCE) as EventKind[]) {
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
      case 'strike':
        if (s.planes.length < 3) continue
        e = { id: nid(s, 'e'), kind, startDay: s.day, endDay: s.day + 2 + Math.floor(rng(s) * 5), factor: 0.25 }
        break
    }
    s.events.push(e)
    news(s, 'event.start.' + kind, { region: e.region?.name ?? '', pct: Math.round((e.factor - 1) * 100) })
  }
}

// ---------- the daily simulation ----------

export function simulateDay(s: GameState) {
  if (s.financeState === 'bankrupt') return
  const prevYear = yearOf(s)
  s.day++
  const year = yearOf(s)
  if (year !== prevYear) {
    for (const t of AIRCRAFT) {
      if (t.from === year) news(s, 'news.newType', { type: t.name })
      if (t.until === year - 1) news(s, 'news.endType', { type: t.name })
    }
  }
  if (s.day % 30 === 0) refreshUsedMarket(s)
  maybeEvents(s)

  // statuses
  for (const p of s.planes) {
    if ((p.status === 'delivery' || p.status === 'check' || p.status === 'broken') && s.day >= p.statusUntil) {
      if (p.status === 'delivery') news(s, 'news.delivered', { type: aircraft(p.typeId).name, reg: p.reg })
      if (p.status === 'check') p.condition = Math.max(p.condition, 95 - planeAgeYears(s, p))
      p.status = 'active'
    }
  }
  for (const b of s.bases) {
    if (b.upgrade && s.day >= b.upgrade.readyDay) {
      if (b.upgrade.kind === 'runway') b.runwayBonus += 500
      else b.extraRunways += 1
      news(s, 'news.upgradeDone', { iata: b.iata })
      b.upgrade = null
    }
  }

  // technical failures and reserves
  const strike = s.events.find((e) => e.kind === 'strike')
  const reservesFree = new Map<string, number>()
  for (const p of s.planes) if (p.status === 'reserve') reservesFree.set(p.base, (reservesFree.get(p.base) ?? 0) + 1)
  const covered = new Set<string>()
  for (const p of s.planes) {
    if (p.status !== 'active' || p.schedule.length === 0) continue
    const age = planeAgeYears(s, p)
    const chance = 0.0015 * (1 + age / 8) * (1.6 - p.condition / 100)
    if (rng(s) < chance) {
      p.status = 'broken'
      p.statusUntil = s.day + 1 + Math.floor(rng(s) * 3)
      news(s, 'news.broken', { reg: p.reg, type: aircraft(p.typeId).name })
    }
  }
  for (const p of s.planes) {
    if (p.status !== 'broken' || p.schedule.length === 0) continue
    const free = reservesFree.get(p.base) ?? 0
    if (free > 0) {
      reservesFree.set(p.base, free - 1)
      covered.add(p.id)
    }
  }

  const fuelPrice = fuelPricePerKg(s)
  const revMult = revenueMultiplier(s)
  const L: LedgerDay = { day: s.day, revenue: 0, fuel: 0, maintenance: 0, crew: 0, fees: 0, leases: 0, overhead: 0, interest: 0, pax: 0 }
  const routeAgg = new Map<string, { seats: Cabin; weekly: number; quality: number; qn: number; delayP: number; cancelled: number; flights: number; cost: number }>()
  for (const r of s.routes) routeAgg.set(r.id, { seats: { Y: 0, W: 0, J: 0, F: 0 }, weekly: 0, quality: 0, qn: 0, delayP: 0, cancelled: 0, flights: 0, cost: 0 })

  let cancelledTotal = 0
  let flightsTotal = 0
  let delayedTotal = 0

  for (const p of s.planes) {
    const t = aircraft(p.typeId)
    const age = planeAgeYears(s, p)
    p.value *= 1 - 0.05 / DAYS_PER_YEAR
    if (!p.owned) L.leases += p.leaseMonthly / 30
    const idleMaint = maintPerHour(t, yearFrac(s)) * 0.5
    if (p.status === 'delivery') continue
    L.maintenance += idleMaint
    const flying = p.status === 'active' || covered.has(p.id)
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
      let opShare = 1
      if (strike) opShare -= strike.factor
      const storm = s.events.find((e) => e.kind === 'storm' && e.region && (inRegion(airport(r.from), e.region) || inRegion(airport(r.to), e.region)))
      if (storm) opShare -= 0.3
      opShare = Math.max(0, opShare)
      agg.cancelled += flightsToday * (1 - opShare)
      cancelledTotal += flightsToday * (1 - opShare)
      const flown = flightsToday * opShare
      agg.flights += flown
      for (const c of CLASSES) agg.seats[c] += (a.weekly / 7) * opShare * p.cabin[c]
      agg.weekly += a.weekly * opShare
      const q = (1 - Math.min(0.35, age * 0.012)) * (0.8 + (0.2 * p.condition) / 100)
      agg.quality += q * flown
      agg.qn += flown
      const dp = Math.min(0.95, delayChance(s, p) + (storm ? 0.4 : 0))
      agg.delayP += dp * flown
      delayedTotal += dp * flown

      const hours = flown * blockHours(t, r.distance)
      const fuel = t.fuel * hours * (1 + age * 0.005) * fuelPrice
      const maint = maintPerHour(t, yearFrac(s)) * (1 + age / 15) * hours
      const crew = hours * money2020(s, 350 + t.seats * 2.5)
      const sizeFee = (big: boolean) => money2020(s, (250 + 3 * t.seats) * (big ? 1.5 : 1))
      const fees = (flown / 2) * (sizeFee(airport(r.from).size === 'L') + sizeFee(airport(r.to).size === 'L'))
      L.fuel += fuel
      L.maintenance += maint
      L.crew += crew
      L.fees += fees
      agg.cost += fuel + maint + crew + fees
      p.condition = Math.max(0, p.condition - hours * 0.012)
    }
  }

  for (const r of s.routes) {
    const agg = routeAgg.get(r.id)!
    const quality = agg.qn ? agg.quality / agg.qn : 1
    let pax = 0
    let seats = 0
    let revenue = 0
    for (const c of CLASSES) {
      const perDir = agg.seats[c]
      seats += perDir * 2
      if (perDir <= 0) continue
      const demand = marketDemand(s, r.from, r.to, r.distance, c)
      const share = marketShare(s, r.prices[c], refFare(s, r.distance, c), c, quality, agg.weekly)
      const carried = Math.min(perDir, demand * share) * 2
      pax += carried
      revenue += carried * r.prices[c] * revMult
    }
    const paxFees = pax * money2020(s, 6)
    L.fees += paxFees
    const onTime = agg.flights ? 1 - agg.delayP / agg.flights : 1
    const compensation = agg.cancelled * (seats / Math.max(1, agg.flights + agg.cancelled)) * 0.7 * money2020(s, 120)
    L.fees += compensation
    r.stats = { pax, seats, revenue, cost: agg.cost + paxFees + compensation, onTime, cancelled: agg.cancelled }
    L.revenue += revenue
    L.pax += pax
  }

  const overhead = money2020(s, 4000) + s.planes.length * money2020(s, 800) + s.bases.length * money2020(s, 3000)
  L.overhead = overhead
  L.interest = (s.loan * 0.15) / DAYS_PER_YEAR
  const costs = L.fuel + L.maintenance + L.crew + L.fees + L.leases + L.overhead + L.interest
  s.cash += L.revenue - costs
  s.ledger.push(L)
  if (s.ledger.length > 400) s.ledger.shift()

  // reputation
  if (flightsTotal > 0) {
    const onTime = 1 - delayedTotal / Math.max(1, flightsTotal - cancelledTotal)
    const cancelRate = cancelledTotal / flightsTotal
    const target = Math.max(0, Math.min(100, 30 + 70 * onTime - 200 * cancelRate))
    s.reputation += (target - s.reputation) * 0.03
  }

  checkFinances(s)
}

/** Simulates the days that passed in real time since the last tick. Returns days simulated. */
export function catchUp(s: GameState, now: number, maxDays = 400): number {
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

export function companyValue(s: GameState): number {
  return s.cash - s.loan + s.planes.reduce((v, p) => v + (p.owned ? p.value : 0), 0)
}
