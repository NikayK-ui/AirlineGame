// A schematic airport: the real runways (OurAirports) and a made-up terminal, aprons and taxiways that differ per
// airport. All in metres around the airport, x to the east and y to the north.

export type P = [number, number]
export type Poly = P[]

export interface Runway {
  a: P
  b: P
  w: number
  ids: [string, string]
  len: number
  dir: P // unit vector a -> b
  /** Taxiway beside the runway (terminal side): points beside a, at 0.4, 0.6, beside b. */
  tw: [P, P, P, P]
  /** From the taxiway to the apron lane (around the terminal when the runway lies behind it). */
  link: P[]
}

export interface Gate {
  stand: P // nose position when parked
  nose: number // compass heading of the nose when parked
  /** From the stand back to the apron lane: pushback point, then on to the lane. */
  out: P[]
  big: boolean
  /** A gate at your own terminal. */
  own?: boolean
  /** Painted on the apron: the stand box (red/white safety line) and the yellow lead-in line. */
  box?: Poly
  lead?: [P, P]
  /** The passenger bridge from the building to the front door. */
  bridge?: Poly
  /** Stop bar where the nose wheel stops. */
  stop?: [P, P]
}

/** What has been built at the airport (by you or, for runways and winter service, by anyone). */
export interface AirportWorks {
  runwayBonus: number // metres added to the main runway
  extraRunways: number
  terminal: boolean // your own terminal
  lounge: number // 0..3
  winter: boolean
  mro: boolean
  kitchen: boolean
  /** Works under way: drawn as a building site. */
  building: string[]
  /** Your colour, on your own buildings. */
  color: string
}

export interface Site {
  kind: string
  poly: Poly
  /** Being built (a building site) or ready. */
  ready: boolean
  color?: string
  height: number
  /** Sites that move together when their spot is taken (depot + de-icing pad, hangar + apron). */
  group?: string
  /** Fuel farm: the storage tanks (centre, radius). */
  tanks?: { c: P; r: number }[]
  /** Parking spots for freighters on the cargo apron (nose position and heading, as at a gate). */
  stands?: { p: P; h: number }[]
}

export interface Layout {
  runways: Runway[]
  buildings: Poly[]
  aprons: Poly[]
  taxiways: [P, P][]
  lane: [P, P]
  gates: Gate[]
  extras: { tower: P; parking: Poly; links: [P, P][]; towerStyle: number }
  /** Upgrades: own terminal roof, lounge, hangar, winter depot and de-icing pad, kitchen, building sites. */
  sites: Site[]
  /** Where the snow ploughs and catering trucks park. */
  vehicles: { p: P; h: number; color: string; kind: 'plough' | 'catering' | 'fuel' | 'tender'; group?: string }[]
  /** Landside: trees (centre, crown radius) and roads. */
  trees: { p: P; r: number; wood?: boolean }[]
  roads: [P, P][]
  /** Airside service lanes from facilities to the taxiways and aprons (vehicles only). */
  service: [P, P][]
  /** Parked cars on the car park and the top deck of the garage (y = height). */
  cars: { p: P; h: number; color: string; y: number }[]
  /** Ponds and ditches round the field. */
  water: Poly[]
  ditches: [P, P][]
  /** Fence round the airfield, farmland and woods outside it, and a village along the access road. */
  fence: P[]
  /** Mowed runway strips (lighter grass) along each runway. */
  strips: Poly[]
  fields: { poly: Poly; kind: 'grass' | 'crop' | 'wheat' | 'soil' | 'wood' | 'rape' }[]
  houses: { p: P; h: number; w: number; d: number; tall: number; roof: string }[]
  /** Runway extension (metres at the far end) on the main runway. */
  extension?: [P, P]
  bounds: [number, number, number, number] // minX, minY, maxX, maxY
  /** The terminal area, where the default view starts. */
  focus: [number, number, number, number]
  style: string
}

const nearestRoad = (p: P, roads: [P, P][]) => Math.min(...roads.map(([a, b]) => dist(p, closestOnSegment(p, a, b))))

/** Ground for road building: a 15 m grid with a cost per cell (Infinity = cannot pass). */
class RoadGrid {
  readonly S = 15
  readonly nx: number
  readonly ny: number
  readonly c: Float32Array
  readonly x0: number
  readonly y0: number
  constructor(x0: number, y0: number, x1: number, y1: number) {
    this.x0 = x0
    this.y0 = y0
    this.nx = Math.ceil((x1 - x0) / this.S) + 1
    this.ny = Math.ceil((y1 - y0) / this.S) + 1
    this.c = new Float32Array(this.nx * this.ny).fill(1)
  }
  pt(k: number): P {
    return [this.x0 + (k % this.nx) * this.S, this.y0 + Math.floor(k / this.nx) * this.S]
  }
  at(p: P): number {
    const i = Math.round((p[0] - this.x0) / this.S)
    const j = Math.round((p[1] - this.y0) / this.S)
    return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? -1 : j * this.nx + i
  }
  cost(p: P): number {
    const k = this.at(p)
    return k < 0 ? Infinity : this.c[k]
  }
  /** Visit every cell within r of a segment. */
  near(a: P, b: P, r: number, f: (k: number) => void) {
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r - this.x0) / this.S))
    const i1 = Math.min(this.nx - 1, Math.ceil((Math.max(a[0], b[0]) + r - this.x0) / this.S))
    const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r - this.y0) / this.S))
    const j1 = Math.min(this.ny - 1, Math.ceil((Math.max(a[1], b[1]) + r - this.y0) / this.S))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * this.nx + i
        if (dist(this.pt(k), closestOnSegment(this.pt(k), a, b)) < r) f(k)
      }
  }
  segment(a: P, b: P, r: number, v: number) {
    this.near(a, b, r, (k) => (this.c[k] = Math.max(this.c[k], v)))
  }
  poly(q: Poly, margin: number) {
    const xs = q.map((p) => p[0])
    const ys = q.map((p) => p[1])
    this.near([Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)], margin + this.S, (k) => {
      const p = this.pt(k)
      if (inPoly(p, q) || q.some((x, i) => dist(p, closestOnSegment(p, x, q[(i + 1) % q.length])) < margin)) this.c[k] = Infinity
    })
  }
}

/** Shortest road (A* on the grid) from a point to any of the target segments; straightened where the ground is clear. */
function routeRoad(g: RoadGrid, from: P, targets: [P, P][]): P[] | null {
  const goal = new Uint8Array(g.c.length)
  for (const [a, b] of targets) g.near(a, b, 10, (k) => (goal[k] = 1))
  const s0 = g.at(from)
  if (s0 < 0 || g.c[s0] === Infinity) return null
  let best = Infinity
  let aim: P = from
  for (const [a, b] of targets) {
    const q = closestOnSegment(from, a, b)
    if (dist(from, q) < best) {
      best = dist(from, q)
      aim = q
    }
  }
  const h = (k: number) => dist(g.pt(k), aim)
  const gs = new Float32Array(g.c.length).fill(Infinity)
  const came = new Int32Array(g.c.length).fill(-1)
  // Binary heap of [f, cell]; a cell popped a second time is skipped.
  const heap: [number, number][] = [[h(s0), s0]]
  const done = new Uint8Array(g.c.length)
  gs[s0] = 0
  let end = -1
  let steps = 0
  const push = (k: number, fk: number) => {
    heap.push([fk, k])
    for (let n = heap.length - 1; n > 0; ) {
      const p = (n - 1) >> 1
      if (heap[p][0] <= heap[n][0]) break
      ;[heap[n], heap[p]] = [heap[p], heap[n]]
      n = p
    }
  }
  const pop = () => {
    const top = heap[0][1]
    const last = heap.pop()!
    if (heap.length) {
      heap[0] = last
      for (let n = 0; ; ) {
        const l = 2 * n + 1
        const r = l + 1
        let m = n
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r
        if (m === n) break
        ;[heap[n], heap[m]] = [heap[m], heap[n]]
        n = m
      }
    }
    return top
  }
  while (heap.length && steps++ < 400000) {
    const k = pop()
    if (done[k]) continue
    done[k] = 1
    if (goal[k]) {
      end = k
      break
    }
    const i = k % g.nx
    const j = (k - i) / g.nx
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue
        const ni = i + di
        const nj = j + dj
        if (ni < 0 || nj < 0 || ni >= g.nx || nj >= g.ny) continue
        const nk = nj * g.nx + ni
        const c = g.c[nk]
        if (c === Infinity) continue
        const ng = gs[k] + (di && dj ? Math.SQRT2 : 1) * g.S * c
        if (ng >= gs[nk]) continue
        gs[nk] = ng
        came[nk] = k
        push(nk, ng + h(nk))
      }
  }
  if (end < 0) return null
  const cells: P[] = []
  for (let k = end; k >= 0; k = came[k]) cells.unshift(g.pt(k))
  cells[0] = from
  // Join the network exactly, then cut corners where the straight line stays on clear ground.
  const tail = cells[cells.length - 1]
  const [a0, b0] = targets.reduce((m, r) => (dist(tail, closestOnSegment(tail, r[0], r[1])) < dist(tail, closestOnSegment(tail, m[0], m[1])) ? r : m))
  cells.push(closestOnSegment(tail, a0, b0))
  const clear = (a: P, b: P) => {
    const n = Math.ceil(dist(a, b) / 5)
    for (let q = 1; q < n; q++) if (g.cost(lerp(a, b, q / n)) !== 1) return false
    return true
  }
  const out: P[] = [cells[0]]
  let i = 0
  while (i < cells.length - 1) {
    let j = cells.length - 1
    while (j > i + 1 && !clear(cells[i], cells[j])) j--
    out.push(cells[j])
    i = j
  }
  return out
}

export type RunwayData = [number, number, [number, number, number, number, number, string, string][]]

// ---------- small vector helpers ----------
const add = (p: P, q: P): P => [p[0] + q[0], p[1] + q[1]]
const sub = (p: P, q: P): P => [p[0] - q[0], p[1] - q[1]]
const mul = (p: P, k: number): P => [p[0] * k, p[1] * k]
const dot = (p: P, q: P) => p[0] * q[0] + p[1] * q[1]
const len = (p: P) => Math.hypot(p[0], p[1])
const lerp = (p: P, q: P, t: number): P => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
export const dist = (p: P, q: P) => len(sub(p, q))
/** Compass heading (0 = north, 90 = east) of a direction. */
export const headingOf = (d: P) => ((Math.atan2(d[0], d[1]) * 180) / Math.PI + 360) % 360

function closestOnSegment(p: P, a: P, b: P): P {
  const ab = sub(b, a)
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / Math.max(1e-9, dot(ab, ab))))
  return lerp(a, b, t)
}

function segDist(a: P, b: P, c: P, d: P): number {
  const cross = (o: P, p: P, q: P) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])
  const d1 = cross(a, b, c)
  const d2 = cross(a, b, d)
  const d3 = cross(c, d, a)
  const d4 = cross(c, d, b)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0
  return Math.min(dist(a, closestOnSegment(a, c, d)), dist(b, closestOnSegment(b, c, d)), dist(c, closestOnSegment(c, a, b)), dist(d, closestOnSegment(d, a, b)))
}

function inPoly(p: P, poly: Poly): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Does the polygon come within r of the segment a-b? */
function polyNearSeg(poly: Poly, a: P, b: P, r: number): boolean {
  if (inPoly(a, poly) || inPoly(b, poly)) return true
  for (let i = 0; i < poly.length; i++) if (segDist(poly[i], poly[(i + 1) % poly.length], a, b) < r) return true
  return false
}

function polysTouch(p: Poly, q: Poly, r: number): boolean {
  if (p.some((x) => inPoly(x, q)) || q.some((x) => inPoly(x, p))) return true
  for (let i = 0; i < q.length; i++) if (polyNearSeg(p, q[i], q[(i + 1) % q.length], r)) return true
  return false
}

function box(pts: P[], pad: number): [number, number, number, number] {
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad]
}

export function rng(seed: string) {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let a = h >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Planes are drawn a little bigger than real, so you can see them; the stands are sized for it. */
export const PLANE_SCALE = 1.3

const TOWERS: Record<string, number> = { AMS: 0, ATL: 1, SFO: 2, SIN: 3 }

/** Builds the layout. `big` = a large airport (more gates, piers, satellites). */
export function buildLayout(iata: string, data: RunwayData | undefined, big: boolean, works?: AirportWorks): Layout {
  const rand = rng('ap:' + iata)
  const [lat0, lon0] = data ?? [0, 0]
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180)
  const ky = 110540
  const xy = (lat: number, lon: number): P => [(lon - lon0) * kx, (lat - lat0) * ky]
  let raw = (data?.[2] ?? []).map(([la1, lo1, la2, lo2, w, i1, i2]) => ({ a: xy(la1, lo1), b: xy(la2, lo2), w, ids: [i1, i2] as [string, string] }))
  if (!raw.length) {
    // No runway known: one made-up runway in a direction of its own.
    const h = Math.floor(rand() * 18) * 10
    const d: P = [Math.sin((h * Math.PI) / 180), Math.cos((h * Math.PI) / 180)]
    const L = big ? 3200 : 2200
    const n = String(Math.round(h / 10) || 36).padStart(2, '0')
    raw = [{ a: mul(d, -L / 2), b: mul(d, L / 2), w: 45, ids: [n, String(Math.round(((h + 180) % 360) / 10) || 36).padStart(2, '0')] }]
  }
  // The terminal lies along the longest runway, as close to the middle of all runways as it fits without
  // touching one.
  const main = raw.reduce((m, r) => (dist(r.a, r.b) > dist(m.a, m.b) ? r : m), raw[0])
  const sites: Site[] = []
  let extension: [P, P] | undefined
  {
    const d0 = mul(sub(main.b, main.a), 1 / dist(main.a, main.b))
    if (works?.runwayBonus) {
      const old = main.b
      main.b = add(main.b, mul(d0, works.runwayBonus))
      extension = [old, main.b]
    }
    if (works?.building.includes('runway')) {
      const n0: P = [-d0[1], d0[0]]
      const a = main.b
      const b = add(main.b, mul(d0, 500))
      sites.push({ kind: 'runway', ready: false, height: 0, poly: [add(a, mul(n0, 35)), add(b, mul(n0, 35)), add(b, mul(n0, -35)), add(a, mul(n0, -35))] })
    }
  }
  const U: P = mul(sub(main.b, main.a), 1 / dist(main.a, main.b))
  const N0: P = [-U[1], U[0]]
  const hU = headingOf(U)
  const styles = big ? ['piers', 'piers', 'satellite', 'u', 'linear'] : ['linear', 'linear', 'u', 'piers']
  const style = styles[Math.floor(rand() * styles.length)]
  const G = big ? 16 + Math.floor(rand() * 22) : 4 + Math.floor(rand() * 9)
  const bDepth = 60 + rand() * 70
  const bigFace = big && rand() < 0.6
  const kPiers = style === 'satellite' ? 2 + Math.floor(rand() * 2) : big ? 3 + Math.floor(rand() * 3) : 2
  const park = [160 + rand() * 120, 160 + rand() * 120, 110 + rand() * 80]
  const sp = big ? 120 : 100 // gate spacing
  // Stands fit the longest plane as drawn, and the lane behind them leaves room for a jumbo's wing as it taxis past.
  const standLen = 76 * PLANE_SCALE + 12
  const wingRoom = 34 * PLANE_SCALE + 15
  const vLane = 330

  const terminal = (C: P, N: P) => {
    const at = (u: number, v: number): P => add(add(C, mul(U, u)), mul(N, v))
    const hN = headingOf(N)
    const gates: Gate[] = []
    const buildings: Poly[] = []
    const links: [P, P][] = []
    const rect = (u0: number, u1: number, v0: number, v1: number): Poly => [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
    let uMin = 0
    let uMax = 0
    let vTop = vLane + 200
    let apronTop = vTop
    if (style === 'linear' || style === 'u') {
      const n = style === 'u' ? Math.max(2, Math.round(G * 0.6)) : G
      // U: the two end piers reach towards the apron, so the face lies further back to keep their tips clear of the lane.
      const per = Math.max(1, Math.round((G - n) / 2))
      const pierLen = per * sp + 20
      const vFace = vLane + standLen + wingRoom + (style === 'u' ? pierLen : 0)
      const w = n * sp
      const u0 = -w / 2
      for (let i = 0; i < n; i++) {
        const u = u0 + (i + 0.5) * sp
        gates.push({ stand: at(u, vFace - 8), nose: hN, out: [at(u, vLane + 25), at(u, vLane)], big: bigFace })
      }
      buildings.push(rect(u0 - 30, u0 + w + 30, vFace, vFace + bDepth))
      uMin = u0 - 30
      uMax = u0 + w + 30
      vTop = vFace + bDepth
      apronTop = vFace
      if (style === 'u') {
        // Two short piers at the ends, with gates on their outer side (so their tails stay off the face gates).
        const pu0 = (uc: number, side: number) => uc + side * (22 + 8 + standLen + wingRoom)
        for (const side of [-1, 1]) {
          const uc = side < 0 ? u0 - 30 - 22 : u0 + w + 30 + 22
          buildings.push(rect(uc - 22, uc + 22, vFace - pierLen, vFace + 4))
          for (let j = 0; j < per; j++) {
            const v = vFace - pierLen + (j + 0.5) * sp
            const su = uc + side * (22 + 8)
            const pu = uc + side * (22 + 8 + standLen + wingRoom)
            gates.push({ stand: at(su, v), nose: side < 0 ? hU : (hU + 180) % 360, out: [at(pu, v), at(pu, vLane)], big })
          }
          uMin = Math.min(uMin, uc - 40, pu0(uc, side) - 40)
          uMax = Math.max(uMax, uc + 40, pu0(uc, side) + 40)
        }
      }
    } else {
      // Piers out from a main building, or satellites in front of it.
      const k = kPiers
      const per = Math.max(2, Math.ceil(G / k / 2))
      const pierLen = per * sp + 40
      const pitch = 2 * ((style === 'satellite' ? 45 : 22) + 8 + standLen + wingRoom)
      const vTip = vLane + 70
      const vRoot = vTip + pierLen
      const span = (k - 1) * pitch
      const sat = style === 'satellite'
      for (let i = 0; i < k; i++) {
        const uc = -span / 2 + i * pitch
        const half = sat ? 45 : 22
        buildings.push(rect(uc - half, uc + half, vTip, vRoot - (sat ? 90 : 0)))
        if (sat) links.push([at(uc, vRoot - 90), at(uc, vRoot + 60)])
        for (const side of [-1, 1]) {
          for (let j = 0; j < per; j++) {
            const v = vTip + 40 + (j + 0.5) * sp
            const su = uc + side * (half + 8)
            const pu = uc + side * (half + 8 + standLen + wingRoom)
            gates.push({ stand: at(su, v), nose: side < 0 ? hU : (hU + 180) % 360, out: [at(pu, v), at(pu, vLane)], big: big && (sat || (i + j) % 2 === 0) })
          }
        }
      }
      const mainBack = vRoot + (sat ? 60 : 0)
      buildings.push(rect(-span / 2 - 140, span / 2 + 140, mainBack, mainBack + bDepth + 30))
      uMin = -span / 2 - 180
      uMax = span / 2 + 180
      vTop = mainBack + bDepth + 30
      apronTop = mainBack
    }
    const roofs: Site[] = []
    const mainIdx = style === 'linear' || style === 'u' ? 0 : buildings.length - 1
    if (works?.terminal || works?.building.includes('terminal')) {
      // Your own terminal beside the others: a straight building with a few gates of its own.
      const n = big ? 6 : 4
      const vFace = vLane + standLen + wingRoom
      const u0 = uMax + 90
      const w = n * sp
      const poly = rect(u0, u0 + w, vFace, vFace + 70)
      if (works.terminal) {
        for (let i = 0; i < n; i++) {
          const u = u0 + (i + 0.5) * sp
          gates.push({ stand: at(u, vFace - 8), nose: hN, out: [at(u, vLane + 25), at(u, vLane)], big, own: true })
        }
        buildings.push(poly)
        roofs.push({ kind: 'ownTerminal', ready: true, height: 18.5, color: works.color, poly: rect(u0 + 15, u0 + w - 15, vFace + 25, vFace + 45) })
      } else roofs.push({ kind: 'terminal', ready: false, height: 14, poly })
      uMax = u0 + w + 30
      vTop = Math.max(vTop, vFace + 70)
    }
    // A lounge is built inside the terminal: it shows once it is open (no building site on the terminal roof).
    if (works?.lounge) {
      // Lounge: a coloured roof part on the main building, bigger per level.
      const lv = Math.max(1, works.lounge)
      const back = buildings[mainIdx] ?? null
      if (back) {
        const cx = (back[0][0] + back[2][0]) / 2
        const cy = (back[0][1] + back[2][1]) / 2
        const r = 18 + lv * 10
        roofs.push({ kind: 'lounge', ready: true, height: 34, color: works.color, poly: [[cx - r, cy - r * 0.6], [cx + r, cy - r * 0.6], [cx + r, cy + r * 0.6], [cx - r, cy + r * 0.6]] })
      }
    }
    const aprons = [rect(uMin - 60, uMax + 60, vLane - 45, apronTop)]
    const lane: [P, P] = [at(uMin - 40, vLane), at(uMax + 40, vLane)]
    const parking = rect(-park[0], park[1], vTop + 30, vTop + 30 + park[2])
    const tower = at(uMax + 70, vTop - 30)
    return { gates, buildings, aprons, lane, parking, tower, links, roofs, uMin, uMax, vTop, box: [uMin - 150, uMax + 150, 180, vTop + 60 + park[2]] as const, at }
  }

  // Search outwards from the middle of the runways for a spot where the terminal touches no runway.
  let wsum = 0
  let cx = 0
  let cy = 0
  for (const r of raw) {
    const w = dist(r.a, r.b)
    const m = lerp(r.a, r.b, 0.5)
    cx += m[0] * w
    cy += m[1] * w
    wsum += w
  }
  const centre: P = [cx / wsum, cy / wsum]
  const probe = terminal([0, 0], N0)
  const [bu0, bu1, bv0, bv1] = probe.box
  const clear = (C: P, N: P) => {
    for (const r of raw) {
      const L = dist(r.a, r.b)
      const steps = Math.ceil(L / 40)
      const m = 100 + r.w / 2
      for (let i = 0; i <= steps; i++) {
        const q = sub(lerp(r.a, r.b, i / steps), C)
        const u = dot(q, U)
        const v = dot(q, N)
        if (u > bu0 - m && u < bu1 + m && v > bv0 - m && v < bv1 + m) return false
      }
    }
    return true
  }
  let place: { C: P; N: P } | null = null
  const first = rand() < 0.5 ? 1 : -1
  for (let rad = 0; rad <= 6000 && !place; rad += 150) {
    const n = rad === 0 ? 1 : Math.max(8, Math.round(rad / 120))
    for (let i = 0; i < n && !place; i++) {
      const ang = (i / n) * Math.PI * 2
      const C: P = [centre[0] + Math.cos(ang) * rad, centre[1] + Math.sin(ang) * rad]
      for (const sgn of [first, -first]) {
        const N = mul(N0, sgn)
        if (clear(C, N)) {
          place = { C, N }
          break
        }
      }
    }
  }
  place ??= { C: add(lerp(main.a, main.b, 0.5), mul(N0, 200)), N: N0 }
  const term = terminal(place.C, place.N)
  const { gates, buildings, aprons, lane, parking, tower, links } = term
  // Apron paint and passenger bridges per gate.
  for (const g of gates) {
    const hr = (g.nose * Math.PI) / 180
    const d: P = [Math.sin(hr), Math.cos(hr)]
    const sd: P = [d[1], -d[0]]
    const W = (g.big ? sp * 0.95 : sp * 0.9) / 2
    const Lb = standLen + 25
    const pt = (fwd: number, side: number): P => add(add(g.stand, mul(d, fwd)), mul(sd, side))
    g.box = [pt(6, -W), pt(6, W), pt(-Lb, W), pt(-Lb, -W)]
    g.lead = [g.out[0], pt(2, 0)]
    g.stop = [pt(1, -6), pt(1, 6)]
    // From the building face, at an angle back to the door just behind the cockpit on the left side.
    g.bridge = [pt(9, -12), pt(9, -21), pt(-24, -11), pt(-24, -3)]
  }
  const uMid = 0
  const at = term.at

  // ---------- taxiways ----------
  sites.push(...term.roofs)
  const vehicles: Layout['vehicles'] = []
  {
    // Extra runways: parallel to the main one, on the far side from the terminal.
    const N = place.N
    const L = dist(main.a, main.b)
    const digits = (id: string) => id.replace(/[^0-9]/g, '') || id
    const count = (works?.extraRunways ?? 0) + (works?.building.includes('extraRunway') ? 1 : 0)
    // Each new runway goes to the first parallel spot (at least 420 m apart) that crosses no other runway or its
    // taxiways and stays clear of the terminal; with no free spot, the one that crosses the fewest.
    const termPoly: Poly = [at(term.box[0], term.box[2]), at(term.box[1], term.box[2]), at(term.box[1], term.box[3]), at(term.box[0], term.box[3])]
    const others = raw.filter((r) => r !== main)
    const hits = (a: P, b: P) => others.filter((r) => segDist(a, b, r.a, r.b) < r.w / 2 + 240).length + (polyNearSeg(termPoly, a, b, 150) ? 10 : 0)
    let prev = 0
    for (let k = 1; k <= count; k++) {
      let best = prev + 420
      let bestHits = Infinity
      for (let off = prev + 420; off <= prev + 3000; off += 60) {
        const h = hits(add(main.a, mul(N, -off)), add(main.b, mul(N, -off)))
        if (h < bestHits) {
          best = off
          bestHits = h
        }
        if (h === 0) break
      }
      prev = best
      const shift = mul(N, -best)
      const a = add(main.a, shift)
      const b = add(main.b, shift)
      if (k <= (works?.extraRunways ?? 0)) raw.push({ a, b, w: 45, ids: [digits(main.ids[0]), digits(main.ids[1])] })
      else {
        const n0: P = [-U[1], U[0]]
        sites.push({ kind: 'extraRunway', ready: false, height: 0, poly: [add(a, mul(n0, 35)), add(b, mul(n0, 35)), add(b, mul(n0, -35)), add(a, mul(n0, -35))] })
      }
      void L
    }
    const t = term
    if (works?.winter || works?.building.includes('winter')) {
      // Winter service: depot with snow ploughs, and a de-icing pad beside the apron.
      const ready = !!works.winter || false
      sites.push({ kind: 'winterDepot', group: 'winter', ready, height: 12, color: '#fd7e14', poly: [at(t.uMin - 330, vLane + 40), at(t.uMin - 220, vLane + 40), at(t.uMin - 220, vLane + 110), at(t.uMin - 330, vLane + 110)] })
      sites.push({ kind: 'deicing', group: 'winter', ready, height: 0.2, poly: [at(t.uMin - 360, vLane - 40), at(t.uMin - 180, vLane - 40), at(t.uMin - 180, vLane + 25), at(t.uMin - 360, vLane + 25)] })
      // Ploughs parked side by side at the back, nose to the garage doors.
      if (ready) for (let i = 0; i < 4; i++) vehicles.push({ p: at(t.uMin - 300 + i * 14, vLane + 128), h: headingOf(mul(place.N, -1)), color: '#fcc419', kind: 'plough', group: 'winter' })
    }
    if (works?.mro || works?.building.includes('mro')) {
      sites.push({ kind: 'mro', group: 'mro', ready: !!works.mro, height: 32, color: works.color, poly: [at(t.uMax + 160, vLane + 60), at(t.uMax + 400, vLane + 60), at(t.uMax + 400, vLane + 240), at(t.uMax + 160, vLane + 240)] })
      sites.push({ kind: 'mroApron', group: 'mro', ready: true, height: 0.2, poly: [at(t.uMax + 140, vLane - 40), at(t.uMax + 420, vLane - 40), at(t.uMax + 420, vLane + 60), at(t.uMax + 140, vLane + 60)] })
    }
    {
      // Fuel farm at every airport: white tanks inside a low wall, with tank trucks parked beside it.
      const rows = big ? 2 : 1
      const cols = big ? 3 : 2
      const R = big ? 15 : 10
      const pitch = R * 2 + 14
      const W = cols * pitch + 20
      const H = rows * pitch + 20
      const u0 = t.uMax + 200
      const v0 = t.vTop + 40
      const tanks: { c: P; r: number }[] = []
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) tanks.push({ c: at(u0 + 10 + pitch * (j + 0.5), v0 + 10 + pitch * (i + 0.5)), r: R })
      sites.push({ kind: 'fuelFarm', group: 'fuel', ready: true, height: 1, tanks, poly: [at(u0, v0), at(u0 + W, v0), at(u0 + W, v0 + H), at(u0, v0 + H)] })
      for (let i = 0; i < (big ? 4 : 2); i++) vehicles.push({ p: at(u0 + 12 + i * 7, v0 - 14), h: headingOf(place.N), color: '#ffffff', kind: 'fuel', group: 'fuel' })
    }
    if (works?.kitchen || works?.building.includes('kitchen')) {
      sites.push({ kind: 'kitchen', group: 'kitchen', ready: !!works.kitchen, height: 10, color: works.color, poly: [at(t.uMin - 150, t.vTop + 40), at(t.uMin - 50, t.vTop + 40), at(t.uMin - 50, t.vTop + 100), at(t.uMin - 150, t.vTop + 100)] })
      if (works.kitchen) for (let i = 0; i < 3; i++) vehicles.push({ p: at(t.uMin - 135 + i * 12, t.vTop + 108), h: headingOf(mul(place.N, -1)), color: '#ffffff', kind: 'catering', group: 'kitchen' })
    }
  }
  const T = at(uMid, vLane)
  const taxiways: [P, P][] = [lane]
  const runways: Runway[] = raw.map((r) => {
    const L = dist(r.a, r.b)
    const d: P = mul(sub(r.b, r.a), 1 / L)
    let n: P = [-d[1], d[0]]
    const mid = lerp(r.a, r.b, 0.5)
    if (dot(sub(T, mid), n) < 0) n = mul(n, -1)
    const off = 160 + r.w / 2
    const tw: [P, P, P, P] = [add(r.a, mul(n, off)), add(lerp(r.a, r.b, 0.4), mul(n, off)), add(lerp(r.a, r.b, 0.6), mul(n, off)), add(r.b, mul(n, off))]
    taxiways.push([tw[0], tw[3]], [r.a, tw[0]], [r.b, tw[3]], [lerp(r.a, r.b, 0.4), tw[1]], [lerp(r.a, r.b, 0.6), tw[2]])
    // Towards the apron: from the taxiway point nearest to the apron lane.
    const m = closestOnSegment(T, tw[0], tw[3])
    const um = dot(sub(m, place.C), U)
    const vm = dot(sub(m, place.C), place.N)
    let link: P[]
    if (vm > vLane - 60) {
      // Behind the terminal: taxi round its end instead of through it.
      const uEnd = um < 0 ? term.box[0] : term.box[1]
      const corner = at(uEnd, vm)
      const laneEnd = at(uEnd, vLane)
      link = [m, corner, laneEnd, closestOnSegment(laneEnd, lane[0], lane[1])]
      taxiways.push([lane[um < 0 ? 0 : 1], laneEnd])
    } else link = [m, closestOnSegment(m, lane[0], lane[1])]
    for (let i = 1; i < link.length; i++) taxiways.push([link[i - 1], link[i]])
    return { a: r.a, b: r.b, w: r.w, ids: r.ids, len: L, dir: d, tw, link }
  })

  // Fire station by the middle of the main runway, doors towards the runway, crash tenders ready in front.
  {
    const mr = runways[raw.indexOf(main)]
    let n: P = [-mr.dir[1], mr.dir[0]]
    const mid = lerp(mr.a, mr.b, 0.5)
    if (dot(sub(T, mid), n) < 0) n = mul(n, -1)
    const o1 = 160 + mr.w / 2 + 95
    const half = big ? 45 : 32
    const pt = (u: number, o: number): P => add(add(mid, mul(mr.dir, u)), mul(n, o))
    sites.push({ kind: 'fireStation', group: 'fire', ready: true, height: 9, poly: [pt(-half, o1), pt(half, o1), pt(half, o1 + 45), pt(-half, o1 + 45)] })
    sites.push({ kind: 'fireApron', group: 'fire', ready: true, height: 0.2, poly: [pt(-half, o1 - 32), pt(half, o1 - 32), pt(half, o1), pt(-half, o1)] })
    const k = big ? 3 : 2
    for (let i = 0; i < k; i++) vehicles.push({ p: pt((i - (k - 1) / 2) * 17, o1 - 14), h: headingOf(mul(n, -1)), color: '#e03131', kind: 'tender', group: 'fire' })
  }
  // Cargo area past the end of the apron: freighter stands in front of a long shed; a taxiway joins it to the rest.
  {
    const k = big ? 3 : 2
    const pitch = 115
    const W = k * pitch + 30
    const vF = vLane + standLen + wingRoom
    const cu = term.uMin - 450 - W / 2
    const hN = headingOf(place.N)
    const stands = Array.from({ length: k }, (_, i) => ({ p: at(cu - W / 2 + 15 + pitch * (i + 0.5), vF - 8), h: hN }))
    sites.push({ kind: 'cargoApron', group: 'cargo', ready: true, height: 0.2, stands, poly: [at(cu - W / 2, vLane - 25), at(cu + W / 2, vLane - 25), at(cu + W / 2, vF), at(cu - W / 2, vF)] })
    sites.push({ kind: 'cargo', group: 'cargo', ready: true, height: 14, poly: [at(cu - W / 2 + 10, vF), at(cu + W / 2 - 10, vF), at(cu + W / 2 - 10, vF + 70), at(cu - W / 2 + 10, vF + 70)] })
  }
  // Landside: a parking garage on the far side of the access road, and a hotel beside the terminal.
  {
    const v0 = term.vTop + 30
    sites.push({ kind: 'garage', group: 'garage', ready: true, height: 14, poly: [at(park[1] + 70, v0), at(park[1] + 200, v0), at(park[1] + 200, v0 + 110), at(park[1] + 70, v0 + 110)] })
    sites.push({ kind: 'hotel', group: 'hotel', ready: true, height: 42, poly: [at(-park[0] - 150, v0 + 5), at(-park[0] - 50, v0 + 5), at(-park[0] - 50, v0 + 65), at(-park[0] - 150, v0 + 65)] })
  }

  // Upgrades must not stand on a runway, a taxiway, a building or the apron: move a group that does to the nearest
  // free spot (with its vehicles).
  const solid: Poly[] = [...buildings, ...aprons, parking]
  {
    // Buildings keep their distance; a pad (de-icing, hangar apron) may lie against a taxiway or apron, not on it.
    const blocked = (poly: Poly, pad: boolean) =>
      runways.some((r) => polyNearSeg(poly, r.a, r.b, r.w / 2 + (pad ? 40 : 120))) ||
      taxiways.some(([a, b]) => polyNearSeg(poly, a, b, pad ? 0.5 : 55)) ||
      solid.some((q) => polysTouch(poly, q, pad ? 0.5 : 10))
    // The cargo area goes first: its taxiway is laid at once, so later groups keep clear of it.
    const groups = [...new Set(sites.map((x) => x.group).filter((g): g is string => !!g))].sort((a, b) => +(b === 'cargo') - +(a === 'cargo'))
    for (const g of groups) {
      const mine = sites.filter((x) => x.group === g)
      const free = (d: P) => mine.every((x) => !blocked(x.poly.map((p) => add(p, d)), x.height < 1))
      let shift: P | null = free([0, 0]) ? [0, 0] : null
      for (let rad = 60; rad <= 3000 && !shift; rad += 60) {
        const n = Math.max(8, Math.round(rad / 40))
        for (let i = 0; i < n && !shift; i++) {
          const ang = (i / n) * Math.PI * 2
          const d: P = [Math.cos(ang) * rad, Math.sin(ang) * rad]
          if (free(d)) shift = d
        }
      }
      const d = shift ?? [0, 0]
      for (const x of mine) {
        x.poly = x.poly.map((p) => add(p, d))
        solid.push(x.poly)
      }
      for (const v of vehicles) if (v.group === g) v.p = add(v.p, d)
      for (const x of mine) if (x.tanks) x.tanks = x.tanks.map((k) => ({ c: add(k.c, d), r: k.r }))
      for (const x of mine) if (x.stands) x.stands = x.stands.map((k) => ({ p: add(k.p, d), h: k.h }))
      const ap = mine.find((x) => x.kind === 'cargoApron')
      if (ap) {
        // Shortest straight taxiway from the edge of the cargo apron to the nearest taxiway, crossing no runway or building.
        const walls = [...buildings, ...sites.filter((x) => x.height >= 1 && x.group !== 'cargo').map((x) => x.poly)]
        let best: [P, P] | null = null
        let bd = Infinity
        for (let i = 0; i < ap.poly.length; i++) {
          const a = ap.poly[i]
          const b = ap.poly[(i + 1) % ap.poly.length]
          const n = Math.ceil(dist(a, b) / 10)
          for (let j = 0; j <= n; j++) {
            const e = lerp(a, b, j / n)
            for (const [t0, t1] of taxiways) {
              const q = closestOnSegment(e, t0, t1)
              const dd = dist(e, q)
              if (dd >= bd || dd < 1) continue
              if (runways.some((r) => segDist(e, q, r.a, r.b) < r.w / 2 + 5)) continue
              if (walls.some((w) => polyNearSeg(w, e, q, 20))) continue
              bd = dd
              best = [e, q]
            }
          }
        }
        if (best) taxiways.push(best)
      }
    }
  }

  // Landside: a road along the front of the terminal and out past the car park, with trees on the grass around it.
  const roads: [P, P][] = []
  const service: [P, P][] = []
  const trees: Layout['trees'] = []
  const water: Poly[] = []
  const ditches: [P, P][] = []
  const cars: Layout['cars'] = []
  const fence: P[] = []
  const houses: Layout['houses'] = []
  const fields: Layout['fields'] = []
  {
    const t = term
    const kerbV = t.vTop + 15
    // Roads are a network of their own: they keep clear of taxiways and runways (crossing one only where nothing else
    // is possible) and never join them.
    const nearAir = (p: P, m: number) =>
      runways.some((w) => dist(p, closestOnSegment(p, w.a, w.b)) < w.w / 2 + m) || taxiways.some(([a, b]) => dist(p, closestOnSegment(p, a, b)) < 15 + m)
    {
      // The kerb road in front of the terminal, cut short before it reaches a taxiway.
      const uj = park[1] + 35
      let ua = uj
      let ub = uj
      while (ua > t.box[0] - 60 && !nearAir(at(ua - 10, kerbV), 40)) ua -= 10
      while (ub < t.box[1] + 60 && !nearAir(at(ub + 10, kerbV), 40)) ub += 10
      roads.push([at(ua, kerbV), at(ub, kerbV)])
    }
    roads.push([at(park[1] + 35, kerbV), at(park[1] + 35, t.box[3] + 600)])
    {
      // One grid over the whole field; landside roads cross a taxiway only where nothing else is possible.
      const all = [...runways.flatMap((r) => [r.a, r.b]), ...solid.flat(), ...sites.flatMap((x) => x.poly), ...roads.flat()]
      const gx = all.map((p) => p[0])
      const gy = all.map((p) => p[1])
      const box = [Math.min(...gx) - 900, Math.min(...gy) - 900, Math.max(...gx) + 900, Math.max(...gy) + 900] as const
      const land = new RoadGrid(...box)
      const air = new RoadGrid(...box)
      for (const r of runways) {
        land.segment(r.a, r.b, r.w / 2 + 70, Infinity)
        air.segment(r.a, r.b, r.w / 2 + 70, Infinity)
      }
      for (const [a, b] of taxiways) land.segment(a, b, 38, 400)
      for (const q of solid) land.poly(q, 10)
      const pads = new Set(['mroApron', 'deicing', 'cargoApron', 'fireApron'])
      for (const q of [...buildings, parking, ...sites.filter((x) => !pads.has(x.kind)).map((x) => x.poly)]) air.poly(q, 8)
      const startsOf = (poly: Poly, out: number, g: RoadGrid, targets: [P, P][]) => {
        const c: P = mul(poly.reduce((v, p) => add(v, p), [0, 0] as P), 1 / poly.length)
        return poly
          .map((p, i) => lerp(p, poly[(i + 1) % poly.length], 0.5))
          .map((m) => add(m, mul(sub(m, c), out / Math.max(1, dist(m, c)))))
          .filter((p) => g.cost(p) < Infinity)
          .sort((a, b) => nearestRoad(a, targets) - nearestRoad(b, targets))
          .slice(0, 2)
      }
      // A service road to each facility from the landside network, from the side that lies nearest to a road.
      for (const x of sites) {
        if (!['fireStation', 'cargo', 'fuelFarm', 'kitchen', 'mro', 'winterDepot'].includes(x.kind)) continue
        const sts = startsOf(x.poly, 22, land, roads)
        for (const st of sts) {
          const path = routeRoad(land, st, roads)
          if (!path) continue
          for (let i = 1; i < path.length; i++) roads.push([path[i - 1], path[i]])
          break
        }
      }
      // Airside: a concrete service lane from each facility to the nearest taxiway or apron, for the vehicles.
      const edges = (q: Poly) => q.map((p, i) => [p, q[(i + 1) % q.length]] as [P, P])
      const targets: [P, P][] = [...taxiways, ...aprons.flatMap(edges), ...sites.filter((x) => x.kind === 'mroApron' || x.kind === 'deicing' || x.kind === 'cargoApron').flatMap((x) => edges(x.poly))]
      for (const x of sites) {
        const from = x.kind === 'fireStation' ? sites.find((y) => y.kind === 'fireApron')?.poly : ['winterDepot', 'fuelFarm', 'kitchen'].includes(x.kind) ? x.poly : undefined
        if (!from) continue
        for (const st of startsOf(from, x.kind === 'fireStation' ? 4 : 18, air, targets)) {
          const path = routeRoad(air, st, targets)
          if (!path) continue
          for (let i = 1; i < path.length; i++) service.push([path[i - 1], path[i]])
          break
        }
      }
    }
    const rand2 = rng('trees:' + iata)
    const clearOf = (p: P, r: number) =>
      !runways.some((w) => dist(p, closestOnSegment(p, w.a, w.b)) < w.w / 2 + 150) &&
      !taxiways.some(([a, b]) => dist(p, closestOnSegment(p, a, b)) < 40 + r) &&
      ![...roads, ...service].some(([a, b]) => dist(p, closestOnSegment(p, a, b)) < 10 + r) &&
      !solid.some((q) => inPoly(p, q) || q.some((x, i) => dist(p, closestOnSegment(p, x, q[(i + 1) % q.length])) < r + 6)) &&
      !sites.some((x) => inPoly(p, x.poly) || x.poly.some((y, i) => dist(p, closestOnSegment(p, y, x.poly[(i + 1) % x.poly.length])) < r + 6)) &&
      !water.some((q) => inPoly(p, q) || q.some((x, i) => dist(p, closestOnSegment(p, x, q[(i + 1) % q.length])) < r + 4)) &&
      !ditches.some(([a, b]) => dist(p, closestOnSegment(p, a, b)) < r + 5) &&
      !houses.some((h) => dist(h.p, p) < 9 + r)
    // Water: ditches beside the runways and round the field, and a few ponds, all clear of everything else.
    const rw = rng('water:' + iata)
    const wet = (p: P, r: number, rwy: number) =>
      !runways.some((w) => dist(p, closestOnSegment(p, w.a, w.b)) < w.w / 2 + rwy + r) &&
      !taxiways.some(([a, b]) => dist(p, closestOnSegment(p, a, b)) < 24 + r) &&
      !solid.some((q) => inPoly(p, q) || q.some((x, i) => dist(p, closestOnSegment(p, x, q[(i + 1) % q.length])) < r + 12)) &&
      !sites.some((x) => inPoly(p, x.poly) || x.poly.some((y, i) => dist(p, closestOnSegment(p, y, x.poly[(i + 1) % x.poly.length])) < r + 12))
    const ditch = (a: P, b: P) => {
      const L = dist(a, b)
      const n = Math.ceil(L / 10)
      let start = -1
      for (let i = 0; i <= n + 1; i++) {
        const good = i <= n && wet(lerp(a, b, i / n), 3, 60)
        if (good && start < 0) start = i
        if (!good && start >= 0) {
          if ((i - 1 - start) * (L / n) >= 60) ditches.push([lerp(a, b, start / n), lerp(a, b, (i - 1) / n)])
          start = -1
        }
      }
    }
    for (const r of runways) {
      const n: P = [-r.dir[1], r.dir[0]]
      for (const side of [-1, 1]) {
        const off = mul(n, side * (r.w / 2 + 105))
        ditch(add(add(r.a, off), mul(r.dir, 150)), add(add(r.b, off), mul(r.dir, -150)))
      }
    }
    {
      // Round the whole field, square to the main runway.
      const pts = [...runways.flatMap((r) => [r.a, r.b]), at(t.box[0], t.box[2]), at(t.box[1], t.box[3]), ...sites.flatMap((x) => x.poly)]
      const us = pts.map((p) => dot(sub(p, place.C), U))
      const vs = pts.map((p) => dot(sub(p, place.C), place.N))
      const u0 = Math.min(...us) - 380
      const u1 = Math.max(...us) + 380
      const v0 = Math.min(...vs) - 280
      const v1 = Math.max(...vs) + 280
      const c = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
      for (let i = 0; i < 4; i++) ditch(c[i], c[(i + 1) % 4])
      // A fence just inside the ditch.
      fence.push(at(u0 + 25, v0 + 25), at(u1 - 25, v0 + 25), at(u1 - 25, v1 - 25), at(u0 + 25, v1 - 25))
      // The access road runs on out to a village; around the field lie farmland and woods.
      const ur = park[1] + 35
      roads[1] = [roads[1][0], at(ur, v1 + 1100)]
      const rv = rng('land:' + iata)
      const streets: [P, P][] = []
      for (const vs of [v1 + 380, v1 + 760]) {
        const s0: [P, P] = [at(ur - 330, vs), at(ur + 330, vs)]
        streets.push(s0)
        roads.push(s0)
      }
      const ROOFS = ['#a5442f', '#8a3b2a', '#4a4f55', '#6b4f3a', '#b85c3c']
      const lot = (p: P, h: number, street: P) => {
        if (rv() < 0.12) return
        houses.push({ p, h, w: 9 + rv() * 4, d: 10 + rv() * 4, tall: 5 + rv() * 3, roof: ROOFS[Math.floor(rv() * ROOFS.length)] })
        // A tree or two in the back garden, away from the street.
        const back = mul(sub(p, street), 1 / Math.max(1, dist(p, street)))
        for (let k = 0; k < 2; k++) if (rv() < 0.5) trees.push({ p: add(p, add(mul(back, 16 + rv() * 10), [(rv() - 0.5) * 10, (rv() - 0.5) * 10] as P)), r: 3 + rv() * 2.5 })
      }
      const hN = headingOf(place.N)
      // Houses face the street on both sides: along the access road, then along the two side streets.
      for (let v = v1 + 140; v < v1 + 1060; v += 16) {
        if (streets.some(([a]) => Math.abs(dot(sub(a, place.C), place.N) - v) < 22)) continue
        for (const side of [-1, 1]) lot(at(ur + side * 20, v), (hN + (side < 0 ? 90 : 270)) % 360, at(ur, v))
      }
      for (const [a] of streets) {
        const vs = dot(sub(a, place.C), place.N)
        for (let u = ur - 320; u < ur + 320; u += 16) {
          if (Math.abs(u - ur) < 26) continue
          for (const side of [-1, 1]) lot(at(u, vs + side * 20), side < 0 ? hN : (hN + 180) % 360, at(u, vs))
        }
      }
      const village = (uu: number, vv: number, uw: number, vw: number) => uu + uw > ur - 380 && uu < ur + 380 && vv + vw > v1 + 60 && vv < v1 + 1120
      const TYPES: Layout['fields'][number]['kind'][] = ['grass', 'grass', 'grass', 'crop', 'crop', 'wheat', 'soil', 'wood', 'rape']
      const ring = 1600
      let uu = u0 - ring
      while (uu < u1 + ring) {
        const uw = 240 + rv() * 220
        let vv = v0 - ring
        while (vv < v1 + ring) {
          const vw = 180 + rv() * 180
          const inside = uu + uw > u0 - 40 && uu < u1 + 40 && vv + vw > v0 - 40 && vv < v1 + 40
          const q: Poly = [at(uu + 7, vv + 7), at(uu + uw - 7, vv + 7), at(uu + uw - 7, vv + vw - 7), at(uu + 7, vv + vw - 7)]
          if (!inside && !village(uu, vv, uw, vw) && !roads.some(([a, b]) => polyNearSeg(q, a, b, 14))) {
            const kind = TYPES[Math.floor(rv() * TYPES.length)]
            fields.push({ poly: q, kind })
            // Ditches between some of the fields, as in a polder.
            if (rv() < 0.5) ditches.push([at(uu, vv), at(uu, vv + vw)])
            if (kind === 'wood') {
              for (let a = 6; a < uw - 10; a += 13)
                for (let b = 6; b < vw - 10; b += 13) if (rv() < 0.8) trees.push({ p: at(uu + 7 + a + rv() * 6, vv + 7 + b + rv() * 6), r: 4 + rv() * 3, wood: true })
            }
          }
          vv += vw
        }
        uu += uw
      }
      const ponds = big ? 3 : 2
      for (let tries = 0; tries < 300 && water.length < ponds; tries++) {
        const C = at(u0 + rw() * (u1 - u0), v0 + rw() * (v1 - v0))
        const R = 35 + rw() * 55
        const ring = Array.from({ length: 14 }, (_, i) => {
          const ang = (i / 14) * Math.PI * 2
          return add(C, [Math.cos(ang) * R * (0.75 + rw() * 0.4), Math.sin(ang) * R * (0.75 + rw() * 0.4)] as P)
        })
        const ok =
          [C, ...ring].every((p) => wet(p, 15, 200)) &&
          ![...roads, ...service].some(([a, b]) => dist(C, closestOnSegment(C, a, b)) < R + 30) &&
          !ditches.some(([a, b]) => dist(C, closestOnSegment(C, a, b)) < R + 20) &&
          !water.some((q) => dist(q[0], C) < R * 2 + 120)
        if (ok) water.push(ring)
      }
    }
    // Rows of trees along the kerb road and the access road only (not along service roads across the field).
    for (const [a, b] of roads.slice(0, 2)) {
      const L = dist(a, b)
      const dirv: P = mul(sub(b, a), 1 / L)
      const nrm: P = [-dirv[1], dirv[0]]
      for (let x = 10; x < L; x += 16) for (const side of [-1, 1]) {
        const p = add(add(a, mul(dirv, x)), mul(nrm, side * 16))
        const r = 4 + rand2() * 2
        if (clearOf(p, r)) trees.push({ p, r })
      }
    }
    // Clumps on the grass beside and behind the terminal.
    for (let k = 0; k < (big ? 70 : 35); k++) {
      const c = at(t.box[0] - 250 + rand2() * (t.box[1] - t.box[0] + 500), t.vTop + 40 + rand2() * 450)
      const n = 3 + Math.floor(rand2() * 6)
      for (let i = 0; i < n; i++) {
        const p = add(c, [(rand2() - 0.5) * 40, (rand2() - 0.5) * 40])
        const r = 3.5 + rand2() * 3.5
        if (clearOf(p, r) && !trees.some((q) => dist(q.p, p) < q.r + r)) trees.push({ p, r })
      }
    }
  }

  {
    // Parked cars in rows (two rows nose to nose, then a driving lane), on the car park and the top deck of the garage.
    const rc = rng('cars:' + iata)
    const COLORS = ['#f8f9fa', '#f1f3f5', '#212529', '#343a40', '#868e96', '#adb5bd', '#c92a2a', '#1c7ed6', '#364fc7', '#2b8a3e', '#e8590c', '#ced4da']
    const fill = (q: Poly, y: number, dens: number) => {
      const e1 = sub(q[1], q[0])
      const e2 = sub(q[3], q[0])
      const W = len(e1)
      const D = len(e2)
      const a = mul(e1, 1 / W)
      const b = mul(e2, 1 / D)
      const hb = headingOf(b)
      for (let v = 5; v + 10 < D; v += 17)
        for (const [dv, back] of [[2.5, false], [7.5, true]] as const)
          for (let u = 4; u < W - 4; u += 2.6)
            if (rc() < dens) cars.push({ p: add(add(q[0], mul(a, u)), mul(b, v + dv)), h: back ? (hb + 180) % 360 : hb, color: COLORS[Math.floor(rc() * COLORS.length)], y })
    }
    fill(parking, 0, 0.72)
    const g = sites.find((x) => x.kind === 'garage')
    if (g) fill(g.poly, 14.3, 0.45)
  }

  const pts: P[] = [...runways.flatMap((r) => [r.a, r.b, ...r.tw]), ...buildings.flat(), ...parking, ...sites.flatMap((x) => x.poly)]
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  return {
    runways, buildings, aprons, taxiways, lane, gates, style,
    // Tower: the real design at Amsterdam, Atlanta, San Francisco and Singapore, elsewhere one of those four.
    extras: { tower, parking, links, towerStyle: TOWERS[iata] ?? Math.floor(rng('tower:' + iata)() * 4) },
    sites, vehicles, extension, trees, roads, service, cars, water, ditches, fence, fields, houses,
    strips: runways.map((r) => { const n: P = [-r.dir[1], r.dir[0]]; const o = r.w / 2 + 140; const e = mul(r.dir, 60); return [add(sub(r.a, e), mul(n, o)), add(add(r.b, e), mul(n, o)), add(add(r.b, e), mul(n, -o)), add(sub(r.a, e), mul(n, -o))] as Poly }),
    bounds: [Math.min(...xs) - 300, Math.min(...ys) - 300, Math.max(...xs) + 300, Math.max(...ys) + 300],
    focus: box([...buildings.flat(), ...parking, ...aprons.flat(), ...sites.filter((x) => x.height > 0).flatMap((x) => x.poly)], 500),
  }
}

// ---------- movements ----------

export interface Leg {
  pts: P[]
  speed: number // m/s
  back?: boolean // pushback: the nose points the other way
  fade?: 'in' | 'out' // in the air beyond the airport
}

/** The runway (and direction) in use: take off and land into the wind, the longest runway that fits it best. */
export function activeRunway(l: Layout, windFrom: number): { r: number; rev: boolean } {
  const maxLen = Math.max(...l.runways.map((r) => r.len))
  let best = { r: 0, rev: false, score: -9 }
  l.runways.forEach((r, i) => {
    for (const rev of [false, true]) {
      const h = headingOf(rev ? mul(r.dir, -1) : r.dir)
      const score = Math.cos(((h - windFrom) * Math.PI) / 180) * 0.6 + (r.len / maxLen) * 0.8
      if (score > best.score) best = { r: i, rev, score }
    }
  })
  return { r: best.r, rev: best.rev }
}

function laneTo(l: Layout, from: P, to: P): P[] {
  // Along the apron lane between two points on it.
  return [closestOnSegment(from, l.lane[0], l.lane[1]), closestOnSegment(to, l.lane[0], l.lane[1])]
}

/** From the gate to take off: push back, taxi, line up, roll and climb out. */
export function departure(l: Layout, g: Gate, use: { r: number; rev: boolean }): Leg[] {
  const r = l.runways[use.r]
  const [s, f] = use.rev ? [r.b, r.a] : [r.a, r.b]
  const [ts] = use.rev ? [r.tw[3]] : [r.tw[0]]
  const d = use.rev ? mul(r.dir, -1) : r.dir
  const push = g.out[0]
  const laneIn = g.out[g.out.length - 1]
  const lk = r.link[r.link.length - 1]
  const [, j] = laneTo(l, laneIn, lk)
  return [
    { pts: [g.stand, push], speed: 1.6, back: true },
    { pts: [push, ...g.out.slice(1), j, ...[...r.link].reverse(), ts, s], speed: 11 },
    { pts: [s, add(s, mul(d, r.len * 0.62))], speed: 42 },
    { pts: [add(s, mul(d, r.len * 0.62)), add(f, mul(d, 2500))], speed: 85, fade: 'out' },
  ]
}

/** From the approach to the gate: land, roll out, leave the runway and taxi in. */
export function arrival(l: Layout, g: Gate, use: { r: number; rev: boolean }): Leg[] {
  const r = l.runways[use.r]
  const s = use.rev ? r.b : r.a
  const d = use.rev ? mul(r.dir, -1) : r.dir
  const exitFrac = r.len > 2600 ? 0.6 : 0.6
  const exitRw = add(s, mul(d, r.len * exitFrac))
  // The taxiway exit at 0.6 of the way, seen from the landing end.
  const exitTw = use.rev ? r.tw[1] : r.tw[2]
  const laneIn = g.out[g.out.length - 1]
  const [j] = laneTo(l, r.link[r.link.length - 1], laneIn)
  const back = [...g.out].reverse()
  return [
    { pts: [add(s, mul(d, -3500)), add(s, mul(d, 250))], speed: 75, fade: 'in' },
    { pts: [add(s, mul(d, 250)), exitRw], speed: 38 },
    { pts: [exitRw, exitTw, ...r.link, j, ...back, g.stand], speed: 10 },
  ]
}

export function legsTime(legs: Leg[]): number {
  let t = 0
  for (const leg of legs) for (let i = 1; i < leg.pts.length; i++) t += dist(leg.pts[i - 1], leg.pts[i]) / leg.speed
  return t
}

/** Where a plane is `t` seconds into its legs: position, nose heading, and how visible (fading in the air). */
export function alongLegs(legs: Leg[], t: number): { p: P; h: number; alpha: number; alt: number } {
  let left = Math.max(0, t)
  for (const leg of legs) {
    const total = legsTime([leg])
    if (left <= total || leg === legs[legs.length - 1]) {
      let d = Math.min(left, total) * leg.speed
      for (let i = 1; i < leg.pts.length; i++) {
        const seg = dist(leg.pts[i - 1], leg.pts[i])
        if (d <= seg || i === leg.pts.length - 1) {
          const k = seg > 0 ? Math.min(1, d / seg) : 1
          const dir = sub(leg.pts[i], leg.pts[i - 1])
          const h = headingOf(leg.back ? mul(dir, -1) : dir)
          const f = total > 0 ? Math.min(left, total) / total : 1
          const alpha = leg.fade === 'in' ? Math.min(1, f * 3) : leg.fade === 'out' ? Math.max(0, 1 - Math.max(0, f - 0.4) / 0.6) : 1
          // Height in metres: gliding down on the approach, climbing after lift-off.
          const alt = leg.fade === 'in' ? (1 - f) * 190 : leg.fade === 'out' ? f * 420 : 0
          return { p: lerp(leg.pts[i - 1], leg.pts[i], k), h, alpha, alt }
        }
        d -= seg
      }
    }
    left -= total
  }
  const last = legs[legs.length - 1].pts
  return { p: last[last.length - 1], h: 0, alpha: 1, alt: 0 }
}
