// Who is at an airport when, and where each plane is on the airport plan. No React here, so it can be tested.
import { AIRCRAFT, aircraft, airport } from '../engine/data'
import { isFreighter, sizeOf } from '../engine/cargo'
import { yearOf } from '../engine/economy'
import { forType } from '../engine/livery'
import { windField } from '../engine/winds'
import type { AircraftType, GameState, Livery, Plane } from '../engine/types'
import planeShapes from '../data/planeShapes.json'
import { engines, layout, type Layout as Kind } from './aircraftShape'
import { PLANE_SCALE, activeRunway, alongLegs, arrival, departure, legsTime, rng, type Gate, type Layout, type Leg, type P } from './airportLayout'

/** Wind at the airport today (compass direction it comes from): the big flow plus a local daily swing. */
export function surfaceWindFrom(s: GameState, iata: string): number {
  const a = airport(iata)
  const doy = s.day % 365
  const [u, v] = windField(a.lon, a.lat, Math.min(11, Math.floor(doy / 30.42)), s.day)
  const base = (Math.atan2(-u, -v) * 180) / Math.PI
  const swing = (rng(iata + ':' + s.day)() - 0.5) * 140
  return (base + swing + 720) % 360
}

// ---------- who is at the airport ----------
export interface Visit {
  key: string
  mine: boolean
  /** Game day (with fraction) the plane is at the gate, middle of its turnaround. */
  at: number
  turn: number // minutes at the gate
  length: number // metres (drawn bigger)
  body: string
  tail: string
  label: string
  big: boolean
  /** Model: kind of aircraft and number of engines, plus the other livery colours. */
  kind: Kind
  engines: number
  accent: string
  belly: string
  engine: string
  /** Which 3D model (see src/data/planeSkins.json). */
  model: string
  freighter?: boolean
  /** The full painted design and the name for its logo (your own planes). */
  livery?: Livery
  airline?: string
}

const SHAPES = planeShapes as unknown as Record<string, [string, number]>

/** What a plane of this type looks like: its 3D model, real length and kind. */
function looks(t: AircraftType) {
  const [model, length] = SHAPES[t.id]
  const kind = layout(t)
  return { model, length, kind, engines: engines(t, kind), big: sizeOf(t) >= 240 }
}

// Aircraft that mostly flew for airlines from their own part of the world.
const EASTERN = new Set(['Tupolev', 'Ilyushin', 'Yakovlev', 'Antonov', 'Sukhoi'])
const CHINESE = new Set(['Comac', 'Xian'])
const EAST = new Set(['RU', 'BY', 'UA', 'KZ', 'UZ', 'TM', 'KG', 'TJ', 'AM', 'AZ', 'GE', 'MD', 'LV', 'LT', 'EE', 'MN', 'KP', 'CU'])
const EAST_UNTIL_1995 = new Set(['PL', 'CZ', 'SK', 'HU', 'RO', 'BG', 'CN', 'VN'])

const typesNow = new Map<string, AircraftType[]>()

/** The types other airlines from a country would fly in a year: in production, or built in the last 15 years or so. */
function typesIn(year: number, country: string, cargo: boolean): AircraftType[] {
  const east = EAST.has(country) || (year < 1995 && EAST_UNTIL_1995.has(country))
  const cn = country === 'CN'
  const key = `${year}:${east}:${cn}:${cargo}`
  let list = typesNow.get(key)
  if (!list) {
    const fits = (old: number, any: boolean) => AIRCRAFT.filter((t) => !!t.freighter === cargo && t.speed < 1500 && t.from <= year && (t.until === null || t.until + old >= year)
      && (any || (EASTERN.has(t.maker) ? east : CHINESE.has(t.maker) ? cn : !east || year >= 1995)))
    list = fits(cargo ? 25 : 15, false)
    if (list.length < 4) list = fits(40, true)
    typesNow.set(key, list)
  }
  return list
}

/** A likely type for about this many seats. */
function typeFor(list: AircraftType[], seats: number, r: number): AircraftType | undefined {
  const near = [...list].sort((a, b) => Math.abs(sizeOf(a) - seats) - Math.abs(sizeOf(b) - seats)).slice(0, 6)
  return near[Math.floor(r * near.length)]
}

export function visitsAt(s: GameState, iata: string, others: boolean, liveryOf: (p: Plane) => Livery): Visit[] {
  const out: Visit[] = []
  const year = yearOf(s)
  for (const p of s.planes) {
    if (p.status !== 'active' || p.schedule.length === 0) continue
    for (const d of [s.day - 1, s.day, s.day + 1]) {
      const a = p.schedule[((d + p.id.length) % p.schedule.length + p.schedule.length) % p.schedule.length]
      const r = s.routes.find((x) => x.id === a.routeId)
      if (!r || (r.from !== iata && r.to !== iata)) continue
      // The same timing as the planes on the world map: out in the first half of each trip, back in the second.
      const trips = Math.max(1, a.weekly / 7)
      const offset = (parseInt(p.id.slice(1), 10) * 0.37) % 1
      const half = r.from === iata ? 0 : 0.5
      const t = aircraft(p.typeId)
      const liv = forType(liveryOf(p), p.typeId)
      for (let k = -1; k <= trips + 1; k++) {
        const frac = (k + half - offset) / trips
        if (frac < 0 || frac >= 1) continue
        out.push({
          key: p.id + ':' + d + ':' + k, mine: true, at: d + frac, turn: Math.max(25, p.turnaround), 
          body: liv.body, tail: liv.tail, label: `${p.reg} · ${t.name} · ${r.from}–${r.to}`,
          ...looks(t), accent: liv.accent, belly: liv.belly ?? liv.body, engine: liv.engine ?? '#6c757d',
          freighter: isFreighter(p), livery: liv, airline: (p.sub && s.subsidiary?.name) || s.settings.airlineName,
        })
      }
    }
  }
  if (others) {
    for (const ai of s.ai) {
      const fleet = typesIn(year, airport(ai.hub).country, false)
      for (const r of ai.routes) {
        if (ai.hub !== iata && r.to !== iata) continue
        const other = ai.hub === iata ? r.to : ai.hub
        const daily = r.weekly / 7
        for (const d of [s.day - 1, s.day, s.day + 1]) {
          const rand = rng(ai.id + r.to + ':' + d)
          const n = Math.floor(daily) + (rand() < daily % 1 ? 1 : 0)
          for (let k = 0; k < Math.min(n, 12); k++) {
            const seats = ai.tier === 'major' ? 220 + rand() * 180 : ai.tier === 'mid' ? 150 + rand() * 60 : 70 + rand() * 90
            const t = typeFor(fleet, seats, rand())
            if (!t) continue
            out.push({
              key: ai.id + r.to + d + ':' + k, mine: false, at: d + 0.2 + rand() * 0.75, turn: 40 + rand() * 40,
              body: '#ced4da', tail: '#868e96', label: `${ai.name}${ai.player ? ' 👤' : ''} · ${t.name} · ${iata}–${other}`,
              ...looks(t), accent: '#adb5bd', belly: '#ced4da', engine: '#868e96',
            })
          }
        }
      }
    }
  }
  return out.sort((x, y) => x.at - y.at)
}

export const SCALE = PLANE_SCALE // planes are drawn a little bigger than real, so you can see them

export interface Moving {
  v: Visit
  p: P
  h: number
  alpha: number
  alt: number
  state: 'arr' | 'gate' | 'dep'
}

const EST_MOVE = 420 // seconds for a typical landing and taxi
const MIN_GATE = 300 // real seconds a plane at least stands at the gate, so the gates are not empty
const MAX_BUSY = 18
const MAX_MINE = 10


/** Every plane on the ground or close to the airport right now. The schedule follows the game clock, but
 *  landing, taxiing and take-off play at real-life speed (in real seconds), so they look like the real thing.
 *  `secPerDay` is how many real seconds one game day lasts. */
export function movingAt(l: Layout, visits: Visit[], now: number, windFrom: number, secPerDay: number): Moving[] {
  const use = activeRunway(l, windFrom)
  const free = l.gates.map(() => -Infinity)
  const out: Moving[] = []
  const nowS = now * secPerDay
  const hasOwn = l.gates.some((g) => g.own)
  // The game day is much shorter than a real one, so at real speed not every flight fits on the picture: keep the
  // busiest moments readable (your own planes first), at most MAX_BUSY planes on the move or parked at once.
  const span = (v: Visit) => {
    const half = Math.max(MIN_GATE / 2, ((v.turn / 1440) * secPerDay) / 2)
    return [v.at * secPerDay - half - EST_MOVE, v.at * secPerDay + half + EST_MOVE] as const
  }
  const kept: (readonly [number, number])[] = []
  const chosen = new Set<Visit>()
  for (const v of [...visits.filter((x) => x.mine), ...visits.filter((x) => !x.mine)]) {
    const [a, b] = span(v)
    if (b < nowS - 4 * EST_MOVE || a > nowS + 4 * EST_MOVE) continue
    let busy = 0
    for (const [c, d] of kept) if (c < b && d > a) busy++
    if (busy >= (v.mine ? MAX_MINE : MAX_BUSY)) continue
    kept.push([a, b])
    chosen.add(v)
  }
  for (const v of visits) {
    if (!chosen.has(v)) continue
    const g0 = l.gates[0]
    if (!g0) break
    // Time at the gate follows the game clock, but at least MIN_GATE real seconds.
    const half = Math.max(MIN_GATE / 2, ((v.turn / 1440) * secPerDay) / 2)
    const atS = v.at * secPerDay
    const inAt = atS - half
    const outAt = atS + half
    // A free gate (big planes prefer big gates), held while the plane is parked and pushing back.
    let gi = -1
    for (let pass = 0; pass < 2 && gi < 0; pass++) {
      // Start at a gate of its own (from its name), so the planes spread over the terminal.
      const first = Math.floor(rng(v.key)() * l.gates.length)
      for (let j = 0; j < l.gates.length; j++) {
        const i = (first + j) % l.gates.length
        if (free[i] > inAt) continue
        // Your own terminal is only for you, and you use it first.
        if (l.gates[i].own && !v.mine) continue
        if (pass === 0 && hasOwn && v.mine && !l.gates[i].own) continue
        if (pass === 0 && v.big && !l.gates[i].big && !l.gates[i].own) continue
        gi = i
        break
      }
    }
    if (gi < 0) continue // full: this one does not fit on the picture
    // The stand is where the nose stops; the plane's middle is half its (drawn) length behind it.
    const g0g = l.gates[gi]
    const back = (v.length * SCALE) / 2 + 4
    const hr = (g0g.nose * Math.PI) / 180
    const g: Gate = { ...g0g, stand: [g0g.stand[0] - Math.sin(hr) * back, g0g.stand[1] - Math.cos(hr) * back] }
    const arr: Leg[] = arrival(l, g, use)
    const dep: Leg[] = departure(l, g, use)
    const ta = legsTime(arr)
    const td = legsTime(dep)
    free[gi] = outAt + 150
    if (nowS < inAt - ta || nowS > outAt + td) continue
    if (nowS < inAt) out.push({ v, ...alongLegs(arr, nowS - (inAt - ta)), state: 'arr' })
    else if (nowS <= outAt) out.push({ v, p: g.stand, h: g.nose, alpha: 1, alt: 0, state: 'gate' })
    else out.push({ v, ...alongLegs(dep, nowS - outAt), state: 'dep' })
  }
  return out
}


export type Vehicle = Layout['vehicles'][number]

/** Ground vehicles: parked, or on snow days the ploughs drive up and down the runway in use. */
export function vehiclesAt(l: Layout, runway: number, snowing: boolean): Vehicle[] {
  const out = l.vehicles.map((v) => ({ ...v }))
  if (!snowing) return out
  const rw = l.runways[runway]
  const h = (Math.atan2(rw.dir[0], rw.dir[1]) * 180) / Math.PI
  out.filter((v) => v.kind === 'plough').forEach((v, i) => {
    // In echelon: each plough a little behind and beside the one in front, so together they clear the full width.
    const f = (Date.now() / 1000 / 90 - i * 0.008 + 2) % 2
    const k = f < 1 ? f : 2 - f
    const off = (i - 1.5) * 9
    v.p = [rw.a[0] + (rw.b[0] - rw.a[0]) * k - rw.dir[1] * off, rw.a[1] + (rw.b[1] - rw.a[1]) * k + rw.dir[0] * off]
    v.h = f < 1 ? h : h + 180
  })
  return out
}

/** A tank truck under the right wing of some of the planes at the gate (hydrant-less stands are refuelled by truck). */
export function gateTrucks(planes: Moving[]): Vehicle[] {
  const out: Vehicle[] = []
  for (const m of planes) {
    if (m.state !== 'gate' || rng('fuel:' + m.v.key)() < 0.4) continue
    const L = m.v.length * SCALE
    const hr = (m.h * Math.PI) / 180
    const d: P = [Math.sin(hr), Math.cos(hr)]
    const right: P = [d[1], -d[0]]
    // m.p is the middle of the plane: the truck stands under the right wing, just outboard of the engine.
    const back = L * 0.12
    const side = L * 0.3
    out.push({ p: [m.p[0] - d[0] * back + right[0] * side, m.p[1] - d[1] * back + right[1] * side], h: m.h, color: '#ffffff', kind: 'fuel' })
    if (out.length >= 12) break
  }
  return out
}

/** Freighters of other airlines parked on the cargo stands (a stand is now and then empty). */
export function freightersAt(l: Layout, label: string, year: number, country: string): Moving[] {
  const out: Moving[] = []
  // Real freighters, not the small feeders: those would look lost on these stands.
  const fleet = typesIn(year, country, true).filter((t) => SHAPES[t.id][1] > 34)
  if (!fleet.length) return out
  const TAILS = ['#1864ab', '#c92a2a', '#2b8a3e', '#5f3dc4', '#e67700', '#495057']
  for (const x of l.sites) {
    x.stands?.forEach((st, i) => {
      const r = rng('freighter:' + i + ':' + st.p[0].toFixed(0))
      if (r() < 0.25) return
      const t = fleet[Math.floor(r() * fleet.length)]
      const tail = TAILS[Math.floor(r() * TAILS.length)]
      const v: Visit = {
        key: 'cargo:' + i + ':' + t.id, mine: false, at: 0, turn: 0, body: '#f8f9fa', tail, label: `${label} · ${t.name}`,
        ...looks(t), accent: tail, belly: '#dee2e6', engine: '#ced4da', freighter: true,
      }
      // The stand is where the nose stops: the plane's middle is half its drawn length behind it.
      const back = (v.length * SCALE) / 2 + 4
      const hr = (st.h * Math.PI) / 180
      out.push({ v, p: [st.p[0] - Math.sin(hr) * back, st.p[1] - Math.cos(hr) * back], h: st.h, alpha: 1, alt: 0, state: 'gate' })
    })
  }
  return out
}
