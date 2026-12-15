import { useEffect, useRef, useState, type ReactNode } from 'react'

// ---------- small SVG charts with a hover read-out ----------
// One y-axis per chart, thin marks, recessive grid, a legend when there is more than one series,
// and a tooltip that follows the pointer.

export interface Series {
  name: string
  color: string
  values: (number | null)[]
}

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null)
  const [w, setW] = useState(480)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

/** Round axis steps: 1, 2 or 5 times a power of ten. */
function ticks(min: number, max: number, n = 4): number[] {
  if (max === min) max = min + 1
  const raw = (max - min) / n
  const p = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? raw
  const out: number[] = []
  const end = Math.ceil(max / step - 1e-9) * step
  for (let v = Math.floor(min / step) * step; v <= end + step * 0.001; v += step) out.push(Number(v.toFixed(10)))
  return out
}

interface Frame {
  labels: string[]
  format: (v: number) => string
  axisFormat?: (v: number) => string
  height?: number
  zeroBased?: boolean
}

function Shell({ children, legend }: { children: ReactNode; legend?: Series[] }) {
  return (
    <div className="chart-box">
      {legend && legend.length > 1 && (
        <div className="chart-legend">
          {legend.map((s) => (
            <span key={s.name}>
              <i style={{ background: s.color }} /> {s.name}
            </span>
          ))}
        </div>
      )}
      {children}
    </div>
  )
}

const PAD = { l: 52, r: 12, t: 8, b: 22 }

/** Lines over time. The crosshair shows every series at the month under the pointer. */
export function LineChart({ series, labels, format, axisFormat, height = 160, zeroBased = true }: Frame & { series: Series[] }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const n = labels.length
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null))
  if (n < 2 || all.length === 0) return <Shell><p className="muted small">—</p></Shell>
  let lo = Math.min(...all)
  let hi = Math.max(...all)
  if (zeroBased) lo = Math.min(0, lo)
  if (hi === lo) hi = lo + 1
  const tk = ticks(lo, hi)
  lo = Math.min(lo, tk[0])
  hi = Math.max(hi, tk[tk.length - 1])
  const iw = w - PAD.l - PAD.r
  const ih = height - PAD.t - PAD.b
  const x = (i: number) => PAD.l + (i / (n - 1)) * iw
  const y = (v: number) => PAD.t + ih - ((v - lo) / (hi - lo)) * ih
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 70))))
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.round(((e.clientX - r.left - PAD.l) / iw) * (n - 1))
    setHover(Math.max(0, Math.min(n - 1, i)))
  }
  return (
    <Shell legend={series}>
      <div ref={ref} className="chart-wrap">
        <svg width={w} height={height} onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img">
          {tk.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={w - PAD.r} y1={y(v)} y2={y(v)} className={v === 0 ? 'chart-zero' : 'chart-grid'} />
              <text x={PAD.l - 6} y={y(v) + 3.5} textAnchor="end" className="chart-tick">{(axisFormat ?? format)(v)}</text>
            </g>
          ))}
          {labels.map((l, i) => (i % every === 0 || i === n - 1) && (i === n - 1 || n - 1 - i >= every) ? <text key={i} x={x(i)} y={height - 6} textAnchor={i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'} className="chart-tick">{l}</text> : null)}
          {series.map((s) => {
            let d = ''
            s.values.forEach((v, i) => {
              if (v === null) return
              d += (d && s.values[i - 1] !== null ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)
            })
            return <path key={s.name} d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          })}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + ih} className="chart-cross" />
              {series.map((s) => (s.values[hover] !== null ? <circle key={s.name} cx={x(hover)} cy={y(s.values[hover]!)} r={4} fill={s.color} className="chart-dot" /> : null))}
            </g>
          )}
        </svg>
        {hover !== null && (
          <div className="chart-tip" style={{ left: Math.min(w - 150, Math.max(0, x(hover) + 10)) }}>
            <b>{labels[hover]}</b>
            {series.map((s) => (
              <div key={s.name}>
                <i style={{ background: s.color }} /> {s.name}: {s.values[hover] === null ? '—' : format(s.values[hover]!)}
              </div>
            ))}
          </div>
        )}
      </div>
    </Shell>
  )
}

/** Bars per month, anchored at zero. Positive and negative can get their own colour. */
export function BarChart({ values, labels, format, axisFormat, height = 140, color, negColor, name }: Frame & { values: number[]; color: string; negColor?: string; name: string }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const n = labels.length
  if (n === 0) return <Shell><p className="muted small">—</p></Shell>
  let lo = Math.min(0, ...values)
  let hi = Math.max(0, ...values)
  if (hi === lo) hi = lo + 1
  const tk = ticks(lo, hi)
  lo = Math.min(lo, tk[0])
  hi = Math.max(hi, tk[tk.length - 1])
  const iw = w - PAD.l - PAD.r
  const ih = height - PAD.t - PAD.b
  const bw = iw / n
  const y = (v: number) => PAD.t + ih - ((v - lo) / (hi - lo)) * ih
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 70))))
  const gap = Math.min(2, bw * 0.2)
  const r = Math.min(4, (bw - gap) / 2)
  return (
    <Shell>
      <div ref={ref} className="chart-wrap">
        <svg width={w} height={height} onPointerLeave={() => setHover(null)} role="img" aria-label={name}>
          {tk.map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={w - PAD.r} y1={y(v)} y2={y(v)} className={v === 0 ? 'chart-zero' : 'chart-grid'} />
              <text x={PAD.l - 6} y={y(v) + 3.5} textAnchor="end" className="chart-tick">{(axisFormat ?? format)(v)}</text>
            </g>
          ))}
          {values.map((v, i) => {
            const x0 = PAD.l + i * bw + gap / 2
            const top = y(Math.max(0, v))
            const h = Math.max(1, Math.abs(y(v) - y(0)))
            const fill = v < 0 && negColor ? negColor : color
            // Rounded at the data end, square at the baseline.
            const W = bw - gap
            const rr = Math.min(r, h)
            const d = v >= 0
              ? `M${x0} ${top + h}V${top + rr}Q${x0} ${top} ${x0 + rr} ${top}H${x0 + W - rr}Q${x0 + W} ${top} ${x0 + W} ${top + rr}V${top + h}Z`
              : `M${x0} ${top}V${top + h - rr}Q${x0} ${top + h} ${x0 + rr} ${top + h}H${x0 + W - rr}Q${x0 + W} ${top + h} ${x0 + W} ${top + h - rr}V${top}Z`
            return (
              <g key={i} onPointerEnter={() => setHover(i)}>
                <rect x={PAD.l + i * bw} y={PAD.t} width={bw} height={ih} fill="transparent" />
                <path d={d} fill={fill} opacity={hover === null || hover === i ? 1 : 0.55} />
              </g>
            )
          })}
          {labels.map((l, i) => (i % every === 0 || i === n - 1) && (i === n - 1 || n - 1 - i >= every) ? <text key={i} x={PAD.l + i * bw + bw / 2} y={height - 6} textAnchor="middle" className="chart-tick">{l}</text> : null)}
        </svg>
        {hover !== null && (
          <div className="chart-tip" style={{ left: Math.min(w - 150, Math.max(0, PAD.l + hover * bw + bw)) }}>
            <b>{labels[hover]}</b>
            <div>{name}: {format(values[hover])}</div>
          </div>
        )}
      </div>
    </Shell>
  )
}

/** A tiny line without axes, for tables. */
export function Sparkline({ values, color, width = 80, height = 22 }: { values: number[]; color: string; width?: number; height?: number }) {
  if (values.length < 2) return <span className="muted small">—</span>
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const k = hi - lo || 1
  const flat = hi === lo
  const yy = (v: number) => (flat ? height / 2 : height - 3 - ((v - lo) / k) * (height - 6))
  const d = values.map((v, i) => (i ? 'L' : 'M') + ((i / (values.length - 1)) * (width - 4) + 2).toFixed(1) + ' ' + yy(v).toFixed(1)).join('')
  const last = values[values.length - 1]
  return (
    <svg width={width} height={height} aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
      <circle cx={width - 2} cy={yy(last)} r={2.2} fill={color} />
    </svg>
  )
}
