import { DAYS_PER_YEAR } from './economy'
import type { GameState, LedgerDay, MonthStat, RouteMonth } from './types'

// ---------- history per month, kept for the whole game (the daily ledger only keeps 400 days) ----------

/** Month number since the start of the game, using the game's 365-day years. */
export function monthIndex(day: number): number {
  const year = Math.floor(day / DAYS_PER_YEAR)
  const doy = day % DAYS_PER_YEAR
  return year * 12 + Math.min(11, Math.floor(doy / 30.42))
}

function income(L: LedgerDay): number {
  return L.revenue + (L.onboardSales ?? 0) + (L.pointsSales ?? 0) + (L.cargoRevenue ?? 0) + (L.allianceIncome ?? 0) + (L.facilityIncome ?? 0)
}

function costs(L: LedgerDay): number {
  return L.fuel + L.maintenance + L.crew + L.fees + L.gates + L.service + (L.compensation ?? 0) + (L.connections ?? 0) + (L.agents ?? 0) + (L.marketing ?? 0) + (L.loyalty ?? 0) +
    (L.lounges ?? 0) + (L.cargoCosts ?? 0) + (L.alliance ?? 0) + (L.facilities ?? 0) + (L.cleaning ?? 0) + (L.sales ?? 0) + (L.tax ?? 0) + L.leases + L.overhead + L.interest
}

function blank(m: number): MonthStat {
  return { m, days: 0, income: 0, costs: 0, tickets: 0, fuel: 0, pax: 0, seats: 0, cash: 0, planes: 0, routes: 0, rep: 0 }
}

/** Adds one day to the month it belongs to. Call after the day's ledger and route stats are known. */
export function recordDay(s: GameState, L: LedgerDay) {
  const m = monthIndex(L.day)
  if (!s.history) s.history = []
  let cur = s.history[s.history.length - 1]
  if (!cur || cur.m !== m) {
    if (cur) for (const k of ['income', 'costs', 'tickets', 'fuel', 'pax', 'seats', 'cash'] as const) cur[k] = Math.round(cur[k])
    cur = blank(m)
    s.history.push(cur)
  }
  cur.days++
  cur.income += income(L)
  cur.costs += costs(L)
  cur.tickets += L.revenue
  cur.fuel += L.fuel
  cur.pax += L.pax
  let seats = 0
  for (const r of s.routes) seats += r.stats.seats
  cur.seats += seats
  cur.cash = s.cash
  cur.planes = s.planes.filter((p) => p.status !== 'delivery').length
  cur.routes = s.routes.length
  cur.rep = s.reputation
  // Per route: the last two years.
  for (const r of s.routes) {
    if (!r.hist) r.hist = []
    let rm = r.hist[r.hist.length - 1]
    if (!rm || rm.m !== m) {
      // A finished month is kept in whole numbers, so the save stays small.
      if (rm) for (const k of ['pax', 'seats', 'revenue', 'cost'] as const) rm[k] = Math.round(rm[k])
      rm = { m, days: 0, pax: 0, seats: 0, revenue: 0, cost: 0 } as RouteMonth
      r.hist.push(rm)
      if (r.hist.length > 24) r.hist.shift()
    }
    rm.days++
    rm.pax += r.stats.pax
    rm.seats += r.stats.seats
    rm.revenue += r.stats.revenue
    rm.cost += r.stats.cost
  }
}

/** For games saved before the history existed: rebuild what the daily ledger still knows. */
export function backfillHistory(s: GameState) {
  if (s.history) return
  s.history = []
  for (const L of s.ledger) {
    const m = monthIndex(L.day)
    let cur = s.history[s.history.length - 1]
    if (!cur || cur.m !== m) {
      cur = blank(m)
      s.history.push(cur)
    }
    cur.days++
    cur.income += income(L)
    cur.costs += costs(L)
    cur.tickets += L.revenue
    cur.fuel += L.fuel
    cur.pax += L.pax
  }
  const last = s.history[s.history.length - 1]
  if (last) {
    last.cash = s.cash
    last.planes = s.planes.length
    last.routes = s.routes.length
    last.rep = s.reputation
  }
}

/** Income and result of the last full month (or the running month scaled to 30 days early in the game). For rankings. */
export function lastMonthResult(s: GameState): { revenue: number; profit: number } {
  const h = s.history ?? []
  const cur = h[h.length - 1]
  const full = h.length >= 2 ? h[h.length - 2] : undefined
  if (full && full.days > 0) return { revenue: full.income, profit: full.income - full.costs }
  if (!cur || !cur.days) return { revenue: 0, profit: 0 }
  const f = 30 / cur.days
  return { revenue: cur.income * f, profit: (cur.income - cur.costs) * f }
}
