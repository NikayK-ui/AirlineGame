import { AIRPORTS, airport } from './data'
import { marketDemand, money2020, refFare, yearFrac } from './economy'
import { distanceKm } from './geo'
import { REAL_AIRLINES, SUCCESSOR, realActive, type RealAirline } from './realAirlines'
import type { AIAirline, AIRoute, AITier, Alliance, GameState, Route } from './types'

/** Who the player is as an alliance leader: 'player' in single player, the user id in multiplayer. */
export function ME(s: GameState): string {
  return s.playerId ?? 'player'
}

// ---------- the computer airlines ----------
// A living market: a few big network airlines, more mid-size and small ones (some low-cost).
// They earn and lose money, fight price wars (with you and with each other), go bankrupt, and new ones start up.

/** Big hub airports for the major airlines, in order of preference. */
const HUBS = [
  'LHR', 'FRA', 'CDG', 'JFK', 'ATL', 'DXB', 'SIN', 'HKG', 'NRT', 'ORD', 'LAX', 'MAD', 'IST', 'PEK', 'SYD',
  'ICN', 'DFW', 'YYZ', 'GRU', 'DOH', 'BKK', 'DEL', 'JNB', 'MEX', 'ZRH', 'CPH', 'FCO', 'AMS', 'SVO', 'PVG',
  'KUL', 'BOM', 'BOG', 'SCL', 'ADD', 'CAI', 'VIE', 'BRU', 'LIS', 'ARN', 'HEL', 'DUB', 'MUC', 'ATH', 'WAW',
]
const HUB_SET = new Set(HUBS)

const PREFIX = [
  'Halcyon', 'Bluefin', 'Zephyr', 'Kestrel', 'Sirocco', 'Monsoon', 'Pacifica', 'Skylark', 'Albatross', 'Larkspur', 'Meridia',
  'Solstice', 'Borealis', 'Heron', 'Tern', 'Puffin', 'Osprey', 'Saffron', 'Juniper', 'Cascade', 'Summit', 'Lumen', 'Altair',
  'Nimbus', 'Stratus', 'Marlin', 'Gannet', 'Petrel', 'Equinox', 'Tundra', 'Coral', 'Amber', 'Indigo', 'Sable', 'Kingfisher',
  'Wren', 'Magpie', 'Cirrus', 'Mistral', 'Harmattan', 'Chinook', 'Fennec', 'Ibis', 'Lyra', 'Orchid', 'Lotus', 'Cedar',
]
const SUFFIX: Record<AITier | 'lowCost', string[]> = {
  major: ['Airways', 'International', 'Airlines'],
  mid: ['Air', 'Airlines', 'Wings'],
  small: ['Air', 'Connect', 'Regional'],
  lowCost: ['Jet', 'Fly', 'Go', 'Express'],
}
const COLORS = ['#c92a2a', '#2b8a3e', '#e67700', '#5f3dc4', '#0b7285', '#a61e4d', '#5c940d', '#364fc7', '#d9480f', '#087f5b', '#862e9c', '#495057']

export const ALLIANCES: Omit<Alliance, 'leader'>[] = [
  { id: 'al1', name: 'Horizon Circle', color: '#1971c2' },
  { id: 'al2', name: 'Polaris Alliance', color: '#9c36b5' },
  { id: 'al3', name: 'Compass Union', color: '#f08c00' },
]

interface TierDef {
  routes: [number, number] // initial routes
  maxRoutes: number
  seats: number // average seats per flight
  cash: number // start cash, 2020 dollars
  credit: number // how far below zero before bankruptcy, 2020 dollars
  strength: [number, number]
  exitMonths: number // months of losses before leaving a route
  overhead: number // per day, 2020 dollars
}
export const TIERS: Record<AITier, TierDef> = {
  major: { routes: [20, 32], maxRoutes: 60, seats: 210, cash: 900e6, credit: 300e6, strength: [0.7, 0.9], exitMonths: 6, overhead: 120_000 },
  mid: { routes: [8, 14], maxRoutes: 30, seats: 170, cash: 150e6, credit: 50e6, strength: [0.5, 0.7], exitMonths: 4, overhead: 30_000 },
  small: { routes: [3, 6], maxRoutes: 14, seats: 130, cash: 35e6, credit: 10e6, strength: [0.4, 0.6], exitMonths: 3, overhead: 8_000 },
}
/** Countries that may have more than one big airline. */
const MAJOR_CAP: Record<string, number> = { US: 3, CN: 2 }
const COUNTRY_CAP = 3 // airlines per country in total
export const AI_TARGET = 30
export const MAX_MAJORS = 14 // big airlines in the whole world // the market tops itself up to about this many airlines
const COST_RATIO = { normal: 0.8, lowCost: 0.62 }

type Rnd = () => number

function money(s: GameState, v: number) {
  return money2020(s, v)
}

function maxRange(year: number, tier: AITier): number {
  const base = year < 1960 ? 5000 : year < 1975 ? 8000 : year < 1990 ? 11000 : 14000
  return tier === 'major' ? base : tier === 'mid' ? Math.min(base, 7000) : 3500
}

function uniqueName(s: GameState, tier: AITier, lowCost: boolean, rnd: Rnd): string {
  const usedFirst = new Set(s.ai.map((a) => a.name.split(' ')[0]))
  const suf = SUFFIX[lowCost ? 'lowCost' : tier]
  for (let i = 0; i < 200; i++) {
    const p = PREFIX[Math.floor(rnd() * PREFIX.length)]
    if (usedFirst.has(p)) continue
    return p + ' ' + suf[Math.floor(rnd() * suf.length)]
  }
  return 'Air ' + (s.ai.length + 1)
}

function pickDestination(s: GameState, ai: AIAirline, rnd: Rnd): string | null {
  const h = airport(ai.hub)
  const range = maxRange(yearFrac(s), ai.tier)
  const flown = new Set(ai.routes.map((r) => r.to))
  // Alliance rule set by a player leader: members leave each other's hubs alone.
  const blocked = new Set<string>()
  const al = s.alliances.find((a) => a.id === ai.alliance)
  if (al?.rule === 'noCompete') {
    for (const o of s.ai) if (o.alliance === al.id && o.id !== ai.id) blocked.add(o.hub)
    if (s.playerAlliance?.id === al.id) for (const b of s.bases) blocked.add(b.iata)
  }
  const options: { iata: string; w: number }[] = []
  let total = 0
  for (const a of AIRPORTS) {
    if (a.iata === ai.hub || flown.has(a.iata) || blocked.has(a.iata)) continue
    if (a.size !== 'L' && ai.tier === 'major') continue
    const d = distanceKm(h.lat, h.lon, a.lat, a.lon)
    if (d < 250 || d > range) continue
    // Our demand model does not know which big airport is busiest, so well-known hubs get extra weight.
    const w = marketDemand(s, ai.hub, a.iata, d, 'Y') * (HUB_SET.has(a.iata) ? 1.5 : 1)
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

function pairDemand(s: GameState, a: string, b: string): { d: number; km: number } {
  const x = airport(a)
  const y = airport(b)
  const km = distanceKm(x.lat, x.lon, y.lat, y.lon)
  let d = 0
  for (const c of ['Y', 'W', 'J', 'F'] as const) d += marketDemand(s, a, b, km, c)
  return { d, km }
}

function weeklyFor(s: GameState, ai: AIAirline, to: string): number {
  const { d } = pairDemand(s, ai.hub, to)
  const seats = TIERS[ai.tier].seats
  const max = ai.tier === 'major' ? 35 : ai.tier === 'mid' ? 21 : 14
  return Math.max(2, Math.min(max, Math.round(((d * 0.35 * (0.6 + 0.6 * ai.strength)) / seats) * 7)))
}

function addRoute(s: GameState, ai: AIAirline, rnd: Rnd): string | null {
  const to = pickDestination(s, ai, rnd)
  if (!to) return null
  ai.routes.push({ to, weekly: weeklyFor(s, ai, to), since: s.day, fare: ai.lowCost ? 0.8 : 1, profit: 0, lossMonths: 0 })
  return to
}

function countIn(s: GameState, country: string, tier?: AITier) {
  return s.ai.filter((a) => a.country === country && (!tier || a.tier === tier)).length
}

function newAirline(s: GameState, rnd: Rnd, hub: string, tier: AITier, lowCost: boolean, real?: RealAirline): AIAirline {
  const def = TIERS[tier]
  const n = (s.nextAi = (s.nextAi ?? s.ai.length) + 1)
  if (real) s.aiUsed = [...(s.aiUsed ?? []), real.name]
  const ai: AIAirline = {
    id: 'ai' + n,
    name: real?.name ?? uniqueName(s, tier, lowCost, rnd),
    color: real?.color ?? COLORS[n % COLORS.length],
    hub,
    country: airport(hub).country,
    tier,
    lowCost,
    strength: Math.min(1, def.strength[0] + rnd() * (def.strength[1] - def.strength[0]) + 0.015 * (s.settings.difficulty - 5)),
    alliance: null,
    routes: [],
    cash: money(s, def.cash * (0.7 + rnd() * 0.6)),
    founded: s.day,
  }
  s.ai.push(ai)
  return ai
}

/** A random airport for a new mid-size or small airline, in a country that still has room. */
function startupHub(s: GameState, rnd: Rnd, tier: AITier): string | null {
  for (let i = 0; i < 80; i++) {
    const a = AIRPORTS[Math.floor(rnd() * AIRPORTS.length)]
    if (tier === 'mid' && a.size !== 'L') continue
    if (a.size !== 'L' && rnd() < 0.6) continue
    if (a.continent === 'AN' || countIn(s, a.country) >= COUNTRY_CAP) continue
    if (s.ai.some((x) => x.hub === a.iata)) continue
    if (s.settings.baseRival === false && a.iata === s.settings.homeIata) continue
    return a.iata
  }
  return null
}

/** Another big airport in your country, so the second home airline does not sit at your own airport too. */
function otherHomeAirport(s: GameState, rnd: Rnd, homeCountry: string): string | null {
  const own = s.settings.homeIata
  for (const size of ['L', 'M']) {
    const list = AIRPORTS.filter((a) => a.country === homeCountry && a.size === size && a.iata !== own && !s.ai.some((x) => x.hub === a.iata))
    if (list.length) return list[Math.floor(rnd() * list.length)].iata
  }
  return null
}

/** Create the computer airlines for a new world (or an old save). */
/** Real airlines that fly in this year and have not been in this world yet. */
function realFree(s: GameState, year: number): RealAirline[] {
  const used = new Set([...(s.aiUsed ?? []), ...s.ai.map((a) => a.name)])
  return REAL_AIRLINES.filter((r) => realActive(r, year) && !used.has(r.name) && airport(r.hub))
}

/** A world with real airlines: the big home airline, a low-cost one, big airlines abroad, then the rest. */
function createRealAI(s: GameState, rnd: Rnd, homeCountry: string) {
  const year = Math.floor(yearFrac(s))
  const own = s.settings.homeIata
  const take = (r: RealAirline | undefined, tier: AITier = r?.tier ?? 'small', hub = r?.hub) => {
    if (!r || !hub) return
    // Young airlines have not grown to their later size yet.
    if (year - r.from < 8) tier = tier === 'major' ? 'mid' : 'small'
    if (countIn(s, airport(r.hub).country) >= COUNTRY_CAP) return
    if (tier === 'major' && (countIn(s, airport(r.hub).country, 'major') >= (MAJOR_CAP[airport(r.hub).country] ?? 1) || s.ai.filter((a) => a.tier === 'major').length >= MAX_MAJORS)) tier = 'mid'
    newAirline(s, rnd, hub, tier, !!r.lowCost, r)
  }
  const home = realFree(s, year).filter((r) => airport(r.hub).country === homeCountry)
  take(home.find((r) => r.tier === 'major' && r.hub === own) ?? home.find((r) => r.tier === 'major'))
  // The second home airline (low-cost if there is one) flies from another airport than yours: one rival on your doorstep is enough.
  const second = realFree(s, year).filter((r) => airport(r.hub).country === homeCountry)
  const pick = second.find((r) => r.lowCost && r.hub !== own) ?? second.find((r) => r.lowCost) ?? second.find((r) => r.hub !== own) ?? second[0]
  if (pick) take(pick, pick.tier, pick.hub === own || s.ai.some((a) => a.hub === pick.hub) ? otherHomeAirport(s, rnd, homeCountry) ?? undefined : pick.hub)
  const shuffled = <T,>(l: T[]) => l.map((x) => ({ x, k: rnd() })).sort((a, b) => a.k - b.k).map((o) => o.x)
  for (const r of shuffled(realFree(s, year).filter((r) => r.tier === 'major' && airport(r.hub).country !== homeCountry))) {
    if (s.ai.filter((a) => a.tier === 'major').length >= 12) break
    take(r)
  }
  for (const r of shuffled(realFree(s, year).filter((r) => r.tier !== 'major' && r.hub !== own))) {
    if (s.ai.length >= AI_TARGET - 4) break
    take(r)
  }
}

export function createAI(s: GameState, rnd: Rnd) {
  s.ai = []
  s.nextAi = 0
  s.aiUsed = []
  const homeCountry = airport(s.settings.homeIata).country
  if (s.settings.realAirlines) {
    createRealAI(s, rnd, homeCountry)
    // Too few real airlines in an early year: fill up with made-up small ones.
    while (s.ai.length < AI_TARGET - 8) {
      const hub = startupHub(s, rnd, 'small')
      if (!hub) break
      newAirline(s, rnd, hub, 'small', rnd() < 0.3)
    }
    finishAI(s, rnd, homeCountry)
    return
  }
  // 1. Your own country: one big airline, plus one low-cost airline.
  const own = s.settings.homeIata
  const homeHub = (HUB_SET.has(own) ? own : undefined) ?? HUBS.find((i) => airport(i)?.country === homeCountry) ?? AIRPORTS.find((a) => a.country === homeCountry && a.size === 'L')?.iata
  if (homeHub) newAirline(s, rnd, homeHub, 'major', false)
  const second = otherHomeAirport(s, rnd, homeCountry)
  if (second) newAirline(s, rnd, second, 'mid', true)
  // 2. About ten big airlines abroad, one per country (a few more in the US and China).
  const pool = HUBS.filter((i) => airport(i) && airport(i).country !== homeCountry)
  let majors = 0
  while (majors < 10 && pool.length) {
    const iata = pool.splice(Math.floor(rnd() * Math.min(pool.length, 25)), 1)[0]
    const c = airport(iata).country
    if (countIn(s, c, 'major') >= (MAJOR_CAP[c] ?? 1)) continue
    newAirline(s, rnd, iata, 'major', false)
    majors++
  }
  // 3. Mid-size and small airlines all over the world, a good share of them low-cost.
  while (s.ai.length < AI_TARGET - 4) {
    const tier: AITier = rnd() < 0.45 ? 'mid' : 'small'
    const hub = startupHub(s, rnd, tier)
    if (!hub) break
    newAirline(s, rnd, hub, tier, rnd() < 0.4)
  }
  finishAI(s, rnd, homeCountry)
}

/** Which computer airlines have their hub at an airport. */
export function aiAtBase(s: GameState, iata: string): AIAirline[] {
  return s.ai.filter((a) => a.hub === iata && !a.human)
}

/** Puts a computer airline on a player's base if there is none yet: a real one from that airport or country when
 *  the world uses real airlines, otherwise a made-up one. Returns it, or null if one was already there. */
export function addBaseRival(s: GameState, iata: string, rnd: Rnd, withRoutes = true): AIAirline | null {
  if (aiAtBase(s, iata).length) return null
  const a = airport(iata)
  let tier: AITier = a.size === 'L' ? 'mid' : 'small'
  let ai: AIAirline
  if (s.settings.realAirlines) {
    const year = Math.floor(yearFrac(s))
    const free = realFree(s, year)
    const real = free.find((r) => r.hub === iata) ?? free.find((r) => airport(r.hub).country === a.country && r.tier !== 'major') ?? free.find((r) => airport(r.hub).country === a.country)
    if (real && real.hub === iata) tier = year - real.from < 8 ? (real.tier === 'major' ? 'mid' : 'small') : real.tier
    ai = newAirline(s, rnd, iata, tier, !!real?.lowCost, real)
  } else {
    ai = newAirline(s, rnd, iata, tier, rnd() < 0.4)
  }
  if (withRoutes) {
    const def = TIERS[ai.tier]
    const n = def.routes[0] + Math.round(rnd() * (def.routes[1] - def.routes[0]))
    for (let k = 0; k < n; k++) addRoute(s, ai, rnd)
    for (const r of ai.routes) r.since = -1
  }
  return ai
}

/** The world founder's base: a rival there (setting on), or none there (setting off: move them to another airport). */
function placeOwnBase(s: GameState, rnd: Rnd, homeCountry: string) {
  const own = s.settings.homeIata
  if (s.settings.baseRival === false) {
    for (const ai of aiAtBase(s, own)) {
      if (s.settings.realAirlines) {
        // A real airline stays at its real hub or not at all: leave it out and take another real one from the
        // same country (or continent) at its own hub instead.
        s.ai = s.ai.filter((x) => x !== ai)
        const year = Math.floor(yearFrac(s))
        const ok = (r: RealAirline) => r.hub !== own && !s.ai.some((x) => x.hub === r.hub)
        const free = realFree(s, year).filter(ok)
        const cont = airport(own).continent
        const pick = free.find((r) => airport(r.hub).country === homeCountry && r.tier === ai.tier) ?? free.find((r) => airport(r.hub).country === homeCountry) ?? free.find((r) => airport(r.hub).continent === cont && r.tier === ai.tier) ?? free.find((r) => airport(r.hub).continent === cont)
        if (pick) newAirline(s, rnd, pick.hub, year - pick.from < 8 ? (pick.tier === 'major' ? 'mid' : 'small') : pick.tier, !!pick.lowCost, pick)
      } else {
        const to = otherHomeAirport(s, rnd, homeCountry) ?? startupHub(s, rnd, 'small')
        if (to) {
          ai.hub = to
          ai.country = airport(to).country
        } else s.ai = s.ai.filter((x) => x !== ai)
      }
    }
  } else addBaseRival(s, own, rnd, false)
}

function finishAI(s: GameState, rnd: Rnd, homeCountry: string) {
  placeOwnBase(s, rnd, homeCountry)
  // Alliances, each led by one of the big airlines.
  const bigs = s.ai.filter((a) => a.tier === 'major' && a.country !== homeCountry).sort(() => rnd() - 0.5)
  s.alliances = ALLIANCES.map((a, i) => ({ ...a, leader: bigs[i]?.id ?? '' }))
  s.alliances.forEach((al, i) => {
    for (const m of [bigs[i], bigs[i + 3], bigs[i + 6]]) if (m) m.alliance = al.id
  })
  const home = s.ai.find((a) => a.country === homeCountry && a.tier === 'major')
  if (home) home.alliance = s.alliances[Math.floor(rnd() * 3)].id
  for (const ai of s.ai) {
    const def = TIERS[ai.tier]
    const n = def.routes[0] + Math.round(rnd() * (def.routes[1] - def.routes[0]))
    for (let k = 0; k < n; k++) addRoute(s, ai, rnd)
    for (const r of ai.routes) r.since = -1
  }
}

// ---------- the market on a city pair ----------

function pairKey(a: string, b: string) {
  return a < b ? a + '-' + b : b + '-' + a
}

function pairIndex(s: GameState): Map<string, { ai: AIAirline; r: AIRoute }[]> {
  const m = new Map<string, { ai: AIAirline; r: AIRoute }[]>()
  for (const ai of s.ai) {
    for (const r of ai.routes) {
      const k = pairKey(ai.hub, r.to)
      let l = m.get(k)
      if (!l) m.set(k, (l = []))
      l.push({ ai, r })
    }
  }
  return m
}

const aiWeight = (ai: AIAirline, r: AIRoute) => ai.strength * Math.min(1.2, 0.4 + 0.6 * Math.log10(1 + r.weekly)) * Math.pow(1 / r.fare, 1.3)

/** Weekly: passengers, revenue and costs for every computer airline route. Computer airlines also fight each other. */
function weeklyEconomics(s: GameState) {
  const idx = pairIndex(s)
  const player = new Map<string, Route>()
  for (const r of s.routes) player.set(pairKey(r.from, r.to), r)
  for (const [k, list] of idx) {
    const first = list[0]
    const { d, km } = pairDemand(s, first.ai.hub, first.r.to)
    const ref = refFare(s, km, 'Y', first.ai.hub, first.r.to) * 1.12 // average over the classes
    const pr = player.get(k)
    const playerShare = pr ? Math.min(0.9, pr.stats.pax / 2 / Math.max(1, d)) : 0
    const total = list.reduce((v, x) => v + aiWeight(x.ai, x.r), 0)
    for (const { ai, r } of list) {
      const def = TIERS[ai.tier]
      const cap = (def.seats * r.weekly) / 7
      const paxDir = Math.min(cap * 0.97, (d * (1 - playerShare) * 0.75 * aiWeight(ai, r)) / (0.5 + total))
      const rev = 2 * paxDir * ref * r.fare
      const cost = 2 * cap * ref * (ai.lowCost ? COST_RATIO.lowCost : COST_RATIO.normal) * (1.15 - 0.15 * ai.strength)
      r.pax = 2 * paxDir
      r.profit += 7 * (rev - cost)
      r.revenue = (r.revenue ?? 0) + 7 * rev
      ai.cash += 7 * (rev - cost)
    }
  }
  for (const ai of s.ai) ai.cash -= 7 * money(s, TIERS[ai.tier].overhead)
}

export interface AINews {
  key: string
  params: Record<string, string | number>
  scope: 'world' | 'own'
}

/** Every day: weekly economics; monthly prices, routes, growth, bankruptcies and new airlines. */
export function stepAI(s: GameState, rnd: Rnd): AINews[] {
  const out: AINews[] = []
  if (s.day % 7 === 3) weeklyEconomics(s)
  if (s.day % 30 !== 15) return out
  const myAirports = new Set([...s.bases.map((b) => b.iata), ...s.routes.flatMap((r) => [r.from, r.to])])
  const player = new Map<string, Route>()
  for (const r of s.routes) player.set(pairKey(r.from, r.to), r)
  const homeCountry = airport(s.settings.homeIata).country

  for (const ai of [...s.ai]) {
    const def = TIERS[ai.tier]
    ai.monthProfit = ai.routes.reduce((v, r) => v + r.profit, 0) - 30 * money(s, def.overhead)
    ai.monthRevenue = ai.routes.reduce((v, r) => v + (r.revenue ?? 0), 0)
    const keep: AIRoute[] = []
    for (const r of ai.routes) {
      r.lossMonths = r.profit < 0 ? r.lossMonths + 1 : 0
      const pr = player.get(pairKey(ai.hub, r.to))
      const base = ai.lowCost ? 0.8 : 1
      if (r.profit < 0) {
        // Losing money: answer a cheaper competitor with lower prices (a price war), else fly less.
        const myFare = pr ? pr.prices.Y / Math.max(1, refFare(s, pr.distance, 'Y', pr.from, pr.to)) : 9
        if (myFare < r.fare * 0.97 && ai.cash > 0) r.fare = Math.max(base * 0.7, r.fare * 0.92)
        else r.weekly = Math.max(2, Math.round(r.weekly * 0.85))
      } else {
        r.fare = Math.min(base, r.fare * 1.04)
        r.weekly = Math.round((r.weekly + weeklyFor(s, ai, r.to)) / 2)
      }
      if (r.lossMonths >= def.exitMonths && ai.routes.length > 1) {
        if (pr) out.push({ key: 'news.aiExit', params: { name: ai.name, from: ai.hub, to: r.to }, scope: 'own' })
        continue
      }
      r.profit = 0
      r.revenue = 0
      keep.push(r)
    }
    ai.routes = keep
    // Airlines do not hoard money: what is far above their reserve goes to owners and new aircraft.
    ai.cash = Math.min(ai.cash, money(s, def.cash * 1.5))
    // Growth when there is money to spare.
    if (ai.cash > money(s, def.cash * 0.6) && ai.routes.length < def.maxRoutes && rnd() < 0.5) {
      const to = addRoute(s, ai, rnd)
      if (to && (myAirports.has(to) || myAirports.has(ai.hub))) out.push({ key: 'news.aiRoute', params: { name: ai.name, from: ai.hub, to }, scope: 'world' })
    }
    // Growing up: a successful airline moves up a size, as long as its country has room for another big one.
    const next: AITier | null = ai.tier === 'small' ? 'mid' : ai.tier === 'mid' ? 'major' : null
    if (next && ai.routes.length >= def.maxRoutes * 0.8 && ai.cash > money(s, TIERS[next].cash * 0.5) && airport(ai.hub).size === 'L'
      && (next !== 'major' || (countIn(s, ai.country, 'major') < (MAJOR_CAP[ai.country] ?? 1) && s.ai.filter((a) => a.tier === 'major').length < MAX_MAJORS))) {
      ai.tier = next
      out.push({ key: 'news.aiGrew', params: { name: ai.name, tier: next }, scope: 'world' })
    }
    // Bankrupt.
    if (ai.cash < -money(s, def.credit)) {
      s.ai = s.ai.filter((x) => x.id !== ai.id)
      s.codeshares = s.codeshares.filter((c) => c.aiId !== ai.id)
      for (const al of s.alliances) if (al.leader === ai.id) al.leader = biggestMember(s, al.id)?.id ?? ''
      const hit = ai.routes.some((r) => player.has(pairKey(ai.hub, r.to)))
      out.push({ key: hit ? 'news.aiBankruptYou' : 'news.aiBankrupt', params: { name: ai.name, hub: ai.hub }, scope: 'world' })
    }
  }

  // Attacks: a computer airline with a hub at one end of a route where you earn a lot joins in.
  // The bigger and richer you get, the more they come after you.
  const myFleet = s.planes.length
  for (const r of s.routes) {
    const margin = r.stats.revenue > 0 ? (r.stats.revenue - r.stats.cost) / r.stats.revenue : 0
    if (margin < 0.2 || r.stats.pax < 100) continue
    for (const ai of s.ai) {
      if (ai.hub !== r.from && ai.hub !== r.to) continue
      const other = ai.hub === r.from ? r.to : r.from
      if (ai.routes.some((x) => x.to === other) || ai.routes.length >= TIERS[ai.tier].maxRoutes || ai.cash < 0) continue
      if (s.playerAlliance && ai.alliance === s.playerAlliance.id) continue
      if (rnd() > 0.04 + Math.min(0.12, myFleet / 1000) + margin * 0.1) continue
      ai.routes.push({ to: other, weekly: weeklyFor(s, ai, other), since: s.day, fare: ai.lowCost ? 0.8 : 0.95, profit: 0, lossMonths: 0 })
      out.push({ key: 'news.aiAttack', params: { name: ai.name, from: r.from, to: r.to }, scope: 'own' })
    }
  }

  // Real airlines: they stop in the year they stopped in history, and new ones start in their founding year.
  if (s.settings.realAirlines) {
    const year = Math.floor(yearFrac(s))
    for (const ai of [...s.ai]) {
      const real = REAL_AIRLINES.find((r) => r.name === ai.name)
      if (real?.until !== undefined && year > real.until) {
        const next = REAL_AIRLINES.find((r) => r.name === SUCCESSOR[real.name])
        if (next && realActive(next, year) && !s.ai.some((x) => x.name === next.name)) {
          // A merger or a new name: the network carries on under the new airline.
          out.push({ key: 'news.aiRenamed', params: { name: ai.name, to: next.name }, scope: 'world' })
          ai.name = next.name
          ai.color = next.color
          ai.lowCost = !!next.lowCost
          s.aiUsed = [...(s.aiUsed ?? []), next.name]
          continue
        }
        s.ai = s.ai.filter((x) => x.id !== ai.id)
        s.codeshares = s.codeshares.filter((c) => c.aiId !== ai.id)
        for (const al of s.alliances) if (al.leader === ai.id) al.leader = biggestMember(s, al.id)?.id ?? ''
        out.push({ key: 'news.aiCeased', params: { name: ai.name, hub: ai.hub }, scope: 'world' })
      }
    }
    for (const r of realFree(s, year)) {
      if (r.from < year - 1 || rnd() > 0.25) continue // founded this year (or last): starts within a few months
      if (s.settings.baseRival === false && r.hub === s.settings.homeIata) continue
      if (Object.values(SUCCESSOR).includes(r.name) && !s.ai.length) continue
      const c = airport(r.hub).country
      if (countIn(s, c) >= COUNTRY_CAP + 1 || s.ai.length >= AI_TARGET + 8) continue
      // Airlines that became giants (Emirates, Qatar, Ryanair) start mid-size and can grow from there.
      const ai = newAirline(s, rnd, r.hub, r.tier === 'major' ? 'mid' : 'small', !!r.lowCost, r)
      for (let k = 0; k < TIERS.small.routes[1]; k++) addRoute(s, ai, rnd)
      out.push({ key: c === homeCountry ? 'news.aiStartupHome' : 'news.aiStartup', params: { name: ai.name, hub: r.hub }, scope: 'world' })
    }
  }

  // New airlines start up when the market has room. A big player at home attracts new local competition.
  const homeAirlines = s.ai.filter((a) => a.country === homeCountry).length
  if (myFleet > 60 && homeAirlines < COUNTRY_CAP && rnd() < 0.05) {
    const homeL = AIRPORTS.filter((a) => a.country === homeCountry && a.size === 'L' && a.iata !== s.settings.homeIata && !s.ai.some((x) => x.hub === a.iata))
    const hub = homeL.length ? homeL[Math.floor(rnd() * homeL.length)].iata : null
    if (hub) {
      const ai = newAirline(s, rnd, hub, 'small', true)
      for (let k = 0; k < TIERS.small.routes[1]; k++) addRoute(s, ai, rnd)
      out.push({ key: 'news.aiStartupHome', params: { name: ai.name, hub }, scope: 'world' })
    }
  }
  if (s.ai.length < AI_TARGET && rnd() < 0.4) {
    const tier: AITier = rnd() < 0.3 ? 'mid' : 'small'
    const real = s.settings.realAirlines
      ? realFree(s, Math.floor(yearFrac(s))).filter((r) => r.tier !== 'major' && r.hub !== s.settings.homeIata && countIn(s, airport(r.hub).country) < COUNTRY_CAP && !s.ai.some((x) => x.hub === r.hub && x.tier === 'major' && r.tier === 'major'))
      : []
    const pick = real.length ? real[Math.floor(rnd() * real.length)] : undefined
    const hub = pick?.hub ?? startupHub(s, rnd, tier)
    if (hub) {
      const ai = newAirline(s, rnd, hub, tier, pick ? !!pick.lowCost : rnd() < 0.5, pick)
      const n = TIERS[tier].routes[0]
      for (let k = 0; k < n; k++) addRoute(s, ai, rnd)
      out.push({ key: ai.country === homeCountry ? 'news.aiStartupHome' : 'news.aiStartup', params: { name: ai.name, hub }, scope: 'world' })
    }
  }

  // Unaligned airlines now and then join an alliance led by a computer airline.
  for (const ai of s.ai) {
    if (ai.alliance || ai.tier === 'small' || rnd() > 0.02) continue
    const al = s.alliances.find((a) => s.ai.some((x) => x.id === a.leader && !x.human) && !s.ai.some((m) => m.alliance === a.id && m.country === ai.country) && membersOf(s, a.id).length < 6)
    if (!al) continue
    ai.alliance = al.id
    out.push({ key: 'news.aiJoined', params: { name: ai.name, alliance: al.name }, scope: 'world' })
  }

  // Members of a player-led alliance may leave when the fee is high.
  const mine = s.alliances.find((a) => a.leader === ME(s))
  if (mine) {
    const chance = mine.fee === 'high' ? 0.08 : mine.fee === 'low' ? 0 : 0.015
    for (const m of membersOf(s, mine.id)) {
      if (rnd() < chance) {
        m.alliance = null
        out.push({ key: 'news.memberLeft', params: { name: m.name, alliance: mine.name }, scope: 'own' })
      }
    }
  }
  return out
}

function biggestMember(s: GameState, id: string): AIAirline | undefined {
  return membersOf(s, id).sort((a, b) => b.routes.length - a.routes.length)[0]
}

export function membersOf(s: GameState, id: string): AIAirline[] {
  return s.ai.filter((a) => a.alliance === id)
}

// ---------- you and the others ----------

export function partnerIds(s: GameState): Set<string> {
  const ids = new Set<string>()
  if (s.playerAlliance) for (const ai of s.ai) if (ai.alliance === s.playerAlliance.id) ids.add(ai.id)
  for (const c of s.codeshares) ids.add(c.aiId)
  return ids
}

export function allianceAgentMult(s: GameState): number {
  const a = s.agents.alliance
  return a ? 1 + 0.25 * a.level : 1
}

export function maxCodeshares(s: GameState): number {
  return 2 + (s.agents.alliance?.level ?? 0)
}

export interface Rival {
  ai: AIAirline
  weekly: number
  fare: number
  lossMonths: number
  seats?: AIRoute['seats']
}

/** Computer airlines that fly this city pair. */
export function rivalsOn(s: GameState, a: string, b: string): Rival[] {
  const out: Rival[] = []
  for (const ai of s.ai) {
    if (ai.hub !== a && ai.hub !== b) continue
    const other = ai.hub === a ? b : a
    const r = ai.routes.find((x) => x.to === other)
    if (r) out.push({ ai, weekly: r.weekly, fare: r.fare, lossMonths: r.lossMonths, seats: r.seats })
  }
  return out
}

/** Your share multiplier on a route from computer competition: 1 = nobody else. Cheap, frequent, strong rivals hurt most. */
export function competitionFactor(s: GameState, r: Pick<Route, 'from' | 'to'>, partners = partnerIds(s)): number {
  let p = 0
  const noCompete = s.alliances.find((a) => a.id === s.playerAlliance?.id)?.rule === 'noCompete'
  for (const x of rivalsOn(s, r.from, r.to)) {
    const w = x.ai.strength * Math.min(1, x.weekly / 14) * 0.35 * Math.pow(1 / x.fare, 1.3)
    p += partners.has(x.ai.id) ? w * (noCompete ? 0.1 : 0.25) : w
  }
  return 1 / (1 + p)
}

export function partnerFeed(s: GameState, r: Pick<Route, 'from' | 'to'>, partners = partnerIds(s)): number {
  let f = 1
  for (const ai of s.ai) {
    if (!partners.has(ai.id)) continue
    if (ai.hub === r.from || ai.hub === r.to) f += (ai.tier === 'major' ? 0.12 : ai.tier === 'mid' ? 0.07 : 0.03) * allianceAgentMult(s)
  }
  return f
}

// ---------- alliances and codeshares: rules and money ----------

export const ALLIANCE_MIN_PLANES = 30
export const ALLIANCE_MIN_REP = 55
export const FOUND_MIN_PLANES = 40
export const FOUND_MIN_REP = 60
export const CODESHARE_MIN_PLANES = 10
export const FEE_PER_MEMBER = { low: 500_000, normal: 1_500_000, high: 3_000_000 }

export function allianceJoinCost(s: GameState): number {
  return money(s, 5_000_000)
}

export function allianceFoundCost(s: GameState): number {
  return money(s, 10_000_000)
}

/** What you pay per day as a member (nothing as the leader). A player who leads the alliance sets the fee and gets it. */
export function allianceDailyFee(s: GameState): number {
  if (!s.playerAlliance) return 0
  const al = s.alliances.find((a) => a.id === s.playerAlliance!.id)
  if (al?.leader === ME(s)) return 0
  if (al && s.ai.some((a) => a.human === al.leader)) return money(s, FEE_PER_MEMBER[al.fee ?? 'normal']) / 365
  const lvl = s.agents.alliance?.level ?? 0
  return (money(s, 2_000_000) / 365) * (1 - 0.15 * lvl)
}

/** What the members of your own alliance pay you per day. A player with several bases pays once. */
export function allianceDailyIncome(s: GameState): number {
  const al = s.alliances.find((a) => a.leader === ME(s))
  if (!al) return 0
  const members = new Set(membersOf(s, al.id).map((m) => m.human ?? m.id)).size
  return (members * money(s, FEE_PER_MEMBER[al.fee ?? 'normal'])) / 365
}

export function codeshareCost(s: GameState): number {
  return money(s, 500_000)
}

/** Your home rival: the computer airline on your base (or else the biggest one from your country). None when the
 *  world has "rival on your base" switched off. */
export function homeRival(s: GameState): AIAirline | undefined {
  if (s.settings.baseRival === false) return undefined
  const atBase = s.ai.filter((a) => a.hub === s.settings.homeIata && !a.human)
  if (atBase.length) return atBase.find((a) => a.tier === 'major') ?? atBase[0]
  const home = airport(s.settings.homeIata).country
  return s.ai.find((a) => a.country === home && a.tier === 'major' && !a.human) ?? s.ai.find((a) => a.country === home && !a.human)
}

export function allianceProblem(s: GameState, id: string, delivered: number): string | null {
  if (s.playerAlliance) return s.playerAlliance.id === id ? 'err.inAlliance' : 'err.otherAlliance'
  const al = s.alliances.find((a) => a.id === id)
  if (!al || !al.leader) return 'err.gone'
  if (delivered < ALLIANCE_MIN_PLANES) return 'err.alliancePlanes'
  if (s.reputation < ALLIANCE_MIN_REP) return 'err.allianceRep'
  const rival = homeRival(s)
  if (rival && rival.alliance === id) return 'err.allianceRival'
  return null
}

export function foundProblem(s: GameState, delivered: number): string | null {
  if (s.playerAlliance) return 'err.otherAlliance'
  if (delivered < FOUND_MIN_PLANES) return 'err.foundPlanes'
  if (s.reputation < FOUND_MIN_REP) return 'err.foundRep'
  return null
}

function dealOpen(s: GameState, uid: string, kind: 'alliance' | 'codeshare'): boolean {
  return (s.deals ?? []).some((d) => d.kind === kind && d.since === undefined && (d.from === uid || d.to === uid))
}

/** Whether a computer airline accepts your invitation, and why not. */
export function inviteProblem(s: GameState, aiId: string, delivered: number): string | null {
  const al = s.alliances.find((a) => a.leader === ME(s))
  const ai = s.ai.find((a) => a.id === aiId)
  if (!al || !ai) return 'err.gone'
  if (ai.alliance === al.id) return 'err.alreadyMember'
  if (ai.alliance) return 'err.inviteOther'
  // Another player decides for themselves.
  if (ai.human) return dealOpen(s, ai.human, 'alliance') ? 'err.dealOpen' : null
  if (ai.country === airport(s.settings.homeIata).country) return 'err.inviteHome'
  if (membersOf(s, al.id).some((m) => m.country === ai.country)) return 'err.inviteCountry'
  // A big airline only joins a strong leader; a high fee scares everyone off.
  const score = s.reputation / 100 + Math.min(1, delivered / 150) - (ai.tier === 'major' ? 0.9 : ai.tier === 'mid' ? 0.45 : 0.15)
    - (al.fee === 'high' ? 0.3 : al.fee === 'low' ? -0.1 : 0)
  if (score < 0.45) return ai.tier === 'major' ? 'err.inviteTooBig' : 'err.inviteNo'
  return null
}

export function codeshareProblem(s: GameState, aiId: string, delivered: number): string | null {
  const ai = s.ai.find((a) => a.id === aiId)
  if (!ai) return 'err.gone'
  // Another player decides for themselves; it does not count towards your maximum.
  if (ai.human) return dealOpen(s, ai.human, 'codeshare') ? 'err.dealOpen' : (s.deals ?? []).some((d) => d.kind === 'codeshare' && (d.from === ai.human || d.to === ai.human)) ? 'err.codeshareExists' : null
  if (s.codeshares.some((c) => c.aiId === aiId)) return 'err.codeshareExists'
  if (s.playerAlliance && ai.alliance === s.playerAlliance.id) return 'err.codeshareMember'
  if (homeRival(s)?.id === aiId) return 'err.codeshareRival'
  if (s.playerAlliance && ai.alliance && ai.alliance !== s.playerAlliance.id) return 'err.codeshareOtherAlliance'
  if (delivered < CODESHARE_MIN_PLANES) return 'err.codesharePlanes'
  if (s.codeshares.length >= maxCodeshares(s)) return 'err.codeshareMax'
  return null
}

/** Name of a competitor as shown in lists: another player gets a 👤 and their login name. */
export function rivalName(ai: { name: string; player?: string }): string {
  return ai.player ? `${ai.name} (👤 ${ai.player})` : ai.name
}
