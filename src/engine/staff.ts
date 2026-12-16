import { GameError } from './sim'
import type { GameState, LedgerDay, Staff } from './types'

// ---------- staff: salary, reserve crew and how happy the staff are ----------
// One meter (satisfaction 0..100) and two choices. No individual employees or rosters: the game stays about using
// your aircraft well.
// - Salary level: low saves money but staff grow unhappy, high costs money and makes them happy.
// - Reserve crew: like reserve aircraft. Little reserve is cheaper, but when crew fall ill flights are delayed or
//   cancelled, which passengers notice. Over all, a thin reserve should pay off in money; a thick one in reputation.
// Satisfaction also rises with your own training centre and a one-off bonus, and drops when the fleet shrinks a lot
// (layoffs; replacing one plane by another changes nothing), and when the operation is a mess. Very unhappy staff
// first threaten to strike (news), then strike for a few days.

export type SalaryLevel = 'low' | 'market' | 'high'
export const SALARY_FACTOR: Record<SalaryLevel, number> = { low: 0.85, market: 1, high: 1.15 }
export const SALARY_TARGET: Record<SalaryLevel, number> = { low: -25, market: 0, high: 18 }
export const RESERVE_DEFAULT = 0.08
export const RESERVE_MAX = 0.2
const SICK_BASE = 0.015 // share of flights hit by sick crew without any reserve
const SICK_SCALE = 0.04 // each 4% reserve cuts that by a factor e
export const BONUS_COOLDOWN = 90
export const BONUS_DAYS = 180 // the bonus effect fades out over half a year
export const BONUS_EFFECT = 22
const LAYOFF_DAYS = 180
export const STRIKE_WARN_BELOW = 25
const STRIKE_AFTER_DAYS = 14
const STRIKE_SHARE = 0.7 // share of flights that do not go during a strike

const DEFAULT_STAFF: Staff = { salary: 'market', reserve: RESERVE_DEFAULT, satisfaction: 62 }

/** The staff record, created on first use (only call where the state may change). */
export function staffOf(s: GameState): Staff {
  return (s.staff ??= { ...DEFAULT_STAFF })
}

/** The staff record for reading (screens): never changes the state. */
export function staffView(s: GameState): Staff {
  return s.staff ?? DEFAULT_STAFF
}

/** Crew cost multiplier from salary and reserve crew; the default (market pay, 8% reserve) is 1. */
export function crewCostFactor(s: GameState): number {
  const st = staffView(s)
  return SALARY_FACTOR[st.salary] * ((1 + st.reserve) / (1 + RESERVE_DEFAULT))
}

/** Share of today's flights where crew are missing (ill) and no reserve can step in. */
export function crewShortage(s: GameState): number {
  const st = staffView(s)
  return shortageAt(st.reserve, st.satisfaction)
}

export function shortageAt(reserve: number, satisfaction: number): number {
  // Unhappy staff call in sick more often.
  const mood = satisfaction < 50 ? 1 + (50 - satisfaction) / 50 : 1
  return SICK_BASE * mood * Math.exp(-reserve / SICK_SCALE)
}

/** Of the flights short of crew, most leave late with a crew called in, some are cancelled. */
export const SHORT_CANCEL = 0.1

/** Share of flights that do not go because of a strike of your own staff today. */
export function strikeShare(s: GameState): number {
  const st = s.staff
  return st?.strikeUntil !== undefined && s.day < st.strikeUntil ? STRIKE_SHARE : 0
}

/** Happy crews are a little quicker at the gate. */
export function staffDelayFactor(s: GameState): number {
  const sat = staffView(s).satisfaction
  return sat >= 75 ? 0.95 : sat < 30 ? 1.05 : 1
}

export function bonusCost(s: GameState): number {
  // Half a month of crew pay, from the last 30 days.
  const last = s.ledger.slice(-30)
  const perDay = last.length ? last.reduce((v, l) => v + l.crew, 0) / last.length : 0
  return Math.round(perDay * 15)
}

export function bonusProblem(s: GameState): string | null {
  const st = staffView(s)
  if (st.lastBonus !== undefined && s.day - st.lastBonus < BONUS_COOLDOWN) return 'staff.bonusWait'
  if (!s.planes.some((p) => p.status !== 'delivery')) return 'staff.noStaff'
  return null
}

export function setSalary(s: GameState, level: SalaryLevel) {
  if (!(level in SALARY_FACTOR)) throw new GameError('err.bad')
  staffOf(s).salary = level
}

export function setReserveCrew(s: GameState, share: number) {
  if (!Number.isFinite(share)) throw new GameError('err.bad')
  staffOf(s).reserve = Math.max(0, Math.min(RESERVE_MAX, Math.round(share * 100) / 100))
}

export function giveBonus(s: GameState) {
  const problem = bonusProblem(s)
  if (problem) throw new GameError(problem)
  const cost = bonusCost(s)
  if (cost > s.cash) throw new GameError('err.noCash')
  s.cash -= cost
  const st = staffOf(s)
  st.lastBonus = s.day
  st.satisfaction = Math.min(100, st.satisfaction + 8) // a jump now, the rest follows through the target
  s.news.unshift({ day: s.day, key: 'staff.bonusNews', params: { cost: Math.round(cost) }, scope: 'own' })
  return cost
}

/** Where satisfaction is heading, and why (for the screen). */
export function satisfactionParts(s: GameState, onTime: number, cancelRate: number): { key: string; value: number }[] {
  const st = staffView(s)
  const parts: { key: string; value: number }[] = [{ key: 'staff.pBase', value: 62 }]
  if (SALARY_TARGET[st.salary]) parts.push({ key: 'staff.pSalary', value: SALARY_TARGET[st.salary] })
  if (s.training) parts.push({ key: 'staff.pTraining', value: 8 })
  if (st.lastBonus !== undefined && s.day - st.lastBonus < BONUS_DAYS) parts.push({ key: 'staff.pBonus', value: Math.round(BONUS_EFFECT * (1 - (s.day - st.lastBonus) / BONUS_DAYS)) })
  if (st.layoffUntil !== undefined && s.day < st.layoffUntil) parts.push({ key: 'staff.pLayoff', value: -25 })
  if (onTime < 0.8) parts.push({ key: 'staff.pLate', value: -Math.round(Math.min(15, (0.8 - onTime) * 75)) })
  if (cancelRate > 0.03) parts.push({ key: 'staff.pCancel', value: -Math.round(Math.min(10, cancelRate * 100)) })
  if (st.reserve < 0.03) parts.push({ key: 'staff.pThin', value: -5 })
  return parts
}

/** Once a day, after the flights: satisfaction moves, layoffs are noticed, strikes are announced and held. */
export function staffDay(s: GameState, L: LedgerDay, onTime: number, cancelRate: number) {
  const st = staffOf(s)
  // Layoffs: the fleet in service shrank by more than 10% against the biggest it was in the last 12 months.
  const fleet = s.planes.filter((p) => p.status !== 'delivery' && !p.replacedBy).length
  const hist = (st.fleetHist ??= [])
  if (s.day % 30 === 0 || !hist.length) {
    hist.push(fleet)
    if (hist.length > 12) hist.shift()
  }
  const peak = Math.max(fleet, ...hist)
  if (peak >= 5 && fleet < peak * 0.9 && !(st.layoffUntil !== undefined && s.day < st.layoffUntil)) {
    st.layoffUntil = s.day + LAYOFF_DAYS
    // Start counting again from here, so one round of layoffs is punished once.
    st.fleetHist = [fleet]
    s.news.unshift({ day: s.day, key: 'staff.layoffNews', params: { n: peak - fleet }, scope: 'own' })
  }
  if (!s.planes.some((p) => p.status !== 'delivery')) return
  const target = Math.max(0, Math.min(100, satisfactionParts(s, onTime, cancelRate).reduce((v, p) => v + p.value, 0)))
  st.satisfaction += (target - st.satisfaction) * 0.04
  void L
  // Strike: a warning first, then a strike of 3 to 5 days if nothing changes.
  const striking = st.strikeUntil !== undefined && s.day < st.strikeUntil
  if (striking) return
  if (st.strikeUntil !== undefined && s.day === st.strikeUntil) {
    s.news.unshift({ day: s.day, key: 'staff.strikeOver', scope: 'own' })
    st.satisfaction = Math.min(100, st.satisfaction + 10)
    delete st.strikeWarn
  }
  if (st.satisfaction < STRIKE_WARN_BELOW) {
    if (st.strikeWarn === undefined) {
      st.strikeWarn = s.day
      s.news.unshift({ day: s.day, key: 'staff.strikeWarn', params: { n: STRIKE_AFTER_DAYS }, scope: 'own' })
    } else if (s.day - st.strikeWarn >= STRIKE_AFTER_DAYS) {
      const days = 3 + (s.day % 3)
      st.strikeUntil = s.day + 1 + days
      s.news.unshift({ day: s.day, key: 'staff.strikeNews', params: { n: days }, scope: 'own' })
    }
  } else if (st.strikeWarn !== undefined && st.satisfaction >= STRIKE_WARN_BELOW + 5) {
    delete st.strikeWarn
    s.news.unshift({ day: s.day, key: 'staff.strikeOff', scope: 'own' })
  }
}
