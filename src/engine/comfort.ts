import { aircraft } from './data'
import { cabinSpace, money2020 } from './economy'
import { sizeOf } from './cargo'
import { GameError } from './sim'
import type { Base, ClassKey, CleaningContract, CleanLevel, Config, GameState, Plane } from './types'

// ---------- comfort: legroom and cleaning ----------
// Legroom: every type has room for a maximum number of economy seats. Fewer seats than that gives every passenger more
// room. Passengers notice it, most on long flights: it counts in the on-board score (stars, the fare people accept).
// Cleaning: per base you sign a contract with a cleaning company. Planes are cleaned at your bases; a route whose
// planes never turn round at a base with a contract gets dirty planes. Cheap companies are sometimes sloppy or strike.

/** Unused cabin space as a share of the maximum (0 = packed to the maximum). */
export function spareSpace(typeId: string, c: Config): number {
  const max = aircraft(typeId).seats
  if (!max) return 0
  return Math.max(0, 1 - cabinSpace(c.cabin) / max)
}

/** Legroom level of a layout: -1 tight, 0 normal, 1 roomy. */
export function legroomLevel(spare: number): -1 | 0 | 1 {
  return spare < 0.05 ? -1 : spare >= 0.14 ? 1 : 0
}

/** Extra on-board score from legroom for economy-type classes. More room is liked, most on long flights; a cabin
 *  packed to the maximum is only held against you on long flights. */
export function legroomScore(spare: number, cls: ClassKey, hours: number): number {
  if (cls === 'J' || cls === 'F') return 0 // they have their own seats
  const v = Math.max(-0.4, Math.min(1, (spare - 0.04) / 0.1))
  const weight = v >= 0 ? 0.04 + 0.11 * Math.min(1, hours / 6) : 0.11 * Math.max(0, Math.min(1, (hours - 3) / 5))
  return v * weight
}

// ----- cleaning -----

export const CLEAN_LEVELS: CleanLevel[] = [1, 2, 3]
/** Cost per departure from the base, per seat (2020 dollars). */
const CLEAN_COST: Record<CleanLevel, number> = { 0: 0, 1: 0.6, 2: 1.5, 3: 3 }
/** On-board score of the cleaning (all classes). Without a contract planes get dirty. */
export const CLEAN_SCORE: Record<CleanLevel, number> = { 0: -0.08, 1: 0, 2: 0.05, 3: 0.11 }
/** Longer contracts are cheaper per departure. */
export const TERM_FACTOR: Record<number, number> = { 1: 1, 2: 0.93, 3: 0.87 }
/** Chance per day that the cleaning company is sloppy for a week, or strikes for a few days. */
const SLOPPY: Record<CleanLevel, number> = { 0: 0, 1: 1 / 250, 2: 1 / 900, 3: 1 / 3000 }
const STRIKE: Record<CleanLevel, number> = { 0: 0, 1: 1 / 600, 2: 1 / 2000, 3: 0 }


export function cleaningAt(s: GameState, iata: string): CleaningContract | undefined {
  const b = s.bases.find((x) => x.iata === iata)
  const c = b?.cleaning
  return c && s.day < c.until ? c : undefined
}

/** Cleaning level planes get at this airport today (trouble with the company lowers it). */
export function cleanLevelAt(s: GameState, iata: string): CleanLevel {
  const c = cleaningAt(s, iata)
  if (!c) return 0
  if (c.trouble && s.day < c.trouble.until) return c.trouble.kind === 'strike' ? 0 : (Math.max(0, c.level - 1) as CleanLevel)
  return c.level
}

/** Cleaning level of a route: planes are cleaned at whichever end is a base with the better contract. */
export function routeCleanLevel(s: GameState, from: string, to: string): CleanLevel {
  return Math.max(cleanLevelAt(s, from), cleanLevelAt(s, to)) as CleanLevel
}

/** Cost of one departure of this plane from a base with this contract (euros). */
export function cleanCostPerDeparture(s: GameState, p: Plane, c: CleaningContract): number {
  return money2020(s, sizeOf(aircraft(p.typeId)) * CLEAN_COST[c.level]) * (TERM_FACTOR[c.years] ?? 1)
}

/** Rough cost per month of a contract at a base, from the departures there now (for the screen). */
export function cleaningMonthly(s: GameState, iata: string, level: CleanLevel, years: number): number {
  let v = 0
  const routes = new Map(s.routes.map((r) => [r.id, r]))
  for (const p of s.planes) {
    if (p.status === 'delivery') continue
    for (const a of p.schedule) {
      const r = routes.get(a.routeId)
      if (!r || (r.from !== iata && r.to !== iata)) continue
      v += a.weekly * (30 / 7) * money2020(s, sizeOf(aircraft(p.typeId)) * CLEAN_COST[level]) * (TERM_FACTOR[years] ?? 1)
    }
  }
  return v
}

/** What it costs to end a contract early: three months of what it costs now. */
export function cleaningExitCost(s: GameState, iata: string): number {
  const c = cleaningAt(s, iata)
  if (!c) return 0
  return Math.round(cleaningMonthly(s, iata, c.level, c.years) * 3)
}

function baseFor(s: GameState, iata: string): Base {
  const b = s.bases.find((x) => x.iata === iata)
  if (!b) throw new GameError('err.notBase')
  return b
}

/** Days before the end of a contract from which you can sign the next one. */
export const RENEW_DAYS = 90

export function signCleaning(s: GameState, iata: string, level: CleanLevel, years: number) {
  if (![1, 2, 3].includes(level) || ![1, 2, 3].includes(years)) throw new GameError('err.bad')
  const b = baseFor(s, iata)
  const cur = cleaningAt(s, iata)
  if (cur) {
    // Renewing: allowed in the last 90 days, the new contract starts when this one ends.
    if (cur.until - s.day > RENEW_DAYS) throw new GameError('clean.hasContract')
    cur.next = { level, years }
    s.news.unshift({ day: s.day, key: 'clean.renewedNews', params: { iata, level: `clean.level${level}`, years }, scope: 'own' })
    return
  }
  b.cleaning = { level, years, start: s.day, until: s.day + years * 365 }
  s.news.unshift({ day: s.day, key: 'clean.signedNews', params: { iata, level: `clean.level${level}`, years }, scope: 'own' })
}

export function endCleaning(s: GameState, iata: string) {
  const b = baseFor(s, iata)
  if (!cleaningAt(s, iata)) throw new GameError('clean.noContract')
  const cost = cleaningExitCost(s, iata)
  if (cost > s.cash) throw new GameError('err.noCash')
  s.cash -= cost
  delete b.cleaning
}

/** Once a day: the cost of cleaning, trouble with cheap companies, and warnings before a contract ends. */
export function cleaningDay(s: GameState, rnd: () => number): number {
  let cost = 0
  const routes = new Map(s.routes.map((r) => [r.id, r]))
  for (const b of s.bases) {
    const c = b.cleaning
    if (!c) continue
    if (s.day >= c.until) {
      // Ends: the follow-up contract starts, or it renews itself for the shortest term (1 year) at the same level.
      const next = c.next ?? { level: c.level, years: 1 }
      b.cleaning = { level: next.level, years: next.years, start: s.day, until: s.day + next.years * 365 }
      if (!c.next) s.news.unshift({ day: s.day, key: 'clean.autoRenewNews', params: { iata: b.iata, level: `clean.level${next.level}` }, scope: 'own' })
      continue
    }
    const left = c.until - s.day
    if ((left === 90 || left === 30) && !c.next) s.news.unshift({ day: s.day, key: 'clean.endingNews', params: { iata: b.iata, n: left }, scope: 'own' })
    if (!c.trouble || s.day >= c.trouble.until) {
      delete c.trouble
      const x = rnd()
      if (x < STRIKE[c.level]) {
        c.trouble = { kind: 'strike', until: s.day + 2 + Math.floor(rnd() * 2) }
        s.news.unshift({ day: s.day, key: 'clean.strikeNews', params: { iata: b.iata }, scope: 'own' })
      } else if (x < STRIKE[c.level] + SLOPPY[c.level]) {
        c.trouble = { kind: 'sloppy', until: s.day + 7 }
        s.news.unshift({ day: s.day, key: 'clean.sloppyNews', params: { iata: b.iata }, scope: 'own' })
      }
    }
    if (c.trouble?.kind === 'strike' && s.day < c.trouble.until) continue // nobody cleans, nobody is paid
  }
  // Pay per departure from each base with a contract.
  for (const p of s.planes) {
    if (p.status !== 'active') continue
    for (const a of p.schedule) {
      const r = routes.get(a.routeId)
      if (!r) continue
      for (const end of [r.from, r.to]) {
        const c = cleaningAt(s, end)
        if (!c || (c.trouble?.kind === 'strike' && s.day < c.trouble.until)) continue
        cost += (a.weekly / 7) * cleanCostPerDeparture(s, p, c)
      }
    }
  }
  return cost
}

/** New games and older saves: a basic one-year contract at the home base, so nothing gets dirty from day one. */
export function starterCleaning(s: GameState) {
  const home = s.bases.find((b) => b.iata === s.settings.homeIata)
  if (home && !home.cleaning) home.cleaning = { level: 1, years: 1, start: s.day, until: s.day + 365 }
}
