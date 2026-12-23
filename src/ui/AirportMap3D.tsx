// The airport plan in 3D. Loaded only when someone switches to 3D (three.js is big), and it all runs in the browser.
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Livery } from '../engine/types'
import type { Layout, P, Poly } from './airportLayout'
import { airportLights, airportPaint, apronMasts, type RunwayNumber } from './airportPaint'
import { SCALE, type Moving, type Vehicle, type Visit } from './airportTraffic'
import { Bridges, facadeMaterial, groundEquipment, mainBuilding, terminalGroup, wallHeight } from './airportModels'
import { finishes, model, type Model } from './models3d'
import { paintPlane, planeGroup, spinProps } from './planePaint'
import { groundTexture, growGrass, horizonColor, layGround, skyTexture, type Surface } from './scenery3d'
import { buildings, cars, hasModel, houses, lamps, line, paintMaterial, roadLines, rows, trees, twoSided, vehicle, yards } from './sceneryModels'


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

/** A soft round glow for lights. */
function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.25, 'rgba(255,255,255,0.8)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

/** Flat paint (convex polygons) as one mesh at height y. */
function flat(polys: Poly[], y: number, color: string, paint = true) {
  const pos: number[] = []
  for (const p of polys) for (let i = 1; i < p.length - 1; i++) for (const q of [p[0], p[i], p[i + 1]]) pos.push(q[0], y, -q[1])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  const m = new THREE.Mesh(g, paint ? paintMaterial(color) : new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }))
  m.receiveShadow = true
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

/** Control tower in one of four designs (0 Amsterdam, 1 Atlanta, 2 San Francisco, 3 Singapore). */
function towerMesh(p: P, style: number, dark: boolean) {
  const g = new THREE.Group()
  g.position.set(p[0], 0, -p[1])
  const mat = (color: string, glow?: string) => new THREE.MeshStandardMaterial({ color, roughness: glow ? 0.08 : 0.55, metalness: glow ? 0.6 : 0, ...(dark && glow ? { emissive: new THREE.Color(glow) } : {}) })
  const white = mat('#f1f3f5')
  const glass = mat('#6fa3c4', '#6b5a34')
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, y: number, x = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m)
    o.position.set(x, y, z)
    o.castShadow = true
    g.add(o)
    return o
  }
  const cyl = (rTop: number, rBot: number, h: number, seg = 24) => new THREE.CylinderGeometry(rTop, rBot, h, seg)
  const antennas = (y: number, r: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      add(cyl(0.2, 0.2, 6, 4), mat('#868e96'), y + 3, Math.cos(a) * r, Math.sin(a) * r)
    }
  }
  if (style === 0) {
    // Amsterdam: slim white shaft, a wide drum with a band of blue glass, a smaller glass cab and a white dome.
    add(cyl(4.5, 5, 80), white, 40)
    add(cyl(11, 7, 5), white, 80)
    add(cyl(11, 11, 5), glass, 85)
    add(cyl(11, 11, 2), white, 88.5)
    add(cyl(6, 6, 3), white, 91)
    add(cyl(6.5, 6, 4.5), glass, 94.5)
    add(cyl(7, 7, 1), white, 97.2)
    const dome = add(new THREE.SphereGeometry(4.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), white, 97.7)
    dome.scale.y = 0.8
  } else if (style === 1) {
    // Atlanta: very tall beige shaft, stacked rings with dark window bands, a glass cab and a mast.
    const tan = mat('#d6c4a3')
    add(cyl(5.5, 6.5, 110, 16), tan, 55)
    for (let i = 0; i < 3; i++) {
      add(cyl(8, 8, 3, 16), tan, 111 + i * 4.5)
      add(cyl(7.6, 7.6, 1.5, 16), mat('#343a40'), 113.2 + i * 4.5)
    }
    add(cyl(9.5, 8, 2, 16), tan, 125)
    add(cyl(9, 8, 6, 8), glass, 129)
    add(cyl(9.5, 9.5, 1.2, 16), mat('#495057'), 132.6)
    add(cyl(0.4, 0.6, 14, 6), mat('#868e96'), 140)
  } else if (style === 2) {
    // San Francisco: a vase that flares out at the top, with a strip of blue glass up the front and a cab on top.
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 12; i++) {
      const t = i / 12
      pts.push(new THREE.Vector2(9 - 4 * Math.sin(t * Math.PI * 0.85) + 8 * t * t * t, t * 64))
    }
    add(new THREE.LatheGeometry(pts, 32), mat('#ced4da'), 0)
    const strip = add(new THREE.BoxGeometry(4, 60, 1), glass, 32)
    strip.position.z = 6.2
    strip.rotation.x = -0.07
    add(cyl(13.5, 13, 5, 32), glass, 66.5)
    add(cyl(14.5, 14, 2.5, 32), mat('#adb5bd'), 70)
    antennas(71, 10, 8)
  } else {
    // Singapore: square grey shaft with a blue strip, a wide saucer floor with windows, a glass cab and a golden dome.
    add(new THREE.BoxGeometry(9, 70, 9), mat('#adb5bd'), 35)
    add(new THREE.BoxGeometry(2, 66, 0.4), glass, 33, 0, 4.6)
    add(cyl(17, 6, 6, 24), mat('#e9ecef'), 73)
    add(cyl(17, 17, 4, 24), glass, 78)
    add(cyl(18, 17, 1.5, 24), mat('#dee2e6'), 80.7)
    add(cyl(9, 9, 2, 24), mat('#dee2e6'), 82.4)
    add(cyl(10, 9, 5, 16), glass, 86)
    add(cyl(10.5, 10.5, 1, 16), mat('#dee2e6'), 89)
    add(new THREE.SphereGeometry(4.5, 16, 12), mat('#d4a73a'), 93)
    antennas(89.5, 8, 6)
  }
  return g
}

export default function AirportMap3D({ layout, planes, vehicles, dark: darkTheme, activeRunway, rev, night, snow }: { layout: Layout; planes: () => Moving[]; vehicles: () => Vehicle[]; dark: boolean; activeRunway: number; rev: boolean; night: boolean; snow: boolean }) {
  // At night the scene is dark whatever the theme, and the airport lights are on.
  const dark = darkTheme || night
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = host.current!
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
    renderer.setSize(el.clientWidth, el.clientHeight)
    renderer.shadowMap.enabled = true
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    const skyTex = skyTexture(night, dark)
    scene.background = skyTex
    scene.environment = skyTex
    scene.environmentIntensity = night ? 1.2 : 0.75
    scene.fog = new THREE.Fog(horizonColor(night, dark), 5000, 16000)
    renderer.toneMapping = THREE.NeutralToneMapping
    let gone = false
    const ground3: Record<Surface, THREE.Texture> = { grass: groundTexture('grass'), concrete: groundTexture('concrete'), asphalt: groundTexture('asphalt') }
    const laid = (m: THREE.Mesh, kind: Surface) => {
      layGround(m, kind, ground3[kind])
      return m
    }
    const [f0, g0, f1, g1] = layout.focus
    const centre = new THREE.Vector3((f0 + f1) / 2, 0, -(g0 + g1) / 2)
    const size = Math.max(f1 - f0, g1 - g0)
    const camera = new THREE.PerspectiveCamera(45, el.clientWidth / el.clientHeight, 1, 40000)
    camera.position.set(centre.x + size * 0.22, size * 0.2, centre.z + size * 0.38)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(centre)
    controls.maxPolarAngle = Math.PI * 0.47
    controls.minDistance = 25
    controls.maxDistance = 14000
    controls.update()

    scene.add(new THREE.HemisphereLight(dark ? '#8aa' : '#f4f7fb', dark ? '#223' : '#8f9378', night ? 1.1 : dark ? 1.2 : 1.35))
    const sun = new THREE.DirectionalLight(night ? '#9fb4d8' : '#fff1dc', night ? 0.5 : dark ? 0.6 : 2.1)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.bias = -0.0003
    const sc = sun.shadow.camera
    sc.near = 500
    sc.far = 6000
    // Shadows cover what you look at: the closer you are, the sharper they get.
    let shadowSize = 0
    const follow = () => {
      // Far away the near plane moves out too, or the thin ground layers flicker through each other.
      const near = Math.max(1, camera.position.distanceTo(controls.target) * 0.05)
      if (Math.abs(near - camera.near) > camera.near * 0.2) {
        camera.near = near
        camera.updateProjectionMatrix()
      }
      const want = Math.min(size, Math.max(90, camera.position.distanceTo(controls.target) * 1.1))
      if (Math.abs(want - shadowSize) > shadowSize * 0.15) {
        shadowSize = want
        sc.left = sc.bottom = -want
        sc.right = sc.top = want
        sc.updateProjectionMatrix()
        sun.shadow.normalBias = want / 700
      }
      sun.target.position.set(controls.target.x, 0, controls.target.z)
      sun.position.copy(sun.target.position).add(new THREE.Vector3(1500, 2200, 1100))
    }
    follow()
    scene.add(sun, sun.target)

    const [x0, y0, x1, y1] = layout.bounds
    // In many pieces (one huge triangle is drawn too inexactly), and pushed back a little behind everything on it.
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(80000, 80000, 80, 80), new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 16, color: snow ? (dark ? '#8f99a5' : '#eef2f5') : dark ? '#4b5a40' : '#84995f' }))
    growGrass(ground.material, snow)
    ground.rotation.x = -Math.PI / 2
    ground.position.set((x0 + x1) / 2, -0.5, -(y0 + y1) / 2)
    ground.receiveShadow = true
    scene.add(laid(ground, 'grass'))
    // Farmland and woods round the field, the fence, and the village along the access road.
    const FIELD: Record<string, [string, string]> = { grass: ['#a3bd74', '#3a5230'], crop: ['#7da552', '#2f4a26'], wheat: ['#d6bf7c', '#6b5f3a'], soil: ['#a88c6c', '#4f4030'], rape: ['#dccb4c', '#6f6626'], wood: ['#5c7a3e', '#24391d'] }
    for (const [kind, [day, dk]] of Object.entries(FIELD)) {
      const polys = layout.fields.filter((x) => x.kind === kind).map((x) => x.poly)
      if (polys.length) scene.add(rows(polys, -0.35, snow ? (dark ? '#9aa4b0' : '#f1f4f7') : dark ? dk : day, kind === 'grass' || kind === 'wood' ? 'mown' : 'rows', kind === 'grass' ? 48 : 24))
    }
    {
      const fm = new THREE.MeshLambertMaterial({ color: '#868e96', transparent: true, opacity: 0.7 })
      for (let i = 0; i < layout.fence.length; i++) {
        const a = layout.fence[i]
        const b = layout.fence[(i + 1) % layout.fence.length]
        const len = Math.hypot(b[0] - a[0], b[1] - a[1])
        const m = new THREE.Mesh(new THREE.BoxGeometry(len, 2.5, 0.3), fm)
        m.position.set((a[0] + b[0]) / 2, 1.25, -(a[1] + b[1]) / 2)
        m.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0])
        scene.add(m)
      }
    }
    if (!snow) scene.add(rows(layout.strips, -0.4, dark ? '#3b5230' : '#9db76e', 'mown', 96))
    // Ponds and ditches, a little above the grass; frozen over when it snows.
    const waterColor = snow ? '#cfe0ee' : dark ? '#24476b' : '#4f93c9'
    if (layout.water.length) {
      // Ponds are not convex: triangulate each one as a shape.
      const geos = layout.water.map((w) => {
        const sg = new THREE.ShapeGeometry(new THREE.Shape(w.map((p) => new THREE.Vector2(p[0], p[1]))))
        sg.rotateX(-Math.PI / 2)
        sg.translate(0, -0.2, 0)
        return sg
      })
      const wm = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshPhongMaterial({ color: waterColor, shininess: 90, specular: new THREE.Color('#9cc9ee'), side: THREE.DoubleSide }))
      geos.forEach((x) => x.dispose())
      wm.receiveShadow = true
      scene.add(wm)
    }
    for (const [a, b] of layout.ditches) scene.add(strip(a, b, 5, -0.45, waterColor))
    for (const a of [...layout.aprons, ...yards(layout)]) scene.add(laid(slab(a, 0.4, dark ? '#5a5f65' : '#d6d3cc'), 'concrete'))
    scene.add(laid(slab(layout.extras.parking, 0.4, dark ? '#3e4247' : '#8e8c88'), 'asphalt'))
    // Asphalt taxiways with a yellow centre line.
    for (const [a, b] of layout.taxiways) {
      scene.add(laid(strip(a, b, 30, 0.5, dark ? '#2b2f33' : '#5b5a58'), 'asphalt'))
    }
    scene.add(flat(layout.taxiways.map(([a, b]) => line(a, b, 1)), 0.79, '#f5c211'), flat(layout.taxiways.flatMap(([a, b]) => [line(a, b, 0.4, 14), line(a, b, 0.4, -14)]), 0.79, dark ? '#a98a1c' : '#d9b02c'))
    // Apron paint per gate: red safety box, yellow lead-in line, white stop bar.
    const yellow: Poly[] = []
    const red: Poly[] = []
    const white: Poly[] = []
    for (const g of layout.gates) {
      if (g.box) for (let i = 0; i < 4; i++) red.push(line(g.box[i], g.box[(i + 1) % 4], 0.45))
      if (g.lead) yellow.push(line(g.lead[0], g.lead[1], 0.5))
      if (g.stop) white.push(line(g.stop[0], g.stop[1], 0.7))
    }
    for (const x of layout.sites) if (x.ready) for (const st of x.stands ?? []) {
      const hr = (st.h * Math.PI) / 180
      yellow.push(line(st.p, [st.p[0] - Math.sin(hr) * 120, st.p[1] - Math.cos(hr) * 120], 0.6))
    }
    // Runways with precision markings, blast pads and hold short bars.
    const paint = airportPaint(layout)
    scene.add(flat(paint.pads, 0.55, dark ? '#3c4045' : '#5d6268'))
    layout.runways.forEach((r, i) => scene.add(laid(strip(r.a, r.b, r.w * 1.25, 0.6, i === activeRunway ? '#3a3f44' : '#4b5157'), 'asphalt')))
    if (layout.extension) {
      const w = layout.runways.find((r) => r.b === layout.extension![1])?.w ?? 45
      scene.add(strip(layout.extension[0], layout.extension[1], w * 1.25, 0.62, '#25292d'))
    }
    scene.add(flat(paint.white, 0.9, '#f1f3f5'))
    scene.add(flat(paint.yellow, 0.9, '#fcc419'))
    for (const n of paint.numbers) scene.add(numberMesh(n, 0.93))
    for (const [a, b] of layout.extras.links) scene.add(strip(a, b, 10, 6, '#adb5bd'))
    // Upgrades: own terminal roof, lounge, hangar, winter depot, de-icing pad, kitchen; sand-coloured building site when under way.
    const worksMat = new THREE.MeshLambertMaterial({ color: '#c8a56a', transparent: true, opacity: 0.85 })
    for (const x of layout.sites) {
      const h = Math.max(0.3, x.height)
      if (!x.ready) {
        const m = slab(x.poly, Math.max(1, h * 0.4), '#fd7e14', 0.4)
        m.material = worksMat
        scene.add(m)
        continue
      }
      // Buildings come from the model kit, further down.
      if (hasModel(x.kind)) continue
      if (x.tanks) {
        // The fuel farm's yard with a low wall; the tanks themselves are models too.
        scene.add(laid(slab(x.poly, 0.4, dark ? '#4a4f55' : '#d6d3cc'), 'concrete'))
        for (let i = 0; i < x.poly.length; i++) scene.add(strip(x.poly[i], x.poly[(i + 1) % x.poly.length], 0.8, 1.2, '#ced4da'))
      } else if (x.height < 1) scene.add(laid(slab(x.poly, 0.4, x.kind === 'deicing' ? (dark ? '#55506b' : '#cdc6ea') : dark ? '#5a5f65' : '#d6d3cc'), 'concrete'))
      else scene.add(slab(x.poly, x.kind === 'ownTerminal' ? 1.5 : h, snow && x.kind !== 'ownTerminal' ? '#eef2f5' : x.color ?? '#ced4da', x.kind === 'ownTerminal' ? 17 : 0.4))
    }
    scene.add(flat(red, 0.44, '#e03131'), flat(yellow, 0.45, '#f5c211'), flat(white, 0.45, '#ffffff'))
    const vehMeshes: THREE.Group[] = []
    const own = layout.roads.slice(0, layout.ownRoads)
    const tarmac = dark ? '#3a3e43' : '#7d7c79'
    for (const [a, b] of own) scene.add(laid(strip(a, b, 12, 0.3, tarmac), 'asphalt'))
    // Country roads and village streets in one piece, with round corners where roads end or meet.
    const round = (p: P): Poly => Array.from({ length: 16 }, (_, i) => [p[0] + Math.cos((i * Math.PI) / 8) * 6, p[1] + Math.sin((i * Math.PI) / 8) * 6])
    scene.add(laid(flat([...layout.roads.slice(layout.ownRoads).map(([a, b]) => line(a, b, 12)), ...layout.roads.flatMap(([a, b]) => [round(a), round(b)])], 0.54, tarmac, false), 'asphalt'))
    for (const [a, b] of layout.service) scene.add(laid(strip(a, b, 14, 0.35, dark ? '#5a5f65' : '#d6d3cc'), 'concrete'))
    const roadPaint = dark ? '#a9afb5' : '#f1f3f5'
    scene.add(flat(roadLines(layout.roads, 12, [...layout.roads, ...layout.service], layout.taxiways, true), 0.57, roadPaint))
    scene.add(flat(roadLines(layout.service, 14, layout.roads, layout.taxiways, true), 0.62, roadPaint))
    // Floodlight masts round the aprons; at night the lamps glow and the airport lights are on.
    const mastMat = new THREE.MeshLambertMaterial({ color: '#adb5bd' })
    const lampMat = new THREE.MeshLambertMaterial({ color: night ? '#fff3bf' : '#dee2e6', ...(night ? { emissive: new THREE.Color('#ffe8a3') } : {}) })
    const masts = apronMasts(layout)
    for (const p of masts) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 30, 6), mastMat)
      pole.position.set(p[0], 15, -p[1])
      const head = new THREE.Mesh(new THREE.BoxGeometry(4, 1.2, 4), lampMat)
      head.position.set(p[0], 30.5, -p[1])
      pole.castShadow = true
      scene.add(pole, head)
    }
    if (night) {
      const glow = glowTexture()
      for (const set of airportLights(layout, { r: activeRunway, rev })) {
        const geo = new THREE.BufferGeometry()
        geo.setAttribute('position', new THREE.Float32BufferAttribute(set.pts.flatMap((p) => [p[0], 1.6, -p[1]]), 3))
        scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: set.color, size: set.size * 4, map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })))
      }
      // Light pools on the apron under each mast.
      const pool = new THREE.MeshBasicMaterial({ color: '#ffe8a3', map: glow, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })
      for (const p of masts) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), pool)
        m.rotation.x = -Math.PI / 2
        m.position.set(p[0], 1.2, -p[1])
        scene.add(m)
      }
    }
    scene.add(towerMesh(layout.extras.tower, layout.extras.towerStyle, dark))

    // Terminal, passenger bridges and ground equipment from the model kit, as soon as it is loaded.
    const mats: Record<string, THREE.Material> = { ...finishes(), facade: facadeMaterial(night) }
    mats.roof = new THREE.MeshStandardMaterial({ vertexColors: true, color: snow ? '#eef2f5' : dark ? '#4a5057' : '#8b939b', roughness: 0.9 })
    mats.sign = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#ffffff', roughness: 0.4, ...(night ? { emissive: new THREE.Color('#fff1cf'), emissiveIntensity: 1.4 } : {}) })
    mats.tint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.15 })
    const both = twoSided(mats)
    let scenery: Model | null = null
    const lampGlow = night ? glowTexture() : null
    model('airport-scenery').then((kit) => {
      if (gone) return
      scenery = kit
      scene.add(buildings(layout, kit, both, wallHeight(layout, mainBuilding(layout))), houses(layout, kit, both, snow), trees(layout, kit, both, dark, snow), cars(layout, kit, both, dark), lamps(layout, kit, both, lampGlow))
    }).catch(() => {})
    let bridges: Bridges | null = null
    model('airport-kit').then((kit) => {
      if (gone) return
      bridges = new Bridges(layout, kit, mats)
      bridges.update(planes(), true)
      scene.add(terminalGroup(layout, paint, kit, mats, snow, dark), bridges.group, groundEquipment(layout, kit, mats))
    }).catch(() => {})

    // Planes: one mesh per visible visit, reused between frames.
    const meshes = new Map<string, THREE.Group>()
    // One set of painted surfaces per design and model, shared by all planes that fly it.
    const painted = new Map<string, Promise<Record<string, THREE.Material>>>()
    const makePlane = (v: Visit) => {
      const g = new THREE.Group()
      const look: Livery = v.livery ?? { body: v.body, tail: v.tail, accent: v.accent, belly: v.belly, engine: v.engine, symbol: 'none' }
      const key = v.model + (v.freighter ? 'F' : '') + (v.airline ?? '') + JSON.stringify(look)
      let paints = painted.get(key)
      if (!paints) painted.set(key, (paints = paintPlane(v.model, look, v.airline ?? '', v.mine, night, v.freighter)))
      const name = v.model
      paints.then((p) => planeGroup(name, { ...mats, ...p })).then((m) => { if (!gone) g.add(m) }).catch(() => {}) // no connection: the plane stays away
      return g
    }
    let raf = 0
    let last = 0
    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame)
      if (ts - last < 50) return
      last = ts
      const seen = new Set<string>()
      const now = planes()
      bridges?.update(now)
      for (const m of now) {
        seen.add(m.v.key)
        let g = meshes.get(m.v.key)
        if (!g) {
          g = makePlane(m.v)
          meshes.set(m.v.key, g)
          scene.add(g)
        }
        g.scale.setScalar(m.v.length * SCALE)
        // Wheels on the surface: the apron lies lower than the taxiways and runways.
        g.position.set(m.p[0], m.alt + (m.state === 'gate' ? 0.42 : 0.85), -m.p[1])
        g.rotation.y = ((90 - m.h) * Math.PI) / 180
        g.visible = m.alpha > 0.02
        if (g.children[0]) spinProps(g.children[0], m.state !== 'gate')
      }
      for (const [k, g] of meshes) {
        if (seen.has(k)) continue
        scene.remove(g)
        meshes.delete(k)
      }
      const vs = scenery ? vehicles() : []
      // One mesh per vehicle slot; remade when the kind in that slot changes (tank trucks come and go at the gates).
      vs.forEach((v, i) => {
        if (!vehMeshes[i] || vehMeshes[i].userData.kind !== v.kind) {
          if (vehMeshes[i]) scene.remove(vehMeshes[i])
          const m = vehicle(v.kind, scenery!, both)
          m.userData.kind = v.kind
          vehMeshes[i] = m
          scene.add(m)
        }
        vehMeshes[i].visible = true
        vehMeshes[i].position.set(v.p[0], v.kind === 'plough' ? 0.7 : 0.42, -v.p[1])
        vehMeshes[i].rotation.y = ((90 - v.h) * Math.PI) / 180
      })
      for (let i = vs.length; i < vehMeshes.length; i++) vehMeshes[i].visible = false
      controls.update()
      follow()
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
      gone = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.dispose()
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
        const mat = m.material as THREE.Material | THREE.Material[] | undefined
        for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {
          ;(x as THREE.MeshStandardMaterial).map?.dispose()
          ;(x as THREE.MeshStandardMaterial).emissiveMap?.dispose()
          x.dispose()
        }
      })
      skyTex.dispose()
      renderer.dispose()
      el.removeChild(renderer.domElement)
    }
  }, [layout, dark, night, snow, rev, activeRunway, planes, vehicles])
  return <div ref={host} className="ap-map-3d" />
}
