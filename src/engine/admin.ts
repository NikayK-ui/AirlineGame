import { enterFamily } from './families'
import { AIRCRAFT_BY_ID } from './data'
import { newPrice, yearFrac } from './economy'
import { GameError, makePlane } from './sim'
import { createWorld, joinWorld, type World } from './multi'

// ---------- tools for the site owner: test and moderate online worlds ----------
// These never run from a player's own client: the server only calls them for the site owner.

export interface AdminPlayer {
  uid: string
  user: string
  airline: string
  home: string
  cash: number
  planes: number
  bankrupt: boolean
  autopilot: boolean
}

export function adminPlayers(w: World): AdminPlayer[] {
  return Object.values(w.players).map((p) => ({
    uid: p.uid,
    user: p.user,
    airline: p.state.settings.airlineName,
    home: p.state.settings.homeIata,
    cash: Math.round(p.state.cash),
    planes: p.state.planes.length,
    bankrupt: p.state.financeState === 'bankrupt',
    autopilot: !!p.autopilot,
  }))
}

function slot(w: World, uid: string) {
  const p = w.players[uid]
  if (!p) throw new GameError('mp.notInWorld')
  return p
}

/** Adds (or with a negative amount, takes) money. A player in administration with cash again is back to normal. */
export function adminGiveMoney(w: World, uid: string, amount: number) {
  if (!Number.isFinite(amount) || Math.abs(amount) > 1e12) throw new GameError('admin.badAmount')
  const g = slot(w, uid).state
  g.cash += amount
  if (g.cash >= 0 && g.financeState === 'administration') g.financeState = 'ok'
  g.news.unshift({ day: g.day, key: amount >= 0 ? 'admin.newsMoney' : 'admin.newsMoneyTaken', params: { m: String(Math.round(Math.abs(amount) / 1e4) / 100) }, scope: 'own' })
}

/** Free aircraft, delivered at once at the player's base (home by default). Any type, any year. */
export function adminGivePlanes(w: World, uid: string, typeId: string, count: number, base?: string) {
  const g = slot(w, uid).state
  const t = AIRCRAFT_BY_ID.get(typeId)
  if (!t) throw new GameError('admin.badType')
  const n = Math.max(1, Math.min(50, Math.round(count)))
  const at = base && g.bases.some((b) => b.iata === base) ? base : g.settings.homeIata
  // A freighter needs the cargo division; for a test it simply opens.
  if (t.freighter && !g.cargoDivision) g.cargoDivision = { name: g.settings.airlineName + ' Cargo', openedDay: g.day }
  enterFamily(g, typeId, true)
  for (let i = 0; i < n; i++) g.planes.push(makePlane(g, typeId, at, g.day, true, newPrice(t, yearFrac(g)), 0, 0))
  g.news.unshift({ day: g.day, key: 'admin.newsPlanes', params: { n, type: t.name }, scope: 'own' })
}

/** Starts the world again from its first day. Every player keeps their airline name and home airport. */
export function adminResetWorld(w: World, now = Date.now()) {
  const fresh = createWorld(w.id, w.name, { ...w.host.settings }, { uid: w.admin, user: '' }, w.invite, w.maxPlayers, now)
  fresh.host.paused = w.host.paused
  const old = Object.values(w.players)
  w.host = fresh.host
  w.players = {}
  for (const p of old) {
    const s = joinWorld(w, p.uid, p.user, p.state.settings.airlineName, p.state.settings.homeIata, now)
    s.joined = p.joined
  }
}

export function adminRemovePlayer(w: World, uid: string) {
  slot(w, uid)
  delete w.players[uid]
}

export function adminSetPaused(w: World, paused: boolean, now = Date.now()) {
  if (!paused && w.host.paused) w.host.lastTickAt = now
  w.host.paused = paused
}
