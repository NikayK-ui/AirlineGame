// The airport plan in 3D. Loaded only when someone switches to 3D (three.js is big), and it all runs in the browser.
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Layout, P, Poly } from './airportLayout'
import { airportPaint, type RunwayNumber } from './airportPaint'
import { SCALE, type Moving, type Vehicle, type Visit } from './airportTraffic'

const toV = (p: P, y = 0) => new THREE.Vector3(p[0], y, -p[1])

function strip(a: P, b: P, width: number, y: number, color: string) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const g = new THREE.BoxGeometry(len, 0.5, width)
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color }))
  m.position.set((a[0] + b[0]) / 2, y, -(a[1] + b[1]) / 2)
  m.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0])
  m.receiveShadow = true
  return m
}

/** Glass facade: blue panes with light frames, one floor (4 m) and one bay (3 m) per tile. */
function facadeTexture(dark: boolean): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = dark ? '#c9d6e3' : '#e9eef3'
  g.fillRect(0, 0, 64, 64)
  const grad = g.createLinearGradient(0, 0, 0, 64)
  grad.addColorStop(0, dark ? '#ffd56b' : '#4dabf7')
  grad.addColorStop(1, dark ? '#f59f00' : '#1971c2')
  g.fillStyle = grad
  g.fillRect(4, 6, 56, 50)
  g.fillStyle = dark ? '#c9d6e3' : '#e9eef3'
  g.fillRect(30, 6, 4, 50)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1 / 9, 1 / 5.5)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function slab(poly: Poly, height: number, color: string, y = 0, walls?: THREE.Material) {
  const shape = new THREE.Shape(poly.map((p) => new THREE.Vector2(p[0], p[1])))
  const g = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
  g.rotateX(-Math.PI / 2)
  const roof = new THREE.MeshLambertMaterial({ color })
  const m = new THREE.Mesh(g, walls ? [roof, walls] : roof)
  m.position.y = y
  m.castShadow = height > 2
  m.receiveShadow = true
  return m
}

/** Flat paint (convex polygons) as one mesh at height y. */
function flat(polys: Poly[], y: number, color: string) {
  const pos: number[] = []
  for (const p of polys) for (let i = 1; i < p.length - 1; i++) for (const q of [p[0], p[i], p[i + 1]]) pos.push(q[0], y, -q[1])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }))
  m.receiveShadow = true
  return m
}

/** Blocks (rooftop units) as one mesh, each standing on its own base height. */
function blocks(list: { poly: Poly; base: number; h: number }[], color: string) {
  if (!list.length) return null
  const geos = list.map((x) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(x.poly.map((p) => new THREE.Vector2(p[0], p[1]))), { depth: x.h, bevelEnabled: false })
    g.rotateX(-Math.PI / 2)
    g.translate(0, x.base, 0)
    return g
  })
  const merged = mergeGeometries(geos)
  geos.forEach((g) => g.dispose())
  const m = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ color }))
  m.castShadow = true
  return m
}

/** A runway number painted flat on the runway. */
function numberMesh(n: RunwayNumber, y: number) {
  const c = document.createElement('canvas')
  c.width = 64 * Math.max(1, n.text.length)
  c.height = 96
  const g = c.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.font = '700 92px Inter, system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(n.text, c.width / 2, c.height / 2 + 4, c.width - 4)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const h = n.h * 1.15
  const m = new THREE.Mesh(new THREE.PlaneGeometry((h * c.width) / c.height, h), new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false }))
  m.rotation.order = 'YXZ'
  m.rotation.x = -Math.PI / 2
  m.rotation.y = Math.atan2(-n.up[0], n.up[1])
  m.position.set(n.p[0], y, -n.p[1])
  return m
}

function wingGeo(span: number, straight: boolean, delta: boolean): THREE.BufferGeometry {
  // Wing outline in (x along the plane, z sideways), made into a thin slab.
  const half = span / 2
  const pts: [number, number][] = delta
    ? [[0.2, 0], [-0.45, -half], [-0.45, half]]
    : straight
      ? [[0.1, -half], [0.1, half], [-0.02, half], [-0.02, -half]]
      : [[0.1, 0], [-0.2, -half], [-0.28, -half], [-0.12, 0], [-0.28, half], [-0.2, half]]
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false })
  g.rotateX(Math.PI / 2)
  return g
}

/** A low-poly plane, 1 unit long, nose along +x, shaped after its kind and painted in its livery. */
function planeMesh(v: Visit): THREE.Group {
  const k = v.kind
  const g = new THREE.Group()
  const mat = (c: string) => new THREE.MeshLambertMaterial({ color: c })
  const bodyMat = mat(v.body)
  const tailMat = mat(v.tail)
  const wingMat = mat('#c3c8cd')
  const engMat = mat(v.engine)
  const r = k === 'superjumbo' ? 0.05 : k === 'jumbo' ? 0.047 : k === 'wide' || k === 'tri' ? 0.044 : k === 'super' ? 0.024 : 0.036
  const y0 = r + 0.025
  const fus = new THREE.Mesh(new THREE.CapsuleGeometry(r, 1 - 2 * r, 4, 12), bodyMat)
  fus.rotation.z = Math.PI / 2
  fus.position.y = y0
  if (k === 'superjumbo') fus.scale.set(1.3, 1, 1)
  g.add(fus)
  // Belly colour and the cheatline in the accent colour along both sides.
  if (v.belly !== v.body) {
    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.97, 1 - 2 * r - 0.02, 4, 12), mat(v.belly))
    belly.rotation.z = Math.PI / 2
    belly.position.y = y0 - r * 0.18
    g.add(belly)
  }
  for (const sg of [1, -1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.78, r * 0.22, 0.004), mat(v.accent))
    stripe.position.set(-0.02, y0 - r * 0.15, sg * r * (k === 'superjumbo' ? 1.0 : 1.0))
    g.add(stripe)
  }
  if (k === 'jumbo') {
    const hump = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.75, 0.22, 4, 10), bodyMat)
    hump.rotation.z = Math.PI / 2
    hump.position.set(0.24, y0 + r * 0.55, 0)
    g.add(hump)
  }
  const straight = k === 'prop' || k === 'highwing'
  const span = k === 'super' ? 0.42 : straight ? 1.05 : k === 'rear' ? 0.85 : 0.95
  const wing = new THREE.Mesh(wingGeo(span, straight, k === 'super'), wingMat)
  wing.position.y = straight && (k === 'highwing' || v.engines === 2) ? y0 + r * 0.9 : y0 - r * 0.6
  g.add(wing)
  // Tail: tailplane (on top of the fin for T-tails) and fin in the tail colour.
  if (k !== 'super') {
    const tTail = k === 'rear' || k === 'highwing'
    const stab = new THREE.Mesh(wingGeo(0.36, false, false), tailMat)
    stab.scale.set(0.5, 1, 1)
    stab.position.set(-0.39, tTail ? y0 + r + 0.15 : y0, 0)
    g.add(stab)
  }
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.17, 0.012), tailMat)
  fin.position.set(-0.41, y0 + r + 0.075, 0)
  fin.rotation.z = 0.35
  g.add(fin)
  // Engines.
  const pod = (x: number, y: number, z: number, len = 0.11, rad = r * 0.55) => {
    const e = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.9, len, 10), engMat)
    e.rotation.z = Math.PI / 2
    e.position.set(x, y, z)
    g.add(e)
    return e
  }
  if (k === 'rear') {
    for (const sg of [1, -1]) pod(-0.3, y0 + r * 0.4, sg * (r + 0.03))
    if (v.engines === 3) pod(-0.36, y0 + r + 0.02, 0)
  } else if (k === 'super') {
    for (const z of [-0.11, -0.06, 0.06, 0.11]) pod(-0.35, y0 - r - 0.005, z, 0.16, 0.014)
  } else {
    const ys = v.engines >= 4 ? [0.15, 0.3] : [0.17]
    for (const z of ys) for (const sg of [1, -1]) {
      const zz = z * sg * (span / 0.95)
      if (straight) {
        pod(0.07, wing.position.y - 0.005, zz, 0.14, r * 0.45)
        const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.004, 16), mat('#495057'))
        prop.rotation.z = Math.PI / 2
        prop.position.set(0.145, wing.position.y - 0.005, zz)
        ;(prop.material as THREE.MeshLambertMaterial).transparent = true
        ;(prop.material as THREE.MeshLambertMaterial).opacity = 0.35
        g.add(prop)
      } else pod(0.08 - z * 0.6, wing.position.y - r * 0.5, zz)
    }
    if (k === 'tri') pod(-0.36, y0 + r + 0.03, 0)
  }
  g.traverse((o) => { o.castShadow = true })
  return g
}

export default function AirportMap3D({ layout, planes, vehicles, dark, activeRunway }: { layout: Layout; planes: () => Moving[]; vehicles: () => Vehicle[]; dark: boolean; activeRunway: number }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = host.current!
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
    renderer.setSize(el.clientWidth, el.clientHeight)
    renderer.shadowMap.enabled = true
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(dark ? '#16222e' : '#bfe3ff')
    scene.fog = new THREE.Fog(scene.background, 6000, 16000)
    const [f0, g0, f1, g1] = layout.focus
    const centre = new THREE.Vector3((f0 + f1) / 2, 0, -(g0 + g1) / 2)
    const size = Math.max(f1 - f0, g1 - g0)
    const camera = new THREE.PerspectiveCamera(45, el.clientWidth / el.clientHeight, 5, 40000)
    camera.position.set(centre.x + size * 0.22, size * 0.2, centre.z + size * 0.38)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(centre)
    controls.maxPolarAngle = Math.PI * 0.47
    controls.minDistance = 120
    controls.maxDistance = 14000
    controls.update()

    scene.add(new THREE.HemisphereLight(dark ? '#8aa' : '#ffffff', dark ? '#223' : '#7a8f5a', dark ? 1.2 : 1.6))
    const sun = new THREE.DirectionalLight('#ffffff', dark ? 0.6 : 1.6)
    sun.position.set(centre.x + 2000, 3000, centre.z + 1500)
    sun.target.position.copy(centre)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const sc = sun.shadow.camera
    sc.left = sc.bottom = -size
    sc.right = sc.top = size
    sc.far = 9000
    scene.add(sun, sun.target)

    const [x0, y0, x1, y1] = layout.bounds
    const ground = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) * 3, (y1 - y0) * 3), new THREE.MeshLambertMaterial({ color: dark ? '#2c4426' : '#8fbf6a' }))
    ground.rotation.x = -Math.PI / 2
    ground.position.set((x0 + x1) / 2, -0.5, -(y0 + y1) / 2)
    ground.receiveShadow = true
    scene.add(ground)
    for (const a of layout.aprons) scene.add(slab(a, 0.4, dark ? '#5a5f65' : '#c5c8cc'))
    scene.add(slab(layout.extras.parking, 0.4, dark ? '#3e4247' : '#b9bcc0'))
    // Asphalt taxiways with a yellow centre line.
    for (const [a, b] of layout.taxiways) {
      scene.add(strip(a, b, 30, 0.5, dark ? '#2b2f33' : '#454a50'))
      scene.add(strip(a, b, 1.4, 1.0, '#ffd43b'))
    }
    // Apron paint per gate: red safety box, yellow lead-in line, white stop bar; and the passenger bridge.
    const bridgeSide = new THREE.MeshLambertMaterial({ color: '#adb5bd' })
    const bridgeMat = [bridgeSide, bridgeSide, new THREE.MeshLambertMaterial({ color: '#40464c' }), bridgeSide, bridgeSide, bridgeSide]
    for (const g of layout.gates) {
      if (g.box) for (let i = 0; i < 4; i++) scene.add(strip(g.box[i], g.box[(i + 1) % 4], 0.6, 0.9, "#f03e3e"))
      if (g.lead) scene.add(strip(g.lead[0], g.lead[1], 1.2, 0.95, '#ffd43b'))
      if (g.stop) scene.add(strip(g.stop[0], g.stop[1], 1.5, 0.95, '#ffffff'))
      if (g.bridge) {
        const [p0, p1, p2, p3] = g.bridge
        const from: P = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2]
        const to: P = [(p2[0] + p3[0]) / 2, (p2[1] + p3[1]) / 2]
        const len = Math.hypot(to[0] - from[0], to[1] - from[1])
        const br = new THREE.Mesh(new THREE.BoxGeometry(len, 3.5, 4.5), bridgeMat)
        br.position.set((from[0] + to[0]) / 2, 5, -(from[1] + to[1]) / 2)
        br.rotation.y = Math.atan2(to[1] - from[1], to[0] - from[0])
        br.castShadow = true
        scene.add(br)
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 4, 6), bridgeSide)
        leg.position.set(to[0] - (to[0] - from[0]) * 0.15, 2, -(to[1] - (to[1] - from[1]) * 0.15))
        scene.add(leg)
      }
    }
    // Runways with precision markings, blast pads and hold short bars.
    const paint = airportPaint(layout)
    scene.add(flat(paint.pads, 0.55, dark ? '#3c4045' : '#5d6268'))
    layout.runways.forEach((r, i) => scene.add(strip(r.a, r.b, r.w * 1.25, 0.6, i === activeRunway ? '#2f3337' : '#43484d')))
    if (layout.extension) {
      const w = layout.runways.find((r) => r.b === layout.extension![1])?.w ?? 45
      scene.add(strip(layout.extension[0], layout.extension[1], w * 1.25, 0.62, '#25292d'))
    }
    scene.add(flat(paint.white, 1.0, '#f1f3f5'))
    scene.add(flat(paint.yellow, 1.3, '#fcc419'))
    for (const n of paint.numbers) scene.add(numberMesh(n, 1.05))
    // Buildings: glass facades, dark roofs with roof windows and units on top.
    const facade = new THREE.MeshLambertMaterial({ map: facadeTexture(dark), ...(dark ? { emissive: new THREE.Color('#3d2a00') } : {}) })
    const heightOf = (i: number) => (i === layout.buildings.length - 1 && layout.style !== 'linear' && layout.style !== 'u' ? 32 : 16)
    layout.buildings.forEach((b, i) => scene.add(slab(b, heightOf(i), dark ? '#2f3439' : '#40464c', 0, facade)))
    scene.add(flat(paint.skylights.map((x) => x.poly), 0, '#aeb8c2'))
    const sky = scene.children[scene.children.length - 1] as THREE.Mesh
    // Roof windows sit on each roof: lift the vertices to their building's height.
    {
      const pos = sky.geometry.getAttribute('position') as THREE.BufferAttribute
      let k = 0
      for (const x of paint.skylights) {
        const tris = (x.poly.length - 2) * 3
        for (let j = 0; j < tris; j++) pos.setY(k++, heightOf(x.b) + 0.15)
      }
      pos.needsUpdate = true
      sky.geometry.computeBoundingSphere()
    }
    const units = blocks(paint.units.map((x) => ({ poly: x.poly, base: heightOf(x.b), h: x.h })), '#b5bcc3')
    if (units) scene.add(units)
    for (const [a, b] of layout.extras.links) scene.add(strip(a, b, 10, 6, '#adb5bd'))
    // Upgrades: own terminal roof, lounge, hangar, winter depot, de-icing pad, kitchen; orange see-through when under way.
    const worksMat = new THREE.MeshLambertMaterial({ color: '#fd7e14', transparent: true, opacity: 0.45 })
    for (const x of layout.sites) {
      const h = Math.max(0.3, x.height)
      if (!x.ready) {
        const m = slab(x.poly, Math.max(1, h * 0.4), '#fd7e14', 0.4)
        m.material = worksMat
        scene.add(m)
        continue
      }
      const color = x.kind === 'deicing' ? '#b197fc' : x.kind === 'mroApron' ? (dark ? '#5a5f65' : '#c5c8cc') : x.color ?? '#ced4da'
      if (x.kind === 'mro' || x.kind === 'winterDepot' || x.kind === 'kitchen') scene.add(slab(x.poly, h, color, 0, new THREE.MeshLambertMaterial({ color: '#dee2e6' })))
      else scene.add(slab(x.poly, x.kind === 'ownTerminal' || x.kind === 'lounge' ? 1.5 : h, color, x.kind === 'ownTerminal' ? 16 : x.kind === 'lounge' ? 32 : 0.4))
    }
    const vehMeshes: THREE.Mesh[] = []
    const tw = layout.extras.tower
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(9, 12, 70, 12), new THREE.MeshLambertMaterial({ color: '#dee2e6' }))
    tower.position.copy(toV(tw, 35))
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(17, 14, 12, 12), new THREE.MeshLambertMaterial({ color: '#4dabf7' }))
    cab.position.copy(toV(tw, 76))
    tower.castShadow = cab.castShadow = true
    scene.add(tower, cab)

    // Planes: one mesh per visible visit, reused between frames.
    const meshes = new Map<string, THREE.Group>()
    let raf = 0
    let last = 0
    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame)
      if (ts - last < 50) return
      last = ts
      const seen = new Set<string>()
      for (const m of planes()) {
        seen.add(m.v.key)
        let g = meshes.get(m.v.key)
        if (!g) {
          g = planeMesh(m.v)
          meshes.set(m.v.key, g)
          scene.add(g)
        }
        g.scale.setScalar(m.v.length * SCALE)
        g.position.set(m.p[0], m.alt, -m.p[1])
        g.rotation.y = ((90 - m.h) * Math.PI) / 180
        g.visible = m.alpha > 0.02
      }
      for (const [k, g] of meshes) {
        if (seen.has(k)) continue
        scene.remove(g)
        meshes.delete(k)
      }
      const vs = vehicles()
      while (vehMeshes.length < vs.length) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 6), new THREE.MeshLambertMaterial({ color: vs[vehMeshes.length].color }))
        m.castShadow = true
        vehMeshes.push(m)
        scene.add(m)
      }
      vs.forEach((v, i) => {
        vehMeshes[i].position.set(v.p[0], 2.5, -v.p[1])
        vehMeshes[i].rotation.y = ((90 - v.h) * Math.PI) / 180
      })
      controls.update()
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(frame)
    const ro = new ResizeObserver(() => {
      renderer.setSize(el.clientWidth, el.clientHeight)
      camera.aspect = el.clientWidth / el.clientHeight
      camera.updateProjectionMatrix()
    })
    ro.observe(el)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.dispose()
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
        const mat = m.material as THREE.Material | THREE.Material[] | undefined
        for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {
          ;(x as THREE.MeshLambertMaterial).map?.dispose()
          x.dispose()
        }
      })
      renderer.dispose()
      el.removeChild(renderer.domElement)
    }
  }, [layout, dark, activeRunway, planes, vehicles])
  return <div ref={host} className="ap-map-3d" />
}
