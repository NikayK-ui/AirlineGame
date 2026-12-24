import { airport } from './data'
import { isFreighter } from './cargo'
import type { GameState, NewsItem } from './types'

// ---------- milestones ----------
// What an airline achieves earns a badge on its profile, a line in the world news (for every player), or both.
// No money. Badges with levels grow: one badge per kind that moves up a level when the next step is reached.
// Computer airlines do not earn milestones, so this news is about players.

export interface TierDef {
  id: string
  steps: number[]
  value: (s: GameState) => number
}

export const TIERS: TierDef[] = [
  { id: 'fleet', steps: [20, 50, 100, 250, 1000], value: (s) => s.planes.filter((p) => p.status !== 'delivery').length },
  { id: 'dest', steps: [25, 100, 250], value: (s) => destinations(s).size },
  { id: 'pax', steps: [1e6, 1e7, 5e7, 1e8], value: (s) => s.paxTotal ?? 0 },
  { id: 'age', steps: [10, 25, 50], value: (s) => Math.floor(s.day / 365 - ((s.foundedYear ?? s.settings.startYear) - s.settings.startYear)) },
]

/** One-off badges (also in the world news). */
export const BADGES = ['continents', 'onTimeYear', 'cargo', 'subsidiary'] as const
/** Only a line in the world news. */
export const NEWS_ONLY = ['intercontinental', 'secondBase', 'fiveStars', 'alliance'] as const

const CONTINENTS = ['EU', 'NA', 'SA', 'AS', 'AF', 'OC']

export function destinations(s: GameState): Set<string> {
  const out = new Set<string>()
  const flown = new Set(s.planes.flatMap((p) => p.schedule.map((a) => a.routeId)))
  for (const r of s.routes) {
    if (!flown.has(r.id)) continue
    out.add(r.from)
    out.add(r.to)
  }
  return out
}

/** Reached level of a tiered badge (0 = none yet). */
export function tierLevel(s: GameState, id: string): number {
  return s.milestones?.[id] ?? 0
}

function onePlayerCheck(s: GameState, id: string): boolean {
  switch (id) {
    case 'continents': {
      const seen = new Set([...destinations(s)].map((i) => airport(i)?.continent))
      return CONTINENTS.every((c) => seen.has(c))
    }
    case 'onTimeYear':
      return (s.punctual?.streak ?? 0) >= 12
    case 'cargo':
      return !!s.cargoDivision && s.planes.some((p) => p.status === 'active' && isFreighter(p))
    case 'subsidiary':
      return !!s.subsidiary
    case 'intercontinental': {
      const flown = new Set(s.planes.flatMap((p) => p.schedule.map((a) => a.routeId)))
      return s.routes.some((r) => flown.has(r.id) && airport(r.from)?.continent !== airport(r.to)?.continent)
    }
    case 'secondBase':
      return s.bases.length >= 2
    case 'fiveStars':
      return (s.stars ?? 0) >= 5
    case 'alliance':
      return !!s.playerAlliance
  }
  return false
}

export function worldNews(s: GameState, key: string, params: NewsItem['params']) {
  s.news.unshift({ day: s.day, key, params, scope: 'world', bcast: true })
  if (s.news.length > 300) s.news.length = 300
}

/** Once a day: counts passengers and punctuality, and announces milestones that were reached. */
export function milestonesDay(s: GameState) {
  // Passengers so far (yesterday's ledger) and punctuality per month.
  const L = s.ledger[s.ledger.length - 1]
  if (L && L.day === s.day) s.paxTotal = (s.paxTotal ?? 0) + L.pax
  let seats = 0
  let onTime = 0
  for (const r of s.routes) {
    seats += r.stats.seats
    onTime += r.stats.onTime * r.stats.seats
  }
  const p = (s.punctual ??= { month: Math.floor(s.day / 30.42), sum: 0, n: 0, streak: 0 })
  const month = Math.floor(s.day / 30.42)
  if (month !== p.month) {
    if (p.n > 0) p.streak = p.sum / p.n > 0.9 ? p.streak + 1 : 0
    p.month = month
    p.sum = 0
    p.n = 0
  }
  if (seats > 0) {
    p.sum += onTime / seats
    p.n++
  }

  // A save from before milestones: what is already reached counts silently.
  const quiet = !s.milestones
  const ms = (s.milestones ??= {})
  const name = s.settings.airlineName
  for (const t of TIERS) {
    const v = t.value(s)
    let lvl = ms[t.id] ?? 0
    while (lvl < t.steps.length && v >= t.steps[lvl]) {
      lvl++
      ms[t.id] = lvl
      if (!quiet) worldNews(s, 'ms.' + t.id, { name, n: t.id === 'pax' ? t.steps[lvl - 1] / 1e6 : t.steps[lvl - 1], v: s.day % 4 })
    }
  }
  for (const id of [...BADGES, ...NEWS_ONLY]) {
    if (ms[id] || !onePlayerCheck(s, id)) continue
    ms[id] = s.day + 1 // day reached (+1 so day 0 counts as true)
    if (quiet) continue
    worldNews(s, 'ms.' + id, { name, alliance: s.alliances.find((a) => a.id === s.playerAlliance?.id)?.name ?? '', v: s.day % 4 })
    if (id === 'alliance') s.reputation = Math.min(100, s.reputation + 1)
  }
}

/** Badges of an airline for its profile: tiered ones with their level, then the one-off ones. */
export function badgesOf(s: Pick<GameState, 'milestones'>): { id: string; level: number; max: number; step?: number }[] {
  const ms = s.milestones ?? {}
  const out: { id: string; level: number; max: number; step?: number }[] = []
  for (const t of TIERS) if (ms[t.id]) out.push({ id: t.id, level: ms[t.id], max: t.steps.length, step: t.steps[ms[t.id] - 1] })
  for (const id of BADGES) if (ms[id]) out.push({ id, level: 1, max: 1 })
  return out
}
