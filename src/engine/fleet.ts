import { aircraft } from './data'
import { DAYS_PER_YEAR, newPrice, yearFrac } from './economy'
import { GameError, takeOverFlights, buyNew, leaseNew, maxExtraWeekly, planeAgeYears, routeProblem, sellPlane } from './sim'
import type { GameState, Plane } from './types'

// ---------- lease contracts and fleet renewal ----------

/** A new lease runs this long. Afterwards the plane goes back to the lessor, unless you buy it or extend. */
export const LEASE_YEARS = 10
export const EXTEND_YEARS = 3
/** Warnings in the news this many days before a lease ends. */
export const LEASE_WARN_DAYS = [90, 30]

/** What the plane is worth now: the same as a used plane of that age on the market. */
export function marketValue(s: GameState, p: Plane): number {
  return Math.round(newPrice(aircraft(p.typeId), yearFrac(s)) * Math.pow(0.92, planeAgeYears(s, p)))
}

/** Buying out a lease before its end costs a little more than the plane is worth; at the end it costs its value. */
export function buyoutPrice(s: GameState, p: Plane): number {
  const left = Math.max(0, (p.leaseEnd ?? s.day) - s.day)
  return Math.round(marketValue(s, p) * (1 + Math.min(0.1, left / DAYS_PER_YEAR / 30)))
}

/** An older plane is cheaper to lease: the new rate follows its value, not the price when new. */
export function extendMonthly(s: GameState, p: Plane): number {
  return Math.round(Math.max(marketValue(s, p) * 0.012, newPrice(aircraft(p.typeId), yearFrac(s)) * 0.003))
}

export function buyOutLease(s: GameState, planeId: string) {
  const p = s.planes.find((x) => x.id === planeId)
  if (!p || p.owned) throw new GameError('err.gone')
  if (s.financeState === 'administration' || s.financeState === 'bankrupt') throw new GameError('err.administration')
  const price = buyoutPrice(s, p)
  if (price > s.cash) throw new GameError('err.noCash')
  s.cash -= price
  p.owned = true
  p.value = price
  p.leaseMonthly = 0
  delete p.leaseEnd
  s.news.unshift({ day: s.day, key: 'lease.newsBought', params: { reg: p.reg }, scope: 'own' })
}

export function extendLease(s: GameState, planeId: string) {
  const p = s.planes.find((x) => x.id === planeId)
  if (!p || p.owned) throw new GameError('err.gone')
  if (s.financeState === 'bankrupt') throw new GameError('err.administration')
  p.leaseMonthly = extendMonthly(s, p)
  p.leaseEnd = Math.max(p.leaseEnd ?? s.day, s.day) + EXTEND_YEARS * DAYS_PER_YEAR
  s.news.unshift({ day: s.day, key: 'lease.newsExtended', params: { reg: p.reg, years: EXTEND_YEARS }, scope: 'own' })
}

export function setLeaseAutoExtend(s: GameState, on: boolean) {
  s.leaseAutoExtend = on
}

/** Leases ending soon, soonest first. */
export function leasesEnding(s: GameState, withinDays = 90): Plane[] {
  return s.planes.filter((p) => !p.owned && p.leaseEnd !== undefined && p.leaseEnd - s.day <= withinDays).sort((a, b) => a.leaseEnd! - b.leaseEnd!)
}

/** Once a day: warnings before a lease ends, and planes whose lease has ended go back to the lessor. */
export function stepLeases(s: GameState) {
  const warn = new Map<number, string[]>()
  const back: Plane[] = []
  for (const p of s.planes) {
    if (p.owned || p.leaseEnd === undefined || p.status === 'delivery') continue
    const left = p.leaseEnd - s.day
    if (LEASE_WARN_DAYS.includes(left)) warn.set(left, [...(warn.get(left) ?? []), p.reg])
    if (left <= 0) {
      if (s.leaseAutoExtend && s.financeState !== 'bankrupt') extendLease(s, p.id)
      else back.push(p)
    }
  }
  for (const [days, regs] of warn) s.news.unshift({ day: s.day, key: 'lease.newsWarn', params: { n: regs.length, days, regs: regs.slice(0, 6).join(', ') + (regs.length > 6 ? ', …' : '') }, scope: 'own' })
  if (back.length) {
    for (const p of back) {
      p.leaseMonthly = 0 // handed back at the end: no early-return fee
      sellPlane(s, p.id)
    }
    s.news.unshift({ day: s.day, key: 'lease.newsReturned', params: { n: back.length, regs: back.slice(0, 6).map((p) => p.reg).join(', ') + (back.length > 6 ? ', …' : '') }, scope: 'own' })
  }
}

// ---------- replacing old planes ----------

/**
 * Orders one new plane of `typeId` for every old plane, at the same base. When a new plane is delivered it takes over
 * the old plane's routes (as far as its range and runway allow) and the old one is sold, or handed back if leased.
 */
export function replacePlanes(s: GameState, oldIds: string[], typeId: string, lease: boolean, templateId?: string) {
  const olds = oldIds.map((id) => s.planes.find((p) => p.id === id)).filter((p): p is Plane => !!p && p.status !== 'delivery' && !p.replacedBy)
  if (!olds.length) throw new GameError('err.gone')
  const byBase = new Map<string, Plane[]>()
  for (const p of olds) byBase.set(p.base, [...(byBase.get(p.base) ?? []), p])
  for (const [base, list] of byBase) {
    const before = new Set(s.planes.map((p) => p.id))
    if (lease) leaseNew(s, typeId, base, templateId, list.length)
    else buyNew(s, typeId, base, templateId, list.length)
    const fresh = s.planes.filter((p) => !before.has(p.id)).sort((a, b) => a.statusUntil - b.statusUntil)
    // The oldest plane gets the first delivery.
    const oldest = [...list].sort((a, b) => a.builtDay - b.builtDay)
    fresh.forEach((p, i) => {
      if (!oldest[i]) return
      p.replaces = oldest[i].id
      oldest[i].replacedBy = p.id
      if (oldest[i].sub) p.sub = true
    })
  }
}

/** Cancels the plan to replace this plane (the new plane stays in your fleet). */
export function cancelReplace(s: GameState, oldId: string) {
  const old = s.planes.find((p) => p.id === oldId)
  if (!old?.replacedBy) return
  const p = s.planes.find((x) => x.id === old.replacedBy)
  if (p) delete p.replaces
  delete old.replacedBy
}

/** Called when a plane is delivered: if it replaces an old one, it takes over its routes and the old one leaves. */
export function handOver(s: GameState, p: Plane) {
  if (!p.replaces) return
  const old = s.planes.find((x) => x.id === p.replaces)
  delete p.replaces
  if (!old) return
  let missed = 0
  const schedule = [...old.schedule]
  old.schedule = []
  for (const a of schedule) {
    const r = s.routes.find((x) => x.id === a.routeId)
    if (!r || routeProblem(s, p, r)) {
      missed++
      continue
    }
    const n = Math.min(a.weekly, maxExtraWeekly(s, p, r))
    if (n <= 0) {
      missed++
      continue
    }
    try {
      takeOverFlights(s, p.id, r.id, n)
      if (n < a.weekly) missed++
    } catch {
      missed++
    }
  }
  if (old.status === 'reserve') p.status = 'reserve'
  // A lease that is replaced ends without the early-return fee.
  if (!old.owned) old.leaseMonthly = 0
  sellPlane(s, old.id)
  s.news.unshift({ day: s.day, key: missed ? 'replace.newsPartly' : 'replace.newsDone', params: { reg: p.reg, old: old.reg, n: missed }, scope: 'own' })
}
