// Buildings, houses, trees, cars, lamps and service vehicles in 3D, from the kit made by scripts/blender/build_scenery.py.
import { within } from './countryside'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { rng, type Layout, type P, type Poly } from './airportLayout'
import type { Vehicle } from './airportTraffic'
import { Copies, type Model, type Part } from './models3d'
import { fieldTexture } from './scenery3d'

const V = THREE.Vector3
const UP = new V(0, 1, 0)
type Mats = Record<string, THREE.Material>

function meshes(parts: Part[], mats: Mats): THREE.Group {
  const g = new THREE.Group()
  for (const p of parts) {
    const m = new THREE.Mesh(p.geo, mats[p.surface])
    m.castShadow = m.receiveShadow = true
    g.add(m)
  }
  return g
}

// ---------- buildings ----------

/** Which model stands on a site, and whether its front looks to the back of the site (where its vehicles are). */
const BUILDINGS: Record<string, { models: [string, number][]; turned?: boolean; yard?: number }> = {
  mro: { models: [['mro', 240]] },
  cargo: { models: [['cargo', 355], ['cargoS', 240]] },
  fireStation: { models: [['fireStation', 90], ['fireStationS', 64]] },
  hotel: { models: [['hotel', 100]] },
  garage: { models: [['garage', 130]] },
  kitchen: { models: [['kitchen', 100]], turned: true, yard: 30 },
  winterDepot: { models: [['winterDepot', 110]], turned: true, yard: 44 },
  lounge: { models: [['lounge', 76]] },
}

export const hasModel = (kind: string) => kind in BUILDINGS

/** Lays a building on its site: the front (width along x) on the edge p0-p1, never mirrored. */
function onSite(poly: Poly, turned = false): { at: THREE.Matrix4; W: number } {
  let [a, b, c] = turned ? [poly[2], poly[3], poly[0]] : [poly[0], poly[1], poly[2]]
  // Seen from outside the front, x runs to the right.
  if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < 0) {
    c = turned ? poly[1] : poly[3]
    ;[a, b] = [b, a]
  }
  const u = new V(b[0] - a[0], 0, -(b[1] - a[1]))
  const W = u.length()
  u.normalize()
  return { at: new THREE.Matrix4().makeBasis(u, UP, new V().crossVectors(u, UP)).setPosition(a[0], 0, -a[1]), W }
}

/** Every building of the airport that has a model; `y` is how high the lounge stands (on the roof of the hall). */
export function buildings(l: Layout, kit: Model, mats: Mats, loungeY: number): THREE.Group {
  const g = new THREE.Group()
  for (const x of l.sites) {
    const b = x.ready && BUILDINGS[x.kind]
    if (!b) continue
    const { at, W } = onSite(x.poly, b.turned)
    const [name, w] = [...b.models].sort((p, q) => Math.abs(p[1] - W) - Math.abs(q[1] - W))[0]
    const brand = new THREE.MeshStandardMaterial({ vertexColors: true, color: x.color ?? '#1c5fa8', roughness: 0.45, side: THREE.DoubleSide })
    const m = meshes(kit.get(name)!, { ...mats, brand })
    m.applyMatrix4(at.multiply(new THREE.Matrix4().makeScale(W / w, 1, 1)))
    if (x.kind === 'lounge') m.position.y = loungeY
    g.add(m)
  }
  const tanks = l.sites.flatMap((x) => (x.ready && x.tanks) || [])
  if (tanks.length) {
    const r = rng('tanks')
    g.add(...new Copies(kit.get('tank')!, mats, tanks.map((k) => new THREE.Matrix4().compose(new V(k.c[0], 0.3, -k.c[1]), new THREE.Quaternion().setFromAxisAngle(UP, r() * 6), new V(k.r / 10, k.r / 10, k.r / 10)))).meshes)
  }
  return g
}

/** Paved yards in front of the buildings that have vehicles standing there. */
export function yards(l: Layout): Poly[] {
  return l.sites.flatMap((x) => {
    const b = x.ready && BUILDINGS[x.kind]
    if (!b || !b.yard) return []
    const { at, W } = onSite(x.poly, b.turned)
    return [[[0, 0], [W, 0], [W, b.yard], [0, b.yard]].map(([u, v]) => { const p = new V(u, 0, v).applyMatrix4(at); return [p.x, -p.z] as P })]
  })
}

// ---------- houses, trees, cars, lamps ----------

export function houses(l: Layout, kit: Model, mats: Mats, snow: boolean): THREE.Group {
  const g = new THREE.Group()
  const tiles = { ...mats, tint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }) }
  const middle = new THREE.Matrix4().makeTranslation(-5, 0, 4)
  const put = (look: Layout['houses'][number]['look'], name: string, sizeOf: (h: Layout['houses'][number]) => THREE.Vector3, centre: THREE.Matrix4) => {
    const list = l.houses.filter((h) => h.look === look)
    if (!list.length) return
    // The door side of the models looks south; `h` is where it should look.
    const at = list.map((h) => new THREE.Matrix4().compose(new V(h.p[0], -0.4, -h.p[1]), new THREE.Quaternion().setFromAxisAngle(UP, Math.PI - (h.h * Math.PI) / 180), sizeOf(h)).multiply(centre))
    g.add(...new Copies(kit.get(name)!, tiles, at, false, true, list.map((h) => new THREE.Color(snow ? '#f1f4f7' : h.roof))).meshes)
  }
  for (const [look, name] of [['white', 'houseA'], ['brick', 'houseB'], ['ochre', 'houseC'], ['wood', 'houseD']] as const) put(look, name, (h) => new V(h.w / 10, h.tall / 6, h.d / 8), middle)
  put('barn', 'barn', (h) => new V(h.w / 14, h.tall, h.d / 26), new THREE.Matrix4().makeTranslation(-7, 0, 13))
  put('church', 'church', () => new V(1, 1, 1), new THREE.Matrix4().makeTranslation(-5.5, 0, 15))
  return g
}

export function trees(l: Layout, kit: Model, mats: Mats, dark: boolean, snow: boolean): THREE.Group {
  const g = new THREE.Group()
  const leaves = { ...mats, tint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.5 }) }
  const r = rng('trees')
  const add = (name: string, list: Layout['trees'], shadow: boolean) => {
    if (!list.length) return
    const at: THREE.Matrix4[] = []
    const colours: THREE.Color[] = []
    for (const x of list) {
      const s = x.r * 0.95
      at.push(new THREE.Matrix4().compose(new V(x.p[0], -0.45, -x.p[1]), new THREE.Quaternion().setFromAxisAngle(UP, r() * 6.3), new V(s, s * (0.9 + r() * 0.35), s)))
      const c = new THREE.Color()
      if (snow) c.setHSL(0.3, 0.1, 0.74 + r() * 0.14)
      else c.setHSL(0.215 + r() * 0.07, 0.36 + r() * 0.14, (dark ? 0.17 : 0.27) + r() * 0.1)
      colours.push(c)
    }
    g.add(...new Copies(kit.get(name)!, leaves, at, false, shadow, colours).meshes)
  }
  // The woods hold thousands of trees: those are very simple and throw no shadows.
  const near = l.trees.filter((x) => !x.wood)
  add('treeA', near.filter((_, i) => i % 2 === 0), true)
  add('treeB', near.filter((_, i) => i % 2 === 1), true)
  add('woodTree', l.trees.filter((x) => x.wood), false)
  return g
}

export function cars(l: Layout, kit: Model, mats: Mats, dark: boolean): THREE.Group {
  const g = new THREE.Group()
  const r = rng('cars')
  const list = [...l.cars]
  // Behind the parapets of the parking garage's lower decks too.
  for (const x of l.sites) {
    if (x.kind !== 'garage' || !x.ready || !list.length) continue
    for (const turned of [false, true]) {
      const { at, W } = onSite(x.poly, turned)
      const nose = new V(0, 0, 1).transformDirection(at)
      for (let deck = 0; deck < 4; deck++) for (let u = 10; u < W - 10; u += 2.7) {
        if (r() < 0.35 || (deck === 0 && !turned && (Math.abs(u - W * 0.3) < 6 || Math.abs(u - W * 0.7) < 6))) continue
        const p = new V(u, 0, -3.6).applyMatrix4(at)
        list.push({ p: [p.x, -p.z], y: deck * 3.5 + 0.1, h: (Math.atan2(nose.x, -nose.z) * 180) / Math.PI, color: l.cars[Math.floor(r() * l.cars.length)].color })
      }
    }
  }
  const kinds = list.map(() => { const k = r(); return k < 0.5 ? 'carA' : k < 0.9 ? 'carB' : 'carC' })
  for (const name of ['carA', 'carB', 'carC']) {
    const mine = list.filter((_, i) => kinds[i] === name)
    if (!mine.length) continue
    const at = mine.map((c) => new THREE.Matrix4().compose(new V(c.p[0], c.y > 10 ? 14.04 : c.y || 0.42, -c.p[1]), new THREE.Quaternion().setFromAxisAngle(UP, ((90 - c.h) * Math.PI) / 180), new V(1, 1, 1)))
    g.add(...new Copies(kit.get(name)!, mats, at, false, 'tint', mine.map((c) => new THREE.Color(c.color))).meshes)
  }
  // White lines between the bays.
  if (l.cars.length) {
    const lines = new THREE.InstancedMesh(new THREE.PlaneGeometry(5, 0.12).rotateX(-Math.PI / 2), paintMaterial(dark ? '#aeb4ba' : '#eef1f3'), l.cars.length * 2)
    l.cars.forEach((c, i) => {
      const q = new THREE.Quaternion().setFromAxisAngle(UP, ((90 - c.h) * Math.PI) / 180)
      for (const k of [0, 1]) {
        const p = new V(0, 0, k ? 1.3 : -1.3).applyQuaternion(q)
        lines.setMatrixAt(i * 2 + k, new THREE.Matrix4().compose(new V(c.p[0] + p.x, (c.y > 10 ? 14.02 : 0.4) + 0.05, -c.p[1] + p.z), q, new V(1, 1, 1)))
      }
    })
    g.add(lines)
  }
  return g
}

/** Street lamps along the roads, clear of taxiways, runways and other roads. */
export function lamps(l: Layout, kit: Model, mats: Mats, glow: THREE.Texture | null): THREE.Group {
  const g = new THREE.Group()
  const at: THREE.Matrix4[] = []
  const heads: number[] = []
  const pools: THREE.Matrix4[] = []
  const wide = [...l.taxiways.map((t) => [t, 32] as const), ...l.runways.map((q) => [[q.a, q.b] as [P, P], 70] as const)]
  l.roads.forEach((road, n) => {
    const [a, b] = road
    // Outside the villages the country roads are dark.
    const country = n >= l.ownRoads
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    const u: P = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
    for (let d = country ? L / 2 : 24, i = country ? n : 0; d < L - 12; d += 48, i++) {
      const s = i % 2 ? 1 : -1
      const p: P = [a[0] + u[0] * d - u[1] * 7.4 * s, a[1] + u[1] * d + u[0] * 7.4 * s]
      if (wide.some(([seg, room]) => within(p, seg, room)) || l.roads.some((o) => o !== road && within(p, o, 7))) continue
      if (country && !l.houses.some((h) => Math.abs(h.p[0] - p[0]) + Math.abs(h.p[1] - p[1]) < 48)) continue
      // The arm reaches over the road.
      const arm: P = [u[1] * s, -u[0] * s]
      at.push(new THREE.Matrix4().compose(new V(p[0], -0.4, -p[1]), new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(arm[1], arm[0])), new V(1, 1, 1)))
      heads.push(p[0] + arm[0] * 1.95, 8.3, -(p[1] + arm[1] * 1.95))
      pools.push(new THREE.Matrix4().makeTranslation(p[0] + arm[0] * 4, 0.75, -(p[1] + arm[1] * 4)))
    }
  })
  if (!at.length) return g
  g.add(...new Copies(kit.get('lamp')!, mats, at, false, false).meshes)
  if (glow) {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(heads, 3))
    const light = { color: '#ffd9a0', map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }
    g.add(new THREE.Points(geo, new THREE.PointsMaterial({ ...light, size: 7 })))
    const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(34, 34).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...light, opacity: 0.4 }), pools.length)
    pools.forEach((m, i) => pool.setMatrixAt(i, m))
    g.add(pool)
  }
  return g
}

/** The kit's materials: some of its surfaces are thin sheets that you can see from both sides. */
export function twoSided(mats: Mats): Mats {
  return Object.fromEntries(Object.entries(mats).map(([k, m]) => {
    const c = m.clone()
    c.side = THREE.DoubleSide
    return [k, c]
  }))
}

/** A service vehicle, nose along +x. */
export const vehicle = (kind: Vehicle['kind'], kit: Model, mats: Mats) => meshes(kit.get(kind)!, mats)

// ---------- paint and roads ----------

/** Paint lies so thin on the ground that it needs a nudge towards the eye, or the two flicker through each other. */
export function paintMaterial(color: string) {
  return new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
}

/** A painted line between two points, `off` metres to its left. */
export function line(a: P, b: P, w: number, off = 0): Poly {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const n: P = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]
  const at = (p: P, k: number): P => [p[0] + n[0] * k, p[1] + n[1] * k]
  return [at(a, off - w / 2), at(b, off - w / 2), at(b, off + w / 2), at(a, off + w / 2)]
}

/** Edge lines and a broken centre line on every road, left out where roads meet or cross a taxiway. */
export function roadLines(roads: [P, P][], width: number, others: [P, P][], taxiways: [P, P][], centre: boolean): Poly[] {
  const out: Poly[] = []
  // At a crossing the lines stop; a piece that simply runs on from this one in the same direction is no crossing.
  const same = (p: P, q: P) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 0.1
  const room = (o: [P, P], [a, b]: [P, P]) => {
    if (!same(o[0], b) && !same(o[1], a)) return width * 0.5 + 6
    const [ex, ey, fx, fy] = [b[0] - a[0], b[1] - a[1], o[1][0] - o[0][0], o[1][1] - o[0][1]]
    return (ex * fx + ey * fy) / (Math.hypot(ex, ey) * Math.hypot(fx, fy)) > 0.94 ? 0 : width * 0.5 + 6
  }
  for (const road of roads) {
    const [a, b] = road
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    const at = (d: number): P => [a[0] + ((b[0] - a[0]) * d) / L, a[1] + ((b[1] - a[1]) * d) / L]
    const step = 6
    for (let d = 0; d + step <= L; d += step) {
      const mid = at(d + step / 2)
      if (others.some((o) => o !== road && within(mid, o, room(o, road))) || taxiways.some((t) => within(mid, t, 19))) continue
      for (const s of [-1, 1]) out.push(line(at(d), at(d + step), 0.22, s * (width / 2 - 0.6)))
      if (centre && Math.round(d / step) % 2 === 0) out.push(line(at(d + 0.8), at(d + 4.4), 0.2))
    }
  }
  return out
}

/** Farm fields and mown grass, with rows that follow the long side of each piece. */
export function rows(polys: Poly[], y: number, color: string, kind: 'rows' | 'mown', tile: number): THREE.Mesh {
  const geos = polys.map((p) => {
    const g = new THREE.BufferGeometry()
    const pos: number[] = []
    const uv: number[] = []
    const e = [0, 1].map((i) => [p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]] as P)
    const d = Math.hypot(...e[0]) >= Math.hypot(...e[1]) ? e[0] : e[1]
    const L = Math.hypot(...d) || 1
    for (let i = 1; i < p.length - 1; i++) for (const q of [p[0], p[i], p[i + 1]]) {
      pos.push(q[0], y, -q[1])
      const x = q[0] - p[0][0]
      const z = q[1] - p[0][1]
      uv.push((x * d[0] + z * d[1]) / L / tile, (x * -d[1] + z * d[0]) / L / tile)
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    return g
  })
  const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshLambertMaterial({ color, map: fieldTexture(kind), side: THREE.DoubleSide }))
  geos.forEach((g) => g.dispose())
  m.receiveShadow = true
  return m
}
