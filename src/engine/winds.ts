import { airport } from './data'
import { distanceKm, greatCircle } from './geo'
import type { AircraftType, GameState, Route } from './types'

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

const showerCache = { day: -1, cells: [] as RainCell[] }

/** How strong the showers are that the route flies through today (0 = none). Uses the cells of the middle of the day. */
export function showersOnRoute(s: GameState, r: Pick<Route, 'from' | 'to'>): number {
  if (showerCache.day !== s.day) {
    showerCache.day = s.day
    showerCache.cells = rainCellsAt(s.day + 0.5).filter((c) => c.strength > 0.35)
  }
  const pts = routePath(r.from, r.to)
  let worst = 0
  for (const c of showerCache.cells) {
    if (c.strength <= worst) continue
    const k = Math.cos((c.lat * Math.PI) / 180)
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
  return worst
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
  return [u * keep + su, (v + trade) * keep + sv]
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

const pressCache = { t: NaN, list: [] as PressureSystem[] }

/** Low and high pressure areas of the westerlies at game time t. Lows are born at 40-60 degrees, deepen, drift east
 *  (and a little towards the pole) and fill up after a few days; more of them in winter. Highs sit nearer 30-45 degrees
 *  and move slower. The wind turns around them: anticlockwise round a low in the north, clockwise in the south. */
export function pressureSystemsAt(t: number): PressureSystem[] {
  if (Math.abs(pressCache.t - t) < 0.01) return pressCache.list
  const out: PressureSystem[] = []
  const day = Math.floor(t)
  for (let d = day - 6; d <= day; d++) {
    const doy = ((d % 365) + 365) % 365
    const month = Math.min(11, Math.floor(doy / 30.42))
    for (const north of [true, false]) {
      const sgn = north ? 1 : -1
      const per = frontsPerDay(month, north)
      const lows = Math.floor(per) + (hash(d, 7000 + (north ? 1 : 2)) < per % 1 ? 1 : 0)
      for (let k = 0; k < 4; k++) {
        const isLow = k < lows
        if (!isLow && k >= lows + (hash(d, 7100 + k + (north ? 0 : 9)) < 0.6 ? 1 : 0)) continue
        const id = (d + 10000) * 16 + (north ? 0 : 8) + k
        const born = d + hash(id, 1)
        const life = isLow ? 3 + 2.5 * hash(id, 2) : 4 + 3 * hash(id, 2)
        const age = (t - born) / life
        if (age <= 0 || age >= 1) continue
        const lon0 = -180 + 360 * hash(id, 5)
        const lat0 = isLow ? 42 + 18 * hash(id, 6) : 30 + 15 * hash(id, 6)
        const dt = t - born
        const lon = lon0 + (isLow ? 9 : 5) * dt
        const lat = sgn * (lat0 + (isLow ? 1.2 * dt : 0))
        const grow = Math.sin(Math.PI * age) ** 0.7
        out.push({
          id, kind: isLow ? 'low' : 'high', born, age,
          lon: ((lon + 540) % 360) - 180, lat,
          radius: isLow ? 7 + 5 * hash(id, 7) : 11 + 6 * hash(id, 7),
          speed: grow * (isLow ? 80 + 50 * hash(id, 8) : 40 + 20 * hash(id, 8)),
        })
      }
    }
  }
  pressCache.t = t
  pressCache.list = out
  return out
}

/** Extra wind from the pressure systems at one place, km/h (u east, v north). */
function swirl(lon: number, lat: number, t: number): [number, number, number] {
  let u = 0
  let v = 0
  let inside = 0
  const k = Math.cos((lat * Math.PI) / 180)
  for (const p of pressureSystemsAt(t)) {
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
  { lon: [-10, 40], lat: [5, 14], months: [5, 6, 7, 8], n: 5 }, // West African monsoon
  { lon: [120, 150], lat: [-20, -10], months: [11, 0, 1, 2], n: 6 }, // northern Australia
  { lon: [-65, -40], lat: [-25, -5], months: [10, 11, 0, 1, 2], n: 5 }, // South American summer
  // Summer thunderstorms over the land at mid latitudes; these move east with the westerlies.
  { lon: [-104, -80], lat: [30, 46], months: [4, 5, 6, 7], n: 6, east: true }, // US plains and Midwest
  { lon: [-5, 30], lat: [42, 55], months: [5, 6, 7], n: 4, east: true }, // Europe
  { lon: [100, 125], lat: [24, 36], months: [5, 6], n: 6, east: true }, // plum rain in China and Japan
  { lon: [128, 142], lat: [30, 38], months: [5, 6], n: 3, east: true }, // rainy season in Japan
  { lon: [-62, -48], lat: [-36, -24], months: [10, 11, 0, 1], n: 4, east: true }, // Argentina and southern Brazil
]

/** Rain fronts of the westerlies: how many start per day in each hemisphere, by month (more in winter). */
function frontsPerDay(month: number, north: boolean): number {
  const winter = north ? [10, 11, 0, 1, 2].includes(month) : [4, 5, 6, 7, 8].includes(month)
  const summer = north ? [5, 6, 7].includes(month) : [11, 0, 1].includes(month)
  return winter ? 2.2 : summer ? 1.1 : 1.6
}

/** Shower cells at game time t (days since 1 January of the start year, with fractions). Cells are born, grow, fade and
 *  drift west with the trade winds, so a route gets showers on some days and not on others. The same cells are drawn
 *  on the map and slow down the flights that pass through them. */
export function rainCellsAt(t: number): RainCell[] {
  const out: RainCell[] = []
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
      out.push({ lon: ((lon + 540) % 360) - 180, lat, size: (0.7 + 1.8 * hash(d, i * 13 + 8)) * sizeMul, strength, seed: d * 977 + i })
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
    // Cold fronts: a curved band of rain that trails from each low towards the equator and the west, and moves
    // with the low. They cross the oceans and the continents, so Europe, North America, East Asia and the southern
    // oceans get rainy days too.
    for (const p of pressureSystemsAt(t)) {
      if (p.kind !== 'low' || p.born < d || p.born >= d + 1) continue
      if (p.age < 0.12 || p.age > 0.92) continue
      const sgn = p.lat >= 0 ? 1 : -1
      const fade = Math.sin(Math.PI * Math.min(1, (p.age - 0.12) / 0.8))
      const len = 10 + 12 * hash(p.id, 3)
      const m = 5 + Math.floor(len / 3)
      for (let k = 0; k < m; k++) {
        const q = k / (m - 1)
        const j = p.id * 40 + k
        const patchy = hash(p.id, k * 7 + 3)
        if (patchy < 0.15) continue // gaps along the band
        // From just east of the low's centre down to the south-west, bowing east like a real cold front.
        const lat = p.lat - sgn * (2 + q * len)
        const lon = p.lon + 4 - q * len * (0.5 + 0.5 * hash(p.id, 4)) + Math.sin(Math.PI * q) * 5
        out.push({ lon: ((lon + 540) % 360) - 180, lat, size: 1.1 + 1.3 * hash(p.id, k * 13 + 8), strength: fade * (0.45 + 0.55 * patchy) * (1 - 0.3 * q), seed: j })
      }
    }
  }
  return out
}

/** Points for a heat map of the shower cells: each cell is a little cloud of points, strongest in the middle. */
export function rainPoints(cells: RainCell[]): { lon: number; lat: number; w: number }[] {
  const out: { lon: number; lat: number; w: number }[] = []
  for (const c of cells) {
    const n = 6 + Math.floor(14 * c.size)
    for (let j = 0; j < n; j++) {
      const a = hash(c.seed, j * 2 + 1) * 2 * Math.PI
      const r = c.size * Math.sqrt(hash(c.seed, j * 2 + 2))
      out.push({ lon: ((c.lon + r * Math.cos(a) * 1.6 + 540) % 360) - 180, lat: c.lat + r * Math.sin(a), w: c.strength * (1 - (r / c.size) * 0.6) })
    }
  }
  return out
}
