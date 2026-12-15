import { useId } from 'react'
import type { AircraftType, Livery } from '../engine/types'
import { LogoShape, pickContrast } from './Livery'
import { sizeOf } from '../engine/cargo'

export type Layout = 'prop' | 'rear' | 'wide' | 'jumbo' | 'superjumbo' | 'tri' | 'super' | 'narrow' | 'highwing'

const has = (t: AircraftType, ...names: string[]) => names.some((n) => t.name.includes(n))

export function layout(t: AircraftType): Layout {
  if (t.speed > 1500) return 'super'
  if (has(t, 'A380')) return 'superjumbo'
  if (has(t, '747')) return 'jumbo'
  if (has(t, 'DC-10', 'MD-11', 'L-1011')) return 'tri'
  if (has(t, 'BAe-146', 'Avro RJ')) return 'highwing'
  if (has(t, 'DC-9', 'MD-8', 'MD-90', '717', '727', 'BAC 1-11', 'F-28', 'F 100', 'F 70', 'CRJ', 'ERJ-1', 'Caravelle', 'Tu-134', 'Tu-154', 'Il-62', 'VC10', 'Yak-4', 'Trident', '328 JET', 'ARJ21'))
    return 'rear'
  if (t.speed < 700) return 'prop'
  if (sizeOf(t) >= 240 && !has(t, '757')) return 'wide'
  return 'narrow'
}

export function engines(t: AircraftType, l: Layout): number {
  if (l === 'jumbo' || l === 'superjumbo' || l === 'highwing') return 4
  if (has(t, '707', '720', 'DC-8', 'A340', 'Il-86', 'Il-96', 'Convair 880', 'Convair 990', 'Comet', 'Il-62', 'VC10')) return 4
  if (l === 'prop') {
    const twin = has(t, 'ATR', 'Q1', 'Q2', 'Q3', 'Q4', 'Saab', 'ATP', 'An-24', 'Y-7', 'MA60', 'F-27', 'F-50', 'Fokker 50', 'Convair', 'Martin', 'DC-3', 'Il-12', 'Il-14', 'Viking', 'Beech', 'Metro', 'J-3', 'J-4', 'Shorts', 'EMB-120', 'Dornier', 'Twin Otter', 'HS 748', 'YS-11', 'Ambassador')
    return twin ? 2 : 4
  }
  if (has(t, '727', 'Tu-154', 'Yak-40', 'Yak-42', 'Trident')) return 3
  return 2
}

interface Props {
  type: AircraftType
  color?: string
  width?: number
  /** Paint the plane in an airline's colours, with its logo on the tail. */
  livery?: Livery
  airline?: string
}

/** A simple side-view drawing of an aircraft type, made from its layout and size. */
export function AircraftArt({ type, color: plain = '#1c7ed6', width = 220, livery, airline = '' }: Props) {
  const clip = 'fin' + useId().replace(/:/g, '')
  const color = livery ? livery.tail : plain
  const bodyFill = livery ? livery.body : '#f8f9fa'
  const stripe = livery ? livery.accent : plain
  const l = layout(type)
  const n = engines(type, l)
  // Fuselage length grows with seats, within the drawing.
  const len = Math.min(200, 110 + Math.sqrt(sizeOf(type)) * 4.2)
  const x0 = (220 - len) / 2
  const x1 = x0 + len
  const big = l === 'wide' || l === 'jumbo' || l === 'tri' || l === 'superjumbo'
  const h = l === 'superjumbo' ? 26 : big ? 20 : l === 'super' ? 10 : 15
  const yc = 50
  const top = yc - h / 2
  const bot = yc + h / 2
  const nose = l === 'super' ? 26 : 14
  const tailUp = l === 'super' ? 26 : big ? 30 : 26
  const tTail = l === 'rear' || (l === 'prop' && has(type, 'ATR', 'Q4', 'Saab 2000', 'Fokker 50', 'F-50', 'Shorts', 'Dornier', 'Il-62', 'J-4', 'Dash 7')) || l === 'highwing'

  const body = `M ${x0 + nose} ${top} L ${x1 - 26} ${top} L ${x1} ${top - 2} L ${x1 - 4} ${yc + 2} L ${x1 - 30} ${bot} L ${x0 + nose} ${bot} Q ${x0 - 2} ${bot} ${x0} ${yc + 1} Q ${x0 + 2} ${top} ${x0 + nose} ${top} Z`
  const fin = `M ${x1 - 30} ${top} L ${x1 - 14} ${top - tailUp} L ${x1 - 4} ${top - tailUp} L ${x1 - 2} ${top - 1} Z`
  // The logo sits in the middle of the fin, where it is wide enough; on a tri-jet it goes above the tail engine.
  // The fin slants back, so its middle at a height of hc (share of the fin) is about x1 - 16 + 7 * hc; one unit further back looks centred.
  const hc = l === 'tri' ? 0.72 : 0.44
  const logoSize = tailUp * (l === 'tri' ? 0.36 : 0.48)
  const logo = { x: x1 - 15 + 7 * hc - logoSize / 2, y: top - tailUp * hc - logoSize / 2, size: logoSize }
  const tailplaneY = tTail ? top - tailUp + 2 : yc - 1
  const wingX = x0 + len * (l === 'rear' ? 0.48 : 0.4)
  const wingY = l === 'highwing' || (l === 'prop' && has(type, 'ATR', 'Q', 'Fokker', 'F-27', 'F-50', 'An-', 'Y-7', 'MA60', 'Shorts', 'Dornier', 'ATP', 'Dash', 'Twin Otter', 'HS 748')) ? top + 2 : bot - 3
  const wins = []
  const step = big ? 5 : 6
  for (let x = x0 + nose + 8; x < x1 - 36; x += step) wins.push(x)

  const engs: { x: number; y: number }[] = []
  if (l === 'rear') {
    const rx = x1 - 44
    engs.push({ x: rx, y: top + 1 })
    if (n === 3) engs.push({ x: rx + 8, y: top - 5 })
  } else if (l === 'tri') {
    engs.push({ x: wingX + 6, y: bot + 6 }, { x: x1 - 20, y: top - tailUp * 0.55 })
  } else if (l === 'super') {
    engs.push({ x: wingX + 26, y: bot + 4 })
  } else {
    engs.push({ x: wingX + 4, y: wingY + (wingY < yc ? -5 : 7) })
    if (n === 4) engs.push({ x: wingX + 18, y: wingY + (wingY < yc ? -4 : 6) })
  }

  return (
    <svg viewBox="0 0 220 90" width={width} className="art" role="img" aria-label={type.name}>
      <ellipse cx={110} cy={84} rx={len / 2} ry={3} fill="rgba(0,0,0,0.08)" />
      <path d={fin} fill={color} />
      {livery && (
        <g clipPath={`url(#${clip})`}>
          <clipPath id={clip}>
            <path d={fin} />
          </clipPath>
          <g transform={`translate(${logo.x} ${logo.y}) scale(${logo.size / 24})`}>
            <LogoShape livery={livery} name={airline} color={pickContrast(livery.tail, livery.accent)} />
          </g>
        </g>
      )}
      <rect x={x1 - 34} y={tailplaneY} width={22} height={3} rx={1.5} fill={color} opacity={0.85} />
      <path d={body} fill={bodyFill} stroke="#adb5bd" strokeWidth={0.8} />
      {l === 'jumbo' && <path d={`M ${x0 + nose - 2} ${top + 1} Q ${x0 + 30} ${top - 9} ${x0 + len * 0.38} ${top - 8} L ${x0 + len * 0.42} ${top} Z`} fill={bodyFill} stroke="#adb5bd" strokeWidth={0.8} />}
      <rect x={x0 + nose} y={yc + 1} width={len - nose - 30} height={2.2} fill={stripe} />
      {wins.map((x) => (
        <rect key={x} x={x} y={top + 3.5} width={2.2} height={2.6} rx={0.6} fill="#495057" />
      ))}
      {l === 'superjumbo' && wins.map((x) => <rect key={'u' + x} x={x} y={top + 10} width={2.2} height={2.6} rx={0.6} fill="#495057" />)}
      <path d={`M ${x0 + nose - 6} ${top + 3} L ${x0 + nose + 1} ${top + 3} L ${x0 + nose + 1} ${top + 6} L ${x0 + nose - 8} ${top + 6} Z`} fill="#343a40" />
      <path d={l === 'super' ? `M ${wingX - 10} ${bot - 2} L ${wingX + 50} ${bot - 2} L ${wingX + 46} ${bot + 1} L ${wingX - 14} ${bot + 1} Z` : `M ${wingX - 8} ${wingY - 1.5} L ${wingX + 26} ${wingY - 1.5} L ${wingX + 30} ${wingY + 1.5} L ${wingX - 10} ${wingY + 1.5} Z`} fill="#868e96" />
      {engs.map((e, i) =>
        l === 'prop' ? (
          <g key={i}>
            <rect x={e.x - 6} y={e.y - 3} width={14} height={6} rx={3} fill="#495057" />
            <rect x={e.x - 7.5} y={e.y - 9} width={1.5} height={18} rx={0.7} fill="#adb5bd" />
          </g>
        ) : (
          <rect key={i} x={e.x - 7} y={e.y - 3.5} width={big || l === 'super' ? 18 : 14} height={big ? 8 : 7} rx={3.5} fill="#495057" />
        ),
      )}
    </svg>
  )
}
