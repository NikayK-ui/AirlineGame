import { TIERS, partnerIds, rivalsOn } from './ai'
import { CLASS_SHARE, ELASTICITY, ABOVE_REF, attractiveness, marketFloor, outsideWeight, refFare } from './economy'
import type { AIAirline, ClassKey, GameState } from './types'

// ---------- one market per route, shared by every airline on it ----------
// A route has a fixed number of travellers per day and class (the market). Every airline that flies it (you, other
// players and computer airlines) offers seats at a price. Travellers pick by attractiveness: price, frequency, quality,
// service and reputation. With a normal offer on the route nearly all of them fly; a poor offer (too dear, too few
// flights, weak product) leaves some at home. Nobody carries more than its seats: who is full sends the rest on to
// the next choice with room, and a few give up.

export interface Offer {
  w: number // attractiveness (about 1 for a normal offer)
  seats: number // per direction per day
}

/** Travellers per direction per day for each offer. `want` is what each would get without its own seat limit. */
export function splitMarket(market: number, offers: Offer[], outside: number, floor = 1): { pax: number[]; want: number[] } {
  const n = offers.length
  const pax = new Array<number>(n).fill(0)
  const want = new Array<number>(n).fill(0)
  if (market <= 0 || n === 0) return { pax, want }
  const W = offers.reduce((v, o) => v + o.w, 0)
  const den = Math.max(W + outside, floor)
  for (let i = 0; i < n; i++) want[i] = (market * offers[i].w) / den
  // First round: everyone gets what they draw, up to their seats.
  let spill = 0
  const full = new Array<boolean>(n).fill(false)
  for (let i = 0; i < n; i++) {
    pax[i] = Math.min(offers[i].seats, want[i])
    if (want[i] >= offers[i].seats) {
      full[i] = true
      spill += want[i] - offers[i].seats
    }
  }
  // Spill: travellers who found no seat with their first choice try the airlines that still have room. Some give up.
  for (let round = 0; round < 3 && spill > 1e-6; round++) {
    const open = offers.map((o, i) => (full[i] ? 0 : o.w))
    const Wo = open.reduce((v, x) => v + x, 0)
    if (Wo <= 0) break
    const taking = spill * (Wo / (Wo + outside))
    spill = 0
    for (let i = 0; i < n; i++) {
      if (full[i] || open[i] <= 0) continue
      const add = (taking * open[i]) / Wo
      want[i] += add
      const room = offers[i].seats - pax[i]
      if (add >= room) {
        pax[i] = offers[i].seats
        full[i] = true
        spill += add - room
      } else pax[i] += add
    }
  }
  return { pax, want }
}

/** A route campaign wins travellers who would not have flown this route: `factor` times as many want to fly with you,
 *  and the other airlines keep theirs. Returns the bigger market and the attractiveness that gives you that share. */
export function campaignMarket(market: number, w: number, rivals: Offer[], outside: number, floor: number, factor: number): { market: number; w: number } {
  if (factor <= 1 || market <= 0 || w <= 0) return { market, w }
  const others = rivals.reduce((v, o) => v + o.w, 0) + outside
  const want = (market * w) / Math.max(w + others, floor)
  const bigger = market + want * (factor - 1)
  const share = Math.min(0.999, (want * factor) / bigger)
  // Below the floor the share is measured against the floor, otherwise against everything on offer.
  return { market: bigger, w: share * floor + others <= floor ? share * floor : (share * others) / (1 - share) }
}

/** Attractiveness of a computer airline (or another player seen as one) on a route, for one class. */
export function rivalWeight(ai: AIAirline, weekly: number, fare: number, cls: ClassKey): number {
  const priceFactor = Math.pow(1 / Math.max(0.05, fare), fare > 1 ? ELASTICITY[cls] * ABOVE_REF : ELASTICITY[cls])
  const freqFactor = Math.min(1.2, 0.55 + 0.45 * Math.log10(1 + weekly))
  return (0.5 + 0.9 * ai.strength) * priceFactor * freqFactor
}

/** Seats per direction per day a computer airline offers on a route in one class. Other players give real numbers. */
export function rivalSeats(ai: AIAirline, weekly: number, cls: ClassKey, real?: Partial<Record<ClassKey, number>>): number {
  if (real) return real[cls] ?? 0
  return ((TIERS[ai.tier].seats * weekly) / 7) * (cls === 'Y' ? 0.82 : CLASS_SHARE[cls] * 0.9)
}

/** Share of a route's travellers in one class that a normal offer (normal fare, `weekly` flights, average product)
 *  would draw against the airlines already on the route, if it had seats enough. For estimates such as research. */
export function normalShare(s: GameState, from: string, to: string, km: number, cls: ClassKey, weekly: number): number {
  const ref = refFare(s, km, cls, from, to)
  const w = attractiveness(ref, ref, cls, 1, weekly, 0, s.reputation)
  const partners = partnerIds(s)
  let W = w
  for (const x of rivalsOn(s, from, to)) W += rivalWeight(x.ai, x.weekly, x.fare, cls) * (partners.has(x.ai.id) ? 0.25 : 1)
  return w / Math.max(W + outsideWeight(s), marketFloor(s))
}
