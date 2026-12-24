import { airport } from './data'
import { refFare, startCash, yearOf } from './economy'
import { ACTIONS } from './actions'
import { GameError, closeRoute, resetLongHaulOnce, pruneWeatherNews, hireAgent, newGame, sellPlane, simulateDay, worldDay, worksOf } from './sim'
import { DEAL_OPEN_DAYS, codeshareDay } from './deals'
import { stepFuelMarket } from './fuel'
import { addBaseRival, stepAI } from './ai'
import { realNameClash } from './realAirlines'
import { publicView, type PublicAirline } from './profile'
import { lastMonthResult } from './history'
import { familyOfType } from './families'
import { CLASSES, type AIAirline, type AIRoute, type GameState, type NewsItem, type Settings, type SharedWorks } from './types'

// ---------- multiplayer worlds ----------
// A world has one "host" state that holds everything shared (calendar, events, weather, fuel market, used market,
// computer airlines and alliances) and one state per player for their own airline. Before a player's day or action
// the shared parts are attached to the player's state, and afterwards written back. Other players show up in your
// market as competitors, just like the computer airlines, and use up slots at shared airports.

export const WORLD_VERSION = 1
export const DAY_MS = 24 * 3600 * 1000
export const AUTOPILOT_AFTER_MS = 30 * DAY_MS
export const ADMINISTRATION_AFTER_MS = 90 * DAY_MS

export interface PlayerSlot {
  uid: string
  user: string // login name
  state: GameState
  lastSeen: number // real ms
  joined: number // real ms
  autopilot?: boolean
  inactiveAdmin?: boolean
}

export interface World {
  v: number
  id: string
  name: string
  admin: string // uid
  maxPlayers: number
  invite: string
  created: number
  host: GameState
  players: Record<string, PlayerSlot>
}

const SHARED = ['day', 'events', 'ai', 'alliances', 'nextAi', 'aiUsed', 'fuelIndex', 'fuelHistory', 'historicDone', 'usedMarket', 'lastTickAt', 'paused'] as const

export function createWorld(id: string, name: string, settings: Settings, admin: { uid: string; user: string }, invite: string, maxPlayers = 8, now = Date.now()): World {
  const host = newGame({ ...settings, airlineName: name })
  host.lastTickAt = now
  return { v: WORLD_VERSION, id, name, admin: admin.uid, maxPlayers, invite, created: now, host, players: {} }
}

/** Returns an error key, or null when this user may start an airline in the world. */
export function joinProblem(w: World, uid: string, homeIata: string, airlineName = ''): string | null {
  if (w.players[uid]) return 'mp.alreadyIn'
  if (Object.keys(w.players).length >= w.maxPlayers) return 'mp.full'
  if (!airport(homeIata)) return 'mp.badHome'
  if (realNameClash(airlineName, w.host.settings.realAirlines)) return 'mp.realName'
  return null
}

export function joinWorld(w: World, uid: string, user: string, airlineName: string, homeIata: string, now = Date.now()): PlayerSlot {
  const name = airlineName.trim() || user
  const problem = joinProblem(w, uid, homeIata, name)
  if (problem) throw new GameError(problem)
  const state = newGame({ ...w.host.settings, airlineName: name, homeIata })
  state.playerId = uid
  state.codeshares = []
  state.playerAlliance = null
  // Late joiners start on the world's current day, with enough money for the newest 737 of that day.
  state.day = w.host.day
  state.foundedYear = yearOf(state)
  state.cash = startCash(state.foundedYear, state.settings.difficulty, homeIata)
  for (const b of state.bases) b.openedDay = w.host.day
  state.news = []
  // Everyone in the world hears about a new airline.
  const hello = { day: w.host.day, key: 'news.playerStartup', params: { name, hub: homeIata }, scope: 'world' as const }
  state.news.unshift({ ...hello })
  for (const o of Object.values(w.players)) o.state.news.unshift({ ...hello })
  // Every player gets a computer rival on their base, unless the world has that switched off. One already there stays.
  if (w.host.settings.baseRival !== false) {
    let seed = (w.host.seed ^ (w.host.day * 2654435761) ^ homeIata.charCodeAt(0) * 7919) >>> 0
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
    addBaseRival(w.host, homeIata, rnd)
  }
  const slot: PlayerSlot = { uid, user, state, lastSeen: now, joined: now }
  w.players[uid] = slot
  return slot
}

function slotsByAirport(g: GameState): Map<string, number> {
  const m = new Map<string, number>()
  const routes = new Map(g.routes.map((r) => [r.id, r]))
  for (const p of g.planes) {
    for (const a of p.schedule) {
      const r = routes.get(a.routeId)
      if (!r) continue
      const n = p.freighter ? a.weekly / 2 : a.weekly
      m.set(r.from, (m.get(r.from) ?? 0) + n)
      m.set(r.to, (m.get(r.to) ?? 0) + n)
    }
  }
  return m
}

/** A fixed, easy to spot colour per player for their routes on the map. */
const PLAYER_COLORS = ['#d6336c', '#7048e8', '#0ca678', '#f76707', '#1098ad', '#ae3ec9', '#e8590c', '#2f9e44']
function playerColor(uid: string): string {
  let h = 0
  for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) | 0
  return PLAYER_COLORS[Math.abs(h) % PLAYER_COLORS.length]
}

/** Another player as a competitor in your market: one entry per base, like a computer airline. */
function humansFor(w: World, uid: string): AIAirline[] {
  const out: AIAirline[] = []
  for (const o of Object.values(w.players)) {
    if (o.uid === uid || o.state.financeState === 'bankrupt') continue
    const g = o.state
    const weekly = new Map<string, number>()
    const seats = new Map<string, Record<string, number>>()
    for (const p of g.planes) {
      if (p.freighter) continue
      for (const a of p.schedule) {
        weekly.set(a.routeId, (weekly.get(a.routeId) ?? 0) + a.weekly)
        const m = seats.get(a.routeId) ?? {}
        for (const c of CLASSES) m[c] = (m[c] ?? 0) + (a.weekly / 7) * p.config.cabin[c]
        seats.set(a.routeId, m)
      }
    }
    const fleet = g.planes.filter((p) => p.status !== 'delivery').length
    const month = lastMonthResult(g)
    const before = out.length
    for (const b of g.bases) {
      const routes: AIRoute[] = []
      for (const r of g.routes) {
        const n = weekly.get(r.id) ?? 0
        if (n <= 0 || (r.from !== b.iata && r.to !== b.iata)) continue
        if (r.to === b.iata && g.bases.some((x) => x.iata === r.from)) continue // counted at its own base
        routes.push({ to: r.from === b.iata ? r.to : r.from, weekly: n, since: r.openedDay, fare: r.prices.Y / Math.max(1, refFare(g, r.distance, 'Y', r.from, r.to)), profit: 0, lossMonths: 0, pax: r.stats.pax, seats: seats.get(r.id) })
      }
      if (!routes.length) continue
      out.push({
        id: 'h:' + o.uid + ':' + b.iata, name: g.settings.airlineName, color: playerColor(o.uid), player: o.user, hub: b.iata, country: airport(b.iata).country,
        tier: fleet >= 60 ? 'major' : fleet >= 15 ? 'mid' : 'small', lowCost: false, strength: Math.max(0.3, Math.min(0.95, 0.35 + (0.55 * g.reputation) / 100)),
        alliance: g.playerAlliance?.id ?? null, routes, cash: 0, founded: 0, human: o.uid, stars: g.stars,
        monthRevenue: month.revenue, monthProfit: month.profit, fleet,
      })
    }
    // A player without flights yet still shows up as an airline (at their home base, without routes).
    if (out.length === before) {
      const home = g.settings.homeIata
      out.push({
        id: 'h:' + o.uid + ':' + home, name: g.settings.airlineName, color: playerColor(o.uid), player: o.user, hub: home, country: airport(home).country,
        tier: fleet >= 60 ? 'major' : fleet >= 15 ? 'mid' : 'small', lowCost: false, strength: Math.max(0.3, Math.min(0.95, 0.35 + (0.55 * g.reputation) / 100)),
        alliance: g.playerAlliance?.id ?? null, routes: [], cash: 0, founded: 0, human: o.uid, stars: g.stars,
        monthRevenue: month.revenue, monthProfit: month.profit, fleet,
      })
    }
  }
  return out
}

/** Runways and winter services other players built: they belong to the airport, so they count for everyone. */
function sharedWorksFor(w: World, uid: string): Record<string, SharedWorks> {
  const out: Record<string, SharedWorks> = {}
  for (const o of Object.values(w.players)) {
    if (o.uid === uid || o.state.financeState === 'bankrupt') continue
    for (const b of o.state.bases) {
      const busy = worksOf(b).map((x) => x.kind).filter((k) => k === 'runway' || k === 'extraRunway' || k === 'winter')
      if (!b.runwayBonus && !b.extraRunways && !b.winter && !busy.length) continue
      const x = (out[b.iata] ??= { runwayBonus: 0, extraRunways: 0 })
      x.runwayBonus += b.runwayBonus
      x.extraRunways += b.extraRunways
      if (b.extraRunways) x.runwayOwner = o.state.settings.airlineName
      if (b.winter) x.winter = o.state.settings.airlineName
      if (busy.length) (x.building ??= []).push(...busy)
    }
  }
  return out
}

/** Puts the shared world into a player's state. Pair every attach with a detach. */
export function attach(w: World, uid: string): GameState {
  const g = w.players[uid].state
  // Airlines from before 1.5 have no family list yet: the families already in the fleet count as trained (the page does
  // the same in migrate(), the server never ran that on stored players).
  if (!g.families) g.families = [...new Set(g.planes.map((p) => familyOfType(p.typeId)))]
  const host = w.host as unknown as Record<string, unknown>
  const gs = g as unknown as Record<string, unknown>
  for (const k of SHARED) gs[k] = host[k]
  g.settings = { ...w.host.settings, airlineName: g.settings.airlineName, homeIata: g.settings.homeIata }
  g.ai = [...w.host.ai, ...humansFor(w, uid)]
  const other: Record<string, number> = {}
  for (const o of Object.values(w.players)) {
    if (o.uid === uid) continue
    for (const [iata, n] of slotsByAirport(o.state)) other[iata] = (other[iata] ?? 0) + n
  }
  g.otherSlots = other
  g.deals = (w.host.deals ?? []).filter((d) => d.from === uid || d.to === uid)
  g.sharedWorks = sharedWorksFor(w, uid)
  g.playerId = uid
  resetLongHaulOnce(g)
  return g
}

/** Writes the shared parts a player may have changed (used market, alliances, computer airlines) back to the world. */
export function detach(w: World, uid: string) {
  const g = w.players[uid].state
  // A player's own world news (milestones, a new base, bankruptcy) goes to everyone else too.
  for (const n of g.news) {
    if (!n.bcast) continue
    delete n.bcast
    for (const o of Object.values(w.players)) {
      if (o.uid === uid) continue
      o.state.news.unshift({ ...n })
      if (o.state.news.length > 300) o.state.news.length = 300
    }
  }
  // News for one player, such as an answer to a proposal.
  for (const m of g.mail ?? []) {
    const o = w.players[m.to]
    if (!o) continue
    if (m.leave) o.state.playerAlliance = null
    o.state.news.unshift({ day: g.day, key: m.key, params: { ...m.params, name: `${g.settings.airlineName} (👤 ${w.players[uid].user})` }, scope: 'own' })
    if (o.state.news.length > 300) o.state.news.length = 300
  }
  delete g.mail
  // Always in the same order, so nobody's game seems to change when nothing did.
  w.host.deals = [...(w.host.deals ?? []).filter((d) => d.from !== uid && d.to !== uid), ...(g.deals ?? [])].sort((a, b) => (a.id < b.id ? -1 : 1))
  delete g.deals
  w.host.usedMarket = g.usedMarket
  w.host.alliances = g.alliances
  w.host.ai = g.ai.filter((a) => !a.human)
  w.host.aiUsed = g.aiUsed
  w.host.nextAi = g.nextAi
  // Do not store copies of shared data in the player's own record.
  g.events = []
  g.ai = []
  g.alliances = []
  g.usedMarket = []
  g.fuelHistory = []
  g.historicDone = []
  g.aiUsed = []
  delete g.otherSlots
  delete g.sharedWorks
}

/** A player's state with the world attached, as a plain copy for sending to that player. */
export function playerView(w: World, uid: string): GameState {
  return JSON.parse(playerViewText(w, uid)) as GameState
}

/** The same as JSON text. */
export function playerViewText(w: World, uid: string): string {
  const g = attach(w, uid)
  const text = JSON.stringify(g)
  detach(w, uid)
  return text
}

/** Another player's airline as anyone may see it (profile and watching along on the map). */
export function playerProfile(w: World, uid: string): PublicAirline | null {
  const o = w.players[uid]
  if (!o) return null
  return publicView(o.state, 'h:' + uid, { player: o.user, human: uid, color: playerColor(uid) })
}

/** One game day for the whole world. */
export function stepWorld(w: World, now = Date.now()) {
  const host = w.host
  const firstBefore = host.news[0]
  worldDay(host)
  // The fuel market and the computer airlines move once for everyone.
  simulateDayWorldRest(host)
  const fresh: NewsItem[] = []
  for (const n of host.news) {
    if (n === firstBefore) break
    fresh.push(n)
  }
  for (const slot of Object.values(w.players)) {
    const g = attach(w, slot.uid)
    try {
      runInactive(slot, g, now)
      simulateDay(g, false)
      for (const n of [...fresh].reverse()) g.news.unshift({ ...n, scope: 'world' })
      // Keep room for your own news: at most 150 world items.
      let world = 0
      g.news = g.news.filter((n) => n.scope !== 'world' || ++world <= 150)
    } finally {
      detach(w, slot.uid)
    }
  }
  // Agreements between players: old proposals and those with a player who is gone disappear, codeshares carry passengers.
  const flying = new Map(Object.values(w.players).filter((p) => p.state.financeState !== 'bankrupt').map((p) => [p.uid, p.state]))
  host.deals = (host.deals ?? []).filter((d) => flying.has(d.from) && flying.has(d.to) && (d.since !== undefined || host.day - d.day < DEAL_OPEN_DAYS)
    && (d.kind !== 'alliance' || host.alliances.some((a) => a.id === d.alliance && a.leader === d.from)))
  codeshareDay(host, flying)
}

// The world part of simulateDay that is not in worldDay: fuel market and computer airlines.
function simulateDayWorldRest(host: GameState) {
  let seed = host.seed
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = seed
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  stepFuelMarket(host, rnd)
  for (const n of stepAI(host, rnd)) host.news.unshift({ day: host.day, key: n.key, params: { ...n.params, v: (host.day * 7 + n.key.length) % 4 }, scope: 'world' })
  if (host.news.length > 300) host.news.length = 300
  pruneWeatherNews(host)
  host.seed = seed
}

/** Players away for a long time: the computer keeps the airline flying, and much later it goes into administration. */
function runInactive(slot: PlayerSlot, g: GameState, now: number) {
  const away = now - slot.lastSeen
  slot.autopilot = away >= AUTOPILOT_AFTER_MS
  if (!slot.autopilot) {
    slot.inactiveAdmin = false
    return
  }
  // Autopilot: a maintenance manager, and once a month routes that keep losing money are closed.
  if (!g.agents.maintenance && g.planes.length >= 3) {
    try {
      hireAgent(g, 'maintenance', 1)
    } catch {
      /* not allowed now */
    }
  }
  if (g.day % 30 === 0) {
    for (const r of [...g.routes]) {
      const load = r.stats.seats ? r.stats.pax / r.stats.seats : 0
      if (r.stats.seats > 0 && r.stats.revenue < r.stats.cost * 0.85 && load < 0.5) closeRoute(g, r.id)
    }
  }
  if (away >= ADMINISTRATION_AFTER_MS && g.financeState !== 'bankrupt') {
    if (!slot.inactiveAdmin) {
      slot.inactiveAdmin = true
      g.financeState = 'administration'
      g.financeDeadline = g.day + 60
      g.news.unshift({ day: g.day, key: 'mp.inactiveAdmin', scope: 'own' })
    }
    g.financeState = 'administration'
    // Assets are sold off a plane a day.
    const p = g.planes[0]
    if (p) sellPlane(g, p.id)
    else g.financeState = 'bankrupt'
  }
}

/** Days that should have passed by now; simulates them. Returns how many. */
export function tickWorld(w: World, now = Date.now(), maxDays = 60): number {
  const host = w.host
  if (host.paused) {
    host.lastTickAt = now
    return 0
  }
  const ms = host.settings.minutesPerDay * 60_000
  let n = 0
  while (now - host.lastTickAt >= ms && n < maxDays) {
    stepWorld(w, now)
    host.lastTickAt += ms
    n++
  }
  if (n >= maxDays) host.lastTickAt = now
  return n
}

/** Is there at least one game day to simulate now? */
export function dayDue(w: World, now = Date.now()): boolean {
  return !w.host.paused && now >= nextTickAt(w)
}

export function nextTickAt(w: World): number {
  return w.host.lastTickAt + w.host.settings.minutesPerDay * 60_000
}

/** Runs a recorded player action on the server. Throws GameError when the game refuses it. */
export function applyAction(w: World, uid: string, name: string, args: unknown[], now = Date.now()) {
  const fn = ACTIONS[name]
  if (!fn) throw new GameError('mp.unknownAction')
  const slot = w.players[uid]
  if (!slot) throw new GameError('mp.notInWorld')
  if (w.host.paused) throw new GameError('mp.paused')
  slot.lastSeen = now
  const g = attach(w, uid)
  try {
    fn(g, ...(args as never[]))
  } finally {
    detach(w, uid)
  }
}

export function setPaused(w: World, uid: string, paused: boolean, now = Date.now()) {
  if (uid !== w.admin) throw new GameError('mp.adminOnly')
  if (!paused && w.host.paused) w.host.lastTickAt = now
  w.host.paused = paused
}
