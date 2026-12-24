import { ME } from './ai'
import { CONNECT_DEMAND, CONNECT_FARE, CONNECT_MISS, connectTimeOf, missedConnections, missedCost } from './connections'
import { airport } from './data'
import { marketDemand, marketShare, money2020, refFare, revenueMultiplier, salesShare, yearFrac } from './economy'
import { distanceKm } from './geo'
import { worldNews } from './milestones'
import { GameError, PAX_HANDLING, TAX_RATE, ledgerCosts, ledgerIncome } from './sim'
import { CLASSES, type Base, type Cabin, type GameState, type PlayerDeal, type Route } from './types'

// ---------- deals between real players ----------
// An invitation to an alliance or a codeshare between two players in the same online world. One player proposes, the
// other says yes or no. The world keeps the list; each player only sees the deals they are part of.

/** An unanswered proposal disappears after this many game days. */
export const DEAL_OPEN_DAYS = 365

/** The deal of this kind between you and another player, whoever proposed it. */
export function dealWith(s: GameState, uid: string, kind: PlayerDeal['kind']): PlayerDeal | undefined {
  return (s.deals ?? []).find((d) => d.kind === kind && (d.from === uid || d.to === uid))
}

export function otherParty(s: GameState, d: PlayerDeal): string {
  return d.from === ME(s) ? d.to : d.from
}

/** Proposals another player is waiting for you to answer. */
export function openDealsForMe(s: GameState): PlayerDeal[] {
  return (s.deals ?? []).filter((d) => d.to === ME(s) && d.since === undefined)
}

/** News for one other player; delivered when the world takes your changes over (see detach in multi.ts). */
export function mailPlayer(s: GameState, to: string, key: string, params: Record<string, string | number> = {}, leave = false) {
  ;(s.mail ??= []).push({ to, key, params, ...(leave ? { leave } : {}) })
}

export function proposeDeal(s: GameState, uid: string, kind: PlayerDeal['kind'], alliance?: string) {
  const deal: PlayerDeal = { id: `${kind}:${ME(s)}:${uid}`, kind, from: ME(s), to: uid, day: s.day, ...(alliance ? { alliance } : {}) }
  s.deals = [...(s.deals ?? []), deal]
  mailPlayer(s, uid, kind === 'alliance' ? 'news.deal.invited' : 'news.deal.codeshareAsked', { alliance: s.alliances.find((a) => a.id === alliance)?.name ?? '' })
}

/** Why you cannot say yes to a proposal now, or null. */
export function acceptProblem(s: GameState, d: PlayerDeal): string | null {
  if (s.financeState === 'administration' || s.financeState === 'bankrupt') return 'err.administration'
  if (d.kind === 'codeshare') return null
  if (s.playerAlliance) return 'err.dealInAlliance'
  return s.alliances.some((a) => a.id === d.alliance && a.leader === d.from) ? null : 'err.gone'
}

export function acceptDeal(s: GameState, id: string) {
  const d = openDealsForMe(s).find((x) => x.id === id)
  if (!d) throw new GameError('err.gone')
  const problem = acceptProblem(s, d)
  if (problem) throw new GameError(problem)
  if (d.kind === 'codeshare') {
    d.since = s.day
    mailPlayer(s, d.from, 'news.deal.codeshareYes')
    return
  }
  // Invited by the leader: no entry fee and no minimum size.
  s.playerAlliance = { id: d.alliance!, since: s.day }
  s.deals = s.deals!.filter((x) => x.kind !== 'alliance')
  s.codeshares = s.codeshares.filter((c) => !s.ai.find((a) => a.id === c.aiId)?.alliance)
  worldNews(s, 'news.allianceJoined', { name: s.settings.airlineName, alliance: s.alliances.find((a) => a.id === d.alliance)!.name })
}

/** Says no to a proposal, takes your own proposal back, or ends a running codeshare. */
export function endDeal(s: GameState, id: string) {
  const d = (s.deals ?? []).find((x) => x.id === id)
  if (!d) return
  s.deals = s.deals!.filter((x) => x.id !== id)
  if (d.since !== undefined) mailPlayer(s, otherParty(s, d), 'news.deal.codeshareEnded')
  else if (d.to === ME(s)) mailPlayer(s, d.from, d.kind === 'alliance' ? 'news.deal.inviteNo' : 'news.deal.codeshareNo')
}

// ---------- passengers who change between two players ----------

/** Seats and passengers one player gets from codeshares today, per route. */
interface Extra {
  pax: Cabin // per direction per day
  revenue: number
  missed: number
  missedCost: number
}

const zero = (): Cabin => ({ Y: 0, W: 0, J: 0, F: 0 })

function weeklyByRoute(g: GameState): Map<string, number> {
  const m = new Map<string, number>()
  for (const p of g.planes) if (!p.freighter && p.status !== 'delivery') for (const a of p.schedule) m.set(a.routeId, (m.get(a.routeId) ?? 0) + a.weekly)
  return m
}

/** One day of codeshare traffic, after every player's own day: passengers fly the first leg with one player and the
 *  second with the other, on seats both have left. The through fare is split by distance. `w` is the world's state. */
export function codeshareDay(w: GameState, players: Map<string, GameState>) {
  const running = (w.deals ?? []).filter((d) => d.kind === 'codeshare' && d.since !== undefined && players.has(d.from) && players.has(d.to))
  if (!running.length) return
  const weekly = new Map<string, Map<string, number>>()
  const extra = new Map<string, Map<string, Extra>>()
  for (const d of running) {
    for (const uid of [d.from, d.to]) {
      if (weekly.has(uid)) continue
      weekly.set(uid, weeklyByRoute(players.get(uid)!))
      extra.set(uid, new Map())
    }
  }
  const extraOf = (uid: string, r: Route): Extra => {
    const m = extra.get(uid)!
    if (!m.has(r.id)) m.set(r.id, { pax: zero(), revenue: 0, missed: 0, missedCost: 0 })
    return m.get(r.id)!
  }
  const room = (uid: string, r: Route, c: keyof Cabin) => {
    const x = r.stats.classes?.[c]
    return x ? (x.seats - x.pax) / 2 - (extra.get(uid)!.get(r.id)?.pax[c] ?? 0) : 0
  }
  const revMult = revenueMultiplier(w)
  const year = yearFrac(w)
  for (const d of running) {
    const a = players.get(d.from)!
    const b = players.get(d.to)!
    const day = { pax: 0, revenue: { [d.from]: 0, [d.to]: 0 } as Record<string, number> }
    const hubs = new Map<string, Base[]>()
    for (const x of [...a.bases, ...b.bases]) hubs.set(x.iata, [...(hubs.get(x.iata) ?? []), x])
    // After the bases: destinations both fly to. The same trip can go through many of them, so what one pair of
    // cities yields in all is limited (`used`).
    const servedByA = new Set(a.routes.flatMap((r) => [r.from, r.to]))
    for (const r of b.routes) for (const x of [r.from, r.to]) if (servedByA.has(x) && !hubs.has(x)) hubs.set(x, [])
    const used = new Map<string, number>()
    for (const [hub, bases] of hubs) {
      const legs = (uid: string, g: GameState) => g.routes.filter((r) => (r.from === hub || r.to === hub) && r.stats.seats > 0 && (weekly.get(uid)!.get(r.id) ?? 0) > 0)
      const legsA = legs(d.from, a)
      const legsB = legs(d.to, b)
      if (!legsA.length || !legsB.length) continue
      const end = (r: Route) => (r.from === hub ? r.to : r.from)
      const flownBy = (g: GameState) => new Set(g.routes.flatMap((r) => [r.from + r.to, r.to + r.from]))
      const pairsA = flownBy(a)
      const pairsB = flownBy(b)
      const ownA = a.bases.some((x) => x.iata === hub && x.hub)
      const ownB = b.bases.some((x) => x.iata === hub && x.hub)
      // Changing planes works at any base of the two; a real hub there makes it twice as attractive. At a destination
      // that is nobody's base (no own staff, no matched times) half as many change as at a base without a hub.
      const hubBase = bases.find((x) => x.hub)
      const ct = connectTimeOf(hubBase ?? bases[0])
      const place = hubBase ? 1 : bases.length ? 0.5 : 0.25
      const most = bases.length ? 1.15 : 0.5
      for (const r1 of legsA) {
        for (const r2 of legsB) {
          const from = end(r1)
          const to = end(r2)
          if (from === to) continue
          // Whoever flies both legs through an own hub already carries these passengers.
          if ((ownA && pairsA.has(hub + to)) || (ownB && pairsB.has(hub + from))) continue
          const p = airport(from)
          const q = airport(to)
          const km = distanceKm(p.lat, p.lon, q.lat, q.lon)
          if (km < 300) continue
          const detour = (r1.distance + r2.distance) / km
          if (detour > 1.8) continue
          const direct = pairsA.has(from + to) || pairsB.has(from + to)
          const factor = Math.max(0, 1 - (detour - 1) * 1.1) * (direct ? 0.3 : 0.6) * place * CONNECT_DEMAND[ct]
          if (factor <= 0) continue
          const flights = Math.min(weekly.get(d.from)!.get(r1.id)!, weekly.get(d.to)!.get(r2.id)!)
          const service = ((r1.stats.service ?? 0) + (r2.stats.service ?? 0)) / 2
          const w1 = r1.distance / (r1.distance + r2.distance)
          let n = 0
          for (const c of CLASSES) {
            const free = Math.min(room(d.from, r1, c), room(d.to, r2, c))
            if (free <= 0) continue
            const ref = refFare(w, km, c, from, to)
            const fare = ref * 0.9 * CONNECT_FARE[ct]
            const share = marketShare(w, fare, ref, c, 0.85, flights, service, (a.reputation + b.reputation) / 2)
            const market = marketDemand(w, from, to, km, c) * share
            const key = (from < to ? from + to : to + from) + c
            const before = used.get(key) ?? 0
            const pax = Math.min(market * factor, market * (direct ? 0.3 : 0.6) * most - before, free)
            if (pax <= 0) continue
            used.set(key, before + pax)
            const revenue = pax * 2 * fare * revMult
            for (const [uid, r, part] of [[d.from, r1, w1], [d.to, r2, 1 - w1]] as const) {
              const x = extraOf(uid, r)
              x.pax[c] += pax
              x.revenue += revenue * part
              day.revenue[uid] += revenue * part
            }
            n += pax * 2
          }
          if (n <= 0) continue
          day.pax += n
          // Half travel each way. Whoever flies the late first leg pays for a missed connection.
          for (const [uid, first, onUid, onward, origin] of [[d.from, r1, d.to, r2, from], [d.to, r2, d.from, r1, to]] as const) {
            const missed = (n / 2) * Math.min(1, (1 - first.stats.onTime) * CONNECT_MISS[ct])
            if (missed <= 0) continue
            const how = missedConnections(w, missed, weekly.get(onUid)!.get(onward.id)! / 7, refFare(w, km, 'Y', from, to), km, airport(origin).country, airport(hub).country, year)
            const x = extraOf(uid, first)
            x.missed += missed
            x.missedCost += missedCost(how)
          }
        }
      }
    }
    d.last = day
    d.total = {
      pax: (d.total?.pax ?? 0) + day.pax,
      revenue: { [d.from]: (d.total?.revenue[d.from] ?? 0) + day.revenue[d.from], [d.to]: (d.total?.revenue[d.to] ?? 0) + day.revenue[d.to] },
    }
  }
  for (const [uid, perRoute] of extra) bookExtra(w, players.get(uid)!, perRoute)
}

/** Adds the codeshare passengers to a day that has just been closed: routes, ledger, tax, cash and history. */
function bookExtra(w: GameState, g: GameState, perRoute: Map<string, Extra>) {
  const L = g.ledger[g.ledger.length - 1]
  if (!L || L.day !== w.day || !perRoute.size) return
  const incomeBefore = ledgerIncome(L)
  const costsBefore = ledgerCosts(L)
  const revenueBefore = L.revenue
  const paxBefore = L.pax
  // They eat, drink and shop on board like your other passengers did today.
  const servicePerPax = L.pax > 0 ? L.service / L.pax : 0
  const salesPerPax = L.pax > 0 ? (L.onboardSales ?? 0) / L.pax : 0
  const month = g.history?.[g.history.length - 1]
  for (const r of g.routes) {
    const x = perRoute.get(r.id)
    if (!x) continue
    let pax = 0
    for (const c of CLASSES) {
      if (!x.pax[c]) continue
      pax += x.pax[c] * 2
      r.stats.classes![c]!.pax += x.pax[c] * 2
    }
    const onboard = pax * salesPerPax
    const service = pax * servicePerPax
    const handling = pax * money2020(w, PAX_HANDLING)
    const sales = x.revenue * salesShare(w)
    const cost = service + handling + sales + x.missedCost
    r.stats.pax += pax
    r.stats.transfer = (r.stats.transfer ?? 0) + pax
    r.stats.revenue += x.revenue + onboard
    r.stats.cost += cost
    const h = r.hist?.[r.hist.length - 1]
    if (h) {
      h.pax += pax
      h.revenue += x.revenue + onboard
      h.cost += cost
    }
    L.revenue += x.revenue
    L.pax += pax
    L.onboardSales = (L.onboardSales ?? 0) + onboard
    L.service += service
    L.fees += handling
    L.sales = (L.sales ?? 0) + sales
    L.connections = (L.connections ?? 0) + x.missedCost
  }
  L.tax = Math.max(0, ledgerIncome(L) - (ledgerCosts(L) - (L.tax ?? 0))) * TAX_RATE
  const income = ledgerIncome(L) - incomeBefore
  const costs = ledgerCosts(L) - costsBefore
  g.cash += income - costs
  g.paxTotal = (g.paxTotal ?? 0) + L.pax - paxBefore
  if (month) {
    month.income += income
    month.costs += costs
    month.tickets += L.revenue - revenueBefore
    month.pax += L.pax - paxBefore
    month.cash = g.cash
  }
}
