import { fuelPricePerKg, money2020 } from './economy'
import { fuelCrisisSoon } from './rules'
import type { AgentKind, FuelContract, FuelRule, GameState } from './types'

// ---------- fuel market ----------

/** Market price of jet fuel per kg today, in current-year dollars. */
export function marketFuelPrice(s: GameState): number {
  return fuelPricePerKg(s)
}

/** The long-term price per kg the market always drifts back to. */
export function normalFuelPrice(s: GameState): number {
  return money2020(s, 0.85)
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
  { kind: 'cargoResearch', minPlanes: 0, salary: [20_000, 75_000, 200_000], perPlane: [250, 778, 1_667], available: true }, // half the passenger researcher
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

const FUEL_TARGET = [0.3, 0.6, 0.8]
const FUEL_MONTHS = [3, 6, 12]
/** The fuel buyer only signs when the contract price, premium included, is at most this part of the normal price.
 *  (An average of the past year is no yardstick: after a dear year it makes an ordinary price look like a bargain.) */
const FUEL_BARGAIN = [1, 0.97, 0.95]

/** The market price per kg up to which a fuel buyer of this level buys by itself. */
export function agentBuyBelow(s: GameState, level: number): number {
  return (normalFuelPrice(s) * FUEL_BARGAIN[level - 1] * marketFuelPrice(s)) / contractPrice(s, FUEL_MONTHS[level - 1])
}

/** The player's own rule for the best fuel buyer, or its starting values when never set. */
export function fuelRule(s: GameState): FuelRule {
  return s.fuelRule ?? { on: false, below: Math.round(agentBuyBelow(s, 3) * 1000) / 1000, share: FUEL_TARGET[2] }
}

export function setFuelRule(s: GameState, on: boolean, below: number, share: number) {
  if (!Number.isFinite(below) || !Number.isFinite(share)) return
  s.fuelRule = { on: !!on, below: Math.max(0.001, Math.min(100, below)), share: Math.max(0.1, Math.min(1, Math.round(share * 10) / 10)) }
}

/** Share of the use to fix today. Nobody buys during a crisis. Level 3 also tops up right before a historic crisis and
 *  can follow the player's own price limit. */
function shareToBuy(s: GameState, level: number, hedged: number): number {
  const target = FUEL_TARGET[level - 1]
  const rule = level === 3 ? fuelRule(s) : null
  if (level === 3 && fuelCrisisSoon(s, 45)) return Math.max(target, rule?.on ? rule.share : 0) - hedged
  if (s.events.some((e) => e.kind === 'fuelCrisis')) return 0
  const market = marketFuelPrice(s)
  if (rule?.on) return market < rule.below ? rule.share - hedged : 0
  if (market > agentBuyBelow(s, level)) return 0
  // Levels 2 and 3 buy in steps, level 1 all at once.
  return level === 1 ? target - hedged : Math.min(0.2, target - hedged)
}

/** Daily work of the fuel buyer. Returns contracts it signed. */
export function runFuelAgent(s: GameState, newId: () => string): FuelContract[] {
  const a = s.agents.fuel
  if (!a) return []
  const buy = Math.floor(shareToBuy(s, a.level, hedgedShare(s)) * 10 + 1e-6) / 10
  if (buy < 0.1) return []
  const c = signContract(s, buy, FUEL_MONTHS[a.level - 1], newId(), true)
  return c ? [c] : []
}
