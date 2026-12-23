import { useId, useRef } from 'react'
import type { AircraftType, Livery, LiveryFont, LiveryLayer } from '../engine/types'
import { LogoShape, pickContrast } from './Livery'
import { sizeOf } from '../engine/cargo'
import { forType } from '../engine/livery'

export { layout, engines, type Layout } from './aircraftShape'
import { has, layout, engines } from './aircraftShape'

interface Props {
  type: AircraftType
  color?: string
  width?: number
  /** Paint the plane in an airline's colours, with its logo on the tail. */
  livery?: Livery
  airline?: string
  /** Editor: pointer events on the drawing, with the point in drawing units. */
  onPointer?: (kind: 'down' | 'move' | 'up', x: number, y: number, e: React.PointerEvent<SVGSVGElement>) => void
  /** Editor: outline the selected layer. */
  selected?: number
}

/** Where the parts of the drawing are, in the 220 x 90 drawing units. Shared with the livery editor. */
export function geometry(type: AircraftType) {
  const l = layout(type)
  const n = engines(type, l)
  // Fuselage length grows with seats, within the drawing.
  const len = Math.min(200, 110 + Math.sqrt(sizeOf(type)) * 4.2)
  const x0 = (220 - len) / 2
  const x1 = x0 + len
  const big = l === 'wide' || l === 'jumbo' || l === 'tri' || l === 'superjumbo'
  const h = l === 'superjumbo' ? 30 : big ? 20 : l === 'super' ? 10 : 15
  const yc = 50
  const top = yc - h / 2
  const bot = yc + h / 2
  const nose = l === 'super' ? 26 : 14
  const tailUp = l === 'super' ? 26 : big ? 30 : 26
  const tTail = l === 'rear' || (l === 'prop' && has(type, 'ATR', 'Q4', 'Saab 2000', 'Fokker 50', 'F-50', 'Shorts', 'Dornier', 'Il-62', 'J-4', 'Dash 7')) || l === 'highwing'
  // The 747 has its upper deck as a hump over the front; the A380 is a full double decker with a high, round nose.
  const humpTop = top - h * 0.42
  const humpEnd = x0 + len * 0.33
  const humpJoin = x0 + len * 0.45
  const rear = `L ${x1 - 26} ${top} L ${x1} ${top - 2} L ${x1 - 4} ${yc + 2} L ${x1 - 30} ${bot} L ${x0 + nose} ${bot}`
  const body =
    l === 'jumbo'
      ? `M ${x0} ${yc + 1} C ${x0} ${top - 1} ${x0 + nose * 0.7} ${humpTop} ${x0 + nose * 2} ${humpTop} L ${humpEnd} ${humpTop} C ${humpEnd + (humpJoin - humpEnd) * 0.6} ${humpTop} ${humpJoin - (humpJoin - humpEnd) * 0.3} ${top} ${humpJoin} ${top} ${rear} Q ${x0 - 2} ${bot} ${x0} ${yc + 1} Z`
      : l === 'superjumbo'
        ? `M ${x0} ${yc + 3} C ${x0} ${top + 2} ${x0 + nose * 0.6} ${top} ${x0 + nose * 1.6} ${top} ${rear} Q ${x0 - 1} ${bot} ${x0} ${yc + 3} Z`
        : `M ${x0 + nose} ${top} ${rear} Q ${x0 - 2} ${bot} ${x0} ${yc + 1} Q ${x0 + 2} ${top} ${x0 + nose} ${top} Z`
  const fin = `M ${x1 - 30} ${top} L ${x1 - 14} ${top - tailUp} L ${x1 - 4} ${top - tailUp} L ${x1 - 2} ${top - 1} Z`
  // The logo sits in the middle of the fin, where it is wide enough; on a tri-jet it goes above the tail engine.
  const hc = l === 'tri' ? 0.72 : 0.44
  const logoSize = tailUp * (l === 'tri' ? 0.36 : 0.48)
  const logo = { x: x1 - 15 + 7 * hc - logoSize / 2, y: top - tailUp * hc - logoSize / 2, size: logoSize }
  const tailplaneY = tTail ? top - tailUp + 2 : yc - 1
  const wingX = x0 + len * (l === 'rear' ? 0.48 : 0.4)
  const wingY = l === 'highwing' || (l === 'prop' && has(type, 'ATR', 'Q', 'Fokker', 'F-27', 'F-50', 'An-', 'Y-7', 'MA60', 'Shorts', 'Dornier', 'ATP', 'Dash', 'Twin Otter', 'HS 748')) ? top + 2 : bot - 3
  // Window rows: y of each row and the x of each window. Upper decks first.
  const step = big ? 5 : 6
  const row = (from: number, to: number) => {
    const out: number[] = []
    for (let x = from; x < to; x += step) out.push(x)
    return out
  }
  const winRows: { y: number; xs: number[] }[] =
    l === 'superjumbo'
      ? [{ y: top + 4, xs: row(x0 + nose * 1.6 + 4, x1 - 40) }, { y: top + h * 0.45, xs: row(x0 + nose + 6, x1 - 34) }]
      : l === 'jumbo'
        ? [{ y: humpTop + 3.5, xs: row(x0 + nose * 2 + 4, humpEnd - 2) }, { y: top + 3.5, xs: row(x0 + nose + 8, x1 - 36) }]
        : [{ y: top + 3.5, xs: row(x0 + nose + 8, x1 - 36) }]
  const wins = winRows[winRows.length - 1].xs
  // Cockpit windows: on the upper deck of the 747, between the decks of the A380.
  const cockpit =
    l === 'jumbo' ? { x: x0 + nose * 0.9, y: humpTop + 3 } : l === 'superjumbo' ? { x: x0 + nose * 0.55, y: top + h * 0.3 } : { x: x0 + nose - 6, y: top + 3 }
  const engs: { x: number; y: number; w: number; hh: number }[] = []
  const ew = big || l === 'super' ? 18 : 14
  const eh = big ? 8 : 7
  if (l === 'rear') {
    const rx = x1 - 44
    engs.push({ x: rx, y: top + 1, w: ew, hh: eh })
    if (n === 3) engs.push({ x: rx + 8, y: top - 5, w: ew, hh: eh })
  } else if (l === 'tri') {
    engs.push({ x: wingX + 6, y: bot + 6, w: ew, hh: eh }, { x: x1 - 20, y: top - tailUp * 0.55, w: ew, hh: eh })
  } else if (l === 'super') {
    engs.push({ x: wingX + 26, y: bot + 4, w: ew, hh: eh })
  } else {
    // With four engines the outer one sits further back and a bit higher (it is further away along the swept wing).
    if (n === 4) engs.push({ x: wingX + (big ? 26 : 18), y: wingY + (wingY < yc ? -4 : big ? 4 : 6), w: ew, hh: eh })
    engs.push({ x: wingX + 4, y: wingY + (wingY < yc ? -5 : 7), w: ew, hh: eh })
  }
  return { l, n, len, x0, x1, big, h, yc, top, bot, nose, tailUp, tTail, body, fin, logo, tailplaneY, wingX, wingY, wins, winRows, cockpit, engs, humpTop, humpEnd }
}

export type Geometry = ReturnType<typeof geometry>

/** The box of one engine nacelle in drawing units (the engine paint is stretched over it). */
export function engineBox(g: Geometry, e: Geometry['engs'][number]) {
  return g.l === 'prop' ? { x: e.x - 6, y: e.y - 3, w: 14, h: 6 } : { x: e.x - 7, y: e.y - e.hh / 2, w: e.w, h: e.hh }
}

const FONT: Record<LiveryFont, string> = {
  sans: 'Inter, system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  script: '"Brush Script MT", "Segoe Script", cursive',
  mono: '"Courier New", monospace',
  display: 'Impact, "Arial Black", sans-serif',
}

/** One painted layer, in drawing units. Also used to paint the 3D models. */
export function Layer({ g, layer, livery, airline, clipFin, sel }: { g: Geometry; layer: LiveryLayer; livery: Livery; airline: string; clipFin: string; sel: boolean }) {
  const X = (v: number) => g.x0 + v * g.len
  const Y = (v: number) => g.top + v * g.h
  const outline = sel ? { stroke: '#ff00aa', strokeWidth: 0.6, strokeDasharray: '1.5 1' } : {}
  switch (layer.kind) {
    case 'brush':
      return livery.brush ? <image href={livery.brush} x={g.x0} y={g.top} width={g.len} height={g.h} preserveAspectRatio="none" /> : null
    case 'stripe': {
      const a = X(layer.x0)
      const b = X(layer.x1)
      const y = Y(layer.y)
      const c = y - layer.curve * g.h
      return <path d={`M ${a} ${y} Q ${(a + b) / 2} ${c} ${b} ${y}`} fill="none" stroke={layer.color} strokeWidth={layer.th * g.h} {...(sel ? { strokeOpacity: 0.85 } : {})} />
    }
    case 'shape': {
      const w = layer.w * g.h
      const hh = layer.h * g.h
      const cx = X(layer.x)
      const cy = Y(layer.y)
      const tr = `rotate(${layer.rot} ${cx} ${cy})`
      if (layer.shape === 'circle') return <ellipse cx={cx} cy={cy} rx={w / 2} ry={hh / 2} fill={layer.color} transform={tr} {...outline} />
      if (layer.shape === 'triangle') return <path d={`M ${cx - w / 2} ${cy + hh / 2} L ${cx + w / 2} ${cy + hh / 2} L ${cx} ${cy - hh / 2} Z`} fill={layer.color} transform={tr} {...outline} />
      return <rect x={cx - w / 2} y={cy - hh / 2} width={w} height={hh} fill={layer.color} transform={tr} {...outline} />
    }
    case 'text':
      return (
        <g>
          <text x={X(layer.x)} y={Y(layer.y)} fontSize={layer.size * g.h} fontFamily={FONT[layer.font]} fontWeight={layer.font === 'sans' ? 800 : 700} fill={layer.color} textAnchor="middle" dominantBaseline="central">
            {layer.text}
          </text>
          {sel && <rect x={X(layer.x) - layer.text.length * layer.size * g.h * 0.32} y={Y(layer.y) - layer.size * g.h * 0.6} width={layer.text.length * layer.size * g.h * 0.64} height={layer.size * g.h * 1.2} fill="none" {...outline} />}
        </g>
      )
    case 'logo': {
      const color = pickContrast(livery.tail, livery.accent)
      if (layer.place === 'tail') {
        const s = g.logo.size * layer.size
        const x = g.logo.x + g.logo.size / 2 + (layer.x - 0.5) * g.tailUp * 0.8 - s / 2
        const y = g.logo.y + g.logo.size / 2 + (layer.y - 0.5) * g.tailUp * 0.8 - s / 2
        return (
          <g clipPath={`url(#${clipFin})`}>
            <g transform={`translate(${x} ${y}) rotate(${layer.rot} ${s / 2} ${s / 2}) scale(${s / 24})`}>
              <LogoShape livery={livery} name={airline} color={color} />
            </g>
            {sel && <rect x={x} y={y} width={s} height={s} fill="none" {...outline} />}
          </g>
        )
      }
      if (layer.place === 'engine') {
        return (
          <>
            {g.engs.map((e, i) => {
              const s = e.hh * 0.9 * layer.size
              return (
                <g key={i} transform={`translate(${e.x - e.w / 2 + e.w * 0.45 - s / 2} ${e.y - s / 2}) scale(${s / 24})`}>
                  <LogoShape livery={livery} name={airline} color={pickContrast(livery.engine ?? '#495057', livery.accent)} />
                </g>
              )
            })}
          </>
        )
      }
      const s = layer.size * g.h
      const x = X(layer.x) - s / 2
      const y = Y(layer.y) - s / 2
      return (
        <g>
          <g transform={`translate(${x} ${y}) rotate(${layer.rot} ${s / 2} ${s / 2}) scale(${s / 24})`}>
            <LogoShape livery={livery} name={airline} color={livery.accent} />
          </g>
          {sel && <rect x={x} y={y} width={s} height={s} fill="none" {...outline} />}
        </g>
      )
    }
  }
}

/** A simple side-view drawing of an aircraft type, made from its layout and size. */
export function AircraftArt({ type, color: plain = '#1c7ed6', width = 220, livery: full, airline = '', onPointer, selected }: Props) {
  const livery = full && forType(full, type.id)
  const id = useId().replace(/:/g, '')
  const clipFin = 'fin' + id
  const clipBody = 'body' + id
  const clipEng = 'eng' + id
  const svg = useRef<SVGSVGElement>(null)
  const g = geometry(type)
  const { l, x0, x1, len, top, bot, yc, nose, body, fin, tailplaneY, wingX, wingY, engs } = g
  const color = livery ? livery.tail : plain
  const bodyFill = livery ? livery.body : '#f8f9fa'
  const painted = !!livery?.layers
  const layers = livery?.layers ?? []
  const engineFill = livery?.engine ?? '#495057'
  const pt = (e: React.PointerEvent<SVGSVGElement>) => {
    const m = svg.current?.getScreenCTM()
    if (!m) return { x: 0, y: 0 }
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    return { x: p.x, y: p.y }
  }
  const handlers = onPointer
    ? {
        onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => { (e.target as Element).setPointerCapture?.(e.pointerId); const p = pt(e); onPointer('down', p.x, p.y, e) },
        onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => { const p = pt(e); onPointer('move', p.x, p.y, e) },
        onPointerUp: (e: React.PointerEvent<SVGSVGElement>) => { const p = pt(e); onPointer('up', p.x, p.y, e) },
        style: { touchAction: 'none' as const, cursor: 'crosshair' },
      }
    : {}
  const tailLayers = layers.map((x, i) => [x, i] as const).filter(([x]) => x.on && x.kind === 'logo' && x.place === 'tail')
  const bodyLayers = layers.map((x, i) => [x, i] as const).filter(([x]) => x.on && !(x.kind === 'logo' && x.place !== 'body'))
  const engineLayers = layers.map((x, i) => [x, i] as const).filter(([x]) => x.on && x.kind === 'logo' && x.place === 'engine')

  return (
    <svg ref={svg} viewBox="0 0 220 90" width={width} className="art" role="img" aria-label={type.name} {...handlers}>
      <defs>
        <clipPath id={clipFin}>
          <path d={fin} />
        </clipPath>
        <clipPath id={clipBody}>
          <path d={body} />
        </clipPath>
      </defs>
      <ellipse cx={110} cy={84} rx={len / 2} ry={3} fill="rgba(0,0,0,0.08)" />
      <path d={fin} fill={color} />
      {livery && !painted && (
        <g clipPath={`url(#${clipFin})`}>
          <g transform={`translate(${g.logo.x} ${g.logo.y}) scale(${g.logo.size / 24})`}>
            <LogoShape livery={livery} name={airline} color={pickContrast(livery.tail, livery.accent)} />
          </g>
        </g>
      )}
      {livery && tailLayers.map(([x, i]) => <Layer key={i} g={g} layer={x} livery={livery} airline={airline} clipFin={clipFin} sel={selected === i} />)}
      <rect x={x1 - 34} y={tailplaneY} width={22} height={3} rx={1.5} fill={color} opacity={0.85} />
      <path d={body} fill={bodyFill} stroke="#adb5bd" strokeWidth={0.8} />
      {livery && painted && (
        <g clipPath={`url(#${clipBody})`}>
          {livery.belly && livery.belly !== livery.body && <rect x={x0 - 2} y={top + g.h * 0.62} width={len + 4} height={g.h} fill={livery.belly} />}
          {bodyLayers.map(([x, i]) => <Layer key={i} g={g} layer={x} livery={livery} airline={airline} clipFin={clipFin} sel={selected === i} />)}
          {livery.brush && !layers.some((x) => x.kind === 'brush') && <image href={livery.brush} x={x0} y={top} width={len} height={g.h} preserveAspectRatio="none" />}
        </g>
      )}
      {!painted && <rect x={x0 + nose} y={yc + 1} width={len - nose - 30} height={2.2} fill={livery ? livery.accent : plain} />}
      {g.winRows.map((r, k) => r.xs.map((x) => <rect key={k + ':' + x} x={x} y={r.y} width={2.2} height={2.6} rx={0.6} fill="#495057" />))}
      <path d={`M ${g.cockpit.x} ${g.cockpit.y} L ${g.cockpit.x + 7} ${g.cockpit.y} L ${g.cockpit.x + 7} ${g.cockpit.y + 3} L ${g.cockpit.x - 2} ${g.cockpit.y + 3} Z`} fill="#343a40" />
      {l === 'superjumbo' && <path d={`M ${x0 + nose * 1.6 + 2} ${top + g.h * 0.33} L ${x1 - 36} ${top + g.h * 0.33}`} stroke="#adb5bd" strokeWidth={0.4} />}
      <path d={l === 'super' ? `M ${wingX - 10} ${bot - 2} L ${wingX + 50} ${bot - 2} L ${wingX + 46} ${bot + 1} L ${wingX - 14} ${bot + 1} Z` : `M ${wingX - 8} ${wingY - 1.5} L ${wingX + 26} ${wingY - 1.5} L ${wingX + 30} ${wingY + 1.5} L ${wingX - 10} ${wingY + 1.5} Z`} fill="#868e96" />
      {engs.map((e, i) => {
        const b = engineBox(g, e)
        const r = l === 'prop' ? 3 : 3.5
        return (
          <g key={i}>
            <clipPath id={clipEng + i}>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={r} />
            </clipPath>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={r} fill={engineFill} />
            {livery?.engineBrush && <image href={livery.engineBrush} x={b.x} y={b.y} width={b.w} height={b.h} preserveAspectRatio="none" clipPath={`url(#${clipEng + i})`} />}
            {l === 'prop' ? (
              <rect x={e.x - 7.5} y={e.y - 9} width={1.5} height={18} rx={0.7} fill="#adb5bd" />
            ) : (
              <>
                {/* inlet lip at the front and the exhaust cone at the back */}
                <rect x={b.x - 0.3} y={b.y + 0.4} width={1.4} height={b.h - 0.8} rx={0.7} fill="#ced4da" />
                <path d={`M ${b.x + b.w - 0.5} ${e.y - b.h * 0.22} L ${b.x + b.w + 2.2} ${e.y} L ${b.x + b.w - 0.5} ${e.y + b.h * 0.22} Z`} fill="#6c757d" />
              </>
            )}
          </g>
        )
      })}
      {livery && engineLayers.map(([x, i]) => <Layer key={i} g={g} layer={x} livery={livery} airline={airline} clipFin={clipFin} sel={selected === i} />)}
    </svg>
  )
}
