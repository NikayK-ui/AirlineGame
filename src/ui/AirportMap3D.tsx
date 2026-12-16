// The airport plan in 3D. Loaded only when someone switches to 3D (three.js is big), and it all runs in the browser.
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Layout, P, Poly } from './airportLayout'
import { SCALE, type Moving, type Visit } from './airportTraffic'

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

function slab(poly: Poly, height: number, color: string, y = 0) {
  const shape = new THREE.Shape(poly.map((p) => new THREE.Vector2(p[0], p[1])))
  const g = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
  g.rotateX(-Math.PI / 2)
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color }))
  m.position.y = y
  m.castShadow = height > 2
  m.receiveShadow = true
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

export default function AirportMap3D({ layout, planes, dark, activeRunway }: { layout: Layout; planes: () => Moving[]; dark: boolean; activeRunway: number }) {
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
    for (const a of layout.aprons) scene.add(slab(a, 0.4, dark ? '#4a4f55' : '#cfd2d6'))
    scene.add(slab(layout.extras.parking, 0.4, dark ? '#3e4247' : '#b9bcc0'))
    for (const [a, b] of layout.taxiways) scene.add(strip(a, b, 26, 0.2, dark ? '#5c6166' : '#b4b8bc'))
    layout.runways.forEach((r, i) => {
      scene.add(strip(r.a, r.b, r.w * 1.3, 0.6, i === activeRunway ? '#2f3337' : '#43484d'))
      // Centre line dashes.
      const n = Math.floor(r.len / 70)
      for (let k = 1; k < n - 1; k += 2) {
        const p = (k * 70) / r.len
        const q = Math.min(1, p + 36 / r.len)
        scene.add(strip([r.a[0] + (r.b[0] - r.a[0]) * p, r.a[1] + (r.b[1] - r.a[1]) * p], [r.a[0] + (r.b[0] - r.a[0]) * q, r.a[1] + (r.b[1] - r.a[1]) * q], 2.5, 1.1, '#ffffff'))
      }
    })
    layout.buildings.forEach((b, i) => {
      const last = i === layout.buildings.length - 1 && layout.style !== 'linear' && layout.style !== 'u'
      scene.add(slab(b, last ? 34 : 18, dark ? '#9aa3ad' : '#eef1f4'))
    })
    for (const [a, b] of layout.extras.links) scene.add(strip(a, b, 10, 6, '#adb5bd'))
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
        const mat = m.material as THREE.Material | undefined
        mat?.dispose?.()
      })
      renderer.dispose()
      el.removeChild(renderer.domElement)
    }
  }, [layout, dark, activeRunway, planes])
  return <div ref={host} className="ap-map-3d" />
}
