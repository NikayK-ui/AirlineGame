// The terminal and its equipment in 3D, put together from the kit made by scripts/blender/build_airport.py.
import * as THREE from 'three'
import type { Layout, P, Poly } from './airportLayout'
import type { Paint } from './airportPaint'
import { rng } from './airportLayout'
import { SCALE, type Moving } from './airportTraffic'
import { Copies, type Model } from './models3d'
import { SKINS } from './planePaint'

const V = THREE.Vector3
const UP = new V(0, 1, 0)
const BAY = 6 // width of a facade piece
const FLOOR = 16 // height of a facade piece

/** Which building is the main hall (the others are piers, satellites or your own terminal). */
export function mainBuilding(l: Layout): number {
  return l.style === 'linear' || l.style === 'u' ? 0 : l.buildings.length - 1 - (l.sites.some((x) => x.kind === 'ownTerminal') ? 1 : 0)
}

/** Heights of the walls: the main hall behind piers is twice as high. */
export const wallHeight = (l: Layout, i: number) => (i === mainBuilding(l) && l.style !== 'linear' && l.style !== 'u' ? 2 * FLOOR : FLOOR)

/** A site seen along its long side: origin, unit vectors along and across, and its size. */
function frame(b: Poly) {
  const e1 = new V(b[1][0] - b[0][0], 0, -(b[1][1] - b[0][1]))
  const e2 = new V(b[3][0] - b[0][0], 0, -(b[3][1] - b[0][1]))
  const long = e1.length() >= e2.length()
  const [u, v] = long ? [e1, e2] : [e2, e1]
  const L = u.length()
  const S = v.length()
  return { o: new V(b[0][0], 0, -b[0][1]), u: u.normalize(), v: v.normalize(), L, S }
}

/** Lit rooms behind the glass at night: some brighter, some dark. */
function roomsTexture() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#5a4526'
  g.fillRect(0, 0, 128, 64)
  const r = rng('rooms')
  for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) {
    const k = 0.45 + r() * 0.55
    const grad = g.createLinearGradient(0, y * 32, 0, y * 32 + 30)
    grad.addColorStop(0, `rgba(255,${200 + r() * 40},${130 + r() * 70},${k})`)
    grad.addColorStop(1, `rgba(200,140,70,${k * 0.7})`)
    g.fillStyle = grad
    g.fillRect(x * 32, y * 32, 32, 29)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function facadeMaterial(night: boolean) {
  return new THREE.MeshStandardMaterial({
    vertexColors: true, color: night ? '#1a2530' : '#9cc4de', roughness: 0.06, metalness: 0.72, side: THREE.DoubleSide,
    ...(night ? { emissive: new THREE.Color('#ffffff'), emissiveMap: roomsTexture(), emissiveIntensity: 0.85 } : {}),
  })
}

/** Flat roof with a white rounded edge that sticks out over the walls. */
function flatRoof(b: Poly, h: number, white: THREE.Material, top: THREE.Material) {
  const { o, u, v, L, S } = frame(b)
  const out = 1.7
  const g = new THREE.Group()
  const shape = (e: number, r: number) => {
    const s = new THREE.Shape()
    const x0 = -e, y0 = -e, x1 = L + e, y1 = S + e
    s.moveTo(x0 + r, y0)
    s.lineTo(x1 - r, y0).quadraticCurveTo(x1, y0, x1, y0 + r)
    s.lineTo(x1, y1 - r).quadraticCurveTo(x1, y1, x1 - r, y1)
    s.lineTo(x0 + r, y1).quadraticCurveTo(x0, y1, x0, y1 - r)
    s.lineTo(x0, y0 + r).quadraticCurveTo(x0, y0, x0 + r, y0)
    return s
  }
  const rim = shape(out, 2.5)
  rim.holes.push(new THREE.Path(shape(out - 1, 2).getPoints(4)))
  const mk = (s: THREE.Shape, depth: number, y: number, m: THREE.Material) => {
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 4 })
    // Shape x runs along u and shape y along v; the depth goes up.
    geo.applyMatrix4(new THREE.Matrix4().makeBasis(u, v, UP).setPosition(o.x, y, o.z))
    const x = new THREE.Mesh(geo, m)
    x.castShadow = x.receiveShadow = true
    g.add(x)
  }
  mk(rim, 1.6, h, white)
  mk(shape(out - 1, 2), 1, h, top)
  return g
}

/** Curved roof of the main hall, with glass strips across it and glass under the arch. */
function vaultRoof(b: Poly, h: number, mats: { shell: THREE.Material; white: THREE.Material; glass: THREE.Material }) {
  const { o, u, v, L, S } = frame(b)
  const over = 7 // how far the roof reaches past the long walls
  const end = 5
  const rise = Math.min(13, S * 0.11)
  const n = 20
  const line = (t: number) => h + 0.4 + rise * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * t)), 0.9) - rise * 0.12
  const at = (x: number, t: number, dy = 0) => o.clone().addScaledVector(u, x).addScaledVector(v, -over + t * (S + 2 * over)).setY(line(t) + dy)
  const quads: Record<'shell' | 'white' | 'glass', number[]> = { shell: [], white: [], glass: [] }
  const quad = (k: keyof typeof quads, a: THREE.Vector3, b2: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    for (const p of [a, b2, c, a, c, d]) quads[k].push(p.x, p.y, p.z)
  }
  const cells = Math.max(3, Math.round(L / 27))
  const w = (L + 2 * end) / cells
  const strip = 5
  const T = 1.3
  for (let i = 0; i < cells; i++) {
    const x0 = -end + i * w
    const cuts: [number, number, boolean][] = [[x0, x0 + (w - strip) / 2, false], [x0 + (w - strip) / 2, x0 + (w + strip) / 2, true], [x0 + (w + strip) / 2, x0 + w, false]]
    for (let j = 0; j < n; j++) {
      const [t0, t1] = [j / n, (j + 1) / n]
      for (const [a, c, glass] of cuts) quad(glass && t0 >= 0.15 && t1 <= 0.86 ? 'glass' : 'shell', at(a, t0), at(c, t0), at(c, t1), at(a, t1))
      quad('white', at(x0, t0, -T), at(x0 + w, t0, -T), at(x0 + w, t1, -T), at(x0, t1, -T))
    }
  }
  for (let j = 0; j < n; j++) for (const x of [-end, L + end]) quad('white', at(x, j / n), at(x, (j + 1) / n), at(x, (j + 1) / n, -T), at(x, j / n, -T))
  for (const t of [0, 1]) quad('white', at(-end, t), at(L + end, t), at(L + end, t, -T), at(-end, t, -T))
  // Glass between the walls and the arch.
  const wallT = (y: number) => (y + over) / (S + 2 * over)
  const base = (x: number, y: number) => o.clone().addScaledVector(u, x).addScaledVector(v, y).setY(h - 0.2)
  const under = (x: number, y: number) => base(x, y).setY(line(wallT(y)) - T)
  for (const x of [0, L]) for (let j = 0; j < n; j++) quad('glass', base(x, (S * j) / n), base(x, (S * (j + 1)) / n), under(x, (S * (j + 1)) / n), under(x, (S * j) / n))
  for (const y of [0, S]) quad('glass', base(0, y), base(L, y), under(L, y), under(0, y))
  const g = new THREE.Group()
  for (const [k, pos] of Object.entries(quads)) {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.computeVertexNormals()
    const col = new Float32Array(pos.length).fill(1)
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2).fill(0.4), 2))
    const m = new THREE.Mesh(geo, mats[k as keyof typeof mats])
    m.castShadow = k !== 'glass'
    m.receiveShadow = true
    g.add(m)
  }
  return g
}

export interface KitMaterials {
  [surface: string]: THREE.Material
}

/** All terminal buildings: facades, roofs, roof windows and roof units. */
export function terminalGroup(l: Layout, paint: Paint, kit: Model, mats: KitMaterials, snow: boolean, dark: boolean): THREE.Group {
  const g = new THREE.Group()
  const place: Record<string, THREE.Matrix4[]> = { bayDoor: [], bayWindow: [], bayTop: [], hvac: [] }
  const white = new THREE.MeshStandardMaterial({ color: '#f3f5f7', roughness: 0.4, side: THREE.DoubleSide })
  const shell = new THREE.MeshStandardMaterial({ color: snow ? '#f4f7fa' : '#d9dee3', roughness: snow ? 0.9 : 0.38, metalness: snow ? 0 : 0.45, side: THREE.DoubleSide })
  const top = new THREE.MeshStandardMaterial({ color: snow ? '#eef2f5' : dark ? '#4a5057' : '#8b939b', roughness: 0.92, side: THREE.DoubleSide })
  const main = mainBuilding(l)
  const rand = rng('facade')
  l.buildings.forEach((b, i) => {
    const h = wallHeight(l, i)
    const cx = (b[0][0] + b[2][0]) / 2
    const cz = -(b[0][1] + b[2][1]) / 2
    for (let k = 0; k < 4; k++) {
      let a = new V(b[k][0], 0, -b[k][1])
      let c = new V(b[(k + 1) % 4][0], 0, -b[(k + 1) % 4][1])
      const d = new V().subVectors(c, a)
      const out = new V().crossVectors(d, UP)
      // The outside of a facade piece is on its +z side.
      if (out.dot(new V((a.x + c.x) / 2 - cx, 0, (a.z + c.z) / 2 - cz)) < 0) {
        ;[a, c] = [c, a]
        d.negate()
        out.negate()
      }
      const len = d.length()
      const n = Math.max(1, Math.round(len / BAY))
      d.normalize()
      out.normalize()
      for (let j = 0; j < n; j++) {
        const p = a.clone().addScaledVector(d, (len * j) / n)
        const m = new THREE.Matrix4().makeBasis(d.clone().multiplyScalar(len / n / BAY), UP, out).setPosition(p)
        place[rand() < 0.3 ? 'bayDoor' : 'bayWindow'].push(m)
        for (let y = FLOOR; y < h; y += FLOOR) place.bayTop.push(m.clone().setPosition(p.x, y, p.z))
      }
      // Corner post.
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.5, h - 0.3, 1.5), white)
      post.position.set(a.x, h / 2, a.z)
      post.rotation.y = Math.atan2(-d.z, d.x)
      post.castShadow = true
      g.add(post)
    }
    // A plain dark core behind the glass throws the shadow, which is much lighter work than all the facade pieces.
    const f = frame(b)
    const core = new THREE.Mesh(new THREE.BoxGeometry(f.L - 1, h - 0.5, f.S - 1), new THREE.MeshBasicMaterial({ color: '#0c1116' }))
    core.applyMatrix4(new THREE.Matrix4().makeBasis(f.u, UP, new V().crossVectors(f.u, UP)).setPosition(cx, h / 2, cz))
    core.castShadow = true
    g.add(core)
    g.add(i === main ? vaultRoof(b, h, { shell, white, glass: mats.facade }) : flatRoof(b, h, white, top))
  })
  // Roof windows and units; the main hall has its own glass strips.
  const windows: number[] = []
  for (const x of paint.skylights) {
    if (x.b === main) continue
    const y = wallHeight(l, x.b) + 1
    const q = x.poly.map((p) => new V(p[0], y, -p[1]))
    const r = q.map((p) => p.clone().setY(y + 0.6))
    const tri = (...v: THREE.Vector3[]) => v.forEach((p) => windows.push(p.x, p.y, p.z))
    tri(r[0], r[1], r[2], r[0], r[2], r[3])
    for (let k = 0; k < 4; k++) tri(q[k], q[(k + 1) % 4], r[(k + 1) % 4], q[k], r[(k + 1) % 4], r[k])
  }
  if (windows.length) {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(windows, 3))
    geo.computeVertexNormals()
    g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: snow ? '#e8eef3' : '#7fa3ba', roughness: snow ? 0.8 : 0.1, metalness: snow ? 0 : 0.6, side: THREE.DoubleSide })))
  }
  for (const x of paint.units) {
    if (x.b === main) continue
    const [p0, p1, p2] = x.poly
    const w = Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    const d = Math.hypot(p2[0] - p1[0], p2[1] - p1[1])
    const q = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(p1[1] - p0[1], p1[0] - p0[0]))
    place.hvac.push(new THREE.Matrix4().compose(new V((p0[0] + p2[0]) / 2, wallHeight(l, x.b) + 1, -(p0[1] + p2[1]) / 2), q, new V(w / 7, Math.max(0.8, x.h / 2.4), d / 3)))
  }
  for (const [name, at] of Object.entries(place)) if (at.length) g.add(...new Copies(kit.get(name)!, mats, at, false, name === 'hvac').meshes)
  return g
}

interface Dock {
  p: THREE.Vector3 // where the cab's opening is, floor height in y
  h: number // which way the cab faces (rotation about y)
}

/** The passenger bridges: each one drives to the front left door of the plane at its gate, and back when it leaves. */
export class Bridges {
  readonly group = new THREE.Group()
  private readonly parts: Record<string, Copies> = {}
  private readonly gates: { root: THREE.Vector3; rest: Dock; now: Dock; stand: P; nose: THREE.Vector3; left: THREE.Vector3; moved: boolean }[]

  constructor(l: Layout, kit: Model, mats: KitMaterials) {
    this.gates = l.gates.filter((g) => g.bridge).map((g) => {
      const hr = (g.nose * Math.PI) / 180
      const nose = new V(Math.sin(hr), 0, -Math.cos(hr))
      const left = new V(nose.z, 0, -nose.x) // to the pilot's left
      const at = (fwd: number, l2: number, y: number) => new V(g.stand[0], y, -g.stand[1]).addScaledVector(nose, fwd).addScaledVector(left, l2)
      const rest: Dock = { p: at(-9, 13, 4.2), h: 0 }
      rest.h = this.heading(left.clone().negate())
      return { root: at(3.5, 19, 5.2), rest, now: { p: rest.p.clone(), h: rest.h }, stand: g.stand, nose, left, moved: true }
    })
    const blank = this.gates.map(() => new THREE.Matrix4().makeScale(0, 0, 0))
    for (const name of ['rotunda', 'column', 'corridor', 'tunnelA', 'tunnelB', 'head', 'legs', 'bogie']) {
      this.parts[name] = new Copies(kit.get(name === 'corridor' ? 'tunnelA' : name)!, mats, blank, true)
      this.group.add(...this.parts[name].meshes)
    }
    // The fixed parts: the round room on its column and the corridor into the building.
    this.gates.forEach((g, i) => {
      const turn = new THREE.Quaternion().setFromAxisAngle(UP, this.heading(g.nose))
      this.parts.rotunda.set(i, new THREE.Matrix4().makeTranslation(g.root.x, g.root.y, g.root.z))
      this.parts.column.set(i, new THREE.Matrix4().makeScale(1, g.root.y - 0.2, 1).setPosition(g.root.x, 0, g.root.z))
      this.parts.corridor.set(i, new THREE.Matrix4().compose(g.root.clone().addScaledVector(g.nose, 1.6), turn, new V(0.4, 1, 1)))
    })
    this.update([], true)
  }

  private heading(d: THREE.Vector3) {
    return Math.atan2(-d.z, d.x)
  }

  update(planes: Moving[], jump = false) {
    this.gates.forEach((g, i) => {
      // The parked plane whose nose is at this stand.
      const m = planes.find((x) => {
        if (x.state !== 'gate') return false
        const half = (x.v.length * SCALE) / 2 + 4
        return Math.hypot(x.p[0] + g.nose.x * half - g.stand[0], x.p[1] - g.nose.z * half - g.stand[1]) < 6
      })
      let goal = g.rest
      const skin = m && SKINS[m.v.model]
      // Propeller planes and low jets are boarded by stairs: a bridge cannot come down that far.
      if (m && skin && !skin.props && skin.door.sill * SCALE > 2.1) {
        const k = (m.v.length * SCALE) / skin.length
        const back = 4 + skin.door.x * k
        const side = skin.door.half * k + 0.1
        const sill = skin.door.sill * k
        goal = { p: new V(g.stand[0], sill, -g.stand[1]).addScaledVector(g.nose, -back).addScaledVector(g.left, side), h: g.rest.h }
      }
      const gap = goal.p.distanceTo(g.now.p)
      if (gap < 0.02 && !g.moved && !jump) return
      // About 1 m a second (this runs 20 times a second); in one go when the view opens.
      g.now.p.lerp(goal.p, jump || gap < 0.05 ? 1 : Math.min(1, 0.05 / gap))
      g.moved = gap >= 0.02
      this.pose(i, g.root, g.now, g.left)
    })
  }

  private pose(i: number, root: THREE.Vector3, d: Dock, left: THREE.Vector3) {
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, d.h)
    // The cab's opening is 2.3 m ahead of its middle.
    const cab = d.p.clone().addScaledVector(left, 2.3)
    this.parts.head.set(i, new THREE.Matrix4().compose(cab, turn, new V(1, 1, 1)))
    const end = cab.clone().addScaledVector(left, 1.2)
    const run = new V().subVectors(end, root)
    const len = run.length()
    const x = run.clone().normalize()
    const z = new V().crossVectors(x, UP).normalize()
    const y = new V().crossVectors(z, x)
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
    const a = len * 0.56
    this.parts.tunnelA.set(i, new THREE.Matrix4().compose(root.clone().addScaledVector(x, 1.2), q, new V((a - 1.2) / 10, 1, 1)))
    this.parts.tunnelB.set(i, new THREE.Matrix4().compose(root.clone().addScaledVector(x, a - 1).addScaledVector(y, 0.12), q, new V((len - a + 1) / 10, 1, 1)))
    const foot = root.clone().addScaledVector(x, len * 0.8)
    const flat = new THREE.Quaternion().setFromAxisAngle(UP, this.heading(x))
    this.parts.legs.set(i, new THREE.Matrix4().compose(new V(foot.x, 0.6, foot.z), flat, new V(1, Math.max(0.5, foot.y - 0.5), 1)))
    this.parts.bogie.set(i, new THREE.Matrix4().compose(new V(foot.x, 0.45, foot.z), flat, new V(1, 1, 1)))
  }
}

/** Tugs, baggage trains, belt loaders and cones round every gate. */
export function groundEquipment(l: Layout, kit: Model, mats: KitMaterials): THREE.Group {
  const g = new THREE.Group()
  const at: Record<string, THREE.Matrix4[]> = { pushback: [], baggage: [], loader: [], cone: [] }
  l.gates.forEach((gate, i) => {
    const r = rng('gse:' + i)
    const hr = (gate.nose * Math.PI) / 180
    const nose = new V(Math.sin(hr), 0, -Math.cos(hr))
    const right = new V(-nose.z, 0, nose.x)
    const put = (name: string, fwd: number, side: number, turn: number) => {
      const p = new V(gate.stand[0], 0.42, -gate.stand[1]).addScaledVector(nose, fwd).addScaledVector(right, side)
      at[name].push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-nose.z, nose.x) + turn), new V(1.15, 1.15, 1.15)))
    }
    if (r() < 0.75) put('pushback', 3.4, 9 + r() * 3, Math.PI / 2 + r() * 0.2)
    if (r() < 0.8) put('baggage', 2 - r() * 3, 24 + r() * 6, Math.PI / 2 * (r() < 0.5 ? 1 : -1))
    if (r() < 0.6) put('baggage', -20 - r() * 5, 33 + r() * 4, r() * 0.4)
    if (r() < 0.7) put('loader', -7 - r() * 3, 20 + r() * 5, Math.PI / 2 + 0.3)
    for (const s of [-1, 1]) put('cone', -3, s * 5.5, 0)
  })
  for (const [name, list] of Object.entries(at)) if (list.length) g.add(...new Copies(kit.get(name)!, mats, list).meshes)
  return g
}
