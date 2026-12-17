// Paint and roof detail for the airport plan, shared by the 2D and 3D views. All in metres, like the layout.
// Runway markings follow a precision instrument runway: threshold bars, runway number, centre line, touchdown
// zone bars, aiming point, edge lines and a blast pad with yellow chevrons. Where a taxiway joins a runway there
// is a hold short bar: two dashed lines on the runway side, two solid lines on the taxiway side.
import { dist, rng, type Layout, type P, type Poly } from './airportLayout'

export interface RunwayNumber {
  /** Centre of the text. */
  p: P
  /** Direction the top of the text points to (into the runway). */
  up: P
  text: string
  /** Height of the characters. */
  h: number
}

export interface Paint {
  /** Blast pads beyond the runway ends (asphalt). */
  pads: Poly[]
  white: Poly[]
  yellow: Poly[]
  numbers: RunwayNumber[]
  /** Roof windows and rooftop units per building (index into layout.buildings). */
  skylights: { b: number; poly: Poly }[]
  units: { b: number; poly: Poly; h: number }[]
}

const add = (p: P, q: P): P => [p[0] + q[0], p[1] + q[1]]
const mul = (p: P, k: number): P => [p[0] * k, p[1] * k]

/** A quad in a frame: origin o, along u, across v. */
function quad(o: P, u: P, v: P, u0: number, u1: number, v0: number, v1: number): Poly {
  const at = (a: number, b: number) => add(add(o, mul(u, a)), mul(v, b))
  return [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
}

/** A line of a given width from a to b. */
function bar(a: P, b: P, width: number): Poly {
  const L = dist(a, b) || 1
  const u: P = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
  return quad(a, u, [-u[1], u[0]], 0, L, -width / 2, width / 2)
}

/** Number of threshold bars for a runway width (ICAO table). */
function thresholdBars(w: number) {
  return w >= 60 ? 16 : w >= 45 ? 12 : w >= 30 ? 8 : w >= 23 ? 6 : 4
}

export function airportPaint(l: Layout): Paint {
  const out: Paint = { pads: [], white: [], yellow: [], numbers: [], skylights: [], units: [] }
  for (const r of l.runways) {
    const w = r.w
    const precision = r.len >= 1800 && w >= 40
    const aiming = r.len >= 1200
    const across: P = [-r.dir[1], r.dir[0]]
    // Edge lines over the full length.
    for (const s of [-1, 1]) out.white.push(quad(r.a, r.dir, across, 0, r.len, s * (w / 2 - 1.4), s * (w / 2 - 0.5)))
    let clStart = 0
    for (const [end, sgn, id] of [[r.a, 1, r.ids[0]], [r.b, -1, r.ids[1]]] as const) {
      const u = mul(r.dir, sgn)
      const v = mul(across, sgn)
      // Blast pad with two yellow chevrons pointing at the threshold.
      out.pads.push(quad(end, u, v, -65, 0, -w / 2, w / 2))
      for (let k = 0; k < 2; k++) {
        const apex = add(end, mul(u, -14 - k * 24))
        for (const s of [-1, 1]) out.yellow.push(bar(apex, add(add(apex, mul(u, -w * 0.32)), mul(v, s * w * 0.44)), 2.2))
      }
      // Threshold bars ("piano keys"), with a wider gap in the middle.
      const n = thresholdBars(w)
      const side = w / 2 - 3 - 2.9
      const pitch = side / (n / 2)
      for (let i = 0; i < n / 2; i++) {
        for (const s of [-1, 1]) {
          const v0 = s * (2.9 + i * pitch + pitch * 0.25)
          out.white.push(quad(end, u, v, 6, 6 + (precision ? 45 : 30), v0, v0 + s * pitch * 0.5))
        }
      }
      // Runway number: the letter (L, C, R) nearest the threshold, the digits beyond it.
      const h = w >= 40 ? 18 : 12
      const digits = id.replace(/[^0-9]/g, '')
      const letter = id.replace(/[0-9]/g, '')
      let at = 6 + (precision ? 45 : 30) + 12
      if (letter && digits) {
        out.numbers.push({ p: add(end, mul(u, at + h / 2)), up: u, text: letter, h })
        at += h + 6
      }
      out.numbers.push({ p: add(end, mul(u, at + h / 2)), up: u, text: digits || id, h })
      clStart = at + h + 12
      // Touchdown zone bars every 150 m, the aiming point at 300 m.
      const inner = w >= 45 ? 11 : 8
      const tdz: [number, number][] = precision ? [[150, 3], [450, 2], [600, 2], [750, 1], [900, 1]] : []
      for (const [d, count] of tdz) {
        if (d + 23 > r.len / 2 - 30) continue
        for (const s of [-1, 1]) {
          for (let j = 0; j < count; j++) {
            const v0 = s * (inner + j * 3.3)
            out.white.push(quad(end, u, v, d, d + 22.5, v0, v0 + s * 1.8))
          }
        }
      }
      if (aiming && 350 < r.len / 2) {
        const bw = w >= 45 ? 9 : 6
        for (const s of [-1, 1]) out.white.push(quad(end, u, v, 305, 350, s * inner, s * (inner + bw)))
      }
    }
    // Centre line: 36 m dashes with 24 m gaps between the numbers.
    for (let d = clStart; d + 36 <= r.len - clStart; d += 60) out.white.push(quad(r.a, r.dir, across, d, d + 36, -0.6, 0.6))
    // Hold short bars where the taxiways join (at the ends and the two rapid exits).
    const joins: [P, P][] = [
      [r.a, r.tw[0]],
      [add(r.a, mul(r.dir, r.len * 0.4)), r.tw[1]],
      [add(r.a, mul(r.dir, r.len * 0.6)), r.tw[2]],
      [r.b, r.tw[3]],
    ]
    for (const [on, off] of joins) {
      const L = dist(on, off)
      const t: P = [(off[0] - on[0]) / L, (off[1] - on[1]) / L]
      const n: P = [-t[1], t[0]]
      const d0 = w / 2 + 60
      const half = 15
      // Dashed lines on the runway side.
      // (Drawn a bit wider than real, or they would vanish on the map.)
      for (const d of [d0, d0 + 4.5]) for (let x = -half; x < half - 2; x += 7.5) out.yellow.push(quad(on, t, n, d, d + 2.2, x + 1, x + 5.5))
      // Solid lines on the taxiway side.
      for (const d of [d0 + 9, d0 + 13.5]) out.yellow.push(quad(on, t, n, d, d + 2.2, -half, half))
    }
  }

  // Roofs: rows of roof windows along the building and rooftop units (air handling, vents) between them.
  l.buildings.forEach((b, i) => {
    const rand = rng('roof:' + i + ':' + Math.round(b[0][0]))
    const e1: P = [b[1][0] - b[0][0], b[1][1] - b[0][1]]
    const e2: P = [b[3][0] - b[0][0], b[3][1] - b[0][1]]
    const l1 = Math.hypot(...e1)
    const l2 = Math.hypot(...e2)
    const long = l1 >= l2
    const L = long ? l1 : l2
    const S = long ? l2 : l1
    const u: P = mul(long ? e1 : e2, 1 / L)
    const v: P = mul(long ? e2 : e1, 1 / S)
    const inset = 7
    const rows = Math.max(1, Math.floor((S - 2 * inset) / 16))
    const step = (S - 2 * inset) / rows
    for (let k = 0; k < rows; k++) {
      const vc = inset + (k + 0.5) * step
      // Roof windows in pieces of 18 m.
      for (let x = inset + 4; x + 18 <= L - inset; x += 22) out.skylights.push({ b: i, poly: quad(b[0], u, v, x, x + 18, vc - 1.6, vc + 1.6) })
      // Units on the line between this row and the next (or the edge).
      const vu = k < rows - 1 ? inset + (k + 1) * step : S - inset / 2 - 1
      if (k === rows - 1 && rows > 1) continue
      for (let x = inset + 10; x < L - inset - 10; x += 26 + rand() * 40) {
        const sz = 3 + rand() * 4
        out.units.push({ b: i, poly: quad(b[0], u, v, x, x + sz * (1 + rand()), vu - sz / 2, vu + sz / 2), h: 1.5 + rand() * 2.5 })
      }
    }
  })
  return out
}

/** All polygons as one SVG path (map y is flipped). */
export function svgPath(polys: Poly[]): string {
  let d = ''
  for (const p of polys) {
    d += 'M' + p.map((q) => q[0].toFixed(1) + ' ' + (-q[1]).toFixed(1)).join('L') + 'Z'
  }
  return d
}

// ---------- lights ----------

export interface LightSet {
  color: string
  pts: P[]
  /** Size of a light in metres (drawn as a glowing dot). */
  size: number
}

/** Airport lighting by the ICAO/FAA colours, for the runway in use (others are switched off):
 *  runway edge white, yellow on the last 600 m; threshold green, runway end red; centre line white, alternating
 *  red/white from 900 m before the end and red on the last 300 m; approach lights white with red side rows near the
 *  threshold; taxiway edges blue and centre lines green; red stop bars at the holding points. */
export function airportLights(l: Layout, use: { r: number; rev: boolean }): LightSet[] {
  const white: P[] = []
  const yellow: P[] = []
  const green: P[] = []
  const red: P[] = []
  const blue: P[] = []
  const tgreen: P[] = []
  const r = l.runways[use.r]
  if (r) {
    const start = use.rev ? r.b : r.a // landing threshold
    const u: P = use.rev ? mul(r.dir, -1) : r.dir
    const v: P = [-u[1], u[0]]
    const at = (d: number, x: number): P => add(add(start, mul(u, d)), mul(v, x))
    const L = r.len
    const precision = L >= 1800 && r.w >= 40
    for (let d = 0; d <= L; d += 60) for (const s of [-1, 1]) (L - d <= 600 ? yellow : white).push(at(d, s * (r.w / 2 + 1)))
    for (let x = -r.w / 2; x <= r.w / 2; x += 3) {
      green.push(at(-1, x))
      red.push(at(L + 1, x))
    }
    if (precision) {
      for (let d = 15; d < L; d += 15) {
        const left = L - d
        const k = Math.round(d / 15)
        ;(left <= 300 ? red : left <= 900 ? (k % 2 ? red : white) : white).push(at(d, 0))
      }
      // Approach lights: a row of white bars out to 900 m, a crossbar at 300 m, red side rows on the last 270 m.
      for (let d = 30; d <= 900; d += 30) for (const x of [-3, -1.5, 0, 1.5, 3]) white.push(at(-d, x))
      for (let x = -15; x <= 15; x += 1.5) white.push(at(-300, x))
      for (let d = 30; d <= 270; d += 30) for (const s of [-1, 1]) for (const x of [9, 10.5, 12]) red.push(at(-d, s * x))
    }
  }
  // Taxiways: blue edges every 30 m, green centre lights every 15 m.
  for (const [a, b] of l.taxiways) {
    const L = dist(a, b)
    if (L < 1) continue
    const u: P = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
    const v: P = [-u[1], u[0]]
    for (let d = 0; d <= L; d += 30) for (const s of [-1, 1]) blue.push(add(add(a, mul(u, d)), mul(v, s * 16)))
    for (let d = 7; d <= L; d += 15) tgreen.push(add(a, mul(u, d)))
  }
  // Stop bars at the holding points of every runway.
  for (const w of l.runways) {
    const joins: [P, P][] = [[w.a, w.tw[0]], [add(w.a, mul(w.dir, w.len * 0.4)), w.tw[1]], [add(w.a, mul(w.dir, w.len * 0.6)), w.tw[2]], [w.b, w.tw[3]]]
    for (const [on, off] of joins) {
      const L = dist(on, off)
      const t: P = [(off[0] - on[0]) / L, (off[1] - on[1]) / L]
      const n: P = [-t[1], t[0]]
      const p = add(on, mul(t, w.w / 2 + 58))
      for (let x = -13; x <= 13; x += 3.25) red.push(add(p, mul(n, x)))
    }
  }
  return [
    { color: '#4dabf7', pts: blue, size: 2.2 },
    { color: '#51cf66', pts: tgreen, size: 1.8 },
    { color: '#fff9db', pts: white, size: 2.4 },
    { color: '#ffd43b', pts: yellow, size: 2.4 },
    { color: '#40c057', pts: green, size: 2.6 },
    { color: '#ff4d4f', pts: red, size: 2.4 },
  ]
}

/** Floodlight masts around the aprons, about every 150 m along their edges. */
export function apronMasts(l: Layout): P[] {
  const out: P[] = []
  for (const a of l.aprons) {
    for (let i = 0; i < a.length; i++) {
      const p = a[i]
      const q = a[(i + 1) % a.length]
      const L = dist(p, q)
      const n = Math.max(1, Math.round(L / 150))
      for (let k = 0; k < n; k++) out.push([p[0] + ((q[0] - p[0]) * (k + 0.5)) / n, p[1] + ((q[1] - p[1]) * (k + 0.5)) / n])
    }
  }
  return out
}

/** Small dots as one SVG path (map y is flipped). */
export function dotsPath(pts: P[], r: number): string {
  let d = ''
  for (const p of pts) d += `M${(p[0] - r).toFixed(1)} ${(-p[1]).toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
  return d
}
