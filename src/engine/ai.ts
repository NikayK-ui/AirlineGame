import { AIRPORTS, airport } from './data'
import { marketDemand, money2020, yearFrac } from './economy'
import { distanceKm } from './geo'
import type { AIAirline, Alliance, GameState, Route } from './types'

// ---------- the computer airlines ----------
// Few but strong: one rival in your own country and a handful abroad, each in a different country.

/** Big hub airports a computer airline can be based at, in order of preference. */
const HUBS = [
  'LHR', 'FRA', 'CDG', 'JFK', 'ATL', 'DXB', 'SIN', 'HKG', 'NRT', 'ORD', 'LAX', 'MAD', 'IST', 'PEK', 'SYD',
  'ICN', 'DFW', 'YYZ', 'GRU', 'DOH', 'BKK', 'DEL', 'JNB', 'MEX', 'ZRH', 'CPH', 'FCO', 'AMS', 'SVO', 'PVG',
  'KUL', 'BOM', 'BOG', 'SCL', 'ADD', 'CAI', 'VIE', 'BRU', 'LIS', 'ARN', 'HEL', 'DUB', 'MUC', 'ATH', 'WAW',
]

const HUB_SET = new Set(HUBS)

const NAMES = [
  'Halcyon Airways', 'Bluefin Air', 'Zephyria', 'Kestrel Air', 'Aurora Skies', 'Sirocco Air', 'Monsoonia',
  'Pacifica Air', 'Skylark Airways', 'Albatross Air', 'Larkspur Airlines', 'Meridia', 'Solstice Air', 'Borealis Air',
]
const COLORS = ['#c92a2a', '#2b8a3e', '#e67700', '#5f3dc4', '#0b7285', '#a61e4d', '#5c940d', '#364fc7', '#d9480f', '#087f5b']

export const ALLIANCES: Alliance[] = [
  { id: 'al1', name: 'Horizon Circle', color: '#1971c2' },
  { id: 'al2', name: 'Polaris Alliance', color: '#9c36b5' },
  { id: 'al3', name: 'Compass Union', color: '#f08c00' },
]

export const AI_FOREIGN = 7
export const AI_MAX_ROUTES = 40

type Rnd = () => number

/** Strength from difficulty: 0 gives soft rivals, 10 tough ones. */
function strengthFor(s: GameState, rnd: Rnd): number {
  return Math.min(1, 0.45 + 0.045 * s.settings.difficulty + rnd() * 0.1)
}

/** Longest route a computer airline flies in a given year (jets got longer legs over time). */
function maxRange(year: number): number {
  if (year < 1960) return 5000
  if (year < 1975) return 8000
  if (year < 1990) return 11000
  return 14000
}

function pickDestination(s: GameState, ai: AIAirline, rnd: Rnd): string | null {
  const h = airport(ai.hub)
  const year = yearFrac(s)
  const range = maxRange(year)
  const flown = new Set(ai.routes.map((r) => r.to))
  const options: { iata: string; w: number }[] = []
  let total = 0
  for (const a of AIRPORTS) {
    if (a.size !== 'L' || a.iata === ai.hub || flown.has(a.iata)) continue
    const d = distanceKm(h.lat, h.lon, a.lat, a.lon)
    if (d < 250 || d > range) continue
    // Our demand model does not know which big airport is busiest, so the well-known hubs get extra weight.
    const w = marketDemand(s, ai.hub, a.iata, d, 'Y') * (HUB_SET.has(a.iata) ? 8 : 1)
    if (w <= 0) continue
    options.push({ iata: a.iata, w })
    total += w
  }
  if (!options.length) return null
  let x = rnd() * total
  for (const o of options) {
    x -= o.w
    if (x <= 0) return o.iata
  }
  return options[options.length - 1].iata
}

function weeklyFor(s: GameState, ai: AIAirline, to: string): number {
  const h = airport(ai.hub)
  const b = airport(to)
  const d = distanceKm(h.lat, h.lon, b.lat, b.lon)
  const demand = marketDemand(s, ai.hub, to, d, 'Y')
  return Math.max(3, Math.min(28, Math.round((demand / 120) * (0.6 + 0.6 * ai.strength))))
}

function addRoute(s: GameState, ai: AIAirline, rnd: Rnd): string | null {
  const to = pickDestination(s, ai, rnd)
  if (!to) return null
  ai.routes.push({ to, weekly: weeklyFor(s, ai, to), since: s.day })
  return to
}

/** Create the computer airlines for a new world (or an old save). */
export function createAI(s: GameState, rnd: Rnd) {
  const home = airport(s.settings.homeIata).country
  const chosen: { iata: string; country: string }[] = []
  // 1. One rival in your own country: its biggest hub, or else its first large airport.
  const own = s.settings.homeIata
  const homeHub = (HUB_SET.has(own) ? own : undefined) ?? HUBS.find((i) => airport(i)?.country === home) ?? AIRPORTS.find((a) => a.country === home && a.size === 'L')?.iata
  if (homeHub) chosen.push({ iata: homeHub, country: home })
  // 2. A handful abroad, each in another country, picked at random from the top of the list.
  const pool = HUBS.filter((i) => {
    const a = airport(i)
    return a && a.country !== home
  })
  while (chosen.length < AI_FOREIGN + (homeHub ? 1 : 0) && pool.length) {
    const i = Math.floor(rnd() * Math.min(pool.length, 22))
    const iata = pool.splice(i, 1)[0]
    const country = airport(iata).country
    if (chosen.some((c) => c.country === country)) continue
    chosen.push({ iata, country })
  }
  const names = [...NAMES]
  s.ai = chosen.map((c, i) => {
    const name = names.splice(Math.floor(rnd() * names.length), 1)[0]
    return { id: 'ai' + (i + 1), name, color: COLORS[i % COLORS.length], hub: c.iata, country: c.country, strength: strengthFor(s, rnd), alliance: null, routes: [] }
  })
  // Two airlines per alliance, the rest stay unaligned.
  s.alliances = ALLIANCES.map((a) => ({ ...a }))
  const order = [...s.ai].sort(() => rnd() - 0.5)
  order.forEach((ai, i) => {
    if (i < 6) ai.alliance = ALLIANCES[i % ALLIANCES.length].id
  })
  for (const ai of s.ai) {
    const n = 8 + Math.round(ai.strength * 10)
    for (let k = 0; k < n; k++) addRoute(s, ai, rnd)
    for (const r of ai.routes) r.since = -1
  }
}

/** Monthly growth: computer airlines open a route now and then and adjust frequencies to demand. Returns new routes. */
export function stepAI(s: GameState, rnd: Rnd): { ai: AIAirline; to: string }[] {
  const opened: { ai: AIAirline; to: string }[] = []
  if (s.day % 30 !== 15) return opened
  for (const ai of s.ai) {
    for (const r of ai.routes) r.weekly = weeklyFor(s, ai, r.to)
    if (ai.routes.length < AI_MAX_ROUTES && rnd() < 0.25 + 0.3 * ai.strength) {
      const to = addRoute(s, ai, rnd)
      if (to) opened.push({ ai, to })
    }
  }
  return opened
}

// ---------- partners ----------

export function partnerIds(s: GameState): Set<string> {
  const ids = new Set<string>()
  if (s.playerAlliance) for (const ai of s.ai) if (ai.alliance === s.playerAlliance.id) ids.add(ai.id)
  for (const c of s.codeshares) ids.add(c.aiId)
  return ids
}

/** Benefit multiplier from the alliance manager agent. */
export function allianceAgentMult(s: GameState): number {
  const a = s.agents.alliance
  return a ? 1 + 0.25 * a.level : 1
}

export function maxCodeshares(s: GameState): number {
  return 2 + (s.agents.alliance?.level ?? 0)
}

/** Computer airlines that fly this city pair, with their weekly flights. */
export function rivalsOn(s: GameState, a: string, b: string): { ai: AIAirline; weekly: number }[] {
  const out: { ai: AIAirline; weekly: number }[] = []
  for (const ai of s.ai) {
    if (ai.hub !== a && ai.hub !== b) continue
    const other = ai.hub === a ? b : a
    const r = ai.routes.find((x) => x.to === other)
    if (r) out.push({ ai, weekly: r.weekly })
  }
  return out
}

/** Share multiplier on a route from computer competition: 1 = nobody else, lower = hard fight. Partners hardly compete. */
export function competitionFactor(s: GameState, r: Pick<Route, 'from' | 'to'>, partners = partnerIds(s)): number {
  let p = 0
  for (const x of rivalsOn(s, r.from, r.to)) {
    const w = x.ai.strength * Math.min(1, x.weekly / 14) * 0.4
    p += partners.has(x.ai.id) ? w * 0.25 : w
  }
  return 1 / (1 + p)
}

/** Extra demand on a route that touches a partner's hub: their passengers connect onto your flights. */
export function partnerFeed(s: GameState, r: Pick<Route, 'from' | 'to'>, partners = partnerIds(s)): number {
  let f = 1
  for (const ai of s.ai) {
    if (!partners.has(ai.id)) continue
    if (ai.hub === r.from || ai.hub === r.to) f += 0.12 * allianceAgentMult(s)
  }
  return f
}

// ---------- costs and rules ----------

export const ALLIANCE_MIN_PLANES = 30
export const ALLIANCE_MIN_REP = 55
export const CODESHARE_MIN_PLANES = 10

export function allianceJoinCost(s: GameState): number {
  return money2020(s, 5_000_000)
}

export function allianceDailyFee(s: GameState): number {
  if (!s.playerAlliance) return 0
  const lvl = s.agents.alliance?.level ?? 0
  return (money2020(s, 2_000_000) / 365) * (1 - 0.15 * lvl)
}

export function codeshareCost(s: GameState): number {
  return money2020(s, 500_000)
}

export function homeRival(s: GameState): AIAirline | undefined {
  const home = airport(s.settings.homeIata).country
  return s.ai.find((a) => a.country === home)
}

/** Why you cannot join this alliance, or null. delivered = planes in service. */
export function allianceProblem(s: GameState, id: string, delivered: number): string | null {
  if (s.playerAlliance) return s.playerAlliance.id === id ? 'err.inAlliance' : 'err.otherAlliance'
  if (delivered < ALLIANCE_MIN_PLANES) return 'err.alliancePlanes'
  if (s.reputation < ALLIANCE_MIN_REP) return 'err.allianceRep'
  const rival = homeRival(s)
  if (rival && rival.alliance === id) return 'err.allianceRival'
  return null
}

export function codeshareProblem(s: GameState, aiId: string, delivered: number): string | null {
  const ai = s.ai.find((a) => a.id === aiId)
  if (!ai) return 'err.gone'
  if (s.codeshares.some((c) => c.aiId === aiId)) return 'err.codeshareExists'
  if (s.playerAlliance && ai.alliance === s.playerAlliance.id) return 'err.codeshareMember'
  if (homeRival(s)?.id === aiId) return 'err.codeshareRival'
  if (s.playerAlliance && ai.alliance && ai.alliance !== s.playerAlliance.id) return 'err.codeshareOtherAlliance'
  if (delivered < CODESHARE_MIN_PLANES) return 'err.codesharePlanes'
  if (s.codeshares.length >= maxCodeshares(s)) return 'err.codeshareMax'
  return null
}
