import { AIRCRAFT, airport, availableNew } from './data'
import { defaultConfig, refFare } from './economy'
import { defaultRegPrefix } from './sim'
import { distanceKm } from './geo'
import { lastMonthResult } from './history'
import type { AIAirline, AircraftType, Base, GameState, Livery, LiveryDesign, Plane, Route, RouteStats } from './types'

// ---------- airline profiles ----------
// What anyone may see of another airline: fleet, routes with frequencies and fares, bases, livery and the airline's
// total revenue and profit. Kept secret: load factor and profit per route, cash and debts, agents and studies, and
// aircraft still on order. The same view feeds the "watch along" map mode, which draws another airline's planes and
// routes exactly as its owner sees them.

export interface PublicMonth {
  m: number // months since year 0 (see history.ts)
  income: number
  costs: number
  pax: number
  planes: number
}

export interface PublicAirline {
  key: string // 'me', a computer airline id, or 'h:<uid>' for another player
  name: string
  player?: string // login name of a real player (shown with 👤)
  human?: string // their user id
  color: string
  home: string
  foundedYear: number
  stars?: number
  alliance: string | null
  livery?: Livery
  subsidiary?: { name: string; color: string; kind: string; livery?: Livery }
  /** Only the library designs that fly on special planes. */
  liveryLibrary?: LiveryDesign[]
  cargoDivision?: string | null
  bases: Base[]
  planes: Plane[]
  routes: Route[]
  history: PublicMonth[]
  monthRevenue: number
  monthProfit: number
  milestones?: Record<string, number>
  /** Computer airlines have no real aircraft: their fleet is estimated from their routes. */
  estimated?: boolean
  day: number
}

const ZERO_STATS: RouteStats = { pax: 0, seats: 0, revenue: 0, cost: 0, onTime: 1, cancelled: 0 }

/** A player's airline as others may see it. */
export function publicView(g: GameState, key: string, extra: { player?: string; human?: string; color?: string } = {}): PublicAirline {
  const month = lastMonthResult(g)
  const planes: Plane[] = g.planes
    .filter((p) => p.status !== 'delivery')
    .map((p) => ({
      id: p.id, typeId: p.typeId, reg: p.reg, builtDay: p.builtDay, owned: true, leaseMonthly: 0, value: 0,
      config: p.config, condition: 100, turnaround: p.turnaround, status: p.status, statusUntil: 0, base: p.base,
      schedule: p.schedule.map((a) => ({ ...a })), ...(p.freighter ? { freighter: true } : {}), ...(p.sub ? { sub: true } : {}), ...(p.special ? { special: p.special } : {}),
      ...(p.retrofits?.length ? { retrofits: [...p.retrofits] } : {}),
    }))
  const routes: Route[] = g.routes.map((r) => ({
    id: r.id, from: r.from, to: r.to, distance: r.distance, prices: { ...r.prices }, openedDay: r.openedDay,
    ...(r.cargoPrice !== undefined ? { cargoPrice: r.cargoPrice } : {}), ...(r.sub ? { sub: true } : {}),
    // Capacity and punctuality are public; passengers, revenue and cost per route are not.
    stats: { ...ZERO_STATS, seats: r.stats.seats, onTime: r.stats.onTime, cancelled: r.stats.cancelled },
  }))
  const bases: Base[] = g.bases.map((b) => ({
    iata: b.iata, openedDay: b.openedDay, runwayBonus: b.runwayBonus, extraRunways: b.extraRunways, terminal: b.terminal, hub: b.hub,
    lounge: b.lounge, upgrade: null, mro: b.mro, kitchen: b.kitchen, winter: b.winter,
  }))
  return {
    key, name: g.settings.airlineName, player: extra.player, human: extra.human, color: extra.color ?? g.livery?.tail ?? '#1971c2',
    home: g.settings.homeIata, foundedYear: g.foundedYear ?? g.settings.startYear, stars: g.stars,
    alliance: g.playerAlliance?.id ?? null, livery: g.livery,
    subsidiary: g.subsidiary ? { name: g.subsidiary.name, color: g.subsidiary.color, kind: g.subsidiary.kind, ...(g.subsidiary.livery ? { livery: g.subsidiary.livery } : {}) } : undefined,
    liveryLibrary: (g.liveryLibrary ?? []).filter((d) => g.planes.some((p) => p.special === d.id && p.status !== 'delivery')),
    cargoDivision: g.cargoDivision?.name ?? null, bases, planes, routes,
    history: (g.history ?? []).slice(-120).map((h) => ({ m: h.m, income: h.income, costs: h.costs, pax: h.pax, planes: h.planes })),
    monthRevenue: month.revenue, monthProfit: month.profit, milestones: g.milestones, day: g.day,
  }
}

function hash(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return h >>> 0
}

/** The type a computer airline would fly on a route of this length, in this year. One short- and one long-haul type
 *  per airline, so its fleet looks like a real one (few families). */
function aiType(ai: AIAirline, year: number, km: number): AircraftType | null {
  const long = km > 4500
  const want = long ? (ai.tier === 'major' ? 300 : 250) : ai.lowCost ? 180 : ai.tier === 'small' ? (km < 900 ? 70 : 110) : ai.tier === 'mid' ? 150 : 170
  const pool = AIRCRAFT.filter((t) => !t.freighter && t.seats > 0 && year >= t.from && (availableNew(t, year) || (t.until ?? 9999) + 20 >= year) && t.range >= km * 1.05)
  if (!pool.length) return null
  pool.sort((a, b) => Math.abs(a.seats - want) - Math.abs(b.seats - want) || b.from - a.from)
  const pick = pool.slice(0, Math.min(3, pool.length))
  return pick[hash(ai.id + (long ? 'L' : 'S')) % pick.length]
}

/** A computer airline as a profile, with an estimated fleet flying its routes. */
export function aiPublicView(s: GameState, ai: AIAirline): PublicAirline {
  const year = s.settings.startYear + s.day / 365
  const hub = ai.hub
  const routes: Route[] = []
  const planes: Plane[] = []
  const prefix = defaultRegPrefix(ai.country)
  let n = 0
  const reg = () => {
    const h = hash(ai.id + ':' + n)
    const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    return prefix + '-' + L[h % 26] + L[(h >>> 5) % 26] + L[(h >>> 10) % 26]
  }
  // Per type: planes that still have hours left this week, so short routes share aircraft.
  const open = new Map<string, { p: Plane; hours: number }[]>()
  const WEEK_HOURS = 7 * 13
  for (const r of ai.routes) {
    let dist: number
    try {
      const a = airport(hub)
      const b = airport(r.to)
      dist = Math.round(distanceKm(a.lat, a.lon, b.lat, b.lon))
    } catch {
      continue
    }
    const t = aiType(ai, year, dist)
    if (!t) continue
    const id = `${ai.id}:${r.to}`
    const fare = Math.round(refFare(s, dist, 'Y', hub, r.to) * r.fare)
    routes.push({ id, from: hub, to: r.to, distance: dist, prices: { Y: fare, W: 0, J: 0, F: 0 }, openedDay: r.since, stats: { ...ZERO_STATS, seats: (r.weekly / 7) * t.seats } })
    const bh = dist / t.speed + 0.6
    let weekly = r.weekly
    const list = open.get(t.id) ?? []
    open.set(t.id, list)
    while (weekly > 0) {
      let slot = list.find((x) => x.hours >= bh * 2)
      if (!slot) {
        n++
        const p: Plane = {
          id: 'a' + n, typeId: t.id, reg: reg(), builtDay: s.day - 365 * (2 + (hash(ai.id + n) % 14)), owned: true, leaseMonthly: 0, value: 0,
          config: defaultConfig(t), condition: 100, turnaround: 45, status: 'active', statusUntil: 0, base: hub, schedule: [],
        }
        planes.push(p)
        slot = { p, hours: WEEK_HOURS }
        list.push(slot)
      }
      const fit = Math.max(1, Math.min(weekly, Math.floor(slot.hours / (bh * 2))))
      slot.p.schedule.push({ routeId: id, weekly: fit })
      slot.hours -= fit * bh * 2
      weekly -= fit
    }
  }
  const livery: Livery = { body: '#ffffff', tail: ai.color, accent: ai.color, symbol: 'initial' }
  const base: Base = { iata: hub, openedDay: ai.founded, runwayBonus: 0, extraRunways: 0, terminal: false, hub: ai.tier === 'major', upgrade: null }
  return {
    key: ai.id, name: ai.name, color: ai.color, home: hub, foundedYear: Math.floor(s.settings.startYear + ai.founded / 365),
    alliance: ai.alliance, livery, bases: [base], planes, routes, history: [],
    monthRevenue: ai.monthRevenue ?? 0, monthProfit: ai.monthProfit ?? 0, estimated: true, day: s.day,
  }
}

/** A game state that shows another airline on the map: their planes, routes and bases in the shared world of yours. */
export function spectateState(s: GameState, a: PublicAirline): GameState {
  return {
    ...s,
    settings: { ...s.settings, airlineName: a.name, homeIata: a.home },
    planes: a.planes,
    routes: a.routes,
    bases: a.bases,
    livery: a.livery,
    subsidiary: a.subsidiary ? { name: a.subsidiary.name, color: a.subsidiary.color, kind: a.subsidiary.kind as 'budget' | 'regional', foundedDay: 0, readyDay: 0, reputation: 0 } : undefined,
    cargoDivision: a.cargoDivision ? { name: a.cargoDivision, openedDay: 0 } : null,
    ai: s.ai.filter((x) => x.id !== a.key && !(a.human && x.human === a.human)),
  }
}
