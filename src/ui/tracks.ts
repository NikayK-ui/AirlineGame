import { airport } from '../engine/data'
import { distanceKm, greatCircle } from '../engine/geo'
import { jetCores, rainCellsAt, tropicalStormsAt, type RainCell } from '../engine/winds'

// ---------- the tracks planes fly on the map ----------
// Only for show: flight times and delays come from the engine. Eastbound flights in the mid-latitudes bend towards the
// jet stream to ride it, westbound flights stay out of it, and every flight steers round the shower cells on its way.

type Pt = [number, number]

function bendForWind(pts: Pt[], month: number, km: number): Pt[] {
  const n = pts.length - 1
  if (km < 900) return pts
  const midLat = pts[Math.floor(n / 2)][1]
  const k = Math.cos((midLat * Math.PI) / 180)
  const dLon = (pts[n][0] - pts[0][0]) * k
  const dLat = pts[n][1] - pts[0][1]
  const east = dLon / Math.max(1e-6, Math.hypot(dLon, dLat)) // +1 due east, -1 due west
  if (Math.abs(east) < 0.3) return pts
  const [north, south] = jetCores(month)
  const jet = midLat >= 0 ? north : south
  const gap = jet - midLat
  if (Math.abs(gap) > 25) return pts
  const reach = Math.min(1, km / 5000)
  // East: move towards the core. West: move away from it, most when the route runs close to it.
  const A = east > 0 ? Math.max(-6, Math.min(6, gap * 0.6)) * east * reach : -Math.sign(gap || 1) * Math.max(0, 6 - Math.abs(gap) * 0.25) * -east * reach
  return pts.map(([x, y], i) => [x, y + A * Math.sin((Math.PI * i) / n)])
}

/** Pilots steer round the heavy cores of thunderstorms (cumulonimbus) and fly straight through ordinary rain and snow. A detour is never
 *  more than a small sideways step (about 4.5% of the route, at most ~450 km): if a front is too long, the plane flies
 *  through it. */
const CORE_STRENGTH = 0.45
function avoidShowers(pts: Pt[], cells: RainCell[], km: number): Pt[] {
  const n = pts.length - 1
  const out = pts.map((p) => [p[0], p[1]] as Pt)
  const maxOff = Math.min(4, Math.max(0.6, (km * 0.045) / 111)) // degrees sideways
  for (const c of cells) {
    if (!c.cb || c.strength < CORE_STRENGTH) continue
    const R = c.size * 0.9 + 0.3 // the heart of the cell and a little margin, not the whole cloud
    const k = Math.cos((c.lat * Math.PI) / 180)
    // Find the closest point of the track to the cell; skip cells the track does not touch.
    let best = -1
    let bestD = Infinity
    for (let i = 0; i <= n; i++) {
      const dx = (((out[i][0] - c.lon + 540) % 360) - 180) * k
      const d = Math.hypot(dx, out[i][1] - c.lat)
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    if (bestD >= R || best < 3 || best > n - 3) continue
    // Pass on the side where the track already is (or north when it runs right through the middle).
    const i0 = Math.max(0, best - 1)
    const i1 = Math.min(n, best + 1)
    let tx = (out[i1][0] - out[i0][0]) * k
    let ty = out[i1][1] - out[i0][1]
    const tl = Math.hypot(tx, ty) || 1
    tx /= tl
    ty /= tl
    let nx = -ty
    let ny = tx
    const vx = (((out[best][0] - c.lon + 540) % 360) - 180) * k
    const vy = out[best][1] - c.lat
    if (vx * nx + vy * ny < 0 || (Math.abs(vx * nx + vy * ny) < 0.05 && ny < 0)) {
      nx = -nx
      ny = -ny
    }
    for (let i = 3; i <= n - 3; i++) {
      const px = (((out[i][0] - c.lon + 540) % 360) - 180) * k
      const py = out[i][1] - c.lat
      const along = px * tx + py * ty
      const perp = px * nx + py * ny
      if (Math.abs(along) >= R) continue
      const edge = Math.sqrt(R * R - along * along)
      if (perp >= edge) continue
      const push = edge - perp
      out[i] = [out[i][0] + (nx * push) / k, out[i][1] + ny * push]
    }
  }
  // Never step further aside than maxOff from the planned track.
  for (let i = 0; i <= n; i++) {
    const k = Math.cos((pts[i][1] * Math.PI) / 180)
    const dx = (((out[i][0] - pts[i][0] + 540) % 360) - 180) * k
    const dy = out[i][1] - pts[i][1]
    const d = Math.hypot(dx, dy)
    if (d > maxOff) out[i] = [pts[i][0] + (dx * maxOff) / d / k, pts[i][1] + (dy * maxOff) / d]
  }
  // Smooth the bends so planes turn gently.
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 2; i <= n - 2; i++) {
      out[i] = [(out[i - 1][0] + 2 * out[i][0] + out[i + 1][0]) / 4, (out[i - 1][1] + 2 * out[i][1] + out[i + 1][1]) / 4]
    }
  }
  return out
}

/** A hurricane, typhoon or cyclone is not a shower you can step round: pilots keep well clear of the whole system,
 *  however long the detour. Flights from or to an airport inside the storm fly in it anyway (most are cancelled). */
function avoidStorms(pts: Pt[], storms: { lat: number; lon: number; R: number }[]): Pt[] {
  const n = pts.length - 1
  let out = pts
  for (const c of storms) {
    const R = c.R * 1.35 // eyewall and the inner bands, plus a margin
    const k = Math.cos((c.lat * Math.PI) / 180)
    const dist = (p: Pt) => Math.hypot((((p[0] - c.lon + 540) % 360) - 180) * k, p[1] - c.lat)
    if (dist(out[0]) < c.R || dist(out[n]) < c.R) continue
    let best = 0
    for (let i = 1; i <= n; i++) if (dist(out[i]) < dist(out[best])) best = i
    if (dist(out[best]) >= R) continue
    // Go round on the side where the track already is.
    const i0 = Math.max(0, best - 1)
    const i1 = Math.min(n, best + 1)
    let tx = (out[i1][0] - out[i0][0]) * k
    let ty = out[i1][1] - out[i0][1]
    const tl = Math.hypot(tx, ty) || 1
    tx /= tl
    ty /= tl
    let nx = -ty
    let ny = tx
    const vx = (((out[best][0] - c.lon + 540) % 360) - 180) * k
    const vy = out[best][1] - c.lat
    if (vx * nx + vy * ny < 0) {
      nx = -nx
      ny = -ny
    }
    out = out.map((p, i) => {
      if (i === 0 || i === n) return p
      const px = (((p[0] - c.lon + 540) % 360) - 180) * k
      const py = p[1] - c.lat
      const along = px * tx + py * ty
      const perp = px * nx + py * ny
      const reach = R * 1.6 // start turning away well before the storm
      if (Math.abs(along) >= reach) return p
      const edge = Math.sqrt(Math.max(0, R * R - Math.min(R, Math.abs(along)) ** 2)) * 0.5 + R * 0.5 * Math.cos(((Math.PI / 2) * Math.abs(along)) / reach)
      if (perp >= edge) return p
      const push = edge - perp
      return [p[0] + (nx * push) / k, p[1] + ny * push] as Pt
    })
  }
  return out
}

const cache = new Map<string, { at: number; day: number; pts: Pt[] }>()
let cellCache = { at: 0, cells: [] as RainCell[] }

/** The track from one airport to the other right now, in the direction of flight. */
export function flightTrack(from: string, to: string, day: number, t: number, showers: boolean): Pt[] {
  const key = from + '>' + to + (showers ? '' : '!')
  const now = Date.now()
  const hit = cache.get(key)
  if (hit && hit.day === day && now - hit.at < 20_000) return hit.pts
  if (now - cellCache.at > 10_000) cellCache = { at: now, cells: rainCellsAt(t).filter((c) => c.strength > 0.35) }
  const a = airport(from)
  const b = airport(to)
  const km = distanceKm(a.lat, a.lon, b.lat, b.lon)
  const month = Math.min(11, Math.floor(((day % 365) + 365) % 365 / 30.42))
  let pts = greatCircle(a.lat, a.lon, b.lat, b.lon, 80) as Pt[]
  pts = bendForWind(pts, month, km)
  pts = avoidStorms(pts, tropicalStormsAt(t))
  if (showers) pts = avoidShowers(pts, cellCache.cells, km)
  cache.set(key, { at: now, day, pts })
  return pts
}

/** A point part-way along a track, with the heading there. */
export function alongTrack(pts: Pt[], f: number): { at: Pt; bearing: number } {
  const x = Math.max(0, Math.min(1, f)) * (pts.length - 1)
  const i = Math.min(pts.length - 2, Math.floor(x))
  const u = x - i
  const [x1, y1] = pts[i]
  const [x2, y2] = pts[i + 1]
  const k = Math.cos((y1 * Math.PI) / 180)
  return { at: [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u], bearing: (Math.atan2((x2 - x1) * k, y2 - y1) * 180) / Math.PI }
}
