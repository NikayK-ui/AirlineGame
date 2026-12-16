// Who is at an airport when, and where each plane is on the airport plan. No React here, so it can be tested.
import { aircraft, airport } from '../engine/data'
import { sizeOf } from '../engine/cargo'
import { windField } from '../engine/winds'
import type { GameState, Livery, Plane } from '../engine/types'
import { activeRunway, alongLegs, arrival, departure, legsTime, rng, type Gate, type Layout, type Leg, type P } from './airportLayout'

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
}

function planeLength(seats: number) {
  return 8 + Math.pow(seats, 0.6) * 1.3
}

export function visitsAt(s: GameState, iata: string, others: boolean, liveryOf: (p: Plane) => Livery): Visit[] {
  const out: Visit[] = []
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
      const liv = liveryOf(p)
      for (let k = -1; k <= trips + 1; k++) {
        const frac = (k + half - offset) / trips
        if (frac < 0 || frac >= 1) continue
        out.push({
          key: p.id + ':' + d + ':' + k, mine: true, at: d + frac, turn: Math.max(25, p.turnaround), length: planeLength(sizeOf(t)),
          body: liv.body, tail: liv.tail, label: `${p.reg} · ${t.name} · ${r.from}–${r.to}`, big: sizeOf(t) >= 240,
        })
      }
    }
  }
  if (others) {
    for (const ai of s.ai) {
      for (const r of ai.routes) {
        if (ai.hub !== iata && r.to !== iata) continue
        const other = ai.hub === iata ? r.to : ai.hub
        const daily = r.weekly / 7
        for (const d of [s.day - 1, s.day, s.day + 1]) {
          const rand = rng(ai.id + r.to + ':' + d)
          const n = Math.floor(daily) + (rand() < daily % 1 ? 1 : 0)
          for (let k = 0; k < Math.min(n, 12); k++) {
            const seats = ai.tier === 'major' ? 220 + rand() * 180 : ai.tier === 'mid' ? 150 + rand() * 60 : 70 + rand() * 90
            out.push({
              key: ai.id + r.to + d + ':' + k, mine: false, at: d + 0.2 + rand() * 0.75, turn: 40 + rand() * 40, length: planeLength(seats),
              body: '#ced4da', tail: '#868e96', label: `${ai.name}${ai.player ? ' 👤' : ''} · ${iata}–${other}`, big: seats >= 240,
            })
          }
        }
      }
    }
  }
  return out.sort((x, y) => x.at - y.at)
}

export const SCALE = 1.9 // planes are drawn bigger than real, so you can see them

export interface Moving {
  v: Visit
  p: P
  h: number
  alpha: number
  alt: number
  state: 'arr' | 'gate' | 'dep'
}

/** Every plane on the ground or close to the airport right now. */
export function movingAt(l: Layout, visits: Visit[], now: number, windFrom: number): Moving[] {
  const use = activeRunway(l, windFrom)
  const free = l.gates.map(() => -Infinity)
  const out: Moving[] = []
  const DAY = 86400
  for (const v of visits) {
    // A free gate (big planes prefer big gates), held from landing until the plane has pushed back.
    const startEst = v.at - (v.turn / 2 + 12) / 1440
    let gi = -1
    for (let pass = 0; pass < 2 && gi < 0; pass++) {
      for (let i = 0; i < l.gates.length; i++) {
        if (free[i] > startEst) continue
        if (pass === 0 && v.big && !l.gates[i].big) continue
        gi = i
        break
      }
    }
    if (gi < 0) continue // full: this one does not fit on the picture
    const g: Gate = l.gates[gi]
    const arr: Leg[] = arrival(l, g, use)
    const dep: Leg[] = departure(l, g, use)
    const ta = legsTime(arr) / DAY
    const td = legsTime(dep) / DAY
    const inAt = v.at - v.turn / 2 / 1440
    const outAt = v.at + v.turn / 2 / 1440
    free[gi] = outAt + 120 / DAY
    if (now < inAt - ta || now > outAt + td) continue
    if (now < inAt) {
      const m = alongLegs(arr, (now - (inAt - ta)) * DAY)
      out.push({ v, ...m, state: 'arr' })
    } else if (now <= outAt) {
      out.push({ v, p: g.stand, h: g.nose, alpha: 1, alt: 0, state: 'gate' })
    } else {
      const m = alongLegs(dep, (now - outAt) * DAY)
      out.push({ v, ...m, state: 'dep' })
    }
  }
  return out
}

