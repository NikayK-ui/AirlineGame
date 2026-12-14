import type { AircraftType } from '../engine/types'
import { engines, layout } from './AircraftArt'

/** Top-down map icons: the shape follows the type (props, rear engines, three or four engines, Concorde). */
export type IconKind = 'jet2' | 'jet4' | 'tri' | 'rear2' | 'rear3' | 'rear4' | 'prop2' | 'prop4' | 'super' | 'wide2' | 'wide4' | 'jumbo'

export const ICON_KINDS: IconKind[] = ['jet2', 'jet4', 'tri', 'rear2', 'rear3', 'rear4', 'prop2', 'prop4', 'super', 'wide2', 'wide4', 'jumbo']

export function iconKind(t: AircraftType): IconKind {
  const l = layout(t)
  const n = engines(t, l)
  if (l === 'super') return 'super'
  if (l === 'prop') return n >= 4 ? 'prop4' : 'prop2'
  if (l === 'jumbo' || l === 'superjumbo') return 'jumbo'
  if (l === 'tri') return 'tri'
  if (l === 'rear') return n >= 4 ? 'rear4' : n === 3 ? 'rear3' : 'rear2'
  if (l === 'wide') return n >= 4 ? (t.name.includes('DC-8') ? 'jet4' : 'wide4') : 'wide2'
  return n >= 4 ? 'jet4' : 'jet2'
}

type G = CanvasRenderingContext2D

function poly(g: G, pts: number[]) {
  g.moveTo(pts[0], pts[1])
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
  g.closePath()
}

/** Mirror a half shape (x >= 0) to both sides. */
function both(g: G, pts: number[]) {
  poly(g, pts)
  poly(g, pts.map((v, i) => (i % 2 === 0 ? -v : v)))
}

function pods(g: G, xs: number[], y: number, w: number, h: number) {
  for (const x of xs) for (const sx of [x, -x]) g.rect(sx - w / 2, y, w, h)
}

/** Draws the silhouette pointing up, in a box of -16..16. */
function shape(g: G, k: IconKind, color: string) {
  const wide = k === 'wide2' || k === 'wide4' || k === 'jumbo' || k === 'tri'
  const fw = wide ? 2.6 : k === 'super' ? 1.4 : 1.9 // half fuselage width
  const sweep = k === 'prop2' || k === 'prop4' ? 0 : 5
  const rear = k === 'rear2' || k === 'rear3' || k === 'rear4'
  g.fillStyle = color
  g.strokeStyle = '#ffffff'
  g.lineWidth = 1.4
  g.lineJoin = 'round'

  const body = new Path2D()
  const bg = body as unknown as G
  if (k === 'super') {
    // Concorde: long needle with a delta wing
    poly(bg, [0, -16, fw, -9, fw, 2, 11, 11, 11, 13, 1.5, 12, 1, 15, -1, 15, -1.5, 12, -11, 13, -11, 11, -fw, 2, -fw, -9])
  } else {
    // fuselage
    poly(bg, [0, -15, fw * 0.8, -13, fw, -10, fw, 10, fw * 0.5, 15, -fw * 0.5, 15, -fw, 10, -fw, -10, -fw * 0.8, -13])
    // wings: rear-engine jets have the wing further back
    const wy = rear ? 0 : -3
    const span = k === 'jumbo' ? 15.5 : wide ? 15 : k === 'prop2' ? 13 : 13.5
    const chord = k === 'prop2' || k === 'prop4' ? 3.5 : 5
    both(bg, [fw - 0.2, wy - 1, span, wy + sweep, span, wy + sweep + 2, fw - 0.2, wy + chord])
    // tailplane
    const ty = 10
    const ts = rear ? 6.5 : 6
    both(bg, [fw * 0.6, ty, ts, ty + (sweep ? 3 : 1), ts, ty + (sweep ? 4.5 : 2.5), fw * 0.5, ty + 3.5])
  }
  if (k === 'jumbo') bg.ellipse(0, -9, fw + 0.5, 5, 0, 0, Math.PI * 2) // upper deck hump
  g.stroke(body)
  g.fill(body)

  // engines in a darker shade
  const eng = new Path2D()
  const eg = eng as unknown as G
  if (k === 'jet2' || k === 'wide2') pods(eg, [wide ? 6.5 : 5.5], -2.5, wide ? 2.6 : 2.2, 4)
  if (k === 'jet4' || k === 'wide4') pods(eg, [5, 9.5], -2.6, 2, 3.6)
  if (k === 'jumbo') { pods(eg, [5.5, 10], -2.4, 2.4, 4) }
  if (k === 'tri') { pods(eg, [6.5], -2.5, 2.6, 4); eg.rect(-1.2, 8, 2.4, 5) }
  if (rear) pods(eg, [fw + 1.2], 5, 2.2, 4.5)
  if (k === 'rear3') eg.rect(-1, 6, 2, 5)
  if (k === 'rear4') pods(eg, [fw + 3.4], 5, 2, 4.5)
  if (k === 'prop2') pods(eg, [5], -5.5, 2.2, 5)
  if (k === 'prop4') pods(eg, [4.5, 9], -5.5, 2, 5)
  if (k === 'super') pods(eg, [3.5, 6], 9, 2, 4)
  g.fillStyle = 'rgba(0,0,0,0.45)'
  g.fill(eng)
  // propeller discs
  if (k === 'prop2' || k === 'prop4') {
    g.strokeStyle = 'rgba(0,0,0,0.6)'
    g.lineWidth = 0.9
    g.beginPath()
    const xs = k === 'prop2' ? [5] : [4.5, 9]
    for (const x of xs) for (const sx of [x, -x]) { g.moveTo(sx - 2.6, -6); g.lineTo(sx + 2.6, -6) }
    g.stroke()
  }
}

export function planeIcon(kind: IconKind, color: string): ImageData {
  const size = 64
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.translate(size / 2, size / 2)
  g.scale(2, 2)
  shape(g, kind, color)
  return g.getImageData(0, 0, size, size)
}
