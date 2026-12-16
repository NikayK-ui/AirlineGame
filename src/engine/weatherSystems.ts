import { AIRPORTS } from './data'
import type { PressureSystem, RainCell } from './winds'

// ---------- weather systems: lows along the real storm tracks, their fronts, and showers without a front ----------
// Sources (see the plan): lows are born where they are born in the real world (east coasts with warm sea currents, the
// lee of mountain ranges, the Mediterranean, the Southern Ocean), each region with its own season and track. A low
// lives through stages: an open wave with a warm front and a cold front, then an occlusion that curls round the
// centre, then it fills up and only showers are left. Every low is different: deep or shallow, long or short fronts,
// a few bring almost nothing. Showers also form without fronts: behind cold fronts over the sea, afternoon thunder
// over land (by local solar time), night-time storm complexes, polar lows and lake-effect snow.

export function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x27d4eb2f, 0xc2b2ae35)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  return (h >>> 0) / 4294967296
}

const wrap = (lon: number) => ((lon + 540) % 360) - 180
const monthOfDoy = (doy: number) => Math.min(11, Math.floor(doy / 30.42))
const W = (...m: number[]) => m
const ALL = W(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1)
const WINTER_N = W(1, 1, 0.9, 0.6, 0.35, 0.2, 0.15, 0.2, 0.4, 0.7, 0.9, 1)

interface Genesis {
  name: string
  lon: [number, number]
  lat: [number, number]
  months: number[] // weight per month, January first
  perDay: number // lows born per day at the peak of the season
  drift: [number, number] // degrees per day east and poleward
  life: [number, number] // days
  dry?: number // share of lows that bring (almost) no rain
}

/** Where lows are born, with season and track. */
const GENESIS: Genesis[] = [
  // North Atlantic
  { name: 'hatteras', lon: [-78, -64], lat: [33, 42], months: WINTER_N, perDay: 0.45, drift: [11, 1.7], life: [3.5, 6] },
  { name: 'iceland', lon: [-42, -22], lat: [55, 63], months: WINTER_N, perDay: 0.22, drift: [4, 0.6], life: [3, 6] },
  { name: 'eastCanada', lon: [-82, -60], lat: [50, 58], months: W(0.3, 0.3, 0.4, 0.6, 0.9, 1, 1, 1, 0.8, 0.5, 0.3, 0.3), perDay: 0.3, drift: [9, 0.6], life: [3, 5] },
  { name: 'gulfMexico', lon: [-96, -86], lat: [25, 29], months: W(1, 1, 0.8, 0.4, 0.1, 0, 0, 0, 0.1, 0.3, 0.7, 1), perDay: 0.12, drift: [9, 2.2], life: [2.5, 4] },
  // North America, behind the Rockies
  { name: 'colorado', lon: [-106, -101], lat: [35, 40], months: W(1, 1, 1, 1, 0.8, 0.5, 0.2, 0.2, 0.4, 0.7, 0.9, 1), perDay: 0.25, drift: [8, 1.3], life: [3, 5] },
  { name: 'alberta', lon: [-116, -110], lat: [49, 54], months: W(1, 1, 0.8, 0.4, 0.2, 0.1, 0.1, 0.1, 0.3, 0.6, 0.9, 1), perDay: 0.3, drift: [15, -0.7], life: [2, 3], dry: 0.35 },
  // North Pacific and East Asia
  { name: 'northPacific', lon: [150, 178], lat: [38, 48], months: W(1, 1, 1, 0.8, 0.5, 0.3, 0.3, 0.35, 0.5, 0.8, 1, 1), perDay: 0.5, drift: [10, 1.2], life: [3.5, 6] },
  { name: 'japan', lon: [124, 142], lat: [28, 40], months: W(1, 1, 0.9, 0.7, 0.4, 0.2, 0.1, 0.1, 0.2, 0.5, 0.8, 1), perDay: 0.35, drift: [11, 1.6], life: [3, 5] },
  { name: 'gulfAlaska', lon: [-160, -140], lat: [52, 58], months: W(1, 1, 0.8, 0.6, 0.4, 0.3, 0.3, 0.4, 0.7, 1, 1, 1), perDay: 0.15, drift: [3, 0.3], life: [3, 6] },
  { name: 'northChina', lon: [105, 125], lat: [45, 52], months: W(0.3, 0.3, 0.6, 1, 1, 0.9, 0.8, 0.7, 0.5, 0.4, 0.3, 0.3), perDay: 0.2, drift: [8, 0.4], life: [2.5, 4], dry: 0.3 },
  // Mediterranean and North Africa
  { name: 'genoa', lon: [7, 12], lat: [42, 45], months: W(1, 1, 0.9, 0.7, 0.4, 0.2, 0.1, 0.1, 0.3, 0.6, 0.9, 1), perDay: 0.2, drift: [5, -0.4], life: [2, 4] },
  { name: 'cyprus', lon: [30, 36], lat: [33, 36], months: W(1, 1, 0.8, 0.4, 0.1, 0, 0, 0, 0.1, 0.5, 0.8, 1), perDay: 0.12, drift: [5, 0], life: [2, 3.5] },
  { name: 'iberia', lon: [-10, 0], lat: [37, 43], months: W(0.6, 0.6, 0.7, 0.7, 0.5, 0.2, 0.1, 0.1, 0.3, 0.6, 0.7, 0.6), perDay: 0.08, drift: [6, 0.5], life: [2, 3.5] },
  { name: 'aegeanBlackSea', lon: [22, 40], lat: [37, 44], months: W(1, 1, 0.8, 0.5, 0.2, 0.1, 0, 0, 0.2, 0.6, 0.9, 1), perDay: 0.1, drift: [6, 0.3], life: [2, 3.5] },
  { name: 'sahara', lon: [-5, 10], lat: [28, 34], months: W(0.1, 0.2, 0.6, 1, 1, 0.8, 0.4, 0.3, 0.2, 0.1, 0.1, 0.1), perDay: 0.1, drift: [6, 0.4], life: [2, 3], dry: 0.85 },
  // Southern Hemisphere
  { name: 'andes', lon: [-68, -55], lat: [-42, -32], months: W(0.6, 0.6, 0.7, 0.8, 0.9, 1, 1, 1, 0.9, 0.8, 0.7, 0.6), perDay: 0.35, drift: [10, 1.4], life: [3, 5] },
  { name: 'southAfrica', lon: [25, 40], lat: [-42, -35], months: ALL, perDay: 0.3, drift: [11, 1], life: [3, 5] },
  { name: 'tasman', lon: [150, 160], lat: [-40, -30], months: W(0.5, 0.5, 0.6, 0.8, 1, 1, 1, 1, 0.8, 0.6, 0.5, 0.5), perDay: 0.2, drift: [9, 1.4], life: [3, 5] },
  { name: 'southernOcean', lon: [-180, 180], lat: [-60, -45], months: W(0.85, 0.85, 0.9, 0.95, 1, 1, 1, 1, 1, 0.95, 0.9, 0.85), perDay: 1.6, drift: [12, 0.6], life: [3, 6] },
]

/** Lows that start anywhere along the storm belts, so not everything comes from the same places. */
const BELT_PER_DAY = { winter: 0.5, summer: 0.3 }

/** Blocking highs: a big high that sits still for 5-10 days, mostly in winter. Lows have to go round it. */
const BLOCKS = [
  { name: 'euroAtlantic', lon: [-20, 25] as [number, number], lat: [52, 62] as [number, number], chance: WINTER_N.map((v) => 0.12 + 0.2 * v) },
  { name: 'pacific', lon: [165, 210] as [number, number], lat: [48, 60] as [number, number], chance: WINTER_N.map((v) => 0.1 + 0.18 * v) },
]
const BLOCK_WEEKS = 1.5 // a block holds for 7-10 days

export interface Block {
  lon: number
  lat: number
  radius: number
  strength: number // 0..1
}

/** Blocking highs active at game time t. */
export function blocksAt(t: number): Block[] {
  const out: Block[] = []
  const week = Math.floor(t / 7)
  for (let w = week - 1; w <= week; w++) {
    const doy = (((w * 7) % 365) + 365) % 365
    const month = monthOfDoy(doy)
    BLOCKS.forEach((b, i) => {
      if (hash(w, 8100 + i) >= b.chance[month]) return
      const start = w * 7 + 2 * hash(w, 8200 + i)
      const len = 7 * BLOCK_WEEKS * (0.65 + 0.35 * hash(w, 8300 + i))
      const age = (t - start) / len
      if (age <= 0 || age >= 1) return
      out.push({
        lon: wrap(b.lon[0] + (b.lon[1] - b.lon[0]) * hash(w, 8400 + i)),
        lat: b.lat[0] + (b.lat[1] - b.lat[0]) * hash(w, 8500 + i),
        radius: 14 + 6 * hash(w, 8600 + i),
        strength: Math.sin(Math.PI * age) ** 0.5,
      })
    })
  }
  return out
}

/** How much a block stands in the way at a place: 0 = none, 1 = in the heart of it. */
function blockedAt(blocks: Block[], lon: number, lat: number): number {
  let v = 0
  for (const b of blocks) {
    const dx = wrap(lon - b.lon) * Math.cos((lat * Math.PI) / 180)
    const r = Math.hypot(dx, lat - b.lat) / b.radius
    if (r < 1.3) v = Math.max(v, b.strength * Math.max(0, 1 - r * r * 0.6))
  }
  return v
}

export interface Low extends PressureSystem {
  depth: number // 0.3..1.2: how deep the low is, how much rain its fronts bring
  dry: boolean
  front: number // length scale of the fronts, degrees
  bow: number // how much the cold front bows
  gaps: number // share of gaps along the fronts
  sgn: number // 1 north, -1 south
}

const pressCache = { t: NaN, list: [] as PressureSystem[] }

/** Lows (with their front settings) and highs at game time t. */
export function pressureSystemsAt(t: number): PressureSystem[] {
  if (Math.abs(pressCache.t - t) < 0.01) return pressCache.list
  const out: PressureSystem[] = []
  const blocks = blocksAt(t)
  const day = Math.floor(t)
  for (let d = day - 7; d <= day; d++) {
    const doy = ((d % 365) + 365) % 365
    const month = monthOfDoy(doy)
    const born: { g: Genesis | null; id: number; north: boolean }[] = []
    GENESIS.forEach((g, gi) => {
      const per = g.perDay * g.months[month]
      const n = Math.floor(per) + (hash(d, 7000 + gi) < per % 1 ? 1 : 0)
      for (let k = 0; k < n; k++) born.push({ g, id: (d + 10000) * 64 + gi * 3 + k, north: g.lat[0] >= 0 })
    })
    for (const north of [true, false]) {
      const winter = north ? WINTER_N[month] : WINTER_N[(month + 6) % 12]
      const per = BELT_PER_DAY.summer + (BELT_PER_DAY.winter - BELT_PER_DAY.summer) * winter
      const n = Math.floor(per) + (hash(d, 7050 + (north ? 1 : 2)) < per % 1 ? 1 : 0)
      for (let k = 0; k < n; k++) born.push({ g: null, id: (d + 10000) * 64 + 60 + (north ? 0 : 2) + k, north })
    }
    for (const b of born) {
      const id = b.id
      const g = b.g
      const sgn = b.north ? 1 : -1
      const life = g ? g.life[0] + (g.life[1] - g.life[0]) * hash(id, 2) : 3 + 2.5 * hash(id, 2)
      const start = d + hash(id, 1)
      const age = (t - start) / life
      if (age <= 0 || age >= 1) continue
      let lon = g ? g.lon[0] + (g.lon[1] - g.lon[0]) * hash(id, 5) : -180 + 360 * hash(id, 5)
      let lat = g ? g.lat[0] + (g.lat[1] - g.lat[0]) * hash(id, 6) : sgn * (42 + 16 * hash(id, 6))
      const [de, dp] = g ? g.drift : [9, 1.2]
      const dt = t - start
      // Some lows move fast, others crawl; a block slows them and pushes them towards the pole.
      const pace = 0.7 + 0.6 * hash(id, 9)
      for (let s = 0; s < Math.ceil(dt * 2); s++) {
        const step = Math.min(0.5, dt - s * 0.5)
        const bl = blockedAt(blocks, lon, lat)
        lon += de * pace * step * (1 - 0.7 * bl)
        lat += sgn * (dp + 6 * bl) * step
      }
      lat = Math.max(-75, Math.min(75, lat))
      const grow = Math.sin(Math.PI * age) ** 0.7
      const depth = 0.3 + 0.9 * hash(id, 10) ** 0.8
      const dry = hash(id, 11) < (g?.dry ?? 0.2)
      const low: Low = {
        id, kind: 'low', born: start, age, lon: wrap(lon), lat,
        radius: 6 + 6 * depth * hash(id, 7) + 2,
        speed: grow * (50 + 90 * depth),
        depth, dry, front: 7 + 16 * depth * (0.5 + 0.5 * hash(id, 3)), bow: 2 + 6 * hash(id, 4), gaps: 0.08 + 0.3 * hash(id, 12), sgn,
      }
      out.push(low)
    }
    // Ordinary highs between the lows, as before.
    for (const north of [true, false]) {
      for (let k = 0; k < 2; k++) {
        const id = (d + 10000) * 64 + 50 + (north ? 0 : 4) + k
        if (hash(id, 0) > 0.55) continue
        const start = d + hash(id, 1)
        const life = 4 + 3 * hash(id, 2)
        const age = (t - start) / life
        if (age <= 0 || age >= 1) continue
        const lat0 = 30 + 15 * hash(id, 6)
        out.push({
          id, kind: 'high', born: start, age, lon: wrap(-180 + 360 * hash(id, 5) + 5 * (t - start)), lat: (north ? 1 : -1) * lat0,
          radius: 11 + 6 * hash(id, 7), speed: Math.sin(Math.PI * age) ** 0.7 * (40 + 20 * hash(id, 8)),
        })
      }
    }
  }
  // Blocking highs are big, slow and strong.
  blocks.forEach((b, i) => out.push({ id: 900000 + i, kind: 'high', born: t, age: 0.5, lon: b.lon, lat: b.lat, radius: b.radius, speed: 45 * b.strength }))
  pressCache.t = t
  pressCache.list = out
  return out
}

export const isLow = (p: PressureSystem): p is Low => p.kind === 'low' && 'depth' in p

type Add = (c: RainCell) => void

const inBox = (lon: number, lat: number, b: number[]) => lon >= b[0] && lon <= b[1] && lat >= b[2] && lat <= b[3]
/** Warm sea currents where winter fronts really do bring thunder: the Gulf Stream, the Kuroshio, the Agulhas and the
 *  East Australian Current. Over the rest of the ocean a winter front is mostly heavy rain with only now and then a storm. */
const WARM_SEA = [[-82, -55, 28, 42], [-98, -80, 18, 30], [122, 160, 25, 40], [20, 40, -42, -30], [150, 160, -38, -25]]
/** The Mediterranean: still warm in autumn and winter when cold air comes over it, so that is its thunder season. */
const MED = [[-6, 36, 31, 41.5], [3, 16, 41.5, 45.5]]
/** Land where fronts set off big thunderstorms in summer. */
const SUMMER_LAND = [[-125, -65, 25, 55], [-10, 45, 36, 62], [45, 135, 25, 55], [-70, -45, -40, -20]]

/** Chance that a shower on a front is a real thunderstorm (towering cumulonimbus with lightning), by place and month.
 *  Lightning maps (satellite counts) show that over the open ocean fronts give little lightning, apart from the warm
 *  currents in winter; over land the summer fronts are the stormy ones. */
const isWarmSea = (lon: number, lat: number) => WARM_SEA.some((b) => inBox(lon, lat, b)) || MED.some((b) => inBox(lon, lat, b))

function frontStormChance(lon: number, lat: number, month: number): number {
  const north = lat >= 0
  const summer = north ? WINTER_N[(month + 6) % 12] : WINTER_N[month]
  const winter = 1 - summer
  if (WARM_SEA.some((b) => inBox(lon, lat, b))) return 0.5 + 0.4 * winter
  if (MED.some((b) => inBox(lon, lat, b))) return 0.2 + 0.6 * winter
  if (SUMMER_LAND.some((b) => inBox(lon, lat, b))) return 0.15 + 0.65 * summer
  // Open ocean. The trailing end of a front in the subtropics sits under the high and gives almost no storms.
  if (Math.abs(lat) < 32) return 0.08
  return 0.12 + 0.18 * winter
}

/** The rain of one low: warm front, cold front, occlusion and the showers behind the cold front, by stage. */
export function lowCells(p: Low, t: number, doy: number, add: Add) {
  const { sgn, age, id } = p
  const fade = Math.sin(Math.PI * Math.min(1, age / 0.95)) ** 0.6
  const rain = (p.dry ? 0.25 : 1) * (0.45 + 0.55 * p.depth) * fade
  if (rain < 0.08) return
  // x = degrees east (scaled for latitude), y = degrees towards the pole
  const k = 1 / Math.max(0.35, Math.cos((p.lat * Math.PI) / 180))
  // cb: a towering shower (cold front, showers behind it); the warm front and the occlusion are layered rain
  const put = (x: number, y: number, size: number, strength: number, seed: number, light = false, cb = false) => {
    if (hash(id, seed * 3 + 1) < p.gaps) return
    add({ lon: wrap(p.lon + x * k), lat: p.lat + sgn * y, size, strength: Math.min(1, strength * (light ? 0.6 : 1)), seed: id * 512 + seed, cb })
  }
  const occl = Math.max(0, Math.min(1, (age - 0.35) / 0.4)) // 0 = open wave, 1 = fully occluded
  const L = p.front
  // Triple point: where the cold front meets the warm front. It moves away from the centre as the occlusion grows.
  const tx = 3 + occl * L * 0.35
  const ty = -1 - occl * L * 0.15
  // Occlusion: a band that curls from the triple point round the poleward side of the centre.
  if (occl > 0) {
    const n = 4 + Math.round(6 * occl)
    for (let i = 0; i < n; i++) {
      const q = i / Math.max(1, n - 1)
      const ang = -0.6 + q * (1.5 + 1.4 * occl) * Math.PI // anticlockwise from the south-east (mirror in the south)
      const r = (1 - q * 0.6) * Math.hypot(tx, ty) + 1
      put(r * Math.cos(ang), r * Math.sin(ang), 1 + 0.8 * hash(id, 40 + i), rain * (0.55 + 0.35 * hash(id, 60 + i)), 40 + i)
    }
  }
  if (age < 0.9) {
    // Warm front: a wide band of steady rain running east from the triple point, with a rain shield on its poleward side.
    const lw = L * (0.75 - 0.45 * occl)
    const nw = 3 + Math.round(lw / 3)
    for (let i = 0; i < nw; i++) {
      const q = i / Math.max(1, nw - 1)
      const x = tx + q * lw
      const y = ty - q * lw * 0.3
      put(x, y + 1.2, 1.6 + 1 * hash(id, 80 + i), rain * (0.32 + 0.2 * hash(id, 100 + i)), 80 + i, true)
      if (hash(id, 120 + i) < 0.6) put(x - 1, y + 3.2, 1.8 + 1.2 * hash(id, 140 + i), rain * 0.3, 160 + i, true)
    }
    // Cold front: narrow and fierce, trailing towards the equator and west, bowing east.
    // Only some parts of it are thunderstorms (see frontStormChance); the trailing end towards the subtropics fades.
    const lc = L * (1 - 0.25 * occl)
    const nc = 5 + Math.round(lc / 2.5)
    const month = monthOfDoy(doy)
    for (let i = 0; i < nc; i++) {
      const q = i / Math.max(1, nc - 1)
      const x = tx - q * lc * 0.55 + Math.sin(Math.PI * q) * p.bow
      const y = ty - q * lc
      const lat = p.lat + sgn * y
      const lon = wrap(p.lon + x * k)
      // 0 north of 34 degrees, 1 at 24 degrees; over warm seas the front keeps its strength
      const sub = isWarmSea(lon, lat) ? 0 : Math.max(0, Math.min(1, (34 - Math.abs(lat)) / 10))
      const cb = hash(id, 240 + i) < frontStormChance(lon, lat, month)
      put(x, y, 0.8 + 0.7 * hash(id, 200 + i), rain * (0.55 + 0.45 * hash(id, 220 + i)) * (1 - 0.45 * q) * (1 - 0.55 * sub), 200 + i, false, cb)
    }
  }
  // Behind the cold front: loose showers in the cold air, more in the cold half of the year and over the sea.
  if (age > 0.2) {
    const winterish = sgn > 0 ? WINTER_N[monthOfDoy(doy)] : WINTER_N[(monthOfDoy(doy) + 6) % 12]
    const n = Math.round((4 + 10 * p.depth) * (0.4 + 0.6 * winterish) * (p.dry ? 0.3 : 1) * Math.min(1, (age - 0.2) * 3))
    for (let i = 0; i < n; i++) {
      const born = p.born + 0.2 * (p.age > 0 ? 1 : 0) + hash(id, 300 + i) * 5
      const life = 0.25 + 0.4 * hash(id, 320 + i)
      const a2 = (t - born) / life
      // Each shower lives a few hours; the field of showers keeps renewing itself.
      const cyc = ((a2 % 1) + 1) % 1
      const x = tx - 3 - L * 0.5 * hash(id, 340 + i) - 4 * hash(id, 360 + i)
      const y = ty - L * 0.7 * hash(id, 380 + i) + 2
      // Showers in the cold air: some grow into small storms, most stay ordinary showers.
      const storm = frontStormChance(wrap(p.lon + x * k), p.lat + sgn * y, monthOfDoy(doy))
      put(x, y, 0.45 + 0.5 * hash(id, 400 + i), (0.35 + 0.55 * hash(id, 420 + i)) * Math.sin(Math.PI * cyc) * fade, 300 + i, false, hash(id, 440 + i) < Math.min(0.6, storm * 1.3))
    }
  }
}

// ---------- showers without a front ----------

const LAND = AIRPORTS.filter((a) => a.size === 'L' || a.size === 'M')

/** Local solar hour (0-24) at a longitude for game time t (t's fraction is UTC). */
export function localHour(t: number, lon: number): number {
  return (((t % 1) * 24 + lon / 15) % 24 + 24) % 24
}

/** Chance per land spot per day of afternoon thunder, by latitude and month. */
function thunderChance(lat: number, month: number): number {
  const a = Math.abs(lat)
  const summer = lat >= 0 ? WINTER_N[(month + 6) % 12] : WINTER_N[month]
  if (a < 15) return 0.09
  if (a < 25) return 0.03 + 0.07 * summer
  if (a < 50) return 0.075 * summer ** 2
  if (a < 60) return 0.025 * summer ** 3
  return 0
}

/** Night-time storm complexes: US plains, the Sahel and northern Argentina in their summer. */
const MCS = [
  { lon: [-102, -90], lat: [35, 45], months: [4, 5, 6, 7], n: 1.2 },
  { lon: [-12, 22], lat: [9, 16], months: [5, 6, 7, 8], n: 1.5 },
  { lon: [-66, -57], lat: [-34, -24], months: [10, 11, 0, 1, 2], n: 1 },
]

/** Polar lows: small, fierce winter storms over open water in the far north (and the Sea of Japan). */
const POLAR = [
  { lon: [0, 40], lat: [66, 74], n: 0.35 }, // Norwegian and Barents Sea
  { lon: [-62, -50], lat: [55, 62], n: 0.12 }, // Labrador Sea
  { lon: [-155, -140], lat: [55, 59], n: 0.1 }, // Gulf of Alaska
  { lon: [132, 140], lat: [38, 44], n: 0.15 }, // Sea of Japan
]

/** Lake-effect snow: bands downwind of the Great Lakes and on Japan's west coast, late autumn to winter. */
const LAKE = [
  { from: [-81, 42.3], to: [-78.6, 42.9] }, // Lake Erie to Buffalo
  { from: [-78.2, 43.6], to: [-75.6, 43.6] }, // Lake Ontario to Syracuse and the Tug Hill
  { from: [-87.5, 43.2], to: [-85.6, 43.0] }, // Lake Michigan to western Michigan
  { from: [-88, 47.5], to: [-86.5, 46.5] }, // Lake Superior to the Upper Peninsula
  { from: [-83, 45], to: [-80.8, 44.6] }, // Lake Huron to Ontario
  { from: [135.5, 38.6], to: [139, 37.6] }, // Sea of Japan to Niigata
  { from: [137.5, 37.4], to: [136.7, 36.4] }, // Sea of Japan to Kanazawa
  { from: [139.5, 43.6], to: [141.4, 43.2] }, // Sea of Japan to Sapporo
]
const LAKE_MONTHS = [0.8, 0.6, 0.2, 0, 0, 0, 0, 0, 0, 0.2, 0.7, 1]

/** Showers that belong to no front, born on day d. */
export function looseCells(d: number, t: number, add: Add) {
  const doy = ((d % 365) + 365) % 365
  const month = monthOfDoy(doy)
  // Afternoon thunder over land: grows after noon local time, strongest late afternoon, gone at night.
  const tries = 260
  for (let i = 0; i < tries; i++) {
    const a = LAND[Math.floor(hash(d, 20000 + i) * LAND.length)]
    const boost = a.continent === 'AF' || a.continent === 'SA' ? 2.5 : 1 // few airports there, but the most thunder on Earth
    if (hash(d, 21000 + i) > thunderChance(a.lat, month) * boost * (LAND.length / tries) * 0.6) continue
    const born = d + ((((13 + 2 * hash(d, 22000 + i)) - a.lon / 15) / 24) % 1 + 1) % 1
    const life = 0.13 + 0.17 * hash(d, 23000 + i)
    const age = (t - born) / life
    if (age <= 0 || age >= 1) continue
    const drift = Math.abs(a.lat) < 20 ? -3 : 4
    add({
      lon: wrap(a.lon + (hash(d, 24000 + i) - 0.5) * 3 + drift * (t - born)), lat: a.lat + (hash(d, 25000 + i) - 0.5) * 2.5,
      size: 0.45 + 0.6 * hash(d, 26000 + i), strength: Math.sin(Math.PI * age) * (0.45 + 0.55 * hash(d, 27000 + i)), seed: d * 977 + 30000 + i, cb: true,
    })
  }
  // Night-time storm complexes.
  MCS.forEach((m, mi) => {
    if (!m.months.includes(month)) return
    const n = Math.floor(m.n * 2 * hash(d, 28000 + mi))
    for (let k = 0; k < n; k++) {
      const j = mi * 10 + k
      const lon = m.lon[0] + (m.lon[1] - m.lon[0]) * hash(d, 28100 + j)
      const born = d + ((((20.5 + 2 * hash(d, 28200 + j)) - lon / 15) / 24) % 1 + 1) % 1
      const age = (t - born) / (0.35 + 0.2 * hash(d, 28300 + j))
      if (age <= 0 || age >= 1) continue
      const lat = m.lat[0] + (m.lat[1] - m.lat[0]) * hash(d, 28400 + j)
      for (let c = 0; c < 4; c++) {
        add({ lon: wrap(lon + (c - 1.5) * 0.9 + 5 * (t - born)), lat: lat + (hash(j, c) - 0.5) * 1.5, size: 1 + 0.6 * hash(d, 28500 + j * 4 + c), strength: Math.sin(Math.PI * age) * (0.65 + 0.35 * hash(d, 28600 + j * 4 + c)), seed: d * 977 + 31000 + j * 4 + c, cb: true })
      }
    }
  })
  // Polar lows in winter: a small spiral of fierce snow showers.
  const winterN = WINTER_N[month]
  POLAR.forEach((pl, pi) => {
    const per = pl.n * winterN * winterN
    if (hash(d, 29000 + pi) > per) return
    const born = d + hash(d, 29100 + pi)
    const age = (t - born) / (1 + hash(d, 29200 + pi))
    if (age <= 0 || age >= 1) return
    const lon = pl.lon[0] + (pl.lon[1] - pl.lon[0]) * hash(d, 29300 + pi)
    const lat = pl.lat[0] + (pl.lat[1] - pl.lat[0]) * hash(d, 29400 + pi) - 2 * (t - born)
    const k = 1 / Math.cos((lat * Math.PI) / 180)
    for (let c = 0; c < 8; c++) {
      const ang = c * 0.9
      const r = 0.6 + c * 0.25
      add({ lon: wrap(lon + r * Math.cos(ang) * k), lat: lat + r * Math.sin(ang), size: 0.5 + 0.3 * hash(pi, c), strength: Math.sin(Math.PI * age) * (0.6 + 0.4 * hash(d, 29500 + c)), seed: d * 977 + 32000 + pi * 10 + c, snow: true, cb: true })
    }
  })
  // Lake-effect snow: narrow bands that hold for most of a day after cold air comes in.
  const lm = LAKE_MONTHS[month]
  if (lm > 0) {
    LAKE.forEach((l, li) => {
      if (hash(d, 29600 + li) > 0.45 * lm) return
      const born = d + 0.6 * hash(d, 29700 + li)
      const age = (t - born) / (0.6 + 0.5 * hash(d, 29800 + li))
      if (age <= 0 || age >= 1) return
      const n = 6
      const wob = (hash(d, 29900 + li) - 0.5) * 0.6
      for (let c = 0; c < n; c++) {
        const q = c / (n - 1)
        add({
          lon: l.from[0] + (l.to[0] - l.from[0]) * q, lat: l.from[1] + (l.to[1] - l.from[1]) * q + wob * Math.sin(Math.PI * q),
          size: 0.35 + 0.15 * hash(li, c), strength: Math.sin(Math.PI * age) * (0.55 + 0.4 * q), seed: d * 977 + 33000 + li * 10 + c, snow: true,
        })
      }
    })
  }
}

// ---------- rain or snow ----------

/** Latitude poleward of which precipitation falls as snow in the heart of winter, by region (northern hemisphere). */
function winterSnowLat(lon: number): number {
  if (lon >= -125 && lon < -100) return 40 // Rockies and the west
  if (lon >= -100 && lon < -65) return 38 // central and eastern North America
  if (lon >= -65 && lon < -10) return 55 // the Atlantic
  if (lon >= -10 && lon < 15) return 47 // western and central Europe
  if (lon >= 15 && lon < 60) return 43 // eastern Europe, Turkey, the Caucasus
  if (lon >= 60 && lon < 120) return 36 // Central Asia and China
  if (lon >= 120 && lon < 150) return 37 // Korea, Japan
  return 52 // the North Pacific
}

/** Whether a shower at this place and day of the year is snow. Mountains and cold air vary it a little per cell. */
export function snowAt(lon: number, lat: number, doy: number, jitter: number): boolean {
  const north = lat >= 0
  const winter = (1 + Math.cos((2 * Math.PI * (doy - (north ? 20 : 202))) / 365)) / 2 // 1 at the end of January (July south)
  const cold = north ? winterSnowLat(lon) : 52
  const line = 72 - winter ** 1.5 * (72 - cold) + (jitter - 0.5) * 6
  return Math.abs(lat) >= line
}
