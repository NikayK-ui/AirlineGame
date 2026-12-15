import { aircraft } from './data'
import type { AIAirline, GameState, NewsItem } from './types'

// ---------- star rating and passenger reviews ----------
// Every week passengers rate the airline from 1 to 5 stars (half stars), from what they experienced:
// the on-board product, punctuality, cancellations and how new the planes are. Some of them write a review.

export interface StarParts {
  service: number // 0..1
  onTime: number // 0..1
  cancel: number // share of flights cancelled
  fleetAge: number // average age in years
}

/** sub: undefined = whole airline, false = only the parent brand, true = only the subsidiary. */
export function starParts(s: GameState, sub?: boolean): StarParts | null {
  let seats = 0
  let service = 0
  let onTime = 0
  let flights = 0
  let cancelled = 0
  for (const r of s.routes) {
    const st = r.stats
    if (st.seats <= 0 || (sub !== undefined && !!r.sub !== sub)) continue
    seats += st.seats
    service += (st.service ?? 0) * st.seats
    onTime += st.onTime * st.seats
    cancelled += st.cancelled
    flights += st.seats
  }
  if (seats <= 0) return null
  const flying = s.planes.filter((p) => p.status !== 'delivery' && (sub === undefined || !!p.sub === sub))
  const year = s.settings.startYear + s.day / 365
  const fleetAge = flying.length ? flying.reduce((v, p) => v + Math.max(0, year - (s.settings.startYear + p.builtDay / 365)), 0) / flying.length : 0
  // cancelled counts flights; seats/flight is roughly constant, so compare flights with flights
  const avgSeats = flying.length ? flying.reduce((v, p) => v + aircraft(p.typeId).seats, 0) / flying.length : 150
  return { service: service / seats, onTime: onTime / seats, cancel: cancelled / Math.max(1, cancelled + flights / Math.max(1, avgSeats)), fleetAge }
}

/** 1..5 in half stars. */
export function starsFrom(p: StarParts): number {
  const service = Math.max(0, Math.min(1, (p.service + 0.2) / 0.9)) // -0.2..0.7 -> 0..1
  const punctual = Math.max(0, Math.min(1, (p.onTime - 0.6) / 0.35)) // 60%..95%
  const reliable = Math.max(0, 1 - p.cancel * 12) // 8% cancelled = 0
  const modern = Math.max(0, Math.min(1, 1 - (p.fleetAge - 4) / 20)) // under 4 years = 1, 24+ years = 0
  const score = 0.45 * service + 0.3 * punctual + 0.15 * reliable + 0.1 * modern
  return Math.max(1, Math.min(5, Math.round((1 + score * 4) * 2) / 2))
}

/** Stars of a computer airline: big full-service airlines score higher, low-cost airlines lower. */
export function aiStars(a: AIAirline): number {
  if (a.stars !== undefined) return a.stars
  const base = a.lowCost ? 2.3 : a.tier === 'major' ? 3.6 : a.tier === 'mid' ? 3.1 : 2.6
  // Strength ranges per size (see ai.ts): where in its range an airline sits decides half a star up or down.
  const lo = a.tier === 'major' ? 0.7 : a.tier === 'mid' ? 0.5 : 0.4
  const rel = Math.max(0, Math.min(1, (a.strength - lo) / 0.2))
  return Math.max(1, Math.min(5, Math.round((base + (rel - 0.5) * 1.4) * 2) / 2))
}

const REVIEW_CHANCE = 0.6 // per week

/** Weekly: new star rating, news when it changes, and now and then a passenger review. */
export function weeklyStars(s: GameState, rnd: () => number, news: (key: string, params?: NewsItem['params']) => void) {
  if (s.subsidiary) {
    const sp = starParts(s, true)
    if (sp) {
      const st = starsFrom(sp)
      const b = s.subsidiary.stars
      s.subsidiary.stars = b === undefined ? st : b + Math.max(-0.5, Math.min(0.5, st - b))
    }
  }
  const parts = starParts(s, s.subsidiary ? false : undefined)
  if (!parts) return
  const stars = starsFrom(parts)
  const before = s.stars
  // Ratings move slowly: half a star per week at most.
  s.stars = before === undefined ? stars : before + Math.max(-0.5, Math.min(0.5, stars - before))
  if (before !== undefined && s.stars !== before) news(s.stars > before ? 'stars.up' : 'stars.down', { stars: s.stars })
  if (rnd() > REVIEW_CHANCE) return
  // A review about one route, on what stood out there.
  const used = s.routes.filter((r) => r.stats.seats > 0)
  if (!used.length) return
  const r = used[Math.floor(rnd() * used.length)]
  const st = r.stats
  const options: [string, number][] = []
  if (st.cancelled > 0.2) options.push(['cancel', 1])
  if (st.onTime < 0.8) options.push(['late', st.onTime < 0.7 ? 1.5 : 2])
  if ((st.missed ?? 0) > 1) options.push(['missed', 1.5])
  if ((st.missedHow?.hotel ?? 0) > 1) options.push(['hotel', 2])
  if ((st.missedHow?.other ?? 0) > 1) options.push(['otherAirline', 1])
  if ((st.service ?? 0) > 0.45) options.push(['service', 4.5])
  else if ((st.service ?? 0) < 0.05) options.push(['noService', 2])
  if (st.onTime > 0.93 && st.cancelled === 0) options.push(['onTime', 4])
  if (parts.fleetAge > 18) options.push(['oldPlane', 2.5])
  if (parts.fleetAge < 4) options.push(['newPlane', 4.5])
  if (st.seats && st.pax / st.seats > 0.97) options.push(['full', 3])
  if (!options.length) options.push(['ok', 3.5])
  const [kind, rating] = options[Math.floor(rnd() * options.length)]
  const name = REVIEWERS[Math.floor(rnd() * REVIEWERS.length)]
  news('review.' + kind, { name, stars: '★'.repeat(Math.floor(rating)) + (rating % 1 ? '½' : ''), route: `${r.from}-${r.to}` })
}

const REVIEWERS = ['Anna', 'Mark', 'Sophie', 'Ahmed', 'Linda', 'Kees', 'Maria', 'Tom', 'Yuki', 'Carlos', 'Fatima', 'Peter', 'Ingrid', 'Ravi', 'Emma', 'Jan', 'Chloé', 'Lars', 'Mei', 'Sam']
