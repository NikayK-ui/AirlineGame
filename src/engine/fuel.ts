import { fuelPricePerKg, money2020 } from './economy'
import { fuelCrisisSoon } from './rules'
import type { AgentKind, FuelContract, GameState } from './types'

// ---------- fuel market ----------

/** Market price of jet fuel per kg today, in current-year dollars. */
export function marketFuelPrice(s: GameState): number {
  return fuelPricePerKg(s)
}

/** Moves the fuel price a little every day (mean-reverting random walk). */
export function stepFuelMarket(s: GameState, rnd: () => number) {
  const noise = (rnd() + rnd() + rnd() - 1.5) * 0.03
  s.fuelIndex = Math.max(0.65, Math.min(1.5, s.fuelIndex + 0.02 * (1 - s.fuelIndex) + noise))
  s.fuelHistory.push(marketFuelPrice(s))
  if (s.fuelHistory.length > 365) s.fuelHistory.shift()
}

export function activeContracts(s: GameState): FuelContract[] {
  return s.fuelContracts.filter((c) => c.startDay <= s.day && c.endDay > s.day)
}

export function hedgedShare(s: GameState): number {
  return Math.min(1, activeContracts(s).reduce((v, c) => v + c.share, 0))
}

/** The price you actually pay per kg today: contracts at their fixed price, the rest at the market price. */
export function effectiveFuelPrice(s: GameState): number {
  const market = marketFuelPrice(s)
  let hedged = 0
  let paid = 0
  for (const c of activeContracts(s)) {
    const share = Math.min(c.share, 1 - hedged)
    hedged += share
    paid += share * c.price
  }
  return paid + (1 - hedged) * market
}

/** Books today's gain or loss of each contract against the market. */
export function settleContracts(s: GameState, kgToday: number) {
  const market = marketFuelPrice(s)
  for (const c of activeContracts(s)) c.result += c.share * kgToday * (market - c.price)
  // keep finished contracts for a year so you can see how they did
  s.fuelContracts = s.fuelContracts.filter((c) => c.endDay > s.day - 365)
}

export const CONTRACT_MONTHS = [3, 6, 12] as const

/** Forward price: today's market price plus a premium that grows with the length. */
export function contractPrice(s: GameState, months: number): number {
  return marketFuelPrice(s) * (1 + 0.01 + 0.0015 * months)
}

/** Returns an error key, or null when the contract can be signed. */
export function contractProblem(s: GameState, share: number): string | null {
  if (share <= 0 || share > 1) return 'err.fuelShare'
  if (hedgedShare(s) + share > 1.0001) return 'err.fuelFull'
  if (s.financeState === 'administration' || s.financeState === 'bankrupt') return 'err.administration'
  return null
}

export function signContract(s: GameState, share: number, months: number, id: string, byAgent = false): FuelContract | null {
  if (contractProblem(s, share)) return null
  const c: FuelContract = {
    id,
    startDay: s.day,
    endDay: s.day + Math.round(months * 30.4),
    share,
    price: contractPrice(s, months),
    result: 0,
    byAgent,
  }
  s.fuelContracts.push(c)
  return c
}

// ---------- agents ----------

export interface AgentDef {
  kind: AgentKind
  minPlanes: number
  salary: [number, number, number] // 2020 dollars per month per level
  perPlane?: [number, number, number] // extra per plane in the fleet per month: a bigger fleet needs a bigger department
  available: boolean // built yet
}

/** Monthly salary of an agent at a level, in 2020 dollars, for the current fleet. */
export function agentMonthly(s: GameState, d: AgentDef, level: number): number {
  return d.salary[level - 1] + (d.perPlane ? d.perPlane[level - 1] * s.planes.length : 0)
}

export const AGENTS: AgentDef[] = [
  { kind: 'maintenance', minPlanes: 3, salary: [6_000, 20_000, 50_000], perPlane: [800, 3_000, 9_000], available: true },
  { kind: 'research', minPlanes: 0, salary: [40_000, 150_000, 400_000], perPlane: [500, 1_556, 3_334], available: true },
  { kind: 'fuel', minPlanes: 10, salary: [8_000, 15_000, 25_000], available: true },
  { kind: 'marketing', minPlanes: 20, salary: [10_000, 18_000, 30_000], perPlane: [150, 500, 1_200], available: true },
  { kind: 'price', minPlanes: 50, salary: [15_000, 30_000, 50_000], perPlane: [300, 1_200, 3_500], available: true },
  { kind: 'alliance', minPlanes: 10, salary: [12_000, 22_000, 35_000], available: true },
]

export function agentSalaryPerDay(s: GameState): number {
  let v = 0
  for (const d of AGENTS) {
    const a = s.agents[d.kind]
    if (a) v += money2020(s, agentMonthly(s, d, a.level)) / 30
  }
  return v
}

/** Daily work of the fuel buyer. Returns contracts it signed. */
export function runFuelAgent(s: GameState, newId: () => string): FuelContract[] {
  const a = s.agents.fuel
  if (!a) return []
  const target = [0.3, 0.6, 0.8][a.level - 1]
  const months = [3, 6, 12][a.level - 1]
  const hedged = hedgedShare(s)
  if (hedged >= target - 0.001) return []
  const market = marketFuelPrice(s)
  const hist = s.fuelHistory
  const avg = hist.length ? hist.reduce((v, x) => v + x, 0) / hist.length : market
  const crisisNow = s.events.some((e) => e.kind === 'fuelCrisis')
  let buy = 0
  if (a.level === 1) buy = target - hedged
  else {
    // Buy on dips: the price tends to drift back to its average, so a dip locked in for months pays off.
    const cheap = market <= avg * (a.level === 3 ? 0.96 : 0.98) && !crisisNow
    const warned = a.level === 3 && fuelCrisisSoon(s, 45)
    if (warned) buy = target - hedged
    else if (a.level === 2 && hedged < 0.2) buy = 0.2 - hedged
    else if (cheap) buy = Math.min(0.2, target - hedged)
  }
  buy = Math.floor(buy * 10 + 1e-6) / 10
  if (buy < 0.1) return []
  const c = signContract(s, buy, months, newId(), true)
  return c ? [c] : []
}
