import { ELASTICITY, refFare } from './economy'
import { CLASSES, type GameState } from './types'

// ---------- the price agent ----------
// Each round it looks at how full the planes were per class. Spill (more people than seats, for example during a big
// event or a campaign) makes it raise the fare; empty seats make it lower the fare. Better levels look more often, aim
// closer to full planes and dare bigger steps, so they follow a sudden rush quickly.

export const PRICE_EVERY = [7, 2, 1] // days between rounds
const TARGET = [1, 1, 1] // local passengers per seat it aims for: about every seat sold, transfers fill any gaps
const MAX_STEP = [0.08, 0.12, 0.18] // largest change per round
const DEAD_ZONE = [0.15, 0.06, 0.02] // level 1 leaves small differences alone
const HIGH = [1.2, 1.3, 1.4] // highest fare as a multiple of the reference fare

export function runPriceAgent(s: GameState): void {
  const a = s.agents.price
  if (!a) return
  const lv = a.level - 1
  if ((s.day - a.since) % PRICE_EVERY[lv] !== 0) return
  let routes = 0
  let up = 0
  let down = 0
  for (const r of s.routes) {
    if (r.manualPrice || !r.stats.ratio) continue
    let changed = false
    // Seats that local passengers leave empty may still be filled by transfer passengers; only cut fares when the
    // planes really fly with empty seats.
    const load = r.stats.seats > 0 ? r.stats.pax / r.stats.seats : 1
    for (const c of CLASSES) {
      const ratio = r.stats.ratio[c]
      if (ratio === undefined) continue
      const gap = ratio / TARGET[lv]
      if (Math.abs(gap - 1) < DEAD_ZONE[lv]) continue
      if (gap < 1 && load >= TARGET[lv] - 0.05) continue
      const ref = refFare(s, r.distance, c, r.from, r.to)
      // Premium passengers hardly fly more when the fare drops, so cutting their fare far below normal only loses money.
      const low = ELASTICITY[c] < 1 ? 0.9 : 0.55
      // Cuts go in half steps: a fare that drops too far is hard to win back.
      let step = Math.pow(Math.max(0.05, gap), (gap < 1 ? 0.5 : 1) / ELASTICITY[c])
      step = Math.min(1 + MAX_STEP[lv], Math.max(1 - MAX_STEP[lv], step))
      const next = Math.round(Math.min(ref * HIGH[lv], Math.max(ref * low, r.prices[c] * step)))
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
