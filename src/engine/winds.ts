import { airport } from './data'
import { distanceKm, greatCircle } from './geo'
import type { ActiveEvent, AircraftType, GameState, Route, WeatherKind } from './types'
import { type Low, isLow, looseCells, lowCells, pressureSystemsAt, snowAt } from './weatherSystems'

export { pressureSystemsAt }

// ---------- winds aloft and the tropical rain belt ----------
// The jet streams blow from west to east in the mid-latitudes, strongest in winter. Flying east you get a tailwind,
// flying west a headwind: Amsterdam to New York takes about an hour longer than the way back.
// Near the equator lies a belt of heavy showers (the ITCZ) that moves north in the northern summer and south in winter.

/** West-to-east wind at cruise level in km/h at a latitude, for a month (0 = January). */
export function zonalWind(lat: number, month: number): number {
  const s = Math.cos((2 * Math.PI * month) / 12) // 1 in January (northern winter), -1 in July
  const nU = 105 + 35 * s
  const nC = 46 - 4 * s
  const sU = 95 - 25 * s
  const sC = -(48 + 4 * s)
  const north = nU * Math.exp(-(((lat - nC) / 18) ** 2))
  const south = sU * Math.exp(-(((lat - sC) / 18) ** 2))
  const tropics = -20 * Math.exp(-((lat / 12) ** 2)) // light easterlies
  return north + south + tropics
}

/** Jet stream core latitudes for a month (north, south), for the map. */
export function jetCores(month: number): [number, number] {
  const s = Math.cos((2 * Math.PI * month) / 12)
  return [46 - 4 * s, -(48 + 4 * s)]
}

/** Centre latitude of the tropical rain belt on a day of the year. */
export function itczLat(dayOfYear: number): number {
  return 4 + 8 * Math.sin((2 * Math.PI * (dayOfYear - 105)) / 365)
}
export const ITCZ_HALF_WIDTH = 4

const cache = new Map<string, { out: number; back: number }>()
const pathCache = new Map<string, [number, number][]>()

function routePath(from: string, to: string): [number, number][] {
  const k = from + '-' + to
  let p = pathCache.get(k)
  if (!p) {
    const a = airport(from)
    const b = airport(to)
    p = greatCircle(a.lat, a.lon, b.lat, b.lon, 24)
    pathCache.set(k, p)
  }
  return p
}

/** Average tailwind along the route (km/h, negative = headwind) going out and coming back.
 *  month null = the yearly average, used for timetables. */
export function routeWind(from: string, to: string, month: number | null): { out: number; back: number } {
  const k = from + '-' + to + '-' + (month ?? 'y')
  const hit = cache.get(k)
  if (hit) return hit
  let w: number
  if (month === null) {
    let sum = 0
    for (let m = 0; m < 12; m++) sum += routeWind(from, to, m).out
    w = sum / 12
  } else {
    const pts = routePath(from, to)
    let along = 0
    let total = 0
    for (let i = 0; i < pts.length - 1; i++) {
      const [lon1, lat1] = pts[i]
      const [lon2, lat2] = pts[i + 1]
      const seg = distanceKm(lat1, lon1, lat2, lon2)
      if (seg <= 0) continue
      const lat = (lat1 + lat2) / 2
      const east = ((lon2 - lon1) * 111.32 * Math.cos((lat * Math.PI) / 180)) / seg // share of the segment going east
      along += zonalWind(lat, month) * Math.max(-1, Math.min(1, east)) * seg
      total += seg
    }
    w = total ? along / total : 0
  }
  const res = { out: w, back: -w }
  cache.set(k, res)
  return res
}

function legHours(t: AircraftType, km: number, wind: number): number {
  return km / Math.max(250, t.speed * 0.9 + wind) + 0.5
}

/** Block hours out and back with the winds of a month (null = yearly average, for the timetable). */
export function routeBlockHours(t: AircraftType, r: Pick<Route, 'from' | 'to' | 'distance'>, month: number | null): { out: number; back: number } {
  const w = routeWind(r.from, r.to, month)
  return { out: legHours(t, r.distance, w.out), back: legHours(t, r.distance, w.back) }
}

const SAMPLES = [0.125, 0.375, 0.625, 0.875] // four moments of the day: showers come and go, afternoon storms too
const showerCache = { day: -1, cells: [] as RainCell[][], cb: [] as RainCell[][] }
const rainCache = new Map<string, number>()
const routeCache = new Map<string, number>()
const snowCache = new Map<string, number>()

// ---------- tropical storms (hurricanes, typhoons, cyclones) ----------

interface Tropical {
  kind: WeatherKind
  lat: number
  lon: number
  radius: number // km
  seed: number
  start: number
  end: number
  drift: { lat: number; lon: number }
  /** 1 at full strength; lower once it has been over land for a day or more. */
  weak: number
}
/** Weather events on now (from the game's events); the map and the showers draw their own weather for each. */
let wxEvents: Tropical[] = []
let tropical: Tropical[] = []
let tropicalKey = ''
const TROPICAL = new Set<WeatherKind>(['hurricane', 'typhoon', 'cyclone'])

/** Tells the weather which weather events are on now, so each gets matching clouds, rain or wind. */
export function setStorms(events: ActiveEvent[]) {
  const list: Tropical[] = []
  for (const e of events) {
    if (e.kind !== 'storm' || !e.region) continue
    let seed = 0
    for (let i = 0; i < e.id.length; i++) seed = (seed * 31 + e.id.charCodeAt(i)) | 0
    list.push({ kind: e.weather ?? 'storm', lat: e.region.lat, lon: e.region.lon, radius: e.region.radius, seed: Math.abs(seed), start: e.startDay, end: e.endDay, drift: e.drift ?? { lat: 0, lon: 0 }, weak: 1 / (1 + 0.7 * (e.landDays ?? 0)) })
  }
  const key = list.map((x) => `${x.seed}:${x.kind}:${x.lat.toFixed(2)}:${x.lon.toFixed(2)}:${x.radius}`).join('|')
  if (key === tropicalKey) return
  tropicalKey = key
  wxEvents = list
  tropical = list.filter((x) => TROPICAL.has(x.kind))
  cellCache.t = NaN
  showerCache.day = -1
}

/** Where the tropical storms are at time t (game days), with their radius in degrees: planes fly round them. */
export function tropicalStormsAt(t: number): { lat: number; lon: number; R: number }[] {
  return tropical
    .filter((x) => t >= x.start && t < x.end)
    .map((x) => {
      const f = t - Math.floor(t)
      return { lat: x.lat + x.drift.lat * f, lon: x.lon + x.drift.lon * f, R: (x.radius / 111) * (0.6 + 0.4 * x.weak) }
    })
}

/** The clouds of one tropical storm at time t: a clear eye, a ring of towering storms round it and spiral rain bands
 *  that curl in towards the centre (anticlockwise north of the equator, clockwise south of it). */
function tropicalCells(x: Tropical, t: number, out: (c: RainCell) => void) {
  // The storm moves on during the day; it builds up on its first day and weakens on its last.
  const f = t - Math.floor(t)
  const lat = x.lat + x.drift.lat * f
  const lon = x.lon + x.drift.lon * f
  const grow = Math.max(0.35, Math.min(1, (t - x.start) / 0.6, (x.end - t) / 0.8))
  const R = x.radius / 111 // degrees
  const kx = 1 / Math.max(0.3, Math.cos((lat * Math.PI) / 180))
  const turn = lat < 0 ? 1 : -1 // which way the arms curl going outward
  const spin = turn * -t * 2.5 // the whole storm turns slowly
  const put = (r: number, a: number, size: number, strength: number, id: number) =>
    out({ lon: ((lon + r * Math.cos(a) * kx + 540) % 360) - 180, lat: lat + r * Math.sin(a), size, strength: strength * grow * x.weak, seed: x.seed * 101 + id, cb: true })
  // Eyewall: a closed ring of towering storms round a clear eye.
  const wall = R * 0.16
  for (let k = 0; k < 10; k++) put(wall, spin + (k / 10) * 2 * Math.PI, R * 0.045, 0.85, k)
  // Spiral bands: three or four arms that curl in towards the eyewall, breaking up further out.
  const arms = 3 + (x.seed % 2)
  const r0 = R * 0.3
  for (let b = 0; b < arms; b++) {
    const a0 = spin + (b / arms) * 2 * Math.PI + hash(x.seed, b) * 0.6
    for (let k = 0; k < 16; k++) {
      const r = r0 + k * R * 0.09
      if (r > R * 1.7) break
      if (k > 5 && hash(x.seed + b, k) < 0.3) continue // gaps in the outer bands
      const a = a0 + turn * Math.log(r / r0) * 2.4 // a logarithmic spiral, like on satellite pictures
      const out01 = r / (R * 1.7)
      put(r, a, R * 0.04, 0.42 - 0.24 * out01, 100 + b * 40 + k)
    }
  }
}

const wrapLon = (lon: number) => ((lon + 540) % 360) - 180

/** Where in the event's life we are: 0..1, and how strong it is now (builds up, dies down). */
function lifeOf(x: Tropical, t: number): { q: number; grow: number } {
  const q = Math.max(0, Math.min(1, (t - x.start) / Math.max(0.5, x.end - x.start)))
  return { q, grow: Math.max(0.35, Math.min(1, (t - x.start) / 0.4, (x.end - t) / 0.5)) }
}

/** A winter or autumn gale is a deep low just poleward of the stormy area, with its fronts. */
function stormLow(x: Tropical, t: number): Low {
  const { q, grow } = lifeOf(x, t)
  const sgn = x.lat >= 0 ? 1 : -1
  const R = x.radius / 111
  const depth = 1.15
  return {
    id: 700000 + (x.seed % 90000), kind: 'low', born: x.start, age: 0.3 + 0.45 * q, lon: wrapLon(x.lon - R * 0.3 + 4 * (t - x.start)), lat: x.lat + sgn * R * 0.55,
    radius: 9, speed: 150 * grow, depth, dry: false, front: 18, bow: 5, gaps: 0.1, sgn,
  }
}

/** Local solar hour at a longitude, 0..24. */
const localHour = (t: number, lon: number) => (((t - Math.floor(t)) * 24 + lon / 15) % 24 + 24) % 24

/** The weather drawn for a weather event other than a tropical storm or a gale: thunderstorms, monsoon rain,
 *  freezing rain, fog and dust. Wind events only change the wind (see windField). */
function eventCells(x: Tropical, t: number, out: (c: RainCell) => void) {
  const { grow } = lifeOf(x, t)
  const R = x.radius / 111
  const kx = 1 / Math.max(0.3, Math.cos((x.lat * Math.PI) / 180))
  const rnd = (i: number) => hash(x.seed, i)
  const put = (dx: number, dy: number, size: number, strength: number, i: number, extra: Partial<RainCell>) =>
    out({ lon: wrapLon(x.lon + dx * kx), lat: x.lat + dy, size, strength: Math.min(1, strength * grow), seed: x.seed * 131 + i, ...extra })
  const disc = (i: number, spread: number): [number, number] => {
    const a = rnd(i * 2 + 1) * 2 * Math.PI
    const r = R * spread * Math.sqrt(rnd(i * 2 + 2))
    return [r * Math.cos(a), r * Math.sin(a)]
  }
  switch (x.kind) {
    case 'thunder': {
      // Afternoon storms: weak in the morning, at their worst late in the afternoon. Over the US plains they line up as a squall line.
      const h = localHour(t, x.lon)
      const diurnal = 0.35 + 0.65 * Math.max(0, Math.cos(((h - 17) / 24) * 2 * Math.PI)) ** 1.5
      const line = x.lat > 28 && x.lon > -100 && x.lon < -72
      const n = 12
      for (let i = 0; i < n; i++) {
        let [dx, dy] = disc(i, 0.8)
        if (line) {
          const s = (i / (n - 1) - 0.5) * 2 * R * 0.9
          dx = s * 0.55 + (rnd(50 + i) - 0.5) * R * 0.15
          dy = -s * 0.8 + (rnd(70 + i) - 0.5) * R * 0.15
          dx += (t - Math.floor(t)) * 2 // the line moves east during the day
        }
        put(dx, dy, R * (0.08 + 0.08 * rnd(90 + i)), diurnal * (0.6 + 0.4 * rnd(110 + i)), i, { cb: true, snow: false })
      }
      break
    }
    case 'monsoon': {
      // A wide area of steady rain with towering storms in it. The early-summer plum rain of China and Japan is one long band.
      const plum = x.lat > 25 && x.lon > 105
      for (let i = 0; i < 26; i++) {
        let [dx, dy] = disc(i, 1)
        if (plum) {
          dx = (rnd(130 + i) - 0.5) * R * 2.6
          dy = (rnd(150 + i) - 0.5) * R * 0.35 + dx * 0.12
        }
        const cb = rnd(170 + i) < 0.25
        put(dx, dy, R * (cb ? 0.1 : 0.16 + 0.1 * rnd(190 + i)), cb ? 0.75 : 0.45 + 0.25 * rnd(210 + i), i, { cb, snow: false })
      }
      break
    }
    case 'ice': {
      // Freezing rain: a band where warm air rides over cold air near the ground, along a front.
      const tilt = 0.25 + 0.3 * rnd(230)
      for (let i = 0; i < 12; i++) {
        const s = (i / 11 - 0.5) * 2 * R
        put(s, s * tilt + (rnd(250 + i) - 0.5) * R * 0.2, R * (0.12 + 0.06 * rnd(270 + i)), 0.55 + 0.3 * rnd(290 + i), i, { kind: 'ice', snow: false, cb: false })
      }
      break
    }
    case 'fog': {
      // Fog lies thickest in the morning and burns off in the afternoon.
      const h = localHour(t, x.lon)
      const thick = 0.6 + 0.4 * Math.max(0, Math.cos(((h - 6) / 24) * 2 * Math.PI))
      for (let i = 0; i < 18; i++) {
        const [dx, dy] = disc(i, 0.9)
        put(dx, dy, R * 0.22, 0.8 * thick, i, { kind: 'fog', snow: false, cb: false })
      }
      break
    }
    case 'sandstorm': {
      // A dust cloud blown along by the wind, stretched out in the direction it moves.
      const go = (t - x.start) * 0.8
      for (let i = 0; i < 18; i++) {
        const [dx, dy] = disc(i, 0.8)
        put(dx * 1.3 - go, dy * 0.7, R * (0.12 + 0.08 * rnd(310 + i)), 0.5 + 0.3 * rnd(330 + i), i, { kind: 'dust', snow: false, cb: false })
      }
      break
    }
  }
}

function dayCells(day: number): RainCell[][] {
  if (showerCache.day !== day) {
    showerCache.day = day
    showerCache.cells = SAMPLES.map((f) => rainCellsAt(day + f).filter((c) => c.strength > 0.2 && c.kind !== 'fog' && c.kind !== 'dust'))
    showerCache.cb = showerCache.cells.map((cells) => cells.filter((c) => c.cb))
    routeCache.clear()
    snowCache.clear()
    rainCache.clear()
  }
  return showerCache.cells
}

/** Showers weaker than this do not bother a flight. */
const WEAK = 0.35

/** Strongest shower a path crosses in one set of cells (0 = none, or only weak ones). */
function worstOnPath(cells: RainCell[], pts: [number, number][]): number {
  // The box around the path: most cells are far outside it and need no exact check.
  let south = 90
  let north = -90
  let west = Infinity
  let east = -Infinity
  for (const [lon, lat] of pts) {
    if (lat < south) south = lat
    if (lat > north) north = lat
    if (lon < west) west = lon
    if (lon > east) east = lon
  }
  let worst = WEAK
  for (const c of cells) {
    if (c.strength <= worst) continue
    const m = c.size + 1e-6
    if (c.lat + m < south || c.lat - m > north) continue
    const k = Math.cos((c.lat * Math.PI) / 180)
    const w = ((west - c.lon + 540) % 360) - 180
    const e = ((east - c.lon + 540) % 360) - 180
    // Only when the path does not cross the line opposite the cell, because there the degrees jump by 360.
    if (Math.abs(e - w - (east - west)) < 1e-6 && (w * k > m || e * k < -m)) continue
    for (let i = 1; i < pts.length; i++) {
      // distance from the cell to the leg between two path points, in degrees
      let [ax, ay] = pts[i - 1]
      let [bx, by] = pts[i]
      ax = (((ax - c.lon + 540) % 360) - 180) * k
      bx = (((bx - c.lon + 540) % 360) - 180) * k
      ay -= c.lat
      by -= c.lat
      const dx = bx - ax
      const dy = by - ay
      const len = dx * dx + dy * dy
      const u = len > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0
      if (Math.hypot(ax + u * dx, ay + u * dy) <= c.size) {
        worst = c.strength
        break
      }
    }
  }
  return worst > WEAK ? worst : 0
}

/** How strong the thunderstorms (cumulonimbus) are that the route meets today, averaged over the day (0 = none, 1 = all
 *  day in the heart of a storm). Pilots fly round these; ordinary rain and snow they fly straight through, and that only
 *  slows the approach (see rainAtAirport). Weak cells (WEAK and below) do not count. */
export function showersOnRoute(s: GameState, r: Pick<Route, 'from' | 'to'>): number {
  setStorms(s.events)
  dayCells(s.day)
  const sets = showerCache.cb
  const key = r.from + '>' + r.to
  const hit = routeCache.get(key)
  if (hit !== undefined) return hit
  const pts = routePath(r.from, r.to)
  let sum = 0
  for (const cells of sets) {
    sum += worstOnPath(cells, pts)
  }
  const v = sum / sets.length
  routeCache.set(key, v)
  return v
}

/** How much rain (not snow) falls on an airport today, averaged over the day: it slows the approach and landing. */
export function rainAtAirport(s: GameState, iata: string): number {
  setStorms(s.events)
  const sets = dayCells(s.day)
  const hit = rainCache.get(iata)
  if (hit !== undefined) return hit
  const a = airport(iata)
  const k = Math.cos((a.lat * Math.PI) / 180)
  let sum = 0
  for (const cells of sets) {
    let worst = 0
    for (const c of cells) {
      if (c.snow || c.strength <= worst || Math.abs(a.lat - c.lat) > c.size) continue
      const dx = (((a.lon - c.lon + 540) % 360) - 180) * k
      if (Math.hypot(dx, a.lat - c.lat) <= c.size) worst = c.strength
    }
    sum += worst
  }
  const v = sum / sets.length
  rainCache.set(iata, v)
  return v
}

/** How much snow falls on an airport today, averaged over the day (0 = none, 1 = heavy all day). */
export function snowAtAirport(s: GameState, iata: string): number {
  const sets = dayCells(s.day)
  const hit = snowCache.get(iata)
  if (hit !== undefined) return hit
  const a = airport(iata)
  const k = Math.cos((a.lat * Math.PI) / 180)
  let sum = 0
  for (const cells of sets) {
    let worst = 0
    for (const c of cells) {
      if (!c.snow || c.strength <= worst) continue
      const dx = (((a.lon - c.lon + 540) % 360) - 180) * k
      if (Math.hypot(dx, a.lat - c.lat) <= c.size * 1.2) worst = c.strength
    }
    sum += worst
  }
  const v = sum / sets.length
  snowCache.set(iata, v)
  return v
}

// ---------- for the map only ----------

/** Wind at cruise level for the wind overlay, in km/h (u to the east, v to the north). The jet streams meander in slow
 *  waves that drift east over the days, so the picture changes. Only for show: flight times use zonalWind. */
export function windField(lon: number, lat: number, month: number, t: number): [number, number] {
  const k = Math.PI / 30
  const phase = (lon - 9 * t) * k
  const wave = 7 * Math.sin(phase) + 3 * Math.sin(phase * 2.3 + 1.7)
  const slope = (7 * Math.cos(phase) + 6.9 * Math.cos(phase * 2.3 + 1.7)) * k // d(wave)/d(lon)
  // The mid-latitude flow follows the wave; the tropics keep their easterly trade winds.
  const mid = Math.min(1, Math.max(0, (Math.abs(lat) - 15) / 15))
  const shift = wave * mid * (lat >= 0 ? 1 : -1)
  const u = zonalWind(lat - shift, month)
  const v = u * slope * mid * (lat >= 0 ? 1 : -1) * Math.cos((lat * Math.PI) / 180)
  // Trade winds turn a little towards the rain belt.
  const trade = -Math.sign(lat - itczLat(month * 30.4 + 15)) * 8 * Math.exp(-((lat / 20) ** 2))
  const [su, sv, inside] = swirl(lon, lat, t)
  const keep = 1 - 0.6 * inside // inside a system the wind mostly turns round it
  const [eu, ev, local] = localWinds(lon, lat, t)
  const k2 = 1 - 0.8 * local
  return [(u * keep + su) * k2 + eu, ((v + trade) * keep + sv) * k2 + ev]
}

/** Famous local winds and the way they blow (degrees the wind blows TOWARDS, 0 = north, 90 = east). */
const LOCAL_WINDS: { lat: number; lon: number; to: number }[] = [
  { lat: 36.7, lon: -5, to: 270 }, // Levante through the Strait of Gibraltar
  { lat: 44, lon: 5.5, to: 165 }, // Mistral down the Rhône valley
  { lat: 44.5, lon: 15.5, to: 225 }, // Bora off the mountains onto the Adriatic
  { lat: 47.3, lon: 10, to: 0 }, // Föhn over the Alps
  { lat: 33.8, lon: -117.8, to: 240 }, // Santa Ana out of the desert towards the sea
  { lat: -40.8, lon: 175, to: 135 }, // Wellington's northwesterly
  { lat: -46, lon: -69, to: 90 }, // Patagonian westerlies
  { lat: 38.5, lon: 26, to: 190 }, // Meltemi down the Aegean
  { lat: 64.5, lon: -19, to: 70 }, // Icelandic gales
  { lat: -34, lon: 18.5, to: 315 }, // Cape Doctor, the south-easter
]

/** Extra wind from wind events (Mistral, Bora, Santa Ana...), km/h, and how much they take over the normal wind (0..1). */
function localWinds(lon: number, lat: number, t: number): [number, number, number] {
  let u = 0
  let v = 0
  let local = 0
  for (const x of wxEvents) {
    if (x.kind !== 'wind' || t < x.start || t >= x.end) continue
    const R = (x.radius / 111) * 1.3
    const dx = wrapLon(lon - x.lon) * Math.cos((lat * Math.PI) / 180)
    const dy = lat - x.lat
    const f = Math.exp(-(dx * dx + dy * dy) / (R * R))
    if (f < 0.02) continue
    let best = LOCAL_WINDS[0]
    for (const w of LOCAL_WINDS) if (Math.hypot(w.lat - x.lat, w.lon - x.lon) < Math.hypot(best.lat - x.lat, best.lon - x.lon)) best = w
    const a = (best.to * Math.PI) / 180
    const sp = 110 * f * lifeOf(x, t).grow
    u += sp * Math.sin(a)
    v += sp * Math.cos(a)
    local = Math.max(local, f)
  }
  return [u, v, local]
}

export interface PressureSystem {
  id: number
  kind: 'low' | 'high'
  lon: number
  lat: number
  radius: number // degrees
  speed: number // strongest wind around it in km/h
  age: number // 0..1 through its life
  born: number
}

/** Lows and highs plus the tropical storms, which are deep lows of their own (no fronts). For the wind and the L/H marks. */
export function allPressureSystemsAt(t: number): PressureSystem[] {
  const list = pressureSystemsAt(t)
  if (!wxEvents.length) return list
  const extra: PressureSystem[] = []
  for (const x of wxEvents) if (x.kind === 'storm' && t >= x.start && t < x.end) extra.push(stormLow(x, t))
  for (const x of tropical) {
    if (t < x.start || t >= x.end) continue
    const f = t - Math.floor(t)
    extra.push({ id: -x.seed, kind: 'low', lon: x.lon + x.drift.lon * f, lat: x.lat + x.drift.lat * f, radius: (x.radius / 111) * 0.35, speed: 160, age: 0.5, born: x.start })
  }
  return extra.length ? [...list, ...extra] : list
}

/** Extra wind from the pressure systems at one place, km/h (u east, v north). */
function swirl(lon: number, lat: number, t: number): [number, number, number] {
  let u = 0
  let v = 0
  let inside = 0
  const k = Math.cos((lat * Math.PI) / 180)
  for (const p of allPressureSystemsAt(t)) {
    const dy = lat - p.lat
    if (Math.abs(dy) > p.radius * 3) continue
    const dx = (((lon - p.lon + 540) % 360) - 180) * k
    if (Math.abs(dx) > p.radius * 3) continue
    const r = Math.hypot(dx, dy) / p.radius
    if (r < 1e-6 || r > 3) continue
    const vt = p.speed * r * Math.exp(0.5 * (1 - r * r)) // strongest at one radius, calm in the eye
    // Anticlockwise round a northern low; the turn flips for highs and in the south.
    const dir = (p.kind === 'low' ? 1 : -1) * (p.lat >= 0 ? 1 : -1)
    const d = Math.hypot(dx, dy)
    // Turn the wind a little inward for a low (and outward for a high), as near the ground.
    const inward = p.kind === 'low' ? 0.25 : -0.2
    u += (vt * (-dy * dir - inward * dx)) / d
    v += (vt * (dx * dir - inward * dy)) / d
    inside = Math.max(inside, Math.exp(-r * r * 0.5) * Math.min(1, p.speed / 40))
  }
  return [u, v, inside]
}

export interface RainCell {
  lon: number
  lat: number
  size: number // radius in degrees
  strength: number // 0..1
  seed: number
  snow?: boolean // falls as snow
  cb?: boolean // a towering cumulonimbus (thunderstorm): planes fly round it; other rain they fly through
  kind?: 'ice' | 'fog' | 'dust' // freezing rain, fog or a dust cloud: drawn in their own colour, not counted as showers
}

function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x27d4eb2f, 0xc2b2ae35)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  return (h >>> 0) / 4294967296
}

/** Places that get extra showers in their wet season: [lon range, lat range, months, cells per day]. */
const SHOWER_SPOTS: { lon: [number, number]; lat: [number, number]; months: number[]; n: number; east?: boolean }[] = [
  { lon: [-92, -60], lat: [12, 28], months: [5, 6, 7, 8, 9, 10], n: 6 }, // Caribbean, Gulf of Mexico, Florida
  { lon: [70, 122], lat: [8, 26], months: [5, 6, 7, 8, 9], n: 10 }, // South and Southeast Asian monsoon
  { lon: [70, 92], lat: [12, 27], months: [5, 6, 7, 8], n: 7 }, // Indian monsoon, wet nearly every day
  { lon: [-10, 40], lat: [5, 14], months: [5, 6, 7, 8], n: 5 }, // West African monsoon
  { lon: [120, 150], lat: [-20, -10], months: [11, 0, 1, 2], n: 6 }, // northern Australia
  { lon: [-65, -40], lat: [-25, -5], months: [10, 11, 0, 1, 2], n: 5 }, // South American summer
  // Stationary rain fronts of early summer in East Asia; these move east with the westerlies.
  { lon: [100, 125], lat: [24, 36], months: [5, 6], n: 6, east: true }, // plum rain in China and Japan
  { lon: [128, 142], lat: [30, 38], months: [5, 6], n: 3, east: true }, // rainy season in Japan
]

const cellCache = { t: NaN, cells: [] as RainCell[] }

/** Shower cells at game time t (days since 1 January of the start year, with fractions). Cells are born, grow, fade and
 *  drift west with the trade winds, so a route gets showers on some days and not on others. The same cells are drawn
 *  on the map and slow down the flights that pass through them. */
export function rainCellsAt(t: number): RainCell[] {
  if (Math.abs(cellCache.t - t) < 0.002) return cellCache.cells
  const out: RainCell[] = []
  const add2 = (c: RainCell) => out.push(c)
  const day = Math.floor(t)
  for (let d = day - 6; d <= day; d++) {
    const doy = ((d % 365) + 365) % 365
    const centre = itczLat(doy)
    const month = Math.min(11, Math.floor(doy / 30.42))
    const add = (i: number, lon: number, lat: number, drift = -4, minLife = 0.8, sizeMul = 1) => {
      const born = d + hash(d, i * 7 + 1)
      const life = minLife + 1.4 * hash(d, i * 7 + 2)
      const age = (t - born) / life
      if (age <= 0 || age >= 1) return
      const strength = Math.sin(Math.PI * age) * (0.5 + 0.5 * hash(d, i * 7 + 3))
      lon += drift * (t - born) // trade-wind showers drift west, mid-latitude weather east
      // Tropical showers are towering storms; the early-summer rain fronts of East Asia only in their strongest parts.
      const cb = drift < 0 || strength > 0.6
      out.push({ lon: ((lon + 540) % 360) - 180, lat, size: (0.7 + 1.8 * hash(d, i * 13 + 8)) * sizeMul, strength, seed: d * 977 + i, cb })
    }
    // The rain belt along the equator, busiest over Africa, the Amazon and the islands of Southeast Asia.
    for (let i = 0; i < 70; i++) {
      let lon = -180 + 360 * hash(d, i * 7 + 4)
      const hot = hash(d, i * 7 + 5)
      if (hot < 0.3) lon = [-60, 20, 115][Math.floor(hot / 0.1)] + (hash(d, i * 7 + 6) - 0.5) * 50
      // Each stretch of 30 degrees has wet and dry days.
      const sector = Math.floor((((lon + 540) % 360) / 30))
      const wet = hash(d, 5000 + sector)
      if (hash(d, i * 7 + 9) > wet * wet * 1.3) continue
      add(i, lon, centre + (hash(d, i * 7 + 7) - 0.5) * 2 * (ITCZ_HALF_WIDTH + 2))
    }
    // Wet seasons elsewhere: on some days there are showers, on others there are none.
    let i = 100
    for (const sp of SHOWER_SPOTS) {
      if (!sp.months.includes(month)) continue
      const busy = hash(d, 9000 + i) // some days are much wetter than others
      const n = Math.round(sp.n * 2 * busy * busy)
      for (let k = 0; k < n; k++, i++) {
        add(i, sp.lon[0] + (sp.lon[1] - sp.lon[0]) * hash(d, i * 7 + 4), sp.lat[0] + (sp.lat[1] - sp.lat[0]) * hash(d, i * 7 + 7), sp.east ? 5 : -4)
      }
      i += 40
    }
    if (d >= day - 1) looseCells(d, t, add2)
  }
  // Hurricanes, typhoons and cyclones: they push the ordinary showers aside.
  for (const x of tropical) {
    if (t < x.start || t >= x.end) continue
    const R = (x.radius / 111) * 1.4
    for (let k = out.length - 1; k >= 0; k--) {
      const c = out[k]
      const dx = (c.lon - x.lon) * Math.cos((x.lat * Math.PI) / 180)
      if (dx * dx + (c.lat - x.lat) ** 2 < R * R) out.splice(k, 1)
    }
    tropicalCells(x, t, add2)
  }
  // Thunderstorms, monsoon rain, freezing rain, fog and dust of the weather events now on.
  for (const x of wxEvents) if (t >= x.start && t < x.end && !TROPICAL.has(x.kind)) eventCells(x, t, add2)
  // Lows: warm and cold fronts, occlusions and the showers behind them (gales included).
  const doy = ((day % 365) + 365) % 365
  for (const p of allPressureSystemsAt(t)) if (isLow(p)) lowCells(p, t, doy, add2)
  // Rain or snow: by place and season, a little different per cell.
  for (const c of out) {
    if (c.snow === undefined) c.snow = snowAt(c.lon, c.lat, doy, hash(c.seed, 77))
    // Snow showers have low tops; only polar lows (marked cb already with snow) tower high.
    if (c.snow && c.cb === undefined) c.cb = false
  }
  cellCache.t = t
  cellCache.cells = out
  return out
}

/** Points for a heat map of the shower cells: each cell is a little cloud of points, strongest in the middle. */
export function rainPoints(cells: RainCell[]): { lon: number; lat: number; w: number; snow: boolean; cb: boolean; kind?: RainCell['kind'] }[] {
  const out: { lon: number; lat: number; w: number; snow: boolean; cb: boolean; kind?: RainCell['kind'] }[] = []
  for (const c of cells) {
    const n = 6 + Math.floor(14 * c.size)
    for (let j = 0; j < n; j++) {
      const a = hash(c.seed, j * 2 + 1) * 2 * Math.PI
      const r = c.size * Math.sqrt(hash(c.seed, j * 2 + 2))
      out.push({ lon: ((c.lon + r * Math.cos(a) * 1.6 + 540) % 360) - 180, lat: c.lat + r * Math.sin(a), w: c.strength * (1 - (r / c.size) * 0.6), snow: !!c.snow, cb: !!c.cb, kind: c.kind })
    }
  }
  return out
}
