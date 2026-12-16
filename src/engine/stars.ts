import { aircraft, airport } from './data'
import { refFare } from './economy'
import type { AIAirline, GameState, NewsItem, Route } from './types'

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
  const options = reviewOptions(s, r, parts.fleetAge)
  // The same subject does not come back for a few weeks.
  const recent = (s.recentReviews ??= [])
  const fresh = options.filter(([k]) => !recent.includes(k))
  const pool = fresh.length ? fresh : options
  // Things that stand out more get written about more often.
  const total = pool.reduce((v, o) => v + o[2], 0)
  let x = rnd() * total
  let pick = pool[pool.length - 1]
  for (const o of pool) {
    x -= o[2]
    if (x <= 0) {
      pick = o
      break
    }
  }
  let [kind, rating] = pick
  const params: Record<string, string | number> = { route: `${r.from}-${r.to}` }
  // Now and then a mixed review: one good and one bad point.
  const good = options.filter((o) => o[1] >= 4 && o[0] !== kind && MIXED_GOOD[o[0]])
  const bad = options.filter((o) => o[1] <= 2.5 && o[0] !== kind && MIXED_BAD[o[0]])
  if (rnd() < 0.25 && good.length && bad.length) {
    const g = good[Math.floor(rnd() * good.length)]
    const b = bad[Math.floor(rnd() * bad.length)]
    params.good = '@review.good.' + g[0]
    params.bad = '@review.bad.' + b[0]
    kind = 'mixed'
    rating = 3
  }
  recent.unshift(kind)
  if (recent.length > 4) recent.length = 4
  // A business traveller in business or first class writes about other things than someone in economy.
  const premium = (r.stats.seats > 0 && hasPremium(s, r.id) && rnd() < 0.3) ? 'biz' : ''
  const key = premium && BIZ[kind] ? 'review.biz.' + kind : 'review.' + kind
  params.name = reviewerName(r.to === s.settings.homeIata ? r.from : r.to, rnd)
  params.stars = '★'.repeat(Math.floor(rating)) + (rating % 1 ? '½' : '')
  params.v = Math.floor(rnd() * 4)
  news(key, params)
}

/** Subjects that may be combined in a mixed review ("on time, but the food was poor"). */
const MIXED_GOOD: Record<string, true> = { onTime: true, newPlane: true, service: true, roomy: true, clean: true, friendlyCrew: true, cheap: true }
const MIXED_BAD: Record<string, true> = { late: true, oldPlane: true, noService: true, tight: true, dirty: true, grumpyCrew: true, expensive: true, full: true }
/** Subjects a business traveller writes about in their own words. */
const BIZ: Record<string, true> = { service: true, noService: true, onTime: true, late: true, ok: true }

function hasPremium(s: GameState, routeId: string): boolean {
  return s.planes.some((p) => p.schedule.some((a) => a.routeId === routeId) && (p.config.cabin.J > 0 || p.config.cabin.F > 0))
}

/** What stood out on a route, as [subject, stars, weight]. Only things the game really counts. */
export function reviewOptions(s: GameState, r: Route, fleetAge: number): [string, number, number][] {
  const st = r.stats
  const o: [string, number, number][] = []
  if (st.cancelled > 0.2) o.push(['cancel', 1, 2])
  if (st.onTime < 0.8) o.push(['late', st.onTime < 0.7 ? 1.5 : 2, 2])
  if ((st.missed ?? 0) > 1) o.push(['missed', 1.5, 1.5])
  if ((st.missedHow?.hotel ?? 0) > 1) o.push(['hotel', 2, 1])
  if ((st.missedHow?.other ?? 0) > 1) o.push(['otherAirline', 1, 1])
  if ((st.transfer ?? 0) > 5 && (st.missed ?? 0) < 0.5) o.push(['transferOk', 4, 1])
  if ((st.service ?? 0) > 0.45) o.push(['service', 4.5, 1.5])
  else if ((st.service ?? 0) < 0.05) o.push(['noService', 2, 1])
  if (st.onTime > 0.93 && st.cancelled === 0) o.push(['onTime', 4, 1.5])
  // The planes that fly this route, not the whole fleet.
  const planes = s.planes.filter((p) => p.schedule.some((a) => a.routeId === r.id))
  const year = s.settings.startYear + s.day / 365
  const age = planes.length ? planes.reduce((v, p) => v + Math.max(0, year - (s.settings.startYear + p.builtDay / 365)), 0) / planes.length : fleetAge
  if (age > 18) o.push(['oldPlane', 2.5, 1.5])
  if (age < 3) o.push(['newPlane', 4.5, 0.8])
  if (st.seats && st.pax / st.seats > 0.97) o.push(['full', 3, 1])
  const long = r.distance > 3000
  if (st.legroom !== undefined) {
    if (st.legroom < 0.04 && long) o.push(['tight', 2, 1.5])
    else if (st.legroom >= 0.14) o.push(['roomy', 4.5, 1.5])
  }
  if (st.clean !== undefined) {
    if (st.clean === 0) o.push(['dirty', 1.5, 1.5])
    else if (st.clean === 3) o.push(['clean', 4.5, 1])
  }
  const sat = s.staff?.satisfaction ?? 62
  if (s.training && sat >= 65) o.push(['friendlyCrew', 4.5, 1.2])
  else if (sat < 40) o.push(['grumpyCrew', 2, 1.5])
  if (planes.some((p) => p.config.product.Y.catering === 'chef' || p.config.product.J.catering === 'chef' || p.config.product.F.catering === 'chef')) o.push(['chef', 5, 1])
  if (st.snow && st.snow.level > 0.2) o.push(['snow', 3, 1])
  if (s.liveryNew && s.day - s.liveryNew.start < 90) o.push(['livery', 4, 0.6])
  // Price against the normal fare on the route.
  const ref = refFare(s, r.distance, 'Y', r.from, r.to)
  if (r.prices.Y > 0 && ref > 0) {
    if (r.prices.Y < ref * 0.8) o.push(['cheap', 4, 0.8])
    else if (r.prices.Y > ref * 1.35) o.push(['expensive', 2, 0.8])
  }
  if (!o.length) o.push(['ok', 3.5, 1])
  return o
}

/** Traveller names that fit the region of the destination. */
const NAMES: Record<string, string[]> = {
  EU: ['Anna', 'Mark', 'Sophie', 'Linda', 'Kees', 'Maria', 'Tom', 'Ingrid', 'Emma', 'Jan', 'Chloé', 'Lars', 'Luca', 'Elena', 'Pierre', 'Katarzyna', 'Hans', 'Sofia', 'Joost', 'Fleur'],
  NA: ['Mike', 'Jennifer', 'Chris', 'Ashley', 'David', 'Sarah', 'Kevin', 'Megan', 'Brian', 'Emily', 'Tyler', 'Jessica'],
  SA: ['Carlos', 'Ana', 'João', 'Lucía', 'Diego', 'Camila', 'Mateo', 'Valentina', 'Pedro', 'Gabriela'],
  AS: ['Yuki', 'Mei', 'Hiroshi', 'Ji-woo', 'Wei', 'Somchai', 'Nguyen', 'Siti', 'Ravi', 'Priya', 'Arjun', 'Kenji', 'Lin'],
  ME: ['Ahmed', 'Fatima', 'Omar', 'Layla', 'Yusuf', 'Noor', 'Hassan', 'Mariam'],
  AF: ['Amara', 'Kwame', 'Zanele', 'Tunde', 'Aisha', 'Baraka', 'Nia', 'Sipho', 'Chidi', 'Wanjiru'],
  OC: ['Jack', 'Olivia', 'Liam', 'Charlotte', 'Noah', 'Mia', 'Aroha', 'Ethan'],
}
const MIDDLE_EAST = new Set(['AE', 'SA', 'QA', 'KW', 'BH', 'OM', 'JO', 'LB', 'IQ', 'IR', 'EG', 'MA', 'TN', 'DZ', 'LY', 'YE', 'SY'])

function reviewerName(iata: string, rnd: () => number): string {
  const a = airport(iata)
  const region = a ? (MIDDLE_EAST.has(a.country) ? 'ME' : a.continent) : 'EU'
  const list = NAMES[region] ?? NAMES.EU
  return list[Math.floor(rnd() * list.length)]
}

