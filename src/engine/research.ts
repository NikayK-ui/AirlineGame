import { airport } from './data'
import { marketDemand, marketShare, refFare } from './economy'
import { distanceKm } from './geo'
import { competitionFactor } from './ai'
import { CLASSES, type Cabin, type GameState, type Route, type Study } from './types'

// ---------- market research agent ----------
// Demand on a route is hidden until a researcher studies it. Better researchers are faster, run more studies and are more accurate.

export const RESEARCH_DAYS = [14, 7, 3]
export const RESEARCH_MAX = [1, 3, 6]
export const RESEARCH_ERROR = [0.3, 0.15, 0.05]

export function researchLevel(s: GameState): number {
  return s.agents.research?.level ?? 0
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
    const comp = competitionFactor(s, { from: st.from, to: st.to })
    for (const c of CLASSES) {
      market[c] = Math.round(marketDemand(s, st.from, st.to, km, c) * noise)
      // What you could carry at the normal price with a daily service and an average product.
      expect[c] = Math.round(market[c] * marketShare(s, refFare(s, km, c, st.from, st.to), refFare(s, km, c, st.from, st.to), c, 1, 14, 0) * comp)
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
export function fillableWeekly(s: GameState, st: Study, r: Route, cabin: Cabin, maxWeekly: number): number {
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
  const comp = competitionFactor(s, r)
  const full = (n: number) => {
    let seats = 0
    let pax = 0
    for (const c of CLASSES) {
      const seatsC = have[c] + (n / 7) * cabin[c]
      if (seatsC <= 0) continue
      const ref = refFare(s, r.distance, c, r.from, r.to)
      seats += seatsC
      pax += Math.min(seatsC, st.result![c] * marketShare(s, ref, ref, c, 1, haveWeekly + n, 0) * comp)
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
