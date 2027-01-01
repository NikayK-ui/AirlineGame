import { cargoDemand, cargoShare, refCargoRate, routeCargoRate, specialDemand, specialLevel } from './cargo'
import { airport } from './data'
import { marketDemand } from './economy'
import { distanceKm } from './geo'
import { normalShare } from './market'
import { CLASSES, type Cabin, type ClassKey, type GameState, type Route, type Study } from './types'

// ---------- market research agent ----------
// Everyone sees a rough estimate of the demand on every route. A market researcher makes the estimate on all routes
// more accurate at once. The estimate is always split per class, each class with its own margin. The old one-route
// studies are no longer started.

/** How far off the demand estimate can be: without a researcher, and at researcher level 1, 2 and 3. */
export const ESTIMATE_ERROR = [0.4, 0.2, 0.1, 0.03]

/** A stable number in [0, 1) for a city pair, a month and a researcher level: the estimate does not jump every day. */
function pairNoise(s: GameState, a: string, b: string, lvl: number, tag = ''): number {
  const key = (a < b ? a + b : b + a) + ':' + Math.floor(s.day / 30) + ':' + lvl + ':' + (s.seed ?? 0) + tag
  let h = 2166136261
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0
  return (h % 100000) / 100000
}

export interface Fuzzy { lo: number; hi: number; mid: number; error: number }

/** A value as the player sees it: off by up to the estimate error, given as a range that holds the true value.
 *  `tag` gives a separate guess for a part of the market (a class), so the classes are not all off the same way.
 *  `lvl` is the level of the researcher who makes the estimate. */
export function fuzzy(s: GameState, a: string, b: string, value: number, tag = '', lvl = researchLevel(s)): Fuzzy {
  const error = ESTIMATE_ERROR[lvl]
  const mid = value * (1 + (pairNoise(s, a, b, lvl, tag) * 2 - 1) * error)
  return { lo: nice(mid / (1 + error)), hi: nice(mid / (1 - error)), mid: nice(mid), error }
}

/** An estimate as text: one number when it is accurate (±5% or better), otherwise "lo–hi". */
export function rangeText(f: Fuzzy, n: (v: number) => string): string {
  return f.error <= 0.05 || f.lo === f.hi ? n(f.mid) : `${n(f.lo)}–${n(f.hi)}`
}

/** Rounded to two significant digits, so estimates do not look more exact than they are. */
export function nice(v: number): number {
  if (v < 10) return Math.max(0, Math.round(v))
  const p = Math.pow(10, Math.floor(Math.log10(v)) - 1)
  return Math.round(v / p) * p
}

export interface DemandEstimate {
  market: Cabin // per class, per direction per day (best guess)
  range: Record<ClassKey, Fuzzy> // per class: the range that holds the true value
  expect: Cabin // what you could carry at the normal price with a daily service
  total: { lo: number; hi: number; mid: number }
  error: number
}

/** The demand on a city pair as the player sees it now. */
export function demandEstimate(s: GameState, from: string, to: string): DemandEstimate {
  const a = airport(from)
  const b = airport(to)
  const km = distanceKm(a.lat, a.lon, b.lat, b.lon)
  const market: Cabin = { Y: 0, W: 0, J: 0, F: 0 }
  const expect: Cabin = { Y: 0, W: 0, J: 0, F: 0 }
  const range = {} as Record<ClassKey, Fuzzy>
  let real = 0
  for (const c of CLASSES) {
    const v = marketDemand(s, from, to, km, c)
    real += v
    range[c] = fuzzy(s, from, to, v, c)
    market[c] = range[c].mid
    expect[c] = nice(market[c] * normalShare(s, from, to, km, c, 14))
  }
  const f = fuzzy(s, from, to, real)
  return { market, range, expect, total: f, error: f.error }
}

export interface CargoEstimate {
  general: Fuzzy // kg per direction per day
  special: Fuzzy
  /** What you could win of it, in kg per direction per day, by the best guess. */
  expect: number
  /** The same for special cargo, or null when no big freighter flies the route. */
  expectSpecial: number | null
  /** Whether `expect` goes by your own flights and cargo price, or by a daily service at the market rate. */
  own: boolean
  error: number
}

/** The cargo demand on a city pair as the player sees it now. Pass the route if you already fly it. */
export function cargoEstimate(s: GameState, from: string, to: string, r?: Route): CargoEstimate {
  const a = airport(from)
  const b = airport(to)
  const km = distanceKm(a.lat, a.lon, b.lat, b.lon)
  const lvl = cargoResearchLevel(s)
  const general = fuzzy(s, from, to, cargoDemand(s, from, to, km), 'cargo', lvl)
  const special = fuzzy(s, from, to, specialDemand(s, from, to, km), 'special', lvl)
  let weekly = 0
  let big = false
  if (r) {
    for (const p of s.planes) {
      for (const x of p.schedule) {
        if (x.routeId !== r.id) continue
        weekly += x.weekly
        if (specialLevel(p) >= 1) big = true
      }
    }
  }
  const own = !!r && weekly > 0
  const ref = refCargoRate(s, km)
  const share = cargoShare(s, own ? routeCargoRate(s, r) : ref, ref, own ? weekly : 14, (own && r.stats.onTime) || 0.8)
  return { general, special, expect: nice(general.mid * share), expectSpecial: big ? nice(special.mid * share) : null, own, error: general.error }
}

export const RESEARCH_DAYS = [14, 7, 3]
export const RESEARCH_MAX = [1, 3, 6]
export const RESEARCH_ERROR = [0.3, 0.15, 0.05]

export function researchLevel(s: GameState): number {
  return s.agents.research?.level ?? 0
}

/** Level of the cargo researcher, 0 without one. */
export function cargoResearchLevel(s: GameState): number {
  return s.agents.cargoResearch?.level ?? 0
}

export function activeStudies(s: GameState): Study[] {
  return s.studies.filter((x) => !x.result)
}

/** The newest finished study of a city pair, either direction. */
export function studyOf(s: GameState, a: string, b: string): Study | undefined {
  return s.studies.find((x) => x.result && ((x.from === a && x.to === b) || (x.from === b && x.to === a)))
}

export function studyProblem(s: GameState, from: string, to: string): string | null {
  const lvl = researchLevel(s)
  if (!lvl) return 'err.noResearcher'
  if (!from || !to || from === to) return 'err.pickRoute'
  if (activeStudies(s).some((x) => (x.from === from && x.to === to) || (x.from === to && x.to === from))) return 'err.studyRunning'
  if (activeStudies(s).length >= RESEARCH_MAX[lvl - 1]) return 'err.researchBusy'
  return null
}

export function newStudy(s: GameState, id: string, from: string, to: string): Study {
  const lvl = researchLevel(s)
  return { id, from, to, startDay: s.day, readyDay: s.day + RESEARCH_DAYS[lvl - 1], level: lvl }
}

/** Finish studies that are due. Returns the finished ones. */
export function stepResearch(s: GameState, rnd: () => number): Study[] {
  const lvl = researchLevel(s)
  if (!lvl) {
    s.studies = s.studies.filter((x) => x.result) // a fired researcher leaves unfinished work behind
    return []
  }
  const done: Study[] = []
  for (const st of s.studies) {
    if (st.result || st.readyDay > s.day) continue
    const a = airport(st.from)
    const b = airport(st.to)
    const km = distanceKm(a.lat, a.lon, b.lat, b.lon)
    const err = RESEARCH_ERROR[st.level - 1]
    const noise = 1 + (rnd() * 2 - 1) * err
    const market: Cabin = { Y: 0, W: 0, J: 0, F: 0 }
    const expect: Cabin = { Y: 0, W: 0, J: 0, F: 0 }
    for (const c of CLASSES) {
      market[c] = Math.round(marketDemand(s, st.from, st.to, km, c) * noise)
      // What you could carry at the normal price with a daily service and an average product.
      expect[c] = Math.round(market[c] * normalShare(s, st.from, st.to, km, c, 14))
    }
    st.result = market
    st.expect = expect
    st.error = err
    done.push(st)
  }
  // Keep the 60 newest finished studies.
  const finished = s.studies.filter((x) => x.result).sort((x, y) => y.readyDay - x.readyDay)
  if (finished.length > 60) {
    const keep = new Set(finished.slice(0, 60))
    s.studies = s.studies.filter((x) => !x.result || keep.has(x))
  }
  return done
}

/** How many flights a week of a plane with this cabin you can add to a route and still fill every seat,
 *  going by a finished study (normal prices). Counts the planes already flying the route. */
export function fillableWeekly(s: GameState, st: { result?: Cabin }, r: Route, cabin: Cabin, maxWeekly: number): number {
  if (!st.result) return 0
  const have: Cabin = { Y: 0, W: 0, J: 0, F: 0 }
  let haveWeekly = 0
  for (const p of s.planes) {
    if (p.freighter) continue
    for (const a of p.schedule) {
      if (a.routeId !== r.id) continue
      haveWeekly += a.weekly
      for (const c of CLASSES) have[c] += (a.weekly / 7) * p.config.cabin[c]
    }
  }
  const full = (n: number) => {
    let seats = 0
    let pax = 0
    for (const c of CLASSES) {
      const seatsC = have[c] + (n / 7) * cabin[c]
      if (seatsC <= 0) continue
      seats += seatsC
      pax += Math.min(seatsC, st.result![c] * normalShare(s, r.from, r.to, r.distance, c, haveWeekly + n))
    }
    return seats > 0 && pax >= seats * 0.99
  }
  let best = 0
  for (let n = 1; n <= maxWeekly; n++) {
    if (full(n)) best = n
    else break
  }
  return best
}
