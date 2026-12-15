import { aircraft, airport } from './data'
import { yearOf } from './economy'
import { GameError, baseOf, deliveredCount } from './sim'
import type { Base, GameState, LedgerDay, Plane } from './types'

// ---------- big investments for the late game ----------
// Expensive on purpose: they give a large airline something worth spending its money on. Each has yearly running costs,
// so it only pays off when you really use it. Amounts are euros at 2020 value, like the rest of the game.

export type FacilityKind = 'mro' | 'training' | 'kitchen'

export interface FacilityInfo {
  cost: number
  yearly: number // running costs per year
  income: number // per year, from work for other airlines
  days: number // building time
  minPlanes: number
  perBase: boolean
}

export const FACILITIES: Record<FacilityKind, FacilityInfo> = {
  mro: { cost: 1.2e9, yearly: 60e6, income: 15e6, days: 730, minPlanes: 100, perBase: true },
  training: { cost: 600e6, yearly: 20e6, income: 0, days: 548, minPlanes: 80, perBase: false },
  kitchen: { cost: 400e6, yearly: 15e6, income: 10e6, days: 365, minPlanes: 60, perBase: true },
}

/** What a finished facility does, used by the simulation. */
export const MRO_MAINT = 0.8 // maintenance costs of planes based there
export const MRO_CHECK_DAYS = 5 // instead of 7
export const TRAINING_STAFF = 0.9
export const TRAINING_CREW = 0.92
export const TRAINING_DELAY = 0.92
export const TRAINING_REP = 4
// Own kitchen: meals 5% cheaper and 10% better (see classService in economy.ts).

export function hasFacility(s: GameState, kind: FacilityKind, iata?: string): boolean {
  if (kind === 'training') return !!s.training
  const b = iata ? baseOf(s, iata) : undefined
  return kind === 'mro' ? !!b?.mro : !!b?.kitchen
}

/** Own catering somewhere in the airline: needed for the chef menu and the multi-course menu. */
export function hasAnyKitchen(s: GameState): boolean {
  return s.bases.some((b) => b.kitchen)
}

/** A flight gets its meals from your own kitchen when one end of the route is a base with own catering. */
export function kitchenOnRoute(s: GameState, from: string, to: string): boolean {
  return !!(baseOf(s, from)?.kitchen || baseOf(s, to)?.kitchen)
}

export function facilityBuilding(s: GameState, kind: FacilityKind, iata?: string): boolean {
  return (s.projects ?? []).some((p) => p.kind === kind && (!FACILITIES[kind].perBase || p.iata === iata))
}

/** An error key when this facility cannot be built now, else null. */
export function facilityProblem(s: GameState, kind: FacilityKind, iata?: string): string | null {
  const f = FACILITIES[kind]
  if (deliveredCount(s) < f.minPlanes) return 'fac.needPlanes'
  if (f.perBase && (!iata || !baseOf(s, iata))) return 'err.needBase'
  if (hasFacility(s, kind, iata)) return 'fac.already'
  if (facilityBuilding(s, kind, iata)) return 'fac.building'
  if (s.financeState === 'administration' || s.financeState === 'bankrupt') return 'err.administration'
  if (s.cash < f.cost) return 'err.noCash'
  return null
}

export function startFacility(s: GameState, kind: FacilityKind, iata?: string) {
  const problem = facilityProblem(s, kind, iata)
  if (problem) throw new GameError(problem, { n: FACILITIES[kind].minPlanes })
  const f = FACILITIES[kind]
  s.cash -= f.cost
  ;(s.projects ??= []).push({ kind, iata: f.perBase ? iata : undefined, readyDay: s.day + f.days })
  s.news.unshift({ day: s.day, key: 'fac.started.' + kind, params: { iata: iata ?? '' }, scope: 'own' })
}

/** Finishes projects whose building time is over. */
export function stepProjects(s: GameState) {
  if (!s.projects?.length) return
  const done = s.projects.filter((p) => s.day >= p.readyDay)
  if (!done.length) return
  s.projects = s.projects.filter((p) => s.day < p.readyDay)
  for (const p of done) {
    if (p.kind === 'training') s.training = true
    else {
      const b = p.iata ? baseOf(s, p.iata) : undefined
      if (!b) continue // the base was closed meanwhile
      if (p.kind === 'mro') b.mro = true
      else b.kitchen = true
    }
    s.news.unshift({ day: s.day, key: 'fac.done.' + p.kind, params: { iata: p.iata ?? '' }, scope: 'own' })
  }
}

/** Running costs and income of finished facilities, for one day. */
export function facilityDay(s: GameState, L: LedgerDay) {
  let cost = 0
  let income = 0
  const add = (kind: FacilityKind, iata?: string) => {
    const f = FACILITIES[kind]
    cost += f.yearly / 365
    // Work for other airlines is bigger at a big airport.
    income += (f.income / 365) * (iata && airport(iata).size !== 'L' ? 0.5 : 1)
  }
  for (const b of s.bases as Base[]) {
    if (b.mro) add('mro', b.iata)
    if (b.kitchen) add('kitchen', b.iata)
  }
  if (s.training) add('training')
  if (cost) L.facilities = cost
  if (income) L.facilityIncome = income
}

// ---------- fuel-saving retrofits ----------

export type RetrofitKind = 'winglets' | 'engine' | 'seats'

interface RetrofitProgram {
  kind: RetrofitKind
  match: RegExp // aircraft type names it fits
  from: number // first year it was offered
  saving: number // share of fuel saved
  cost: number // euros per plane (seats: per seat)
  days: number
}

// Roughly the real programmes: blended winglets for the 737NG (2001), 757 (2005) and 767 (2009), winglets for the
// 737 Classic (2003), sharklets for the A320 family (2013), engine performance kits (CFM56-7B Evolution, Trent 700 EP,
// GE90 PIP) and lighter seats for any passenger plane.
export const RETROFITS: RetrofitProgram[] = [
  { kind: 'winglets', match: /^Boeing 737-(300|500)$/, from: 2003, saving: 0.03, cost: 2.5e6, days: 21 },
  { kind: 'winglets', match: /^Boeing 737-(700|700ER|800|900|900ER)$/, from: 2001, saving: 0.04, cost: 3.5e6, days: 21 },
  { kind: 'winglets', match: /^Boeing 757-(200|300|200PF)$/, from: 2005, saving: 0.04, cost: 4.5e6, days: 21 },
  { kind: 'winglets', match: /^Boeing 767-300(ER|F)?$/, from: 2009, saving: 0.04, cost: 6e6, days: 28 },
  { kind: 'winglets', match: /^Airbus A3(19|20|21)-\d00$/, from: 2013, saving: 0.035, cost: 4e6, days: 21 },
  { kind: 'engine', match: /^Boeing 737-(600|700|700ER|800|900|900ER)$/, from: 2011, saving: 0.015, cost: 3e6, days: 14 },
  { kind: 'engine', match: /^Airbus A330-(200|300|200F)$/, from: 2009, saving: 0.015, cost: 5e6, days: 14 },
  { kind: 'engine', match: /^Boeing 777-(200ER|300ER|200LR|F)$|^Boeing 777F$/, from: 2009, saving: 0.015, cost: 6e6, days: 14 },
  { kind: 'seats', match: /./, from: 2008, saving: 0.01, cost: 6000, days: 7 },
]

export const RETROFIT_MIN_PLANES = 50

export function retrofitProgram(_s: GameState, p: Plane, kind: RetrofitKind): RetrofitProgram | null {
  const t = aircraft(p.typeId)
  const prog = RETROFITS.find((r) => r.kind === kind && r.match.test(t.name))
  if (!prog) return null
  if (kind === 'seats' && t.seats <= 0) return null
  if (kind === 'seats' && p.freighter) return null
  return prog
}

export function retrofitCost(s: GameState, p: Plane, kind: RetrofitKind): number {
  const prog = retrofitProgram(s, p, kind)
  if (!prog) return 0
  return kind === 'seats' ? prog.cost * aircraft(p.typeId).seats : prog.cost
}

/** An error key when this plane cannot get this retrofit now, else null. */
export function retrofitProblem(s: GameState, p: Plane, kind: RetrofitKind): string | null {
  const prog = retrofitProgram(s, p, kind)
  if (!prog) return 'fac.noProgram'
  if (yearOf(s) < prog.from) return 'err.notYet'
  if (deliveredCount(s) < RETROFIT_MIN_PLANES) return 'fac.needPlanes'
  if ((p.retrofits ?? []).includes(kind)) return 'fac.already'
  if (p.status !== 'active' && p.status !== 'reserve') return 'err.notActive'
  if (s.financeState === 'administration' || s.financeState === 'bankrupt') return 'err.administration'
  if (s.cash < retrofitCost(s, p, kind)) return 'err.noCash'
  return null
}

/** Sends the plane to the hangar for the retrofit. It does not fly meanwhile. */
export function startRetrofit(s: GameState, planeId: string, kind: RetrofitKind) {
  const p = s.planes.find((x) => x.id === planeId)
  if (!p) throw new GameError('err.gone')
  const problem = retrofitProblem(s, p, kind)
  if (problem) throw new GameError(problem, { n: RETROFIT_MIN_PLANES, year: retrofitProgram(s, p, kind)?.from ?? 0 })
  s.cash -= retrofitCost(s, p, kind)
  ;(p.retrofits ??= []).push(kind)
  if (p.status === 'reserve') p.backToReserve = true
  p.status = 'retrofit'
  p.statusUntil = s.day + retrofitProgram(s, p, kind)!.days
}

/** Fuel use of this plane compared with a plane without retrofits. Retrofits in the hangar count once it flies again. */
export function retrofitFuelFactor(p: Plane): number {
  if (!p.retrofits?.length) return 1
  const t = aircraft(p.typeId)
  let f = 1
  for (const kind of p.retrofits) {
    const prog = RETROFITS.find((r) => r.kind === kind && r.match.test(t.name))
    if (prog) f *= 1 - prog.saving
  }
  return f
}
