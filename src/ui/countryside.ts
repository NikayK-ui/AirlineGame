// The land round an airport: a country road past villages, hamlets and farms, different for every airport.
// Everything is laid out in the airport's own frame (u along the main runway, v away from it), in metres.
import { rng, type Layout, type P } from './airportLayout'

type Rand = () => number
export interface House {
  p: P
  /** Direction the front door faces, as a vector. */
  face: P
  w: number
  d: number
  tall: number
  roof: string
  look: Layout['houses'][number]['look']
}
export interface Countryside {
  roads: [P, P][]
  houses: House[]
  trees: { p: P; r: number }[]
}

const minus = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]]
const plus = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k]
const far = (a: P, b: P) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2)
const unit = (a: P): P => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l] }
const left = (a: P): P => [-a[1], a[0]]
const turn = (a: P, r: number): P => [a[0] * Math.cos(r) - a[1] * Math.sin(r), a[0] * Math.sin(r) + a[1] * Math.cos(r)]
/** Is the point within `m` metres of the line piece? Most pieces are far away, so that is ruled out first. */
export function within(p: P, [a, b]: [P, P], m: number): boolean {
  const [x, y] = p
  if ((x < a[0] - m && x < b[0] - m) || (x > a[0] + m && x > b[0] + m) || (y < a[1] - m && y < b[1] - m) || (y > a[1] + m && y > b[1] + m)) return false
  const ex = b[0] - a[0]
  const ey = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / Math.max(1e-9, ex * ex + ey * ey)))
  const dx = x - a[0] - ex * t
  const dy = y - a[1] - ey * t
  return dx * dx + dy * dy < m * m
}

/** A smooth line through the points, in steps of about `step` metres. */
function smooth(pts: P[], closed: boolean, step = 55): P[] {
  const n = pts.length
  const get = (i: number) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))])
  const out: P[] = []
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)]
    const m = Math.max(1, Math.round(far(b, c) / step))
    for (let k = 0; k < m; k++) {
      const t = k / m
      const f = (x: 0 | 1) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t * t * t)
      out.push([f(0), f(1)])
    }
  }
  out.push(closed ? out[0] : pts[n - 1])
  return out
}

/** The point and direction at a distance along a line. */
function along(line: P[], s: number): { p: P; dir: P } {
  let left = s
  for (let i = 1; i < line.length; i++) {
    const l = far(line[i - 1], line[i])
    if (left <= l || i === line.length - 1) {
      const dir = unit(minus(line[i], line[i - 1]))
      return { p: plus(line[i - 1], dir, Math.min(left, l)), dir }
    }
    left -= l
  }
  return { p: line[0], dir: [1, 0] }
}
const lengthOf = (line: P[]) => line.reduce((s, p, i) => s + (i ? far(p, line[i - 1]) : 0), 0)

const ROOFS = ['#a5442f', '#8a3b2a', '#b85c3c', '#c2714a', '#4a4f55', '#5d646b', '#6b4f3a', '#7a6a58']
const LOOKS = ['white', 'brick', 'ochre', 'wood'] as const
const VILLAGE_KINDS = ['ribbon', 'streets', 'green', 'estate', 'farms'] as const

/**
 * `box`: the fenced field [u0, v0, u1, v1]; `gate`: where the airport's own road leaves it, on the v1 side.
 * `taken`: roads that are already there.
 */
export function countryside(iata: string, box: [number, number, number, number], gateU: number, taken: [P, P][]): Countryside {
  const [u0, v0, u1, v1] = box
  const roads: [P, P][] = []
  const houses: House[] = []
  const trees: { p: P; r: number }[] = []
  const r0 = rng('country:' + iata)
  const between = (r: Rand, a: number, b: number) => a + r() * (b - a)
  const pick = <T,>(r: Rand, a: readonly T[]): T => a[Math.floor(r() * a.length)]
  const inField = (p: P, m: number) => p[0] > u0 - m && p[0] < u1 + m && p[1] > v0 - m && p[1] < v1 + m
  const lay = (line: P[]) => { for (let i = 1; i < line.length; i++) roads.push([line[i - 1], line[i]]) }

  // The country road: a winding line round the field, from the end of the airport's own road.
  const junction: P = [gateU, v1 + between(r0, 230, 620)]
  const off = () => between(r0, 260, 820)
  roads.push([[gateU, v1], junction])
  const way: P[] = [junction]
  const side = (from: P, to: P, out: P) => {
    const n = Math.floor(far(from, to) / 1500)
    for (let i = 1; i <= n; i++) way.push(plus(plus(from, minus(to, from), (i + between(r0, -0.25, 0.25)) / (n + 1)), out, off()))
  }
  const corner = (u: number, v: number, su: number, sv: number) => way.push([u + su * between(r0, 200, 650), v + sv * between(r0, 200, 650)])
  side([gateU, v1], [u1, v1], [0, 1])
  corner(u1, v1, 1, 1)
  side([u1, v1], [u1, v0], [1, 0])
  corner(u1, v0, 1, -1)
  side([u1, v0], [u0, v0], [0, -1])
  corner(u0, v0, -1, -1)
  side([u0, v0], [u0, v1], [-1, 0])
  corner(u0, v1, -1, 1)
  side([u0, v1], [gateU, v1], [0, 1])
  let main = smooth(way, true).map((p): P => {
    // Never closer to the fence than 90 m.
    if (!inField(p, 90)) return p
    const gaps = [p[0] - u0 + 90, u1 + 90 - p[0], p[1] - v0 + 90, v1 + 90 - p[1]]
    const k = gaps.indexOf(Math.min(...gaps))
    return k === 0 ? [u0 - 90, p[1]] : k === 1 ? [u1 + 90, p[1]] : k === 2 ? [p[0], v0 - 90] : [p[0], v1 + 90]
  })
  // At half of the airports the road does not go all the way round.
  if (r0() < 0.5) {
    const n = main.length - 1
    const a = Math.floor(n * between(r0, 0.3, 0.55))
    const b = a + Math.floor(n * between(r0, 0.1, 0.25))
    main = [...main.slice(b, n), ...main.slice(0, a)]
    // Its ends bend away from the airport, on to places beyond the map.
    const leave = (end: P, before: P): P[] => {
      let d = unit(minus(end, before))
      const line = [end]
      for (let k = 0; k < 30; k++) {
        const o = unit(minus(line[line.length - 1], [(u0 + u1) / 2, (v0 + v1) / 2]))
        d = unit(plus(d, o, 0.16))
        line.push(plus(line[line.length - 1], d, 65))
      }
      return line
    }
    const [one, two] = [leave(main[0], main[1]), leave(main[main.length - 1], main[main.length - 2])]
    if (![...one, ...two].some((p) => inField(p, 80))) { lay(one); lay(two) }
  }
  lay(main)
  const total = lengthOf(main)
  // Roads that lead away into the country, to places beyond the map.
  const mid: P = [(u0 + u1) / 2, (v0 + v1) / 2]
  const away: P[] = []
  for (let i = 0, n = 3 + Math.floor(r0() * 3); i < n; i++) {
    const { p, dir } = along(main, ((i + between(r0, 0.15, 0.85)) / n) * total)
    let d = left(dir)
    if ((p[0] - mid[0]) * d[0] + (p[1] - mid[1]) * d[1] < 0) d = [-d[0], -d[1]]
    d = turn(d, between(r0, -0.35, 0.35))
    const line = [p]
    for (let k = 1; k <= 4; k++) line.push(plus(plus(p, d, k * 480), left(d), between(r0, -110, 110)))
    const road = smooth(line, false, 80)
    if (road.slice(2).some((x) => inField(x, 90) || roads.some((q) => within(x, q, 45)))) continue
    lay(road)
    away.push(p)
  }

  const nearRoad = (p: P, m: number) => roads.some((q) => within(p, q, m)) || taken.some((q) => within(p, q, m))
  /** Puts down a house if there is room for it. */
  const build = (h: House, skip?: House[]): boolean => {
    const half = Math.hypot(h.w, h.d) / 2
    if (inField(h.p, 45 + half)) return false
    if (nearRoad(h.p, h.look === 'barn' ? half + 7 : Math.min(h.w, h.d) / 2 + 9)) return false
    if (houses.some((o) => !skip?.includes(o) && far(o.p, h.p) < half + Math.hypot(o.w, o.d) / 2 + 1)) return false
    houses.push(h)
    return true
  }
  const plant = (p: P, r: number) => { if (!inField(p, 40) && !nearRoad(p, 7 + r)) trees.push({ p, r }) }
  /** A side street: runs on until it meets another road or the airport. */
  const street = (from: P, dir: P, length: number, bend: number): P[] => {
    const out = [from]
    let d = dir
    for (let s = 0; s < length; s += 35) {
      const p = plus(out[out.length - 1], d, 35)
      if (inField(p, 75) || (s > 0 && roads.some((q) => within(p, q, 48))) || houses.some((h) => far(h.p, p) < Math.hypot(h.w, h.d) / 2 + 18)) break
      out.push(p)
      d = turn(d, bend)
    }
    if (out.length < 3) return []
    lay(out)
    return out
  }

  // The villages, each with its own plan, roofs and size. The first lies near the airport's own road.
  const centres: { p: P; s: number }[] = []
  const wanted = 4 + Math.floor(r0() * 4)
  const start = main.reduce((m, p, i) => (far(p, junction) < far(main[m], junction) ? i : m), 0)
  const sJ = lengthOf(main.slice(0, start + 1))
  for (let tries = 0; tries < 60 && centres.length < wanted; tries++) {
    const s = centres.length ? between(r0, 150, total - 150) : Math.max(100, Math.min(total - 100, sJ + (r0() < 0.5 ? -1 : 1) * between(r0, 60, 420)))
    const { p } = along(main, s)
    if (centres.every((c) => far(c.p, p) > 1150)) centres.push({ p, s })
  }
  // Every plan comes up once before one is used again.
  const order = VILLAGE_KINDS.map((v) => ({ v, x: r0() + (v === 'farms' ? 0.5 : 0) })).sort((a, b) => a.x - b.x).map((x) => x.v)
  centres.forEach(({ p: c, s }, k) => {
    const r = rng(`village:${iata}:${k}`)
    const plan = order[k % order.length]
    const roofs = [pick(r, ROOFS), pick(r, ROOFS), pick(r, ROOFS)]
    const looks = [pick(r, LOOKS), pick(r, LOOKS), pick(r, LOOKS)]
    const roomy = between(r, 0, 1)
    const { dir } = along(main, s)

    const garden = (h: House) => {
      for (let i = 0; i < 2; i++) if (r() < 0.45) plant(plus(plus(h.p, h.face, -(h.d / 2 + 8 + r() * 12)), left(h.face), (r() - 0.5) * 14), 2.6 + r() * 2.8)
    }
    /** Houses on both sides of a stretch of road. */
    const line = (road: P[], from: number, to: number, fill: number, rowsOf = 0) => {
      const end = Math.min(to, lengthOf(road))
      for (const sd of [-1, 1]) {
        for (let x = Math.max(0, from) + r() * 14; x < end; ) {
          const { p, dir: d } = along(road, x)
          const out = left(d).map((q) => q * sd) as P
          const face: P = [-out[0], -out[1]]
          if (rowsOf && r() < 0.75) {
            // A terrace: small houses wall to wall under the same roof.
            const n = 3 + Math.floor(r() * rowsOf)
            const w = 6.2 + r() * 0.8
            const [tall, roof, look, back] = [5.6 + r() * 0.8, pick(r, roofs), pick(r, looks), 17 + r() * 3]
            const row: House[] = []
            for (let i = 0; i < n; i++) {
              const h: House = { p: plus(plus(p, d, (i + 0.5) * w), out, back), face, w, d: 9.5, tall, roof, look }
              if (x + n * w > end || !build(h, row)) break
              row.push(h)
              garden(h)
            }
            x += n * w + 7 + r() * 12
            continue
          }
          if (r() < fill) {
            const t = r()
            // Bungalows, ordinary houses and a few big villas.
            const [w, dp, tall] = t < 0.22 ? [12 + r() * 4, 9 + r() * 2, 3.4 + r() * 0.6] : t < 0.9 ? [8.5 + r() * 3.5, 8.5 + r() * 4, 5 + r() * 1.6] : [13 + r() * 3, 12 + r() * 3, 6.4 + r()]
            const h: House = { p: plus(p, out, 15 + dp / 2 + r() * (4 + roomy * 12)), face: turn(face, (r() - 0.5) * 0.16), w, d: dp, tall, roof: pick(r, roofs), look: pick(r, looks) }
            if (build(h)) garden(h)
          }
          x += 15 + r() * (7 + roomy * 16)
        }
      }
    }
    const church = (p: P, face: P) => {
      if (build({ p, face, w: 11, d: 30, tall: 1, roof: '#4a4f55', look: 'church' })) for (let i = 0; i < 9; i++) { const a = r() * 6.3; plant([p[0] + Math.cos(a) * (24 + r() * 8), p[1] + Math.sin(a) * (24 + r() * 8)], 4 + r() * 2) }
    }
    const outward = (d: P): P => { const n = left(d); return (c[0] - mid[0]) * n[0] + (c[1] - mid[1]) * n[1] > 0 ? n : [-n[0], -n[1]] }

    if (plan === 'ribbon') {
      // One long line of houses along the country road, with a lane or two.
      const L = between(r, 420, 900)
      if (r() < 0.6) church(plus(c, outward(dir), 38), [-outward(dir)[0], -outward(dir)[1]])
      const lanes = Math.floor(r() * 3)
      for (let i = 0; i < lanes; i++) {
        const q = along(main, s + between(r, -L / 2, L / 2))
        const lane = street(q.p, turn(outward(q.dir), between(r, -0.4, 0.4)), between(r, 90, 240), between(r, -0.08, 0.08))
        if (lane.length) line(lane, 24, 1e4, 0.75)
      }
      line(main, s - L / 2, s + L / 2, between(r, 0.6, 0.9))
    } else if (plan === 'streets') {
      // A larger village: side streets of different lengths on both sides, some with streets of their own.
      const L = between(r, 380, 640)
      const out = outward(dir)
      church(plus(plus(c, out, 38), dir, between(r, -40, 40)), [-out[0], -out[1]])
      const laid: P[][] = []
      for (let x = -L / 2 + r() * 40; x < L / 2; x += between(r, 85, 150)) {
        const q = along(main, s + x)
        for (const sd of [-1, 1]) if (r() < 0.75) {
          const n = left(q.dir)
          const st = street(q.p, turn([n[0] * sd, n[1] * sd], between(r, -0.25, 0.25)), between(r, 110, 380), between(r, -0.07, 0.07))
          if (st.length) laid.push(st)
          if (st.length > 6 && r() < 0.6) {
            const j = 3 + Math.floor(r() * (st.length - 5))
            const st2 = street(st[j], turn(unit(minus(st[j + 1], st[j])), (r() < 0.5 ? -1 : 1) * between(r, 1.3, 1.75)), between(r, 80, 200), between(r, -0.08, 0.08))
            if (st2.length) laid.push(st2)
          }
        }
      }
      line(main, s - L / 2, s + L / 2, 0.9, r() < 0.5 ? 3 : 0)
      for (const st of laid) line(st, 22, 1e4, 0.85)
    } else if (plan === 'green') {
      // Houses round a village green with old trees, and lanes that fan out from it.
      const out = outward(dir)
      const [a, b] = [between(r, 48, 85), between(r, 48, 85)]
      const m = plus(c, out, b)
      const at = (t: number): P => plus(plus(m, dir, Math.cos(t) * a), out, Math.sin(t) * b)
      const ring = Array.from({ length: 21 }, (_, i) => at(-Math.PI / 2 + (i / 20) * Math.PI * 2))
      if (ring.every((p) => !inField(p, 75))) {
        const spokes = Array.from({ length: 2 + Math.floor(r() * 3) }, (_, i) => -0.1 + (i + between(r, 0.2, 0.8)) * 0.8)
        lay(ring)
        const lanes = spokes.map((t) => street(at(t), unit(minus(at(t), m)), between(r, 110, 320), between(r, -0.09, 0.09)))
        church(plus(m, dir, between(r, -10, 10)), dir)
        for (let i = 0; i < 12; i++) { const t = r() * 6.3; const q = 0.5 + r() * 0.25; const p = plus(plus(m, dir, Math.cos(t) * a * q), out, Math.sin(t) * b * q); if (houses.every((h) => far(h.p, p) > 22)) plant(p, 4 + r() * 3) }
        line(ring, 0, 1e4, 0.95)
        for (const x of lanes) if (x.length) line(x, 26, 1e4, 0.8)
      }
      line(main, s - between(r, 90, 260), s + between(r, 90, 260), 0.7)
    } else if (plan === 'estate') {
      // A newer estate: parallel streets with terraces, joined at the far end.
      const out = outward(dir)
      const n = 2 + Math.floor(r() * 3)
      const gap = between(r, 72, 92)
      const deep = between(r, 180, 340)
      const skew = turn(out, between(r, -0.2, 0.2))
      const bend = r() < 0.4 ? 0 : between(r, -0.11, 0.11)
      const cols: P[][] = []
      for (let i = 0; i < n; i++) {
        const q = along(main, s + (i - (n - 1) / 2) * gap)
        const st = street(q.p, skew, deep * between(r, 0.75, 1.1), bend)
        if (st.length) cols.push(st)
      }
      for (let i = 1; i < cols.length; i++) {
        const [e, f] = [cols[i - 1][cols[i - 1].length - 1], cols[i][cols[i].length - 1]]
        if (far(e, f) < gap * 1.7) lay([e, f])
      }
      for (const st of cols) line(st, 24, 1e4, 0.9, 5)
      line(main, s - n * 50, s + n * 50, 0.6)
    }
    if (plan === 'farms') for (let i = 0; i < 3 + r() * 3; i++) farm(r, s + (i - 2) * between(r, 90, 150), r() < 0.5 ? -1 : 1)
  })

  /** A farm: the house by the road, one to three sheds behind it and a row of trees against the wind. */
  function farm(r: Rand, s: number, sd: number) {
    if (s < 40 || s > total - 40) return
    const { p, dir } = along(main, s)
    const out = left(dir).map((q) => q * sd) as P
    const face: P = [-out[0], -out[1]]
    const roof = pick(r, ROOFS)
    const h: House = { p: plus(p, out, between(r, 28, 50)), face, w: 11 + r() * 4, d: 11 + r() * 5, tall: 5 + r(), roof, look: pick(r, LOOKS) }
    if (!build(h)) return
    for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) {
      const across = r() < 0.4
      const big = between(r, 0.8, 1.25)
      build({ p: plus(plus(h.p, out, 34 + r() * 14), dir, (i - (n - 1) / 2) * 34 + (r() - 0.5) * 8), face: across ? dir : face, w: 14 * big, d: 26 * big, tall: big, roof: pick(r, ['#8a3b2a', '#7d848b', '#5d646b', '#6b4f3a']), look: 'barn' })
    }
    const edge = r() < 0.5 ? -1 : 1
    for (let i = 0; i < 9; i++) plant(plus(plus(p, dir, edge * 62), out, 16 + i * 9), 4 + r() * 2)
  }
  // A later street can still run past an earlier house: the street stays.
  for (let i = houses.length - 1; i >= 0; i--) { const h = houses[i]; if (roads.some((q) => within(h.p, q, Math.hypot(h.w, h.d) / 2 + 6 - (h.look === 'church' ? 2 : 0)))) houses.splice(i, 1) }
  const rf = rng('farms:' + iata)
  for (let s = between(rf, 100, 400); s < total; s += between(rf, 260, 750)) if (centres.every((c) => Math.abs(c.s - s) > 380)) farm(rf, s, rf() < 0.5 ? -1 : 1)
  // Trees along parts of the country road.
  for (let s = 0, on = true; s < total; on = rf() < 0.45) {
    const to = s + between(rf, 150, 500)
    for (; s < to && s < total; s += 17) {
      if (!on) continue
      const { p, dir } = along(main, s)
      for (const sd of [-1, 1]) {
        const q = plus(p, left(dir), sd * 13)
        const size = 3.4 + rf() * 1.6
        if (houses.every((h) => far(h.p, q) > 9 + size)) plant(q, size)
      }
    }
  }
  return { roads, houses, trees: trees.filter((x) => houses.every((h) => far(h.p, x.p) > Math.min(h.w, h.d) / 2 + x.r)) }
}
