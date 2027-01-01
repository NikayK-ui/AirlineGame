import { useState } from 'react'
import { useRunningGame } from '../game'
import { assign, maxExtraWeekly, planeHoursPerWeek, routeProblem } from '../engine/actions'
import { fillableCargoWeekly, isFreighter } from '../engine/cargo'
import { aircraft, airport } from '../engine/data'
import { cargoResearchLevel, demandEstimate, fillableWeekly, researchLevel } from '../engine/research'
import type { Plane, Route } from '../engine/types'
import { PlaneThumb } from './Livery'
import { NumInput } from './NumInput'

// ---------- putting planes on routes: a list you can search, filter and sort ----------

/** Up to this many choices the list needs no search box or filters. */
const FEW = 8
/** Rows drawn at once; searching brings up the rest. */
const MAX_ROWS = 60

type PlaneOrder = 'free' | 'empty' | 'reg' | 'type'
const ORDERS: PlaneOrder[] = ['free', 'empty', 'reg', 'type']
const ORDER_TEXT: Record<PlaneOrder, string> = { free: 'assign.sort.free', empty: 'assign.sort.empty', reg: 'fleet.sort.reg', type: 'fleet.sort.type' }

const byText = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true })

/** In the route card: pick a plane for this route. */
export function AssignToRoute({ r }: { r: Route }) {
  const { s, t, act } = useRunningGame()
  const [open, setOpen] = useState(false)
  const [planeId, setPlaneId] = useState('')
  const [weekly, setWeekly] = useState(7)
  const p = s.planes.find((x) => x.id === planeId)
  const max = p ? maxExtraWeekly(s, p, r) : 0
  if (!open) return <button onClick={() => setOpen(true)}>＋ {t('assign.open')}</button>
  const close = () => { setOpen(false); setPlaneId('') }
  return (
    <div className="card inset assign">
      <div className="row spread"><h4>{t('assign.open')}</h4><button className="link" onClick={close}>✕</button></div>
      {!p ? (
        <PlaneList r={r} onPick={(x) => { setPlaneId(x.id); setWeekly(Math.min(7, maxExtraWeekly(s, x, r))) }} />
      ) : (
        <>
          <div className="row wrap">
            <span className="grow"><PlaneThumb typeId={p.typeId} sub={p.sub} special={p.special} width={56} /> <b>{p.reg}</b> {aircraft(p.typeId).name}</span>
            <button className="link" onClick={() => setPlaneId('')}>{t('assign.other')}</button>
          </div>
          <div className="row wrap">
            <NumInput className="num" min={1} max={Math.max(1, max)} value={weekly} onChange={setWeekly} />
            <span className="muted small">/{t('fleet.wk')}</span>
            <button className="link" onClick={() => setWeekly(max)}>{t('fleet.max', { n: max })}</button>
            <button className="primary" disabled={max < 1} onClick={() => { if (act((g) => assign(g, p.id, r.id, weekly))) close() }}>{t('fleet.assign')}</button>
          </div>
          <FillAdvice p={p} r={r} max={max} weekly={weekly} onUse={setWeekly} />
        </>
      )}
    </div>
  )
}

/** What the market researcher says about this plane on this route. Freighters: the cargo researcher knows it too. */
function FillAdvice({ p, r, max, weekly, onUse }: { p: Plane; r: Route; max: number; weekly: number; onUse: (n: number) => void }) {
  const { s, t } = useRunningGame()
  const freight = isFreighter(p)
  if (!researchLevel(s) && !(freight && cargoResearchLevel(s))) return null
  const n = freight ? fillableCargoWeekly(s, r, p, max) : fillableWeekly(s, { result: demandEstimate(s, r.from, r.to).market }, r, p.config.cabin, max)
  const type = aircraft(p.typeId).name
  return (
    <p className="small">
      🔎 {n > 0 ? t('res.fill', { n, type }) : t('res.fillNone', { type })}
      {n > 0 && n !== weekly && <> <button className="link" onClick={() => onUse(n)}>{t('res.fillUse', { n })}</button></>}
    </p>
  )
}

function PlaneList({ r, onPick }: { r: Route; onPick: (p: Plane) => void }) {
  const { s, t } = useRunningGame()
  const [q, setQ] = useState('')
  const [typeId, setTypeId] = useState('')
  const [base, setBase] = useState('')
  const [order, setOrder] = useState<PlaneOrder>('free')
  const [unfit, setUnfit] = useState(false)
  const all = s.planes
    .filter((p) => p.status !== 'reserve' && !p.schedule.some((a) => a.routeId === r.id))
    .map((p) => {
      const problem = routeProblem(s, p, r)
      const free = maxExtraWeekly(s, p, r)
      return { p, type: aircraft(p.typeId), problem, free, hours: Math.max(0, 168 - planeHoursPerWeek(s, p)), fits: !problem && free > 0 }
    })
  const fitting = all.filter((x) => x.fits)
  const pool = unfit ? all : fitting
  const types = [...new Set(pool.map((x) => x.type))].sort((a, b) => byText(a.name, b.name))
  const bases = [...new Set(pool.map((x) => x.p.base))].sort()
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const rows = pool
    .filter((x) => (!typeId || x.type.id === typeId) && (!base || x.p.base === base) && words.every((w) => (x.p.reg + ' ' + x.type.maker + ' ' + x.type.name).toLowerCase().includes(w)))
    .sort((a, b) =>
      Number(b.fits) - Number(a.fits) ||
      (order === 'free' ? b.hours - a.hours : order === 'empty' ? a.hours - b.hours : order === 'type' ? byText(a.type.name, b.type.name) : 0) ||
      byText(a.p.reg, b.p.reg))
  const flies = (p: Plane) => {
    const names = p.schedule.flatMap((a) => { const x = s.routes.find((y) => y.id === a.routeId); return x ? [x.from + '-' + x.to] : [] })
    return names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? ' +' + (names.length - 3) : '') : t('assign.idle')
  }
  return (
    <>
      {all.length > FEW && (
        <div className="row wrap assign-filters">
          <input className="grow" placeholder={t('assign.search')} value={q} onChange={(e) => setQ(e.target.value)} />
          {types.length > 1 && (
            <select value={typeId} onChange={(e) => setTypeId(e.target.value)}>
              <option value="">{t('fleet.allTypes')}</option>
              {types.map((x) => <option key={x.id} value={x.id}>{x.name} ({pool.filter((y) => y.type.id === x.id).length})</option>)}
            </select>
          )}
          {bases.length > 1 && (
            <select value={base} onChange={(e) => setBase(e.target.value)}>
              <option value="">{t('route.allBases')}</option>
              {bases.map((b) => <option key={b} value={b}>{t('assign.base', { iata: b })}</option>)}
            </select>
          )}
          <select value={order} onChange={(e) => setOrder(e.target.value as PlaneOrder)}>
            {ORDERS.map((k) => <option key={k} value={k}>{t(ORDER_TEXT[k])}</option>)}
          </select>
        </div>
      )}
      <p className="muted small">
        {t('assign.shown', { n: fitting.length })}
        {all.length > fitting.length && <> · {t('assign.unfit', { n: all.length - fitting.length })} <button className="link" onClick={() => setUnfit(!unfit)}>{t(unfit ? 'assign.hideUnfit' : 'assign.showUnfit')}</button></>}
      </p>
      <div className="pick-list">
        {rows.slice(0, MAX_ROWS).map((x) => (
          <button key={x.p.id} disabled={!x.fits} onClick={() => onPick(x.p)}>
            <span className="grow">
              <b>{x.p.reg}</b> {x.type.name}{x.p.status === 'delivery' ? ' ⏳' : ''}
              <span className="muted small pick-sub">{bases.length > 1 ? x.p.base + ' · ' : ''}{flies(x.p)}</span>
            </span>
            <span className="small pick-side">
              {x.problem ? <span className="muted">{t(x.problem)}</span> : x.free > 0 ? <><b>{t('assign.free', { h: Math.floor(x.hours) })}</b><span className="muted">{t('assign.perWeek', { n: x.free })}</span></> : <span className="muted">{t('assign.full')}</span>}
            </span>
          </button>
        ))}
        {rows.length === 0 && <p className="muted small">{t('assign.none')}</p>}
        {rows.length > MAX_ROWS && <p className="muted small">{t('assign.rest', { n: rows.length - MAX_ROWS })}</p>}
      </div>
    </>
  )
}

/** In the plane card: pick a route for this plane. */
export function AssignRow({ p }: { p: Plane }) {
  const { s, t, act } = useRunningGame()
  const [open, setOpen] = useState(false)
  const [routeId, setRouteId] = useState('')
  const [weekly, setWeekly] = useState(7)
  const r = s.routes.find((x) => x.id === routeId)
  const max = r ? maxExtraWeekly(s, p, r) : 0
  if (!open) return <button onClick={() => setOpen(true)}>＋ {t('assign.openRoute')}</button>
  const close = () => { setOpen(false); setRouteId('') }
  return (
    <div className="card inset assign">
      <div className="row spread"><h4>{t('assign.openRoute')}</h4><button className="link" onClick={close}>✕</button></div>
      {!r ? (
        <RouteList p={p} onPick={(x) => { setRouteId(x.id); setWeekly(Math.min(7, maxExtraWeekly(s, p, x))) }} />
      ) : (
        <>
          <div className="row wrap">
            <span className="grow"><b>{r.from} ⇄ {r.to}</b> <span className="muted small">{airport(r.from).city} - {airport(r.to).city}, {r.distance} km</span></span>
            <button className="link" onClick={() => setRouteId('')}>{t('assign.otherRoute')}</button>
          </div>
          <div className="row wrap">
            <NumInput className="num" min={1} max={Math.max(1, max)} value={weekly} onChange={setWeekly} />
            <span className="muted small">/{t('fleet.wk')}</span>
            <button className="link" onClick={() => setWeekly(max)}>{t('fleet.max', { n: max })}</button>
            <button className="primary" disabled={max < 1} onClick={() => { if (act((g) => assign(g, p.id, r.id, weekly))) close() }}>{t('fleet.assign')}</button>
          </div>
          <FillAdvice p={p} r={r} max={max} weekly={weekly} onUse={setWeekly} />
        </>
      )}
    </div>
  )
}

function RouteList({ p, onPick }: { p: Plane; onPick: (r: Route) => void }) {
  const { s, t } = useRunningGame()
  const [q, setQ] = useState('')
  const [unfit, setUnfit] = useState(false)
  const served = new Set(s.planes.flatMap((x) => x.schedule.map((a) => a.routeId)))
  const all = s.routes
    .filter((r) => !p.schedule.some((a) => a.routeId === r.id))
    .map((r) => {
      const problem = routeProblem(s, p, r)
      const free = maxExtraWeekly(s, p, r)
      return { r, problem, free, fits: !problem && free > 0, served: served.has(r.id), load: r.stats.seats ? r.stats.pax / r.stats.seats : 0 }
    })
  const fitting = all.filter((x) => x.fits)
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const rows = (unfit ? all : fitting)
    .filter(({ r }) => words.every((w) => [r.from, r.to, airport(r.from).city, airport(r.to).city].some((x) => x.toLowerCase().includes(w))))
    // Routes without a plane first, then the fullest ones: that is where an extra plane is needed.
    .sort((a, b) => Number(b.fits) - Number(a.fits) || Number(a.served) - Number(b.served) || b.load - a.load || byText(a.r.from + a.r.to, b.r.from + b.r.to))
  return (
    <>
      {all.length > FEW && <input className="full" placeholder={t('assign.searchRoute')} value={q} onChange={(e) => setQ(e.target.value)} />}
      <p className="muted small">
        {t('assign.routesShown', { n: fitting.length })}
        {all.length > fitting.length && <> · {t('assign.unfitRoutes', { n: all.length - fitting.length })} <button className="link" onClick={() => setUnfit(!unfit)}>{t(unfit ? 'assign.hideUnfit' : 'assign.showUnfit')}</button></>}
      </p>
      <div className="pick-list">
        {rows.slice(0, MAX_ROWS).map((x) => (
          <button key={x.r.id} disabled={!x.fits} onClick={() => onPick(x.r)}>
            <span className="grow">
              <b>{x.r.from} ⇄ {x.r.to}</b>
              <span className="muted small pick-sub">{airport(x.r.from).city} - {airport(x.r.to).city}, {x.r.distance} km</span>
            </span>
            <span className="small pick-side">
              {x.problem ? <span className="muted">{t(x.problem)}</span> : <><b>{x.served ? t('assign.load', { pct: Math.round(x.load * 100) }) : t('assign.unserved')}</b><span className="muted">{x.free > 0 ? t('assign.perWeek', { n: x.free }) : t('assign.full')}</span></>}
            </span>
          </button>
        ))}
        {rows.length === 0 && <p className="muted small">{t('assign.noRoute')}</p>}
        {rows.length > MAX_ROWS && <p className="muted small">{t('assign.rest', { n: rows.length - MAX_ROWS })}</p>}
      </div>
    </>
  )
}
