import type { ClassKey, GameState, Plane, Route, SubKind } from './types'
import { DAYS_PER_YEAR } from './economy'
import { monthIndex } from './history'
import { GameError, buyNew, leaseNew } from './sim'
import { realNameClash } from './realAirlines'

// ---------- subsidiary: a second brand inside your own airline ----------
// The subsidiary flies from your bases with its own name, colour, reputation and stars, and about 15% lower costs.
// Routes and planes belong to one of the two brands. Because it is the same network, passengers change between the
// two at your hubs. It may never be bigger than the parent, measured on ticket revenue over the last 12 months.

export const SUB_DEFAULT_COLOR = '#7048e8'
export const SUB_COST = 1e9
export const SUB_DAYS = 182
export const SUB_MIN_PLANES = 150
export const SUB_MIN_YEARS = 10
/** Crew, maintenance, landing and gate costs of subsidiary flights. */
export const SUB_COST_FACTOR = 0.85
/** Regional subsidiaries are strongest on short routes. */
export const REGIONAL_KM = 1500


export const isSub = (x: { sub?: boolean }) => !!x.sub
export const subReady = (s: GameState) => !!s.subsidiary && s.day >= s.subsidiary.readyDay

/** Why the subsidiary cannot be founded yet, or null. */
export function subFoundProblem(s: GameState): { key: string; params?: Record<string, number> } | null {
  if (s.subsidiary) return { key: 'sub.exists' }
  const planes = s.planes.filter((p) => p.status !== 'delivery').length
  if (planes < SUB_MIN_PLANES) return { key: 'sub.needPlanes', params: { n: SUB_MIN_PLANES, have: planes } }
  const years = s.day / DAYS_PER_YEAR
  if (years < SUB_MIN_YEARS) return { key: 'sub.needYears', params: { n: SUB_MIN_YEARS, have: Math.floor(years) } }
  if (s.financeState !== 'ok') return { key: 'err.administration' }
  if (s.cash < SUB_COST) return { key: 'err.noCash' }
  return null
}

export function foundSubsidiary(s: GameState, name: string, kind: SubKind, color: string) {
  const p = subFoundProblem(s)
  if (p) throw new GameError(p.key, p.params)
  const real = realNameClash(name, s.settings.realAirlines)
  if (real) throw new GameError('err.realName', { name: real })
  if (!/^#[0-9a-f]{6}$/i.test(color)) color = SUB_DEFAULT_COLOR
  s.cash -= SUB_COST
  s.subsidiary = {
    name: name.trim().slice(0, 40) || s.settings.airlineName + ' Express',
    kind: kind === 'regional' ? 'regional' : 'budget',
    color,
    foundedDay: s.day,
    readyDay: s.day + SUB_DAYS,
    reputation: 50,
  }
  s.news.unshift({ day: s.day, key: 'sub.newsFounded', params: { name: s.subsidiary.name }, scope: 'world' })
}

export function editSubsidiary(s: GameState, name: string, color: string) {
  const sub = s.subsidiary
  if (!sub) throw new GameError('sub.none')
  const real = realNameClash(name, s.settings.realAirlines)
  if (real) throw new GameError('err.realName', { name: real })
  if (name.trim()) sub.name = name.trim().slice(0, 40)
  if (/^#[0-9a-f]{6}$/i.test(color)) sub.color = color
}

/** Ticket revenue (incl. cargo and on-board sales the routes record) of each brand over the last 12 months. */
export function brandRevenue12(s: GameState): { parent: number; sub: number } {
  const now = monthIndex(s.day)
  const out = { parent: 0, sub: 0 }
  for (const r of s.routes) {
    let v = 0
    for (const m of r.hist ?? []) if (m.m > now - 12) v += m.revenue
    if (r.sub) out.sub += v
    else out.parent += v
  }
  return out
}

/** The subsidiary may only grow while its 12-month revenue is below the parent's. */
export function subTooBig(s: GameState): boolean {
  const r = brandRevenue12(s)
  return r.sub > 0 && r.sub >= r.parent
}

function growProblem(s: GameState): string | null {
  if (!s.subsidiary) return 'sub.none'
  if (!subReady(s)) return 'sub.notReady'
  if (subTooBig(s)) return 'sub.tooBig'
  return null
}

export function openSubRouteCheck(s: GameState) {
  const p = growProblem(s)
  if (p) throw new GameError(p)
}

/**
 * Everything that has to move with these planes and routes: routes the planes fly, other planes on those routes, and
 * so on, because a plane and its routes always belong to the same brand.
 */
export function moveGroup(s: GameState, planeIds: string[], routeIds: string[]): { planes: Plane[]; routes: Route[] } {
  const planes = new Set(planeIds)
  const routes = new Set(routeIds)
  let changed = true
  while (changed) {
    changed = false
    for (const p of s.planes) {
      const flies = p.schedule.some((a) => routes.has(a.routeId))
      if (flies && !planes.has(p.id)) {
        planes.add(p.id)
        changed = true
      }
      if (planes.has(p.id)) {
        for (const a of p.schedule) {
          if (!routes.has(a.routeId)) {
            routes.add(a.routeId)
            changed = true
          }
        }
      }
    }
  }
  return { planes: s.planes.filter((p) => planes.has(p.id)), routes: s.routes.filter((r) => routes.has(r.id)) }
}

/** Moves planes and routes (and whatever flies with them) to the subsidiary, or back to the parent. */
export function moveToBrand(s: GameState, planeIds: string[], routeIds: string[], toSub: boolean) {
  if (toSub) {
    const p = growProblem(s)
    if (p) throw new GameError(p)
  }
  const g = moveGroup(s, planeIds, routeIds)
  if (!g.planes.length && !g.routes.length) throw new GameError('err.gone')
  for (const p of g.planes) {
    if (toSub) p.sub = true
    else delete p.sub
  }
  for (const r of g.routes) {
    if (toSub) r.sub = true
    else delete r.sub
  }
  s.news.unshift({ day: s.day, key: toSub ? 'sub.newsMovedTo' : 'sub.newsMovedBack', params: { planes: g.planes.length, routes: g.routes.length, name: s.subsidiary?.name ?? '' }, scope: 'own' })
}

/** Orders new planes straight for the subsidiary. */
export function subOrder(s: GameState, typeId: string, base: string, lease: boolean, templateId?: string, count = 1) {
  const p = growProblem(s)
  if (p) throw new GameError(p)
  const before = new Set(s.planes.map((x) => x.id))
  if (lease) leaseNew(s, typeId, base, templateId, count)
  else buyNew(s, typeId, base, templateId, count)
  for (const x of s.planes) if (!before.has(x.id)) x.sub = true
}

/** Market share multiplier of the subsidiary's kind on a route, per class. */
export function subShareFactor(s: GameState, r: Route, c: ClassKey): number {
  if (!r.sub || !s.subsidiary) return 1
  if (s.subsidiary.kind === 'budget') return c === 'Y' ? 1.12 : 0.5
  return r.distance <= REGIONAL_KM ? 1.12 : 0.8
}

/** Reputation used for passengers on this route. */
export function routeReputation(s: GameState, r: Route): number {
  return r.sub && s.subsidiary ? s.subsidiary.reputation : s.reputation
}

/** Daily: the subsidiary's reputation follows how its own routes do. */
export function subReputationDay(s: GameState, boost: number) {
  const sub = s.subsidiary
  if (!sub) return
  let seats = 0
  let onTime = 0
  let service = 0
  let cancelled = 0
  let flightsSeats = 0
  let missed = 0
  let pax = 0
  for (const r of s.routes) {
    if (!r.sub || r.stats.seats <= 0) continue
    seats += r.stats.seats
    onTime += r.stats.onTime * r.stats.seats
    service += (r.stats.service ?? 0) * r.stats.seats
    cancelled += r.stats.cancelled
    flightsSeats += r.stats.seats
    missed += r.stats.missed ?? 0
    pax += r.stats.pax
  }
  if (seats <= 0) return
  const avgSeats = 150
  const cancelRate = cancelled / Math.max(1, cancelled + flightsSeats / avgSeats)
  const target = Math.max(0, Math.min(100, 25 + 65 * (onTime / seats) - 200 * cancelRate + 15 * (service / seats) - 100 * (pax ? missed / pax : 0) + boost))
  sub.reputation += (target - sub.reputation) * 0.03
}

export function brandCounts(s: GameState) {
  const subPlanes = s.planes.filter((p) => p.sub).length
  const subRoutes = s.routes.filter((r) => r.sub).length
  return { subPlanes, subRoutes, parentPlanes: s.planes.length - subPlanes, parentRoutes: s.routes.length - subRoutes }
}

