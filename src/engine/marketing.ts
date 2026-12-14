import { airport } from './data'
import { DAYS_PER_YEAR, money2020 } from './economy'
import type { Campaign, CampaignKind, ClassKey, GameState, Route } from './types'

// ---------- campaigns ----------

export const CAMPAIGN_KINDS: CampaignKind[] = ['route', 'opening', 'region', 'brand', 'sponsor']

export const CAMPAIGN_DAYS: Record<CampaignKind, number> = { route: 28, opening: 56, region: 56, brand: 90, sponsor: 365 }

/** Base effect: extra demand (route, opening, region) or extra reputation points (brand, sponsor). */
const CAMPAIGN_EFFECT: Record<CampaignKind, number> = { route: 0.15, opening: 0.3, region: 0.12, brand: 8, sponsor: 14 }

/** Price in current-year dollars. */
export function campaignCost(s: GameState, kind: CampaignKind, target?: string): number {
  switch (kind) {
    case 'route':
    case 'opening': {
      const r = s.routes.find((x) => x.id === target)
      const big = r ? [r.from, r.to].filter((i) => airport(i).size === 'L').length : 0
      return money2020(s, (kind === 'route' ? 50_000 : 80_000) * (1 + 0.5 * big))
    }
    case 'region':
      return money2020(s, 200_000)
    case 'brand':
      return money2020(s, 1_500_000)
    case 'sponsor':
      return money2020(s, 6_000_000)
  }
}

/** The same campaign again within a year works less well. */
export function repeatFactor(s: GameState, kind: CampaignKind, target?: string): number {
  const n = s.campaigns.filter((c) => c.kind === kind && c.target === target && c.startDay > s.day - DAYS_PER_YEAR).length
  return 1 / (1 + 0.35 * n)
}

export function campaignProblem(s: GameState, kind: CampaignKind, target?: string): string | null {
  if (kind === 'route' || kind === 'opening') {
    const r = s.routes.find((x) => x.id === target)
    if (!r) return 'err.pickRoute'
    if (kind === 'opening' && s.day - r.openedDay > 60) return 'err.notNewRoute'
  }
  if (kind === 'region' && !target) return 'err.pickCountry'
  if (s.campaigns.some((c) => c.kind === kind && c.target === target && c.endDay > s.day)) return 'err.campaignRunning'
  return null
}

export function newCampaign(s: GameState, id: string, kind: CampaignKind, target?: string): Campaign {
  return {
    id,
    kind,
    target,
    startDay: s.day,
    endDay: s.day + CAMPAIGN_DAYS[kind],
    effect: CAMPAIGN_EFFECT[kind] * repeatFactor(s, kind, target),
    cost: campaignCost(s, kind, target),
    extraPax: 0,
  }
}

function running(s: GameState): Campaign[] {
  return s.campaigns.filter((c) => c.startDay <= s.day && c.endDay > s.day)
}

/** Demand multiplier on a route from running campaigns, and which campaigns caused it. */
export function campaignBoost(s: GameState, r: Route): { factor: number; by: Campaign[] } {
  let factor = 1
  const by: Campaign[] = []
  for (const c of running(s)) {
    let hit = false
    if ((c.kind === 'route' || c.kind === 'opening') && c.target === r.id) hit = true
    if (c.kind === 'region' && (airport(r.from).country === c.target || airport(r.to).country === c.target)) hit = true
    if (hit) {
      factor *= 1 + c.effect
      by.push(c)
    }
  }
  return { factor, by }
}

/** Extra reputation points from brand campaigns and sponsoring. */
export function reputationBoost(s: GameState): number {
  return running(s).reduce((v, c) => v + (c.kind === 'brand' || c.kind === 'sponsor' ? c.effect : 0), 0)
}

// ---------- loyalty programme ----------

export function loyaltyLaunchCost(s: GameState): number {
  return money2020(s, 3_000_000)
}

export const TIER_SHARE = { basic: 0.8, silver: 0.13, gold: 0.05, platinum: 0.02 }

/** How strong the programme is, 0..1: grows in its first year and with members per passenger. */
export function loyaltyStrength(s: GameState): number {
  const l = s.loyalty
  if (!l) return 0
  const age = Math.min(1, (s.day - l.startedDay) / DAYS_PER_YEAR)
  const days = s.ledger.slice(-30)
  const pax = days.length ? days.reduce((v, d) => v + d.pax, 0) / days.length : 0
  const fill = pax > 0 ? Math.min(1, l.members / (40 * pax)) : 0
  return age * (0.3 + 0.7 * fill)
}

/** Market share multiplier per class on a route from loyalty and lounges. */
export function loyaltyShareFactor(s: GameState, r: Route, cls: ClassKey, strength: number): number {
  const lounge = Math.max(loungeLevel(s, r.from), loungeLevel(s, r.to))
  let f = 1
  if (strength > 0) {
    const base = s.bases.some((b) => b.iata === r.from || b.iata === r.to)
    f *= 1 + strength * (cls === 'Y' ? 0.06 : 0.15) * (base ? 1 : 0.5)
    // Gold and Platinum members expect a lounge where they fly from.
    if ((cls === 'J' || cls === 'F') && lounge === 0) f *= 1 - 0.05 * strength
  }
  if (cls === 'J' || cls === 'F') f *= 1 + 0.06 * lounge
  else if (cls === 'W') f *= 1 + 0.02 * lounge
  return f
}

/** Daily members, points cost and income from selling points. */
export function loyaltyDay(s: GameState, paxToday: number, ticketRevenue: number): { cost: number; income: number } {
  const l = s.loyalty
  if (!l) return { cost: 0, income: 0 }
  const days = s.ledger.slice(-30)
  const pax = days.length ? (days.reduce((v, d) => v + d.pax, 0) + paxToday) / (days.length + 1) : paxToday
  l.members += (40 * pax - l.members) * 0.01
  const strength = loyaltyStrength(s)
  const pointsCost = ticketRevenue * 0.015 * strength
  const running = money2020(s, 1_500)
  // Banks and shops buy points once the programme is big enough.
  const income = l.members > 100_000 ? l.members * money2020(s, 0.05) : 0
  return { cost: pointsCost + running, income }
}

// ---------- lounges ----------

export function loungeLevel(s: GameState, iata: string): number {
  return s.bases.find((b) => b.iata === iata)?.lounge ?? 0
}

export function loungeBuildCost(s: GameState, iata: string, level: number): number {
  const big = airport(iata).size === 'L' ? 1.5 : 1
  return money2020(s, [2_000_000, 6_000_000, 15_000_000][level - 1] * big)
}

export function loungeDailyCost(s: GameState): number {
  return s.bases.reduce((v, b) => v + (b.lounge ? money2020(s, [1_500, 4_000, 9_000][b.lounge - 1]) : 0), 0)
}
