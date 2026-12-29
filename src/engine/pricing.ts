import { refFare } from './economy'
import { CLASSES, type GameState } from './types'

// ---------- the price agent ----------
// Each day the simulation works out, per route and class, which fare would have earned the most with that day's
// travellers, rivals, service on board and running campaigns (RouteStats.bestFare). The agent moves the fares towards
// it. Looking at earnings instead of only at empty seats keeps it from giving away seats nobody extra comes for, and
// from climbing past what travellers will pay. Better levels look more often and dare bigger steps and higher fares.

export const PRICE_EVERY = [7, 2, 1] // days between rounds
const MAX_STEP = [0.08, 0.12, 0.18] // largest change per round
const DEAD_ZONE = [0.03, 0.015, 0.002] // smaller differences are left alone
const LOW = 0.6 // lowest and highest fare as a multiple of the reference fare
const HIGH = [1.2, 1.3, 1.4]
/** Below this difference from the best fare a price counts as settled (the marketing manager waits for that). */
export const PRICE_SETTLED = 0.1

/** Does the price agent look at the fares today? */
export function priceAgentDue(s: GameState): boolean {
  const a = s.agents.price
  return !!a && (s.day - a.since) % PRICE_EVERY[a.level - 1] === 0
}

/** The fare with the highest daily profit within what this agent may ask. */
export function bestFare(ref: number, profit: (fare: number) => number): number {
  const top = HIGH[HIGH.length - 1]
  let best = 1
  let most = profit(ref)
  const look = (f: number) => {
    const v = profit(ref * f)
    // A hair better is no reason to move away from the normal fare.
    if (v > most + Math.abs(most) * 1e-4) {
      most = v
      best = f
    }
  }
  for (let f = LOW; f <= top + 1e-9; f += 0.05) look(f)
  const mid = best
  for (let d = -0.04; d <= 0.041; d += 0.01) if (mid + d >= LOW && mid + d <= top) look(mid + d)
  return ref * best
}

export function runPriceAgent(s: GameState): void {
  const a = s.agents.price
  if (!a || !priceAgentDue(s)) return
  const lv = a.level - 1
  let routes = 0
  let up = 0
  let down = 0
  for (const r of s.routes) {
    if (r.manualPrice || !r.stats.bestFare) continue
    let changed = false
    for (const c of CLASSES) {
      const best = r.stats.bestFare[c]
      if (best === undefined) continue
      const goal = Math.min(best, refFare(s, r.distance, c, r.from, r.to) * HIGH[lv])
      if (Math.abs(goal / r.prices[c] - 1) < DEAD_ZONE[lv]) continue
      const next = Math.round(Math.min(r.prices[c] * (1 + MAX_STEP[lv]), Math.max(r.prices[c] * (1 - MAX_STEP[lv]), goal)))
      if (Math.abs(next - r.prices[c]) < 1) continue
      if (next > r.prices[c]) up++
      else down++
      r.prices[c] = next
      changed = true
    }
    if (changed) routes++
  }
  if (routes) a.last = { day: s.day, routes, up, down }
}
