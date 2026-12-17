// The airport plan in 3D. Loaded only when someone switches to 3D (three.js is big), and it all runs in the browser.
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Layout, P, Poly } from './airportLayout'
import { airportLights, airportPaint, apronMasts, type RunwayNumber } from './airportPaint'
import { SCALE, type Moving, type Vehicle, type Visit } from './airportTraffic'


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

const box = (w: number, h: number, d: number, color: string | THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'string' ? new THREE.MeshLambertMaterial({ color }) : color)
  m.position.set(x, y, z)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

/** A group laid on a rectangular site: local x along the edge p0-p1 (the front), local z into the site. */
function onSite(poly: Poly): { g: THREE.Group; W: number; D: number } {
  const [p0, p1, , p3] = poly
  const e1: P = [p1[0] - p0[0], p1[1] - p0[1]]
  const e2: P = [p3[0] - p0[0], p3[1] - p0[1]]
  const W = Math.hypot(...e1)
  const D = Math.hypot(...e2)
  const g = new THREE.Group()
  g.position.set(p0[0], 0, -p0[1])
  g.rotation.y = Math.atan2(e1[1], e1[0])
  // Local +z is to the right of the front edge; mirror when the site lies to its left.
  if (e1[0] * e2[1] - e1[1] * e2[0] > 0) g.scale.z = -1
  return { g, W, D }
}

/** Maintenance hangar: walls, an arched roof in your colour and big doors at the front. */
function hangarMesh(poly: Poly, color: string) {
  const { g, W, D } = onSite(poly)
  const wallH = 20
  g.add(box(W, wallH, D, '#dee2e6', W / 2, wallH / 2, D / 2))
  const wall = new THREE.MeshLambertMaterial({ color: '#dee2e6' })
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 32, 1, false), [new THREE.MeshLambertMaterial({ color }), wall, wall])
  roof.geometry.rotateX(Math.PI / 2)
  roof.scale.set(W / 2, 14, D)
  roof.position.set(W / 2, wallH, D / 2)
  roof.castShadow = true
  g.add(roof)
  // Front: a wide dark door opening and a lighter door panel above the middle, as on a real hangar.
  g.add(box(W * 0.8, wallH * 0.82, 0.6, '#343a40', W / 2, wallH * 0.41, -0.3))
  g.add(box(W * 0.22, wallH * 0.55, 0.7, '#ced4da', W / 2, wallH + 3, -0.35))
  for (let k = 1; k < 6; k++) g.add(box(0.4, wallH * 0.82, 0.8, '#495057', W * 0.1 + (W * 0.8 * k) / 6, wallH * 0.41, -0.4))
  return g
}

/** Winter service depot: a shed with garage doors for the ploughs (at the back, local z = D). */
function depotMesh(poly: Poly, color: string, snow = false) {
  const { g, W, D } = onSite(poly)
  const h = 11
  g.add(box(W, h, D, '#e9ecef', W / 2, h / 2, D / 2))
  g.add(box(W + 1, 1.2, D + 1, color, W / 2, h + 0.6, D / 2))
  if (snow) g.add(box(W - 1, 0.4, D - 1, '#f1f4f7', W / 2, h + 0.4, D / 2))
  const n = Math.max(2, Math.floor(W / 18))
  for (let k = 0; k < n; k++) {
    const x = (W * (k + 0.5)) / n
    // Doors at the back, where the ploughs are parked.
    g.add(box(9, 7.5, 0.5, '#868e96', x, 3.75, D + 0.25))
    for (let j = 1; j < 5; j++) g.add(box(9, 0.25, 0.7, '#6c757d', x, j * 1.5, D + 0.3))
  }
  return g
}

/** Flight kitchen: a white building with loading docks at the back and units on the roof. */
function kitchenMesh(poly: Poly, color: string) {
  const { g, W, D } = onSite(poly)
  const h = 10
  g.add(box(W, h, D, '#f8f9fa', W / 2, h / 2, D / 2))
  g.add(box(W, 0.8, D, color, W / 2, h + 0.4, D / 2))
  const n = Math.max(2, Math.floor(W / 20))
  for (let k = 0; k < n; k++) g.add(box(5, 5, 0.6, '#495057', (W * (k + 0.5)) / n, 3, D + 0.3))
  for (let k = 0; k < 4; k++) g.add(box(4, 2.5, 4, '#adb5bd', W * (0.2 + k * 0.2), h + 2, D * (k % 2 ? 0.35 : 0.65)))
  return g
}

/** Fire station: a low building with red doors towards the runway, a red roof band and a hose tower at one end. */
function fireStationMesh(poly: Poly, roof: string, night: boolean) {
  const { g, W, D } = onSite(poly)
  const h = 8
  g.add(box(W, h, D, '#e9ecef', W / 2, h / 2, D / 2))
  g.add(box(W, 0.5, D, roof, W / 2, h + 0.25, D / 2))
  // Red band round the top of the walls.
  g.add(box(W + 0.4, 1.4, 0.4, '#c92a2a', W / 2, h - 0.2, -0.2))
  g.add(box(W + 0.4, 1.4, 0.4, '#c92a2a', W / 2, h - 0.2, D + 0.2))
  g.add(box(0.4, 1.4, D, '#c92a2a', -0.2, h - 0.2, D / 2))
  g.add(box(0.4, 1.4, D, '#c92a2a', W + 0.2, h - 0.2, D / 2))
  const n = Math.max(2, Math.floor((W - 16) / 10))
  for (let k = 0; k < n; k++) {
    const x = 4 + ((W - 16) * (k + 0.5)) / n
    g.add(box(7, 6, 0.5, '#e03131', x, 3, -0.25))
    g.add(box(6, 0.9, 0.6, night ? '#ffe8a3' : '#a5d8ff', x, 4.6, -0.3))
  }
  // Hose drying / look-out tower with a glass top.
  g.add(box(5, 18, 5, '#e9ecef', W - 5, 9, 5))
  g.add(box(5.6, 2.4, 5.6, night ? '#ffe8a3' : '#74c0fc', W - 5, 17.5, 5))
  g.add(box(6, 0.6, 6, '#c92a2a', W - 5, 19, 5))
  return g
}

/** Crash tender (6x6) as at real airports: long red body, low cab with a big windscreen, roof and bumper turrets. Nose along +x. */
function tenderMesh() {
  const g = new THREE.Group()
  const red = new THREE.MeshLambertMaterial({ color: '#e03131' })
  g.add(box(8.6, 2.6, 2.9, red, -1.8, 2.3, 0))
  g.add(box(3.4, 2.4, 2.9, red, 4.3, 2.0, 0))
  // Windscreen sloping back, side windows, and a white stripe and yellow chevrons along the body.
  const ws = box(0.2, 1.4, 2.6, '#a5d8ff', 6.05, 2.5, 0)
  ws.rotation.z = 0.35
  g.add(ws)
  for (const z of [-1.46, 1.46]) {
    g.add(box(2, 1, 0.05, '#a5d8ff', 4.5, 2.7, z))
    g.add(box(10, 0.35, 0.06, '#f8f9fa', -0.3, 1.6, z))
    g.add(box(8.6, 0.12, 0.07, '#fcc419', -1.8, 1.25, z))
    for (let k = 0; k < 5; k++) g.add(box(0.9, 1.6, 0.06, '#495057', -5.5 + k * 1.8, 2.5, z * 1.01))
  }
  // Roof turret on the cab and a bumper turret, light bar, and the pump hatch on top.
  g.add(box(1.4, 0.5, 1.4, '#dee2e6', 4.2, 3.45, 0))
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.2, 8), new THREE.MeshLambertMaterial({ color: '#adb5bd' }))
  nozzle.rotation.z = Math.PI / 2 - 0.15
  nozzle.position.set(5.3, 3.75, 0)
  g.add(nozzle)
  g.add(box(0.5, 0.5, 0.5, '#adb5bd', 6.3, 0.9, 0))
  g.add(box(0.5, 0.25, 2.2, '#4dabf7', 3.2, 3.3, 0))
  g.add(box(3, 0.3, 1.8, '#c92a2a', -2.5, 3.75, 0))
  for (const x of [-4.4, -2.4, 3.9]) for (const z of [-1.35, 1.35]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.55, 12), new THREE.MeshLambertMaterial({ color: '#212529' }))
    w.rotation.x = Math.PI / 2
    w.position.set(x, 0.75, z)
    g.add(w)
  }
  return g
}

/** Cargo shed: long and low, loading docks with roll-up doors towards the apron, units on the roof. */
function cargoMesh(poly: Poly, roof: string) {
  const { g, W, D } = onSite(poly)
  const h = 13
  g.add(box(W, h, D, '#ced4da', W / 2, h / 2, D / 2))
  g.add(box(W, 0.6, D, roof, W / 2, h + 0.3, D / 2))
  g.add(box(W, 1.6, 0.4, '#1971c2', W / 2, h - 1.4, -0.2))
  const n = Math.max(3, Math.floor(W / 16))
  for (let k = 0; k < n; k++) g.add(box(7, 7, 0.5, '#868e96', (W * (k + 0.5)) / n, 3.5, -0.25))
  for (let k = 0; k < 5; k++) g.add(box(5, 2, 5, '#adb5bd', W * (0.12 + k * 0.19), h + 1.6, D * 0.5))
  return g
}

/** Parking garage: open decks on columns, cars park on the top deck. */
function garageMesh(poly: Poly, roof: string) {
  const { g, W, D } = onSite(poly)
  const deck = 3.5
  g.add(box(W - 2, deck * 4, D - 2, '#343a40', W / 2, deck * 2, D / 2))
  for (let k = 1; k <= 4; k++) g.add(box(W, 1, D, k === 4 ? roof : '#ced4da', W / 2, k * deck - 0.5, D / 2))
  // Stair and lift towers at two corners.
  g.add(box(7, deck * 4 + 4, 7, '#868e96', 3.5, (deck * 4 + 4) / 2, 3.5))
  g.add(box(7, deck * 4 + 4, 7, '#868e96', W - 3.5, (deck * 4 + 4) / 2, D - 3.5))
  return g
}

/** Hotel: a tower of rooms with rows of windows (lit at night) and a low lobby block in front. */
function hotelMesh(poly: Poly, roof: string, night: boolean) {
  const { g, W, D } = onSite(poly)
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const x = c.getContext('2d')!
  x.fillStyle = '#e9e1d3'
  x.fillRect(0, 0, 32, 32)
  x.fillStyle = night ? '#ffd56b' : '#3b5b7a'
  x.fillRect(6, 8, 20, 14)
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  const H = 40
  const geo = new THREE.BoxGeometry(W, H, D * 0.6)
  // Window grid: one window per 4 m wide and per 3.3 m floor on every side.
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4)
    const wide = face === 4 || face === 5 ? W : D * 0.6
    const tall = face === 2 || face === 3 ? (face === 2 ? D * 0.6 : D * 0.6) : H
    uv.setXY(i, uv.getX(i) * (wide / 4), uv.getY(i) * (tall / 3.3))
  }
  const wall = new THREE.MeshLambertMaterial({ map: tex, ...(night ? { emissive: new THREE.Color('#3d2a00') } : {}) })
  const top = new THREE.MeshLambertMaterial({ color: roof })
  const tower = new THREE.Mesh(geo, [wall, wall, top, top, wall, wall])
  tower.position.set(W / 2, H / 2, D * 0.55)
  tower.castShadow = tower.receiveShadow = true
  g.add(tower)
  g.add(box(W * 0.8, 6, D * 0.25, '#868e96', W / 2, 3, D * 0.13))
  g.add(box(W * 0.8 + 1, 0.6, D * 0.25 + 1, roof, W / 2, 6.3, D * 0.13))
  return g
}

/** Village houses: instanced walls and pitched roofs (white with snow; windows lit at night). */
function housesMesh(houses: Layout['houses'], snow: boolean, night: boolean) {
  const g = new THREE.Group()
  if (!houses.length) return g
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: night ? '#d9c79a' : '#efe6d8', ...(night ? { emissive: new THREE.Color('#3d2a00') } : {}) }), houses.length)
  // A gable roof: a triangle along x, 1 wide, 1 deep, 1 high.
  const tri = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)])
  const rg = new THREE.ExtrudeGeometry(tri, { depth: 1, bevelEnabled: false })
  rg.translate(0, 0, -0.5)
  const roofs = new THREE.InstancedMesh(rg, new THREE.MeshLambertMaterial({ color: '#ffffff' }), houses.length)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const col = new THREE.Color()
  houses.forEach((h, i) => {
    // Same turn as the 2D plan (rotate(h) there): width across local x, depth and ridge along local z.
    q.setFromAxisAngle(up, (-h.h * Math.PI) / 180)
    m.compose(new THREE.Vector3(h.p[0], h.tall / 2, -h.p[1]), q, new THREE.Vector3(h.w, h.tall, h.d))
    walls.setMatrixAt(i, m)
    m.compose(new THREE.Vector3(h.p[0], h.tall, -h.p[1]), q, new THREE.Vector3(h.w + 0.8, 4, h.d + 0.6))
    roofs.setMatrixAt(i, m)
    roofs.setColorAt(i, col.set(snow ? '#f1f4f7' : h.roof))
  })
  walls.castShadow = roofs.castShadow = true
  g.add(walls, roofs)
  return g
}

/** All parked cars as two instanced meshes: the body in its colour and a dark glass cabin on top. */
function carsMesh(cars: Layout['cars']) {
  const g = new THREE.Group()
  if (!cars.length) return g
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(4.4, 0.9, 1.8), new THREE.MeshLambertMaterial({ color: '#ffffff' }), cars.length)
  const cab = new THREE.InstancedMesh(new THREE.BoxGeometry(2.3, 0.6, 1.6), new THREE.MeshLambertMaterial({ color: '#2b3035' }), cars.length)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const one = new THREE.Vector3(1, 1, 1)
  const col = new THREE.Color()
  cars.forEach((c, i) => {
    q.setFromAxisAngle(up, ((90 - c.h) * Math.PI) / 180)
    m.compose(new THREE.Vector3(c.p[0], c.y + 0.9, -c.p[1]), q, one)
    body.setMatrixAt(i, m)
    body.setColorAt(i, col.set(c.color))
    const off = new THREE.Vector3(-0.3, 0, 0).applyQuaternion(q)
    m.compose(new THREE.Vector3(c.p[0] + off.x, c.y + 1.65, -c.p[1] + off.z), q, one)
    cab.setMatrixAt(i, m)
  })
  g.add(body, cab)
  return g
}

/** Snow plough as at real airports: yellow truck with a red blade, pulling a sweeper with a brush drum. Nose along +x. */
function ploughMesh() {
  const g = new THREE.Group()
  const yellow = new THREE.MeshLambertMaterial({ color: '#fcc419' })
  g.add(box(7, 2.4, 2.5, yellow, -0.5, 1.9, 0))
  g.add(box(2.6, 3, 2.5, yellow, 4.3, 2.2, 0))
  g.add(box(0.2, 1.3, 2.1, '#a5d8ff', 5.65, 2.8, 0))
  g.add(box(1.6, 1.1, 2.6, '#343a40', 4.4, 2.9, 0))
  g.add(box(0.5, 0.4, 0.5, '#fd7e14', 4.3, 3.9, 0))
  const blade = box(0.8, 1.5, 8.4, '#e03131', 7.4, 0.9, 0)
  blade.rotation.y = 0.18
  g.add(blade)
  g.add(box(0.4, 0.4, 8.4, '#343a40', 7.0, 1.8, 0))
  for (const x of [-2.6, 2.6]) for (const z of [-1.25, 1.25]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.5, 10), new THREE.MeshLambertMaterial({ color: '#212529' }))
    w.rotation.x = Math.PI / 2
    w.position.set(x, 0.6, z)
    g.add(w)
  }
  g.add(box(1.4, 0.5, 0.6, '#343a40', -4.7, 1.2, 0))
  g.add(box(7.5, 2.6, 3.2, '#fab005', -9.2, 2.0, 0))
  g.add(box(2.5, 0.8, 0.8, '#fab005', -7.6, 3.6, 1.2))
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 4.8, 12), new THREE.MeshLambertMaterial({ color: '#495057' }))
  drum.rotation.x = Math.PI / 2
  drum.rotation.y = -0.25
  drum.position.set(-13.3, 0.9, 0)
  g.add(drum)
  return g
}

/** Catering truck as at the airport: blue cab, a chassis with rails, and a white box on a scissor lift. Nose along +x. */
function cateringMesh() {
  const g = new THREE.Group()
  const blue = new THREE.MeshLambertMaterial({ color: '#339af0' })
  g.add(box(9.5, 0.5, 2.3, '#495057', -0.5, 1.0, 0))
  for (const z of [-1.15, 1.15]) g.add(box(7, 0.5, 0.15, '#ced4da', -1.5, 1.6, z))
  g.add(box(2.3, 2.6, 2.4, blue, 4.3, 2.4, 0))
  g.add(box(0.15, 1.1, 2, '#d0ebff', 5.5, 2.9, 0))
  for (const x of [-3.2, 3.6]) for (const z of [-1.1, 1.1]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 10), new THREE.MeshLambertMaterial({ color: '#212529' }))
    w.rotation.x = Math.PI / 2
    w.position.set(x, 0.55, z)
    g.add(w)
  }
  // Scissor lift: two crossed arms with yellow-black stripes, the box on top and a small platform at the front.
  for (const sgn of [1, -1]) {
    const arm = box(5.6, 0.3, 0.3, '#343a40', -1.2, 3.2, 0)
    arm.rotation.z = sgn * 0.42
    g.add(arm)
  }
  g.add(box(7.5, 2.7, 2.5, '#f8f9fa', -1.6, 5.9, 0))
  g.add(box(7.5, 0.3, 2.6, '#adb5bd', -1.6, 4.45, 0))
  g.add(box(1.2, 0.15, 2.2, '#ced4da', 2.75, 4.5, 0))
  return g
}

/** Fuel truck: white cab with a platform behind it, pulling a white tank trailer. Nose along +x. */
function fuelTruckMesh() {
  const g = new THREE.Group()
  const white = new THREE.MeshLambertMaterial({ color: '#f8f9fa' })
  g.add(box(6, 0.5, 2.3, '#495057', 1.5, 0.9, 0))
  g.add(box(2.2, 2.7, 2.4, white, 3.6, 2.3, 0))
  g.add(box(0.15, 1.1, 2, '#a5d8ff', 4.75, 2.9, 0))
  g.add(box(2.6, 2.2, 2.3, '#dee2e6', 1.2, 2.2, 0))
  g.add(box(2.6, 0.12, 2.3, '#adb5bd', 1.2, 4.2, 0))
  const tank = new THREE.Mesh(new THREE.CapsuleGeometry(1.25, 6, 4, 12), white)
  tank.rotation.z = Math.PI / 2
  tank.scale.set(1, 1, 0.9)
  tank.position.set(-4.6, 2.3, 0)
  tank.castShadow = true
  g.add(tank)
  g.add(box(0.25, 0.25, 2.6, '#e03131', -8.6, 1.1, 0))
  for (const x of [-6.5, -5.2, 0, 3.6]) for (const z of [-1.1, 1.1]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 10), new THREE.MeshLambertMaterial({ color: '#212529' }))
    w.rotation.x = Math.PI / 2
    w.position.set(x, 0.55, z)
    g.add(w)
  }
  return g
}

/** Fuel farm: a concrete yard with a low wall and white storage tanks with a domed roof. */
function fuelFarmMesh(poly: Poly, tanks: { c: P; r: number }[], dark: boolean) {
  const g = new THREE.Group()
  g.add(slab(poly, 0.4, dark ? '#4a4f55' : '#d6d8db'))
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    g.add(strip(a, b, 1.2, 1.2, '#adb5bd'))
  }
  const white = new THREE.MeshLambertMaterial({ color: '#f8f9fa' })
  for (const k of tanks) {
    const h = k.r * 1.1
    const body = new THREE.Mesh(new THREE.CylinderGeometry(k.r, k.r, h, 28), white)
    body.position.set(k.c[0], h / 2, -k.c[1])
    const roof = new THREE.Mesh(new THREE.SphereGeometry(k.r, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2), white)
    roof.scale.y = 0.18
    roof.position.set(k.c[0], h, -k.c[1])
    const ring = new THREE.Mesh(new THREE.TorusGeometry(k.r * 0.98, 0.25, 4, 28), new THREE.MeshLambertMaterial({ color: '#adb5bd' }))
    ring.rotation.x = Math.PI / 2
    ring.position.set(k.c[0], h, -k.c[1])
    body.castShadow = roof.castShadow = true
    g.add(body, roof, ring)
  }
  return g
}

/** All trees as two instanced meshes (trunks and round crowns). */
function treesMesh(trees: { p: P; r: number }[], dark: boolean, snow = false) {
  const g = new THREE.Group()
  if (!trees.length) return g
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: snow ? '#ffffff' : dark ? '#2f5a26' : '#4f8a3a' }), trees.length)
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.45, 1, 5), new THREE.MeshLambertMaterial({ color: '#6b4f2a' }), trees.length)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const tint = new THREE.Color()
  trees.forEach((x, i) => {
    const h = x.r * 1.1
    m.compose(new THREE.Vector3(x.p[0], h / 2, -x.p[1]), q, new THREE.Vector3(1, h, 1))
    trunks.setMatrixAt(i, m)
    m.compose(new THREE.Vector3(x.p[0], h + x.r * 0.8, -x.p[1]), q, new THREE.Vector3(x.r, x.r * 1.1, x.r))
    crowns.setMatrixAt(i, m)
    crowns.setColorAt(i, snow ? tint.setHSL(0.3, 0.12, 0.72 + ((i * 13) % 10) / 60) : tint.setHSL(0.27 + ((i * 37) % 10) / 120, 0.42, dark ? 0.22 : 0.3 + ((i * 13) % 10) / 80))
  })
  crowns.castShadow = trunks.castShadow = true
  g.add(trunks, crowns)
  return g
}

/** Control tower in one of four designs (0 Amsterdam, 1 Atlanta, 2 San Francisco, 3 Singapore). */
function towerMesh(p: P, style: number, dark: boolean) {
  const g = new THREE.Group()
  g.position.set(p[0], 0, -p[1])
  const mat = (color: string, glow?: string) => new THREE.MeshLambertMaterial({ color, ...(dark && glow ? { emissive: new THREE.Color(glow) } : {}) })
  const white = mat('#f1f3f5')
  const glass = mat('#3b8fd6', '#1c4f7a')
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
    scene.background = new THREE.Color(night ? '#070d18' : dark ? '#16222e' : '#bfe3ff')
    scene.fog = new THREE.Fog(scene.background, 6000, 16000)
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

    scene.add(new THREE.HemisphereLight(dark ? '#8aa' : '#ffffff', dark ? '#223' : '#7a8f5a', night ? 0.55 : dark ? 1.2 : 1.6))
    const sun = new THREE.DirectionalLight(night ? '#9fb4d8' : '#ffffff', night ? 0.25 : dark ? 0.6 : 1.6)
    sun.position.set(centre.x + 2000, 3000, centre.z + 1500)
    sun.target.position.copy(centre)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 1.5
    const sc = sun.shadow.camera
    sc.left = sc.bottom = -size
    sc.right = sc.top = size
    sc.far = 9000
    scene.add(sun, sun.target)

    const [x0, y0, x1, y1] = layout.bounds
    const ground = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) * 3, (y1 - y0) * 3), new THREE.MeshLambertMaterial({ color: snow ? (dark ? '#8f99a5' : '#eef2f5') : dark ? '#2c4426' : '#8fbf6a' }))
    ground.rotation.x = -Math.PI / 2
    ground.position.set((x0 + x1) / 2, -0.5, -(y0 + y1) / 2)
    ground.receiveShadow = true
    scene.add(ground)
    // Farmland and woods round the field, the fence, and the village along the access road.
    const FIELD: Record<string, [string, string]> = { grass: ['#a9cf86', '#34502c'], crop: ['#7fb35a', '#2d4a24'], wheat: ['#dcc684', '#6b5f3a'], soil: ['#a88a66', '#4f4030'], rape: ['#e6d64e', '#6f6626'], wood: ['#3f7a34', '#1f3d1a'] }
    for (const [kind, [day, dk]] of Object.entries(FIELD)) {
      const polys = layout.fields.filter((x) => x.kind === kind).map((x) => x.poly)
      if (polys.length) scene.add(flat(polys, -0.35, snow && kind !== 'wood' ? (dark ? '#9aa4b0' : '#f1f4f7') : dark ? dk : day))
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
    scene.add(housesMesh(layout.houses, snow, night))
    if (!snow) scene.add(flat(layout.strips, -0.4, dark ? '#33502b' : '#96c56f'))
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
    const roofColor = snow ? '#e9eef2' : dark ? '#2f3439' : '#40464c'
    const snowRoof = '#eef2f5'
    layout.buildings.forEach((b, i) => scene.add(slab(b, heightOf(i), roofColor, 0, facade)))
    scene.add(flat(paint.skylights.map((x) => x.poly), 0, snow ? '#f1f4f7' : '#aeb8c2'))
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
    const units = blocks(paint.units.map((x) => ({ poly: x.poly, base: heightOf(x.b), h: x.h })), snow ? '#e9eef2' : '#b5bcc3')
    if (units) scene.add(units)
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
      const pad = x.kind === 'mroApron' || x.kind === 'fireApron' || x.kind === 'cargoApron'
      const color = x.kind === 'deicing' ? '#b197fc' : pad ? (dark ? '#5a5f65' : '#c5c8cc') : x.color ?? '#ced4da'
      const roof = snow ? snowRoof : color
      if (x.tanks) scene.add(fuelFarmMesh(x.poly, x.tanks, dark))
      else if (x.kind === 'mro') scene.add(hangarMesh(x.poly, roof))
      else if (x.kind === 'winterDepot') scene.add(depotMesh(x.poly, color, snow))
      else if (x.kind === 'kitchen') scene.add(kitchenMesh(x.poly, roof))
      else if (x.kind === 'fireStation') scene.add(fireStationMesh(x.poly, snow ? snowRoof : '#adb5bd', night))
      else if (x.kind === 'cargo') scene.add(cargoMesh(x.poly, snow ? snowRoof : '#adb5bd'))
      else if (x.kind === 'garage') scene.add(garageMesh(x.poly, snow ? snowRoof : '#adb5bd'))
      else if (x.kind === 'hotel') scene.add(hotelMesh(x.poly, snow ? snowRoof : '#868e96', night))
      else if (x.kind === 'cargoApron') {
        scene.add(slab(x.poly, 0.4, color))
        for (const st of x.stands ?? []) {
          const hr = (st.h * Math.PI) / 180
          const d: P = [Math.sin(hr), Math.cos(hr)]
          scene.add(strip(st.p, [st.p[0] - d[0] * 120, st.p[1] - d[1] * 120], 1.2, 0.95, '#ffd43b'))
        }
      }
      else scene.add(slab(x.poly, x.kind === 'ownTerminal' || x.kind === 'lounge' ? 1.5 : h, color, x.kind === 'ownTerminal' ? 16 : x.kind === 'lounge' ? 32 : 0.4))
    }
    const vehMeshes: THREE.Group[] = []
    for (const [a, b] of layout.roads) scene.add(strip(a, b, 12, 0.3, dark ? '#3a3e43' : '#6c7177'))
    for (const [a, b] of layout.service) scene.add(strip(a, b, 14, 0.35, dark ? '#5a5f65' : '#c5c8cc'))
    scene.add(treesMesh(layout.trees, dark, snow))
    scene.add(carsMesh(layout.cars))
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
      // One mesh per vehicle slot; remade when the kind in that slot changes (tank trucks come and go at the gates).
      vs.forEach((v, i) => {
        if (!vehMeshes[i] || vehMeshes[i].userData.kind !== v.kind) {
          if (vehMeshes[i]) scene.remove(vehMeshes[i])
          const m = v.kind === 'plough' ? ploughMesh() : v.kind === 'fuel' ? fuelTruckMesh() : v.kind === 'tender' ? tenderMesh() : cateringMesh()
          m.userData.kind = v.kind
          vehMeshes[i] = m
          scene.add(m)
        }
        vehMeshes[i].visible = true
        vehMeshes[i].position.set(v.p[0], 0.5, -v.p[1])
        vehMeshes[i].rotation.y = ((90 - v.h) * Math.PI) / 180
      })
      for (let i = vs.length; i < vehMeshes.length; i++) vehMeshes[i].visible = false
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
  }, [layout, dark, night, snow, rev, activeRunway, planes, vehicles])
  return <div ref={host} className="ap-map-3d" />
}
