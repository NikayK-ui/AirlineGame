// Paints an airline's livery on the 3D aircraft models. The design is drawn by the same code as the livery editor's
// side view, once for the left side and once (turned round, so texts stay readable) for the right side.
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import * as THREE from 'three'
import type { Livery, LiveryLayer } from '../engine/types'
import { Layer, type Geometry } from './AircraftArt'
import { LogoShape, pickContrast } from './Livery'
import { model, type Part } from './models3d'

export type PlaneModel = '737' | '747'

interface Door {
  x: number // front edge, metres from the nose
  w: number
  z0: number
  z1: number
  side?: 'left' | 'right'
}

/** Where things are on each model, in metres (x from the nose, z up from the widest point of the fuselage).
 *  Lengths match SPECS in scripts/blender/build_planes.py. */
interface Skin {
  length: number
  z0: number // lowest and highest point of the fuselage: the painted picture spans these
  z1: number
  crown: number // top of the main fuselage, where the editor's design starts (the 747's upper deck rises above it)
  windows: { z: number; from: number; to: number; pitch: number; w: number; h: number }[]
  doors: Door[]
  fin: [number, number, number, number] // x0, x1, z0, z1
  finLogo: { x: number; z: number; height: number }
  engine: { len: number; dia: number }
  /** Front left door for the passenger bridge: middle, sill height above the ground, half width of the fuselage. */
  door: { x: number; sill: number; half: number }
}

export const SKINS: Record<PlaneModel, Skin> = {
  '737': {
    length: 39.5, z0: -2.01, z1: 2, crown: 2,
    windows: [{ z: 0.62, from: 6.3, to: 31.2, pitch: 0.508, w: 0.26, h: 0.38 }],
    doors: [
      { x: 4.55, w: 0.86, z0: -0.45, z1: 1.38 },
      { x: 31.6, w: 0.78, z0: -0.45, z1: 1.32 },
      { x: 17.2, w: 0.55, z0: 0.05, z1: 1.02 }, { x: 18.2, w: 0.55, z0: 0.05, z1: 1.02 },
      { x: 9.2, w: 1.22, z0: -1.55, z1: -0.68, side: 'right' }, { x: 26.2, w: 1.22, z0: -1.5, z1: -0.68, side: 'right' },
    ],
    fin: [27, 38.6, 1.55, 9.1], finLogo: { x: 35.3, z: 5.7, height: 7.1 }, engine: { len: 3.31, dia: 2.06 },
    door: { x: 4.98, sill: 2.9, half: 1.8 },
  },
  '747': {
    length: 70.7, z0: -3.3, z1: 4.55, crown: 3.45,
    windows: [
      { z: 0.72, from: 5.4, to: 58.5, pitch: 0.508, w: 0.27, h: 0.4 },
      { z: 3.02, from: 9.4, to: 24.5, pitch: 0.508, w: 0.27, h: 0.4 },
    ],
    doors: [
      { x: 9.2, w: 1.1, z0: -0.62, z1: 1.36 }, { x: 18.8, w: 1.1, z0: -0.62, z1: 1.36 }, { x: 29.6, w: 1.1, z0: -0.62, z1: 1.36 },
      { x: 42.5, w: 1.1, z0: -0.62, z1: 1.36 }, { x: 55.6, w: 1.1, z0: -0.62, z1: 1.36 }, { x: 15.6, w: 1, z0: 2.15, z1: 3.75 },
      { x: 13.4, w: 2.6, z0: -2.75, z1: -1.2, side: 'right' }, { x: 46.5, w: 2.6, z0: -2.75, z1: -1.2, side: 'right' },
    ],
    fin: [49.5, 69.9, 2.6, 13.85], finLogo: { x: 63.6, z: 8.7, height: 10.4 }, engine: { len: 4.75, dia: 2.76 },
    door: { x: 9.75, sill: 4.88, half: 3.2 },
  },
}

/** Draws React SVG content on a canvas area, stretched to fill it. */
async function drawSvg(g: CanvasRenderingContext2D, node: React.ReactNode, vb: string, x: number, y: number, w: number, h: number) {
  const host = document.createElement('div')
  const root = createRoot(host)
  flushSync(() => root.render(<svg xmlns="http://www.w3.org/2000/svg" viewBox={vb} width={w} height={h} preserveAspectRatio="none">{node}</svg>))
  const xml = new XMLSerializer().serializeToString(host.firstElementChild!)
  root.unmount()
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml)
  await img.decode()
  g.drawImage(img, x, y, w, h)
}

/** The design as seen from the right side, where the nose points the other way. */
function turned(l: LiveryLayer): LiveryLayer {
  switch (l.kind) {
    case 'stripe': return { ...l, x0: 1 - l.x1, x1: 1 - l.x0 }
    case 'shape': case 'logo': return { ...l, x: 1 - l.x, rot: -l.rot }
    case 'text': return { ...l, x: 1 - l.x }
    default: return l
  }
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

function texture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c)
  t.flipY = false // as in the model files
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Runs `draw` for both sides of the plane: the left side in the top half of the picture, the right side below it. */
async function bothSides(g: CanvasRenderingContext2D, w: number, h: number, draw: (right: boolean) => Promise<void>) {
  for (const right of [false, true]) {
    g.save()
    g.beginPath()
    g.rect(0, right ? h / 2 : 0, w, h / 2)
    g.clip()
    g.translate(right ? w : 0, right ? h / 2 : 0)
    if (right) g.scale(-1, 1)
    await draw(right)
    g.restore()
  }
}

async function bodyPicture(skin: Skin, l: Livery, airline: string, W: number) {
  const H = W / 4
  const [c, g] = canvas(W, H)
  const { length: L, z0, z1 } = skin
  const tall = z1 - z0
  g.fillStyle = l.body
  g.fillRect(0, 0, W, H)
  // The layer code only needs the fuselage box: x0, len, top and h.
  const box = { x0: 0, len: L, top: z1 - skin.crown, h: skin.crown - z0 } as Geometry
  const list = l.layers?.filter((x) => x.on && !(x.kind === 'logo' && x.place !== 'body'))
  await bothSides(g, W, H, async (right) => {
    const layer = (x: LiveryLayer, i: number) => {
      const drawn = <Layer key={i} g={box} layer={right ? turned(x) : x} livery={l} airline={airline} clipFin="" sel={false} />
      // Free brush paint is a picture with the nose on the left: mirror it with the plane.
      return x.kind === 'brush' && right ? <g key={i} transform={`translate(${L} 0) scale(-1 1)`}>{drawn}</g> : drawn
    }
    await drawSvg(g, (
      <>
        {l.belly && l.belly !== l.body && <rect x={0} y={box.top + box.h * 0.62} width={L} height={box.h} fill={l.belly} />}
        {list ? list.map(layer) : <rect x={right ? L * 0.09 : 0} y={box.top + box.h * 0.555} width={L * 0.91} height={box.h * 0.13} fill={l.accent} />}
        {l.brush && l.layers && !l.layers.some((x) => x.kind === 'brush') && layer({ kind: 'brush', on: true }, -1)}
      </>
    ), `0 0 ${L} ${tall}`, 0, 0, W, H / 2)
  })
  // Windows, doors and skin joints, the same on both sides, in metres from the nose.
  const [glow, gg] = canvas(W / 2, H / 2)
  gg.fillStyle = '#000'
  gg.fillRect(0, 0, W, H)
  const kx = W / L
  const ky = H / 2 / tall
  for (const right of [false, true]) {
    const y = (z: number) => (z1 - z) * ky + (right ? H / 2 : 0)
    g.fillStyle = 'rgba(40,50,60,0.13)'
    for (let x = 3.2; x < L * 0.93; x += L / 13) g.fillRect(x * kx, y(z1), Math.max(1, 0.025 * kx), H / 2)
    for (const z of [skin.crown - 0.75, z0 + 0.85]) g.fillRect(0, y(z), L * 0.93 * kx, Math.max(1, 0.02 * ky))
    const doors = skin.doors.filter((d) => !d.side || (d.side === 'right') === right)
    for (const d of doors) {
      g.strokeStyle = 'rgba(30,38,46,0.62)'
      g.lineWidth = Math.max(1.2, 0.035 * ky)
      g.beginPath()
      g.roundRect(d.x * kx, y(d.z1), d.w * kx, (d.z1 - d.z0) * ky, 0.13 * ky)
      g.stroke()
      if (!d.side && d.z1 - d.z0 > 1.2) {
        // Door window and handle.
        g.fillStyle = '#1d262e'
        g.beginPath()
        g.roundRect((d.x + d.w / 2 - 0.09) * kx, y(d.z1 - 0.52), 0.18 * kx, 0.28 * ky, 0.07 * ky)
        g.fill()
        g.fillStyle = 'rgba(30,38,46,0.5)'
        g.fillRect((d.x + d.w * 0.15) * kx, y(d.z0 + 0.78), 0.2 * kx, 0.07 * ky)
      }
    }
    for (const row of skin.windows) {
      for (let x = row.from; x < row.to; x += row.pitch) {
        if (doors.some((d) => d.z0 < row.z && d.z1 > row.z && x + row.w > d.x - 0.12 && x < d.x + d.w + 0.12)) continue
        g.fillStyle = 'rgba(210,216,222,0.9)'
        g.beginPath()
        g.roundRect((x - 0.035) * kx, y(row.z + row.h / 2 + 0.035), (row.w + 0.07) * kx, (row.h + 0.07) * ky, 0.13 * ky)
        g.fill()
        g.fillStyle = '#18212a'
        g.beginPath()
        g.roundRect(x * kx, y(row.z + row.h / 2), row.w * kx, row.h * ky, 0.1 * ky)
        g.fill()
        // Most cabin windows are lit at night, some have the blind down.
        if (Math.sin(x * 91.7 + row.z * 13 + (right ? 5 : 0)) > -0.55) {
          gg.fillStyle = '#ffdf9e'
          gg.fillRect((x * kx) / 2, y(row.z + row.h / 2) / 2, (row.w * kx) / 2, (row.h * ky) / 2)
        }
      }
    }
  }
  return { map: texture(c), glow: texture(glow) }
}

async function finPicture(skin: Skin, l: Livery, airline: string) {
  const W = 1024
  const [c, g] = canvas(W, W)
  g.fillStyle = l.tail
  g.fillRect(0, 0, W, W)
  const [x0, x1, z0, z1] = skin.fin
  const { x, z, height } = skin.finLogo
  const logos = l.layers ? l.layers.flatMap((q) => (q.on && q.kind === 'logo' && q.place === 'tail' ? [q] : [])) : [{ x: 0.5, y: 0.5, size: 1, rot: 0 }]
  await bothSides(g, W, W, (right) => drawSvg(g, logos.map((q, i) => {
    const s = height * 0.48 * q.size
    const across = (right ? x1 - x : x - x0) + (q.x - 0.5) * height * 0.8 * (right ? -1 : 1)
    const down = z1 - z + (q.y - 0.5) * height * 0.8
    return (
      <g key={i} transform={`translate(${across - s / 2} ${down - s / 2}) rotate(${right ? -q.rot : q.rot} ${s / 2} ${s / 2}) scale(${s / 24})`}>
        <LogoShape livery={l} name={airline} color={pickContrast(l.tail, l.accent)} />
      </g>
    )
  }), `0 0 ${x1 - x0} ${z1 - z0}`, 0, 0, W, W / 2))
  return texture(c)
}

async function enginePicture(skin: Skin, l: Livery, airline: string) {
  const W = 512
  const [c, g] = canvas(W, W)
  const { len, dia } = skin.engine
  g.fillStyle = l.engine ?? '#6c757d'
  g.fillRect(0, 0, W, W)
  const logos = (l.layers ?? []).flatMap((q) => (q.on && q.kind === 'logo' && q.place === 'engine' ? [q] : []))
  await bothSides(g, W, W, (right) => drawSvg(g, (
    <>
      {l.engineBrush && <g transform={right ? `translate(${len} 0) scale(-1 1)` : undefined}><image href={l.engineBrush} width={len} height={dia} preserveAspectRatio="none" /></g>}
      {logos.map((q, i) => {
        const s = dia * 0.6 * q.size
        return <g key={i} transform={`translate(${len / 2 - s / 2} ${dia * 0.5 - s / 2}) scale(${s / 24})`}><LogoShape livery={l} name={airline} color={pickContrast(l.engine ?? '#495057', l.accent)} /></g>
      })}
    </>
  ), `0 0 ${len} ${dia}`, 0, 0, W, W / 2))
  // Joints of the cowling.
  g.fillStyle = 'rgba(20,28,36,0.35)'
  for (const x of [0.27, 0.66]) g.fillRect(x * W, 0, 2, W)
  return texture(c)
}

/** The painted surfaces of one design on one model. */
export async function paintPlane(name: PlaneModel, l: Livery, airline: string, own: boolean, night: boolean): Promise<Record<string, THREE.Material>> {
  const skin = SKINS[name]
  const [body, tail, engine] = await Promise.all([bodyPicture(skin, l, airline, own ? 4096 : 2048), finPicture(skin, l, airline), enginePicture(skin, l, airline)])
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, ...p })
  return {
    body: std({ map: body.map, ...(night ? { emissiveMap: body.glow, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.1 } : {}) }),
    tail: std({ map: tail }),
    engine: std({ map: engine }),
    winglet: std({ color: l.tail }),
  }
}

/** A plane 1 unit long, nose along +x, standing on y = 0. */
export async function planeGroup(name: PlaneModel, mats: Record<string, THREE.Material>): Promise<THREE.Group> {
  const parts = [...(await model('plane-' + name)).values()].flat() as Part[]
  const g = new THREE.Group()
  for (const p of parts) {
    const m = new THREE.Mesh(p.geo, mats[p.surface])
    m.castShadow = m.receiveShadow = true
    m.scale.setScalar(1 / SKINS[name].length)
    g.add(m)
  }
  return g
}
