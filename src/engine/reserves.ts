import { isFreighter, sizeOf } from './cargo'
import { aircraft } from './data'
import { MRO_CHECK_DAYS } from './facilities'
import { newPrice, yearFrac } from './economy'
import { routeBlockHours } from './winds'
import { CHECK_DAYS, GameError, MAINT_AT_ONCE, WEAR_PER_HOUR, baseOf, breakdownChance, pickReserve, planeAgeYears, routeProblem } from './sim'
import { CLASSES, type GameState, type Plane } from './types'

// ---------- reserve adviser ----------
// A one-off purchase. For every base it works out how many planes are out on a normal day (breakdowns and heavy
// maintenance) and which reserves, per aircraft type, catch most of those flights. It replays many days with the same
// rules the game uses to send in a reserve (pickReserve), so one reserve may serve several types.
// Weather, strikes, sick crew and ordinary delays are not something a reserve plane can solve.

export const ADVISER_COST = 100_000
/** The advice stops adding reserves once, for every type, this share of the flights of planes on the ground is caught. */
export const ADVISER_TARGET = 0.8
/** A reserve that would fly on fewer days than this (share of days) is not worth advising. */
const MIN_USE = 0.08
/** Without a maintenance manager the adviser assumes you send planes to heavy maintenance at this condition. */
const DEFAULT_THRESHOLD = 60
/** Days replayed: fewer for a big fleet, which has plenty of planes out on every one of them. */
const sampleDays = (planes: number) => Math.round(Math.max(120, Math.min(500, 15_000 / Math.max(1, planes))))
/** A reserve only counts as a good stand-in when it is about as big: a small one leaves passengers behind, and a 777
 *  on 737 routes costs far too much. (In the game any reserve that can fly the routes still steps in.) */
const FIT_MIN = 0.7
const FIT_MAX = 1.7
const BREAKDOWN_DAYS = 2 // average of 1, 2 or 3 days

export function buyReserveAdviser(s: GameState) {
  if (s.reserveAdviser !== undefined) return
  if (s.financeState === 'administration' || s.financeState === 'bankrupt') throw new GameError('err.administration')
  if (s.cash < ADVISER_COST) throw new GameError('err.noCash')
  s.cash -= ADVISER_COST
  s.reserveAdviser = s.day
}

export interface ReserveLine {
  typeId: string
  freighter: boolean
  flying: number // planes with a timetable
  have: number // reserves now
  advised: number
  covered: boolean // with the advice, most lost flights of this type are caught (maybe by a reserve of another type)
}

export interface ReserveAdvice {
  base: string
  sub: boolean // planes of the subsidiary only replace each other
  lines: ReserveLine[]
  lost: number // share of the flights that would be lost without any reserve
  now: number // share of those flights caught by the reserves you have
  then: number // share caught when you follow the advice
}

/** Chance that a plane is broken, and that it is in heavy maintenance, on any day. */
function outChances(s: GameState, p: Plane): { broken: number; check: number } {
  const t = aircraft(p.typeId)
  let hours = 0
  for (const a of p.schedule) {
    const r = s.routes.find((x) => x.id === a.routeId)
    if (!r) continue
    const b = routeBlockHours(t, r, null)
    hours += (a.weekly / 7) * (b.out + b.back)
  }
  const age = planeAgeYears(s, p)
  const low = s.agents.maintenance ? s.maintThreshold ?? DEFAULT_THRESHOLD : DEFAULT_THRESHOLD
  const high = Math.max(low + 1, 95 - age) // condition after heavy maintenance
  const cycle = (high - low) / Math.max(0.001, hours * WEAR_PER_HOUR)
  const days = baseOf(s, p.base)?.mro ? MRO_CHECK_DAYS : CHECK_DAYS
  const check = days / (cycle + days)
  return { check, broken: Math.min(0.5, breakdownChance(age, (high + low) / 2) * BREAKDOWN_DAYS) * (1 - check) }
}

/** Fixed random numbers, so the advice does not jump around from day to day. */
function noise(seed: number): () => number {
  let x = seed >>> 0
  return () => {
    x = (x + 0x6d2b79f5) >>> 0
    let v = Math.imul(x ^ (x >>> 15), 1 | x)
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296
  }
}

/** Seats, or for a freighter its size: how much a plane can take over from another. */
const capacity = (p: Plane) => (isFreighter(p) ? sizeOf(aircraft(p.typeId)) : CLASSES.reduce((v, c) => v + p.config.cabin[c], 0))
const keyOf = (p: Plane) => p.typeId + (isFreighter(p) ? ':f' : '')

export function reserveAdvice(s: GameState): ReserveAdvice[] {
  const pools = new Map<string, Plane[]>()
  for (const p of s.planes) {
    if (p.status === 'delivery' || p.status === 'convert') continue
    const k = p.base + (p.sub ? ':sub' : '')
    const list = pools.get(k)
    if (list) list.push(p)
    else pools.set(k, [p])
  }
  // The maintenance manager may only have a few planes in the hangar at once, over the whole airline.
  const chances = new Map(s.planes.filter((p) => p.schedule.length > 0).map((p) => [p.id, outChances(s, p)]))
  const wanted = [...chances.values()].reduce((v, c) => v + c.check, 0)
  const limit = s.agents.maintenance ? MAINT_AT_ONCE[s.agents.maintenance.level - 1] : Infinity
  const squeeze = Math.min(1, limit / Math.max(0.001, wanted))

  const out: ReserveAdvice[] = []
  for (const planes of pools.values()) {
    const flying = planes.filter((p) => p.schedule.length > 0)
    const reserves = planes.filter((p) => p.status === 'reserve' || (p.status !== 'active' && p.backToReserve))
    if (!flying.length && !reserves.length) continue
    out.push(advisePool(s, planes[0].base, !!planes[0].sub, flying, reserves, chances, squeeze))
  }
  return out.sort((a, b) => b.lines.reduce((v, l) => v + l.flying, 0) - a.lines.reduce((v, l) => v + l.flying, 0))
}

function advisePool(s: GameState, base: string, sub: boolean, flying: Plane[], reserves: Plane[], chances: Map<string, { broken: number; check: number }>, squeeze: number): ReserveAdvice {
  const flights = new Map(flying.map((p) => [p.id, p.schedule.reduce((v, a) => v + a.weekly, 0)]))
  const total = [...flights.values()].reduce((v, n) => v + n, 0)

  // Which planes are out, for a few hundred days.
  const samples = sampleDays(flying.length)
  const rnd = noise(20261223)
  const days: Plane[][] = []
  let lost = 0
  const lostOf = new Map<string, number>() // the same per type
  for (let i = 0; i < samples; i++) {
    const day: Plane[] = []
    for (const p of flying) {
      const c = chances.get(p.id)!
      if (rnd() < c.broken + c.check * squeeze) {
        day.push(p)
        lost += flights.get(p.id)!
        lostOf.set(keyOf(p), (lostOf.get(keyOf(p)) ?? 0) + flights.get(p.id)!)
      }
    }
    if (day.length) days.push(day)
  }

  // One example plane per type at this base, to stand in as a reserve.
  const example = new Map<string, Plane>()
  for (const p of [...reserves, ...flying]) if (!example.has(keyOf(p))) example.set(keyOf(p), p)
  const spare = (key: string, n: number): Plane => ({ ...example.get(key)!, id: key + '#' + n, schedule: [] })

  /** Per type of the planes on the ground: flights caught by this set of reserves, how many of those by a reserve that
   *  is about the right size (fit), the same weighed by the room it offers, and on how many days it is used. */
  type Caught = Map<string, { plain: number; fit: number; room: number; used: number }>
  const caught = (set: Plane[]): Caught => {
    const m: Caught = new Map()
    if (set.length) for (const day of days) {
      const free = [...set]
      for (const p of day) {
        const r = pickReserve(s, p, free)
        if (!r) continue
        free.splice(free.indexOf(r), 1)
        const c = m.get(keyOf(p)) ?? { plain: 0, fit: 0, room: 0, used: 0 }
        const n = flights.get(p.id)!
        const room = capacity(r) / Math.max(1, capacity(p))
        c.plain += n
        if (room >= FIT_MIN && room <= FIT_MAX) {
          c.used++
          c.fit += n
          c.room += n * Math.min(1, room)
        }
        m.set(keyOf(p), c)
        if (!free.length) break
      }
    }
    return m
  }
  const all = (m: Caught) => [...m.values()].reduce((v, c) => v + c.plain, 0)

  // Add the reserve that helps most for its price, one at a time, until enough flights of every type are caught.
  const have = new Map<string, number>()
  for (const p of reserves) have.set(keyOf(p), (have.get(keyOf(p)) ?? 0) + 1)
  const advised = new Map<string, number>()
  const set: Plane[] = []
  // Only types that can take over at least one plane's timetable here.
  const useful = [...example.keys()].filter((k) => flying.some((p) => isFreighter(p) === isFreighter(example.get(k)!) && p.schedule.every((a) => {
    const r = s.routes.find((x) => x.id === a.routeId)
    return !r || !routeProblem(s, example.get(k)!, r)
  })))
  const shortTypes = (m: Caught) => [...lostOf.keys()].filter((k) => (m.get(k)?.fit ?? 0) < lostOf.get(k)! * ADVISER_TARGET)
  let now = caught(reserves)
  if (!shortTypes(now).length) {
    // The reserves the player has already do the job: no other mix, at most fewer.
    set.push(...reserves)
    for (const [k, n] of have) advised.set(k, n)
  } else now = caught(set)
  for (;;) {
    const short = shortTypes(now)
    if (!short.length) break
    let best: { key: string; plane: Plane; result: Caught; gain: number } | null = null
    for (const key of useful) {
      const n = advised.get(key) ?? 0
      const plane = spare(key, n)
      const result = caught([...set, plane])
      const more = (f: 'room' | 'used') => short.reduce((v, k) => v + (result.get(k)?.[f] ?? 0) - (now.get(k)?.[f] ?? 0), 0)
      if (more('used') < samples * MIN_USE) continue
      // When two types help about as much, keep the reserve the player already has.
      const gain = (more('room') / newPrice(aircraft(plane.typeId), yearFrac(s))) * (n < (have.get(key) ?? 0) ? 1.25 : 1)
      if (gain > 0 && (!best || gain > best.gain)) best = { key, plane, result, gain }
    }
    if (!best) break
    set.push(best.plane)
    advised.set(best.key, (advised.get(best.key) ?? 0) + 1)
    now = best.result
  }
  // An early pick may have become unnecessary: drop every reserve that no type misses, the dearest first.
  const enough = (m: Caught) => [...lostOf.keys()].every((k) => (m.get(k)?.fit ?? 0) >= Math.min(now.get(k)?.fit ?? 0, lostOf.get(k)! * ADVISER_TARGET))
  for (const p of [...set].sort((x, y) => newPrice(aircraft(y.typeId), yearFrac(s)) - newPrice(aircraft(x.typeId), yearFrac(s)))) {
    const rest = set.filter((x) => x !== p)
    const result = caught(rest)
    if (!enough(result)) continue
    set.splice(set.indexOf(p), 1)
    advised.set(keyOf(p), advised.get(keyOf(p))! - 1)
    now = result
  }

  const lines = [...example.entries()].map(([key, p]) => ({
    typeId: p.typeId,
    freighter: isFreighter(p),
    flying: flying.filter((x) => keyOf(x) === key).length,
    have: have.get(key) ?? 0,
    advised: advised.get(key) ?? 0,
    covered: (now.get(key)?.fit ?? 0) >= (lostOf.get(key) ?? 0) * 0.5,
  })).sort((a, b) => b.flying - a.flying || a.typeId.localeCompare(b.typeId))
  const share = (v: number) => (lost > 0 ? v / lost : 0)
  return { base, sub, lines, lost: total > 0 ? lost / (total * samples) : 0, now: share(all(caught(reserves))), then: share(all(now)) }
}
