import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRunningGame } from '../game'
import { airport } from '../engine/data'
import { yearOf } from '../engine/economy'
import { dayFraction } from '../engine/actions'
import { activeRunway, buildLayout, type AirportWorks, type Layout, type P, type RunwayData } from './airportLayout'
import type { GameState } from '../engine/types'
import { worksOf } from '../engine/sim'
import { snowAtAirport } from '../engine/winds'
import { useAirportMapSetting } from './airportMapSetting'
import { SCALE, freightersAt, gateTrucks, movingAt, surfaceWindFrom, vehiclesAt, visitsAt, type Vehicle, type Visit } from './airportTraffic'
import { liveryOf, planeLivery } from './Livery'
import { airportLights, airportPaint, apronMasts, dotsPath, svgPath } from './airportPaint'
import { sunAltitude, sunPos } from './mapArt'

const Map3D = lazy(() => import('./AirportMap3D'))

// ---------- runway data, loaded once when the first airport map opens ----------
let runwayData: Promise<Record<string, RunwayData>> | null = null
function loadRunways() {
  runwayData ??= fetch(import.meta.env.BASE_URL + 'runways.json').then((r) => r.json()).catch(() => ({}))
  return runwayData
}

export function useLayout(iata: string, works?: AirportWorks): Layout | null {
  const [data, setData] = useState<Record<string, RunwayData> | null>(null)
  useEffect(() => {
    let live = true
    loadRunways().then((d) => live && setData(d))
    return () => { live = false }
  }, [])
  const key = JSON.stringify(works ?? null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (data ? buildLayout(iata, data[iata], airport(iata).size === 'L', works) : null), [data, iata, key])
}

/** What is built at the airport: your base upgrades and facilities, plus runways and winter service of others. */
export function worksAt(s: GameState, iata: string): AirportWorks {
  const b = s.bases.find((x) => x.iata === iata)
  const sh = s.sharedWorks?.[iata]
  const building: string[] = [...(sh?.building ?? [])]
  if (b) building.push(...worksOf(b).map((w) => w.kind))
  for (const p of s.projects ?? []) if (p.iata === iata) building.push(p.kind)
  return {
    runwayBonus: (b?.runwayBonus ?? 0) + (sh?.runwayBonus ?? 0),
    extraRunways: (b?.extraRunways ?? 0) + (sh?.extraRunways ?? 0),
    terminal: !!b?.terminal,
    lounge: b?.lounge ?? 0,
    winter: !!b?.winter || !!sh?.winter,
    mro: !!b?.mro,
    kitchen: !!b?.kitchen,
    building,
    color: liveryOf(s.livery).tail,
  }
}

/** A plane seen from above, nose along +x, 1 unit long, shaped after its kind and in its livery. */
function PlaneShape({ v }: { v: Visit }) {
  const k = v.kind
  const line = { stroke: '#343a40', strokeWidth: 0.012 }
  const fw = k === 'superjumbo' ? 0.1 : k === 'jumbo' ? 0.09 : k === 'wide' || k === 'tri' ? 0.085 : k === 'super' ? 0.045 : 0.068
  const span = k === 'super' ? 0.42 : k === 'prop' || k === 'highwing' ? 1.05 : k === 'rear' ? 0.85 : 0.95
  const straight = k === 'prop' || k === 'highwing'
  const wing =
    k === 'super'
      ? `M 0.2 0 L -0.45 ${-span / 2} L -0.45 ${span / 2} Z`
      : straight
        ? `M 0.1 ${-span / 2} L 0.1 ${span / 2} L -0.02 ${span / 2} L -0.02 ${-span / 2} Z`
        : `M 0.1 0 L -0.2 ${-span / 2} L -0.28 ${-span / 2} L -0.12 0 L -0.28 ${span / 2} L -0.2 ${span / 2} Z`
  const pods: [number, number][] = []
  const ys = v.engines >= 4 ? [0.15, 0.3] : [0.17]
  if (k === 'rear') pods.push([-0.3, 0.075], [-0.3, -0.075])
  else if (k !== 'super') for (const y of ys) for (const sg of [1, -1]) pods.push([straight ? 0.09 : 0.08 - y * 0.6, y * sg * (span / 0.95)])
  if (k === 'super') pods.push([-0.35, 0.06], [-0.35, -0.06], [-0.35, 0.11], [-0.35, -0.11])
  return (
    <>
      <path d={wing} fill="#c3c8cd" {...line} />
      {pods.map(([x, y], i) => (
        <g key={i}>
          <rect x={x - 0.055} y={y - 0.018} width={0.11} height={0.036} rx={0.015} fill={v.engine} {...line} />
          {straight && <line x1={x + 0.06} y1={y - 0.09} x2={x + 0.06} y2={y + 0.09} stroke="#495057" strokeWidth={0.012} />}
        </g>
      ))}
      {k === 'tri' && <rect x={-0.47} y={-0.02} width={0.12} height={0.04} rx={0.015} fill={v.engine} {...line} />}
      {k !== 'super' && <path d="M -0.36 0 L -0.46 -0.19 L -0.51 -0.19 L -0.47 0 L -0.51 0.19 L -0.46 0.19 Z" fill={v.tail} {...line} />}
      <ellipse cx={0} cy={0} rx={0.5} ry={fw / 2} fill={v.body} {...line} />
      {k === 'jumbo' && <ellipse cx={0.26} cy={0} rx={0.18} ry={fw / 2.6} fill={v.body} stroke="#343a40" strokeWidth={0.008} />}
      {k === 'superjumbo' && <ellipse cx={0} cy={0} rx={0.42} ry={fw / 2.8} fill={v.body} stroke="#343a40" strokeWidth={0.008} />}
      <rect x={-0.5} y={-0.008} width={0.2} height={0.016} fill={v.tail} />
    </>
  )
}

function poly(pts: P[]) {
  return pts.map((p) => `${p[0].toFixed(1)},${(-p[1]).toFixed(1)}`).join(' ')
}

/** A ground vehicle seen from above, nose along +x, in metres. */
function VehicleShape({ kind }: { kind: Vehicle['kind'] }) {
  if (kind === 'plough') {
    return (
      <g stroke="#343a40" strokeWidth={0.4}>
        {/* Sweeper trailer with its brush drum, then the truck, cab and the red blade at an angle. */}
        <rect x={-13} y={-1.9} width={7.5} height={3.8} rx={0.6} fill="#fab005" />
        <rect x={-14.2} y={-2.4} width={1.6} height={4.8} rx={0.8} fill="#495057" />
        <rect x={-5} y={-1.3} width={1.2} height={2.6} fill="#343a40" />
        <rect x={-4} y={-1.6} width={7} height={3.2} rx={0.4} fill="#fcc419" />
        <rect x={3} y={-1.5} width={2.6} height={3} rx={0.4} fill="#f59f00" />
        <rect x={3.6} y={-1.2} width={1.5} height={2.4} fill="#a5d8ff" />
        <polygon points="6.4,-4.2 7.6,-4.2 8.6,4.2 7.4,4.2" fill="#e03131" />
      </g>
    )
  }
  if (kind === 'fuel') {
    return (
      <g stroke="#343a40" strokeWidth={0.4}>
        <rect x={-8} y={-1.3} width={7.5} height={2.6} rx={1.2} fill="#f1f3f5" />
        <rect x={-0.2} y={-1.2} width={3} height={2.4} fill="#dee2e6" />
        <rect x={2.9} y={-1.3} width={2.4} height={2.6} rx={0.4} fill="#f8f9fa" />
      </g>
    )
  }
  if (kind === 'tender') {
    // Crash tender (6x6): long red body, cab at the front with a roof turret, white stripe.
    return (
      <g stroke="#343a40" strokeWidth={0.4}>
        <rect x={-6.3} y={-1.5} width={12.6} height={3} rx={0.5} fill="#e03131" />
        <rect x={-6.3} y={-0.25} width={9} height={0.5} fill="#f8f9fa" stroke="none" />
        <rect x={2.8} y={-1.4} width={3.4} height={2.8} rx={0.5} fill="#c92a2a" />
        <rect x={5.2} y={-1.2} width={0.9} height={2.4} fill="#a5d8ff" />
        <circle cx={3.8} cy={0} r={0.7} fill="#dee2e6" />
      </g>
    )
  }
  return (
    <g stroke="#343a40" strokeWidth={0.4}>
      <rect x={-5.5} y={-1.5} width={8.5} height={3} rx={0.3} fill="#f8f9fa" />
      <rect x={-5} y={-0.9} width={7.5} height={0.5} fill="#adb5bd" />
      <rect x={3} y={-1.3} width={2.4} height={2.6} rx={0.4} fill="#4dabf7" />
    </g>
  )
}

/** The airport plan, or just a button to open it when the player has switched it off in the menu. */
export function AirportMap({ iata }: { iata: string }) {
  const { t } = useRunningGame()
  const [always] = useAirportMapSetting()
  const [open, setOpen] = useState('')
  if (always) return <Plan iata={iata} />
  return (
    <>
      <div className="buttons"><button onClick={() => setOpen(open === iata ? '' : iata)}>🗺 {t(open === iata ? 'apmap.hide' : 'apmap.show')}</button></div>
      {open === iata && <Plan iata={iata} />}
    </>
  )
}

/** The plan itself: real runways, a made-up terminal, and the planes coming and going at the right time. */
function Plan({ iata }: { iata: string }) {
  const { s, t } = useRunningGame()
  const works = worksAt(s, iata)
  const layout = useLayout(iata, works)
  const [others, setOthers] = useState(true)
  const [three, setThree] = useState(false)
  const [, setFrame] = useState(0)
  const [view, setView] = useState<[number, number, number, number] | null>(null)
  const drag = useRef<{ x: number; y: number; v: [number, number, number, number] } | null>(null)
  const svg = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (three) return
    let id = 0
    let last = 0
    const loop = (ts: number) => {
      if (ts - last > 80) {
        last = ts
        setFrame((n) => n + 1)
      }
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [three])

  useEffect(() => setView(null), [iata])
  const visits = useMemo(() => visitsAt(s, iata, others, (p) => planeLivery(s, p)), [s, s.day, iata, others, s.planes.length])
  const windFrom = surfaceWindFrom(s, iata)
  // The 3D view asks for the planes itself, every frame.
  const live = useRef({ layout: null as Layout | null, visits, windFrom, s, others, freighter: '', veh: (() => []) as () => Vehicle[] })
  live.current = { ...live.current, visits, windFrom, s, others, freighter: t('apmap.freighter') }
  const vehiclesNow = useCallback(() => live.current.veh(), [])
  const planesNow = useCallback(() => {
    const c = live.current
    return c.layout ? [...movingAt(c.layout, c.visits, c.s.day + dayFraction(c.s, Date.now()), c.windFrom, c.s.settings.minutesPerDay * 60), ...(c.others ? freightersAt(c.layout, c.freighter, yearOf(c.s), airport(iata).country) : [])] : []
  }, [])

  live.current.layout = layout
  const paint = useMemo(() => {
    if (!layout) return null
    const p = airportPaint(layout)
    return { ...p, pads: svgPath(p.pads), white: svgPath(p.white), yellow: svgPath(p.yellow), sky: svgPath(p.skylights.map((x) => x.poly)), units: svgPath(p.units.map((x) => x.poly)) }
  }, [layout])
  // Night: the sun's height at the airport decides when the lights come on.
  const sun = sunPos(dayFraction(s, Date.now()), s.day % 365)
  const ap0 = airport(iata)
  const sunAlt = sunAltitude(ap0.lon, ap0.lat, sun.sunLon, sun.decl)
  const night = sunAlt < -1
  const lightsKey = layout ? activeRunway(layout, windFrom) : null
  const lights = useMemo(() => {
    if (!layout || !lightsKey) return null
    return {
      sets: airportLights(layout, lightsKey).map((x) => ({ color: x.color, core: dotsPath(x.pts, x.size), halo: dotsPath(x.pts, x.size * 3.2) })),
      masts: apronMasts(layout),
    }
  }, [layout, lightsKey?.r, lightsKey?.rev])
  const carPaths = useMemo(() => {
    const by = new Map<string, string>()
    for (const c of layout?.cars ?? []) {
      const hr = (c.h * Math.PI) / 180
      const d: P = [Math.sin(hr), Math.cos(hr)]
      const sd: P = [d[1], -d[0]]
      const pt = (f: number, w: number) => `${(c.p[0] + d[0] * f + sd[0] * w).toFixed(1)},${(-(c.p[1] + d[1] * f + sd[1] * w)).toFixed(1)}`
      const k = (c.y > 0 ? 'r' : 'g') + c.color
      by.set(k, (by.get(k) ?? '') + `M${pt(2.2, -0.9)}L${pt(2.2, 0.9)}L${pt(-2.2, 0.9)}L${pt(-2.2, -0.9)}Z`)
    }
    return [...by]
  }, [layout])
  const ditchPath = useMemo(() => (layout ? layout.ditches.map(([a, b]) => `M${a[0].toFixed(1)},${(-a[1]).toFixed(1)}L${b[0].toFixed(1)},${(-b[1]).toFixed(1)}`).join('') : ''), [layout])
  if (!layout || !paint || !lights) return <div className="ap-map muted small">{t('apmap.loading')}</div>
  const [x0, y0, x1, y1] = layout.bounds
  const full: [number, number, number, number] = [x0, -y1, x1 - x0, y1 - y0]
  const [f0, g0, f1, g1] = layout.focus
  const focus: [number, number, number, number] = [f0, -g1, f1 - f0, g1 - g0]
  const vb = view ?? focus
  const now = s.day + dayFraction(s, Date.now())
  const planes = [...movingAt(layout, visits, now, windFrom, s.settings.minutesPerDay * 60), ...(others ? freightersAt(layout, t('apmap.freighter'), yearOf(s), airport(iata).country) : [])]
  const use = activeRunway(layout, windFrom)
  const rw = layout.runways[use.r]
  // Snow lies on roofs and grass whenever it snows here; the ploughs only come out with a winter service.
  const snowy = snowAtAirport(s, iata) > 0
  const snowing = works.winter && snowy
  const vehicles = [...vehiclesAt(layout, use.r, snowing), ...gateTrucks(planes)]
  live.current.veh = () => [...vehiclesAt(layout, use.r, snowing), ...gateTrucks(planesNow())]
  const inUse = use.rev ? rw.ids[1] : rw.ids[0]

  const zoom = (k: number, cx?: number, cy?: number) => {
    const [vx, vy, vw, vh] = vb
    const px = cx ?? vx + vw / 2
    const py = cy ?? vy + vh / 2
    const nw = Math.min(full[2] * 1.5, Math.max(150, vw * k))
    const nh = (nw / vw) * vh
    setView([px - ((px - vx) / vw) * nw, py - ((py - vy) / vh) * nh, nw, nh])
  }
  const toSvg = (e: { clientX: number; clientY: number }) => {
    const m = svg.current?.getScreenCTM()
    if (!m) return { x: 0, y: 0 }
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    return { x: p.x, y: p.y }
  }

  return (
    <div className="ap-map">
      <div className="row wrap ap-map-bar">
        <b>{t('apmap.title')}</b>
        <span className="muted small">{t('apmap.runwayInUse', { rw: inUse, wind: Math.round(windFrom / 10) * 10 || 360 })}</span>
        <span className="grow" />
        <label className="inline small"><input type="checkbox" checked={others} onChange={(e) => setOthers(e.target.checked)} />{t('apmap.others')}</label>
        <div className="seg">
          <button className={three ? '' : 'on'} onClick={() => setThree(false)}>2D</button>
          <button className={three ? 'on' : ''} onClick={() => setThree(true)}>3D</button>
        </div>
        {!three && <>
        <button className="small" onClick={() => zoom(0.7)}>+</button>
        <button className="small" onClick={() => zoom(1 / 0.7)}>−</button>
        <button className="small" onClick={() => setView(null)}>{t('apmap.terminal')}</button>
        <button className="small" onClick={() => setView(full)}>{t('apmap.all')}</button>
        </>}
      </div>
      {three ? (
        <Suspense fallback={<div className="ap-map-3d muted small">{t('apmap.loading')}</div>}>
          <Map3D vehicles={vehiclesNow} layout={layout} planes={planesNow} dark={document.documentElement.dataset.theme === 'dark'} activeRunway={use.r} rev={use.rev} night={night} snow={snowy} />
        </Suspense>
      ) : (
      <svg
        ref={svg}
        className={'ap-map-svg' + (snowy ? ' ap-snow' : '')}
        viewBox={vb.join(' ')}
        preserveAspectRatio="xMidYMid meet"
        onWheel={(e) => { const p = toSvg(e); zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y) }}
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, v: vb } }}
        onPointerMove={(e) => {
          const d = drag.current
          const m = svg.current?.getScreenCTM()
          if (!d || !m) return
          setView([d.v[0] - (e.clientX - d.x) / m.a, d.v[1] - (e.clientY - d.y) / m.d, d.v[2], d.v[3]])
        }}
        onPointerUp={() => { drag.current = null }}
      >
        <defs>
          <pattern id="ap-hatch" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="18" height="18" fill="#d8bd8a" />
            <rect width="8" height="18" fill="#343a40" opacity="0.55" />
          </pattern>
          <radialGradient id="ap-pool">
            <stop offset="0" stopColor="#ffe8a3" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ffe8a3" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x={vb[0] - 50000} y={vb[1] - 50000} width={100000} height={100000} className="ap-grass" />
        {layout.aprons.map((a, i) => <polygon key={i} points={poly(a)} className="ap-apron" />)}
        {layout.fields.map((x, i) => <polygon key={'fl' + i} points={poly(x.poly)} className={'ap-field ap-f-' + x.kind} />)}
        <polygon points={poly(layout.fence)} className="ap-fence" />
        {layout.strips.map((x, i) => <polygon key={'st' + i} points={poly(x)} className="ap-strip" />)}
        {layout.water.map((w, i) => <polygon key={'w' + i} points={poly(w)} className="ap-water" />)}
        <path d={ditchPath} className="ap-ditch" />
        <polygon points={poly(layout.extras.parking)} className="ap-parking" />
        {carPaths.filter(([k]) => k[0] === 'g').map(([k, d]) => <path key={k} d={d} fill={k.slice(1)} stroke="#343a40" strokeWidth={0.25} />)}
        {layout.service.map(([a, b], i) => <line key={'sv' + i} x1={a[0]} y1={-a[1]} x2={b[0]} y2={-b[1]} className="ap-service" />)}
        {layout.roads.map(([a, b], i) => <line key={'r' + i} x1={a[0]} y1={-a[1]} x2={b[0]} y2={-b[1]} className="ap-road" />)}
        {layout.sites.filter((x) => x.height < 1).map((x, i) => <polygon key={'f' + i} points={poly(x.poly)} className={'ap-site ap-' + x.kind + (x.ready ? '' : ' ap-works')} />)}
        {layout.sites.flatMap((x) => x.stands ?? []).map((st, i) => {
          const hr = (st.h * Math.PI) / 180
          return <line key={'cs' + i} x1={st.p[0]} y1={-st.p[1]} x2={st.p[0] - Math.sin(hr) * 120} y2={-(st.p[1] - Math.cos(hr) * 120)} className="ap-lead" />
        })}
        {layout.taxiways.map(([a, b], i) => <line key={i} x1={a[0]} y1={-a[1]} x2={b[0]} y2={-b[1]} className="ap-twy-edge" />)}
        {layout.taxiways.map(([a, b], i) => <line key={'t' + i} x1={a[0]} y1={-a[1]} x2={b[0]} y2={-b[1]} className="ap-twy" />)}
        {layout.taxiways.map(([a, b], i) => <line key={'c' + i} x1={a[0]} y1={-a[1]} x2={b[0]} y2={-b[1]} className="ap-twy-line" />)}
        {layout.gates.map((g, i) => (
          <g key={'s' + i}>
            {g.box && <polygon points={poly(g.box)} className="ap-stand-box" />}
            {g.lead && <line x1={g.lead[0][0]} y1={-g.lead[0][1]} x2={g.lead[1][0]} y2={-g.lead[1][1]} className="ap-lead" />}
            {g.stop && <line x1={g.stop[0][0]} y1={-g.stop[0][1]} x2={g.stop[1][0]} y2={-g.stop[1][1]} className="ap-stop" />}
          </g>
        ))}
        <path d={paint.pads} className="ap-pad" />
        {layout.runways.map((r, i) => (
          <line key={i} x1={r.a[0]} y1={-r.a[1]} x2={r.b[0]} y2={-r.b[1]} className={'ap-rwy' + (i === use.r ? ' on' : '')} strokeWidth={r.w * 1.25} />
        ))}
        {layout.extension && <line x1={layout.extension[0][0]} y1={-layout.extension[0][1]} x2={layout.extension[1][0]} y2={-layout.extension[1][1]} className="ap-ext" strokeWidth={(layout.runways.find((r) => r.b === layout.extension![1])?.w ?? 45) * 1.25} />}
        <path d={paint.white} className="ap-paint-white" />
        <path d={paint.yellow} className="ap-paint-yellow" />
        {paint.numbers.map((n, i) => (
          <text key={i} x={n.p[0]} y={-n.p[1]} className="ap-rwy-id" style={{ fontSize: n.h * 1.38 }} transform={`rotate(${(Math.atan2(n.up[0], n.up[1]) * 180) / Math.PI} ${n.p[0]} ${-n.p[1]})`}>{n.text}</text>
        ))}
        {layout.extras.links.map(([a, b], i) => <line key={i} x1={a[0]} y1={-a[1]} x2={b[0]} y2={-b[1]} className="ap-link" />)}
        {layout.buildings.map((b, i) => (
          <g key={i}>
            <polygon points={poly(b)} className="ap-glass" />
            <polygon points={poly(b)} className="ap-mullions" />
            <polygon points={poly(b)} className="ap-building" />
          </g>
        ))}
        <path d={paint.sky} className="ap-skylight" />
        <path d={paint.units} className="ap-unit" />
        {layout.gates.map((g, i) => g.bridge && <polygon key={'b' + i} points={poly(g.bridge)} className="ap-bridge" />)}
        {layout.sites.filter((x) => x.height >= 1).map((x, i) => (
          <polygon key={'h' + i} points={poly(x.poly)} className={'ap-site ap-' + x.kind + (x.ready ? '' : ' ap-works')} style={x.ready && x.color ? { fill: x.color } : undefined}>
            <title>{t('apmap.site.' + x.kind) + (x.ready ? '' : ' · ' + t('apmap.underWay'))}</title>
          </polygon>
        ))}
        {carPaths.filter(([k]) => k[0] === 'r').map(([k, d]) => <path key={k} d={d} fill={k.slice(1)} stroke="#343a40" strokeWidth={0.25} />)}
        {lights.masts.map((p, i) => <circle key={'m' + i} cx={p[0]} cy={-p[1]} r={2.5} className="ap-mast" />)}
        {night && (
          <g className="ap-night">
            <rect x={vb[0] - 50000} y={vb[1] - 50000} width={100000} height={100000} fill="#06101f" opacity={Math.min(0.62, (2 - sunAlt) / 14)} />
            {lights.masts.map((p, i) => <circle key={'pool' + i} cx={p[0]} cy={-p[1]} r={55} fill="url(#ap-pool)" />)}
            {lights.sets.map((x) => <path key={'h' + x.color} d={x.halo} fill={x.color} opacity={0.28} />)}
            {lights.sets.map((x) => <path key={'c' + x.color} d={x.core} fill={x.color} />)}
          </g>
        )}
        {vehicles.map((v, i) => (
          <g key={'v' + i} transform={`translate(${v.p[0]} ${-v.p[1]}) rotate(${v.h - 90})`}>
            <VehicleShape kind={v.kind} />
          </g>
        ))}
        {layout.sites.filter((x) => x.tanks).map((x, i) => (
          <g key={'fuel' + i}>
            <title>{t('apmap.site.' + x.kind)}</title>
            {x.tanks!.map((k, j) => <circle key={j} cx={k.c[0]} cy={-k.c[1]} r={k.r} className="ap-tank" />)}
          </g>
        ))}
        {layout.houses.map((x, i) => (
          <g key={'hs' + i} transform={`translate(${x.p[0]} ${-x.p[1]}) rotate(${x.h})`}>
            <rect x={-x.w / 2} y={-x.d / 2} width={x.w} height={x.d} fill={x.roof} className="ap-house" />
            <line x1={0} y1={-x.d / 2} x2={0} y2={x.d / 2} className="ap-ridge" />
          </g>
        ))}
        {layout.trees.map((x, i) => <circle key={'tr' + i} cx={x.p[0]} cy={-x.p[1]} r={x.r} className="ap-tree" />)}
        <circle cx={layout.extras.tower[0]} cy={-layout.extras.tower[1]} r={22} className="ap-tower" />
        {planes.map((m) => {
          const L = m.v.length * SCALE
          return (
            <g key={m.v.key} transform={`translate(${m.p[0]} ${-m.p[1]}) rotate(${m.h - 90}) scale(${L})`} opacity={m.alpha * (m.v.mine ? 1 : 0.8)} className={m.v.mine ? 'ap-plane mine' : 'ap-plane'}>
              <title>{m.v.label}</title>
              <PlaneShape v={m.v} />
            </g>
          )
        })}
      </svg>
      )}
      <p className="muted small">{t(three ? 'apmap.help3d' : 'apmap.help')}</p>
    </div>
  )
}
