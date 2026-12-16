import { aircraft } from './data'
import { money2020, typeBaseMaintPerDay } from './economy'
import { sizeOf } from './cargo'
import type { AircraftType, GameState } from './types'

// ---------- fleet families ----------
// Pilots and engineers are trained per family: a 737-700, -800 and -900 share one type rating, just like the A319, A320
// and A321. A mixed fleet is allowed but costs money: every new family needs a one-off conversion course and tooling,
// each family has fixed monthly costs (training, spare parts), and a big family flies cheaper (maintenance and crew).
// The families the airline starts with are trained for free.

/** Families that share one type rating (or cross-crew qualification). Checked in order; the first match wins. */
const FAMILIES: [RegExp, string][] = [
  [/^Airbus A3(18|19|20|21)/, 'Airbus A320'],
  [/^Airbus A3(30|40)/, 'Airbus A330/A340'],
  [/^Airbus A3(00|10)/, 'Airbus A300/A310'],
  [/^Boeing 737 MAX|^Boeing 737-(600|700|800|900)/, 'Boeing 737 NG/MAX'],
  [/^Boeing 737/, 'Boeing 737 Classic'],
  [/^Boeing 7(57|67)/, 'Boeing 757/767'],
  [/^Boeing 7(07|20)/, 'Boeing 707/720'],
  [/^Boeing 717|^Douglas DC-9|^McDonnell Douglas MD-(8|9)/, 'DC-9/MD-80/MD-90'],
  [/^Douglas DC-10|^McDonnell Douglas MD-11/, 'DC-10/MD-11'],
  [/^Douglas DC-(4|6|7)/, 'Douglas DC-4/6/7'],
  [/^Lockheed L-(049|749|1049|1649)/, 'Lockheed Constellation'],
  [/^Convair (2|3|4)40/, 'Convair 240/340/440'],
  [/^Convair (880|990)/, 'Convair 880/990'],
  [/^Fokker F-28|^Fokker F (70|100)/, 'Fokker F28/70/100'],
  [/^Fokker F-(27|50)/, 'Fokker F27/50'],
  [/^Embraer ERJ-1/, 'Embraer ERJ'],
  [/^Embraer (EMB 1[79]|E1)/, 'Embraer E-Jet'],
  [/^Bombardier CRJ/, 'Bombardier CRJ'],
  [/^Bombardier Q/, 'Dash 8'],
  [/^ATR /, 'ATR 42/72'],
  [/^BAE Systems (BAe-146|Avro)/, 'BAe 146/Avro RJ'],
  [/^BAE Systems J-/, 'Jetstream'],
  [/^Raytheon Beech 1900/, 'Beech 1900'],
  [/^Fairchild Metro/, 'Metro'],
  [/^Bombardier Shorts/, 'Shorts 330/360'],
  [/^Fairchild Dornier 328/, 'Dornier 328'],
  [/^Saab/, 'Saab 340/2000'],
  [/^Ilyushin Il-62/, 'Ilyushin Il-62'],
  [/^Tupolev Tu-154/, 'Tupolev Tu-154'],
  [/^Tupolev Tu-2(04|14)/, 'Tupolev Tu-204/214'],
  [/^Xian (Y-7|MA60)/, 'Xian Y-7/MA60'],
]

export function familyOf(t: AircraftType): string {
  for (const [re, name] of FAMILIES) if (re.test(t.name)) return name
  // Otherwise the production line ("Boeing 777-300ER" -> "Boeing 777").
  const cut = t.name.replace(/-[^-\s]*$/, '')
  return /\d/.test(cut) ? cut : t.name
}

export const familyOfType = (typeId: string) => familyOf(aircraft(typeId))

const BIG_WIDE = /\b(747|A380)/

/** One-off cost (euros) to bring a new family into the airline: crew conversion and tooling. Bigger = dearer. */
export function familyEntryCost(t: AircraftType): number {
  const wide = /\b(A300|A310|A330|A340|A350|A380|747|767|777|787|DC-10|MD-11|L-1011|Il-86|Il-96|An-124)/.test(t.name)
  const n = sizeOf(t)
  if (wide) {
    if (BIG_WIDE.test(t.name) || n >= 400) return 30e6
    if (n >= 300) return 18e6
    return 10e6
  }
  if (n <= 50) return 0.5e6
  if (n <= 110) return 1.5e6
  return 4e6
}

/** Families the airline has trained crews for. */
export function knownFamilies(s: GameState): Set<string> {
  return new Set(s.families ?? [])
}

/** What ordering this type would cost on top of the plane: the entry cost if the family is new, else 0. */
export function familyEntryFor(s: GameState, typeId: string): number {
  const fam = familyOfType(typeId)
  if (knownFamilies(s).has(fam)) return 0
  // The airline's very first family is trained for free (the starting fleet).
  if (!s.families?.length && !s.planes.length) return 0
  return familyEntryCost(aircraft(typeId))
}

/** Records a family as trained, and charges the entry cost when it is new. Call after the cash check. */
export function enterFamily(s: GameState, typeId: string, free = false): number {
  const fam = familyOfType(typeId)
  const cost = free ? 0 : familyEntryFor(s, typeId)
  if (!(s.families ??= []).includes(fam)) s.families.push(fam)
  if (cost > 0) {
    s.cash -= cost
    s.news.unshift({ day: s.day, key: 'news.newFamily', params: { family: fam, cost: Math.round(cost) }, scope: 'own' })
  }
  return cost
}

/** Number of planes per family (planes still on order do not count yet). */
export function countByFamily(s: GameState): Map<string, number> {
  const m = new Map<string, number>()
  for (const p of s.planes) {
    if (p.status === 'delivery') continue
    const f = familyOfType(p.typeId)
    m.set(f, (m.get(f) ?? 0) + 1)
  }
  return m
}

/** Per-plane maintenance discount for a big family: up to 30% with 10+ planes of one family. */
export function familyMaintDiscount(count: number): number {
  return 0.3 * Math.min(1, Math.max(0, count - 1) / 9)
}

/** Crew discount for a big family (crews swap freely between its planes): up to 10% with 20+ planes. */
export function familyCrewDiscount(count: number): number {
  return 0.1 * Math.min(1, Math.max(0, count - 1) / 19)
}

/** Fixed cost per day for one family in the fleet: parts stock and engineers (maint), and recurrent crew training (crew). */
export function familyFixedPerDay(s: GameState, family: string): { maint: number; crew: number } {
  let biggest: AircraftType | null = null
  for (const p of s.planes) {
    if (p.status === 'delivery') continue
    const t = aircraft(p.typeId)
    if (familyOf(t) === family && (!biggest || sizeOf(t) > sizeOf(biggest))) biggest = t
  }
  if (!biggest) return { maint: 0, crew: 0 }
  return { maint: typeBaseMaintPerDay(s, biggest), crew: money2020(s, 500 + sizeOf(biggest) * 4) }
}
