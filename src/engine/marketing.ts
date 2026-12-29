import { aircraft, airport } from './data'
import { sizeOf } from './cargo'
import { DAYS_PER_YEAR, money2020 } from './economy'
import { PRICE_SETTLED } from './pricing'
import { CLASSES, type ActiveEvent, type Campaign, type CampaignKind, type ClassKey, type EventSize, type GameState, type Route } from './types'

// ---------- campaigns ----------

export const CAMPAIGN_KINDS: CampaignKind[] = ['route', 'opening', 'region', 'event', 'brand', 'sponsor']

export const CAMPAIGN_DAYS: Record<CampaignKind, number> = { route: 28, opening: 56, region: 56, brand: 90, sponsor: 365, event: 14 }

/** Base effect: extra demand (route, opening, region) or extra reputation points (brand, sponsor). */
export const CAMPAIGN_EFFECT: Record<CampaignKind, number> = { route: 0.15, opening: 0.3, region: 0.12, brand: 8, sponsor: 14, event: 0.2 }

// ---------- events you organise ----------

export const EVENT_SIZES: EventSize[] = ['small', 'big', 'mega']
/** Extra demand to and from the city for every airline that flies there, days it lasts, price (2020 dollars). */
export const EVENT: Record<EventSize, { effect: number; days: number; cost: number }> = {
  small: { effect: 0.2, days: 14, cost: 280_000 }, // a fair or festival, about €250,000
  big: { effect: 0.4, days: 10, cost: 1_670_000 }, // a concert or a cup final, about €1.5 million
  mega: { effect: 1.0, days: 20, cost: 13_300_000 }, // a big tournament, about €12 million
}
/** At most this many mega events per city per year (counting your own). */
export const MEGA_PER_YEAR = 2
/** The circle around the city that gets the extra travellers. */
export const EVENT_RADIUS = 100

/** Airports you can organise an event at: your bases and every airport you fly to. */
export function eventAirports(s: GameState): string[] {
  return [...new Set([...s.bases.map((b) => b.iata), ...s.routes.flatMap((r) => [r.from, r.to])])].sort()
}

/** Price in current-year dollars. */
export function campaignCost(s: GameState, kind: CampaignKind, target?: string, size: EventSize = 'small'): number {
  switch (kind) {
    case 'event':
      return money2020(s, EVENT[size].cost)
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

export function campaignProblem(s: GameState, kind: CampaignKind, target?: string, size: EventSize = 'small'): string | null {
  if (kind === 'event') {
    if (!target) return 'err.pickAirport'
    if (!eventAirports(s).includes(target)) return 'err.eventNotServed'
    const a = airport(target)
    // One organised event per city at a time, from anyone.
    if (s.events.some((e) => e.organizer && e.endDay > s.day && e.region && e.region.name === a.city)) return 'err.eventRunning'
    if (size === 'mega' && s.campaigns.filter((c) => c.kind === 'event' && c.size === 'mega' && c.target === target && c.startDay > s.day - DAYS_PER_YEAR).length >= MEGA_PER_YEAR) return 'err.megaLimit'
    return null
  }
  if (kind === 'route' || kind === 'opening') {
    const r = s.routes.find((x) => x.id === target)
    if (!r) return 'err.pickRoute'
    if (kind === 'opening' && s.day - r.openedDay > 60) return 'err.notNewRoute'
  }
  if (kind === 'region' && !target) return 'err.pickCountry'
  if (s.campaigns.some((c) => c.kind === kind && c.target === target && c.endDay > s.day)) return 'err.campaignRunning'
  return null
}

export function newCampaign(s: GameState, id: string, kind: CampaignKind, target?: string, size: EventSize = 'small'): Campaign {
  if (kind === 'event') {
    const e = EVENT[size]
    return { id, kind, target, size, startDay: s.day, endDay: s.day + e.days, effect: e.effect, cost: campaignCost(s, kind, target, size), extraPax: 0 }
  }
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

/** The event in the world for an event campaign: more travellers to and from the city for every airline. */
export function eventFor(s: GameState, c: Campaign, id: string): ActiveEvent {
  const a = airport(c.target!)
  return { id, kind: 'boom', startDay: c.startDay, endDay: c.endDay, factor: 1 + c.effect, region: { lat: a.lat, lon: a.lon, radius: EVENT_RADIUS, name: a.city }, organizer: s.settings.airlineName }
}

/** Extra reputation points from brand campaigns and sponsoring. */
export function reputationBoost(s: GameState): number {
  return running(s).reduce((v, c) => v + (c.kind === 'brand' || c.kind === 'sponsor' ? c.effect : 0), 0)
}

// ---------- livery ----------

/** How long a new livery draws curious travellers, and how much extra demand it gives at first. */
export const LIVERY_NEW_DAYS = 90
export const LIVERY_NEW_EFFECT = 0.08
/** A livery has to be at least this old before a new one gives a boost again. */
export const LIVERY_MIN_AGE = DAYS_PER_YEAR
/** Extra market share among loyalty members once they fully trust the livery (smaller than the new-livery boost). */
export const LIVERY_TRUST_EFFECT = 0.03

/** What a new livery costs: a design fee plus repainting every aircraft you have, bigger ones cost more. */
/** Painting one plane (no design fee). */
export function repaintCost(s: GameState, typeId: string): number {
  return Math.round(money2020(s, 120_000 + 1_200 * sizeOf(aircraft(typeId))))
}

/** A new livery: the design, plus repainting every plane that wears it (subsidiary or special planes keep theirs). */
export function liveryCost(s: GameState, sub = false): number {
  let v = 200_000
  for (const p of s.planes) if (!p.special && !!p.sub === sub) v += 120_000 + 1_200 * sizeOf(aircraft(p.typeId))
  return Math.round(money2020(s, v))
}

/** Years until frequent flyers fully trust a livery. */
export const LIVERY_TRUST_YEARS = 5

/** Extra demand from a new livery today (1 = none). Fades out over LIVERY_NEW_DAYS. */
export function liveryNewFactor(s: GameState): number {
  const n = s.liveryNew
  if (!n) return 1
  const left = 1 - (s.day - n.start) / LIVERY_NEW_DAYS
  return left > 0 ? 1 + n.effect * left : 1
}

/** How familiar the livery is to frequent flyers, 0..1: grows over LIVERY_TRUST_YEARS. */
export function liveryTrust(s: GameState): number {
  return Math.max(0, Math.min(1, (s.day - (s.liveryFrom ?? 0)) / (LIVERY_TRUST_YEARS * DAYS_PER_YEAR)))
}

/** Would changing the livery now give the new-livery boost? Not if the current one is less than a year old. */
export function liveryChangeBoosts(s: GameState): boolean {
  return s.day - (s.liveryFrom ?? -Infinity) >= LIVERY_MIN_AGE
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
    // Members feel at home with a livery they have known for years.
    f *= 1 + strength * LIVERY_TRUST_EFFECT * liveryTrust(s)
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

// ---------- the marketing manager ----------
// Spends a share of ticket revenue on campaigns. Level 1 only announces new routes. Level 2 also promotes routes and
// countries with empty seats, when the extra passengers should pay back the campaign at the price agent's fares. Level 3
// also looks after the brand (brand campaigns and sponsoring) and bargains 10% off.

export const MARKETING_EVERY = [7, 3, 1]
export const DEFAULT_BUDGET = 0.015

/** What the manager may still spend now: its budget over the last 90 days minus what it spent in that time. */
export function marketingRoom(s: GameState): { budget: number; spent: number; room: number } {
  const days = s.ledger.slice(-90)
  const revenue = days.reduce((v, d) => v + d.revenue, 0) * (90 / Math.max(1, days.length))
  const budget = revenue * (s.marketingBudget ?? DEFAULT_BUDGET)
  const spent = s.campaigns.filter((c) => c.byAgent && c.startDay > s.day - 90).reduce((v, c) => v + c.cost, 0)
  return { budget, spent, room: budget - spent }
}

function loadOf(r: Route): number {
  return r.stats.seats > 0 ? r.stats.pax / r.stats.seats : 1
}

/** Profit the extra passengers of a demand campaign on these routes should bring in while it runs, at today's fares. */
function payoff(routes: Route[], effect: number, days: number): number {
  return routes.reduce((v, r) => v + Math.max(0, r.stats.adGain ?? 0) * (effect / 0.15) * days, 0)
}

/** Is the price agent done with this route? A campaign on a fare that is still far off would be money wasted. */
function settled(r: Route): boolean {
  const best = r.stats.bestFare
  if (!best || r.manualPrice) return true
  return CLASSES.every((c) => best[c] === undefined || r.prices[c] <= best[c]! * (1 + PRICE_SETTLED))
}

/** Picks and starts campaigns. Returns the campaigns it started. */
export function runMarketingAgent(s: GameState, newId: () => string): Campaign[] {
  const a = s.agents.marketing
  if (!a || s.financeState !== 'ok') return []
  const lv = a.level
  if ((s.day - a.since) % MARKETING_EVERY[lv - 1] !== 0) return []
  let { room } = marketingRoom(s)
  const started: Campaign[] = []
  const discount = lv === 3 ? 0.9 : 1
  const tryStart = (kind: CampaignKind, target: string | undefined, score: number) => {
    if (campaignProblem(s, kind, target)) return
    // Demand campaigns already count the weaker repeat in their payback.
    if ((kind === 'brand' || kind === 'sponsor') && repeatFactor(s, kind, target) < 0.6) return
    const c = newCampaign(s, newId(), kind, target)
    c.cost *= discount
    c.byAgent = true
    if (c.cost > room || c.cost > s.cash * 0.2) return
    if (score < 1) return
    room -= c.cost
    s.cash -= c.cost
    const last = s.ledger[s.ledger.length - 1]
    if (last) last.marketing = (last.marketing ?? 0) + c.cost
    s.campaigns.unshift(c)
    if (s.campaigns.length > 60) s.campaigns.length = 60
    started.push(c)
  }
  // 1. New routes get an opening campaign while they are still filling up.
  for (const r of s.routes) {
    if (s.day - r.openedDay > 60 || r.stats.seats <= 0 || loadOf(r) > 0.9) continue
    if (s.campaigns.some((c) => c.kind === 'opening' && c.target === r.id)) continue
    tryStart('opening', r.id, payoff([r], CAMPAIGN_EFFECT.opening, CAMPAIGN_DAYS.opening) / campaignCost(s, 'opening', r.id))
  }
  if (lv >= 2) {
    // 2. Half-empty routes, best payback first.
    const need = lv === 3 ? 1.3 : 1.5
    const cands = s.routes
      .filter((r) => r.stats.seats > 0 && loadOf(r) < 0.9 && s.day - r.openedDay > 30 && settled(r))
      .map((r) => ({ r, score: payoff([r], CAMPAIGN_EFFECT.route * repeatFactor(s, 'route', r.id), CAMPAIGN_DAYS.route) / campaignCost(s, 'route', r.id) }))
      .sort((x, y) => y.score - x.score)
    for (const c of cands.slice(0, 5)) tryStart('route', c.r.id, c.score / need)
    // 3. Countries with several half-empty routes.
    const byCountry = new Map<string, Route[]>()
    for (const r of s.routes) {
      for (const iata of new Set([r.from, r.to])) {
        const cc = airport(iata).country
        if (s.bases.some((b) => airport(b.iata).country === cc)) continue // the home market knows you already
        byCountry.set(cc, [...(byCountry.get(cc) ?? []), r])
      }
    }
    for (const [cc, rs] of byCountry) {
      if (rs.length < 4) continue
      const load = rs.reduce((v, r) => v + r.stats.pax, 0) / Math.max(1, rs.reduce((v, r) => v + r.stats.seats, 0))
      if (load > 0.9 || !rs.every(settled)) continue
      tryStart('region', cc, payoff(rs, CAMPAIGN_EFFECT.region * repeatFactor(s, 'region', cc), CAMPAIGN_DAYS.region) / campaignCost(s, 'region', cc) / need)
    }
  }
  if (lv === 3) {
    // 4. The brand: reputation brings passengers on every route.
    if (s.reputation < 70) tryStart('brand', undefined, 1)
    else if (s.reputation < 85 && s.planes.length >= 60) tryStart('sponsor', undefined, 1)
  }
  return started
}
