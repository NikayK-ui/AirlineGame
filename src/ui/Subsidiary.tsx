import { useMemo, useState } from 'react'
import { useRunningGame } from '../game'
import { airport } from '../engine/data'
import {
  REGIONAL_KM, SUB_COST, SUB_COST_FACTOR, SUB_DAYS, SUB_MIN_PLANES, SUB_MIN_YEARS, brandCounts, brandRevenue12, editSubsidiary, foundSubsidiary, moveGroup,
  moveToBrand, subFoundProblem, subReady, subTooBig,
} from '../engine/actions'
import { SUB_DEFAULT_COLOR } from '../engine/subsidiary'
import { realNameClash } from '../engine/realAirlines'
import type { SubKind } from '../engine/types'
import { Stars } from './Stars'

// ---------- subsidiary: a second brand of your own airline ----------

/** Small coloured label that marks planes and routes of the subsidiary. */
export function SubBadge({ show = true }: { show?: boolean }) {
  const { s } = useRunningGame()
  if (!show || !s.subsidiary) return null
  return (
    <span className="sub-badge" style={{ background: s.subsidiary.color }}>
      {s.subsidiary.name}
    </span>
  )
}

function FoundForm() {
  const { s, t, money, act } = useRunningGame()
  const [name, setName] = useState(s.settings.airlineName + ' Express')
  const [kind, setKind] = useState<SubKind>('budget')
  const [color, setColor] = useState(SUB_DEFAULT_COLOR)
  const problem = subFoundProblem(s)
  const clash = realNameClash(name, s.settings.realAirlines)
  const planes = s.planes.filter((p) => p.status !== 'delivery').length
  const years = Math.floor(s.day / 365)
  return (
    <div className="card">
      <h4>{t('sub.foundTitle')}</h4>
      <p className="small">{t('sub.intro', { pct: Math.round((1 - SUB_COST_FACTOR) * 100) })}</p>
      <ul className="small sub-req">
        <li className={planes >= SUB_MIN_PLANES ? 'good' : 'bad'}>{planes >= SUB_MIN_PLANES ? '✓' : '✗'} {t('sub.reqPlanes', { n: SUB_MIN_PLANES, have: planes })}</li>
        <li className={years >= SUB_MIN_YEARS ? 'good' : 'bad'}>{years >= SUB_MIN_YEARS ? '✓' : '✗'} {t('sub.reqYears', { n: SUB_MIN_YEARS, have: years })}</li>
        <li className={s.cash >= SUB_COST ? 'good' : 'bad'}>{s.cash >= SUB_COST ? '✓' : '✗'} {t('sub.reqCash', { cost: money(SUB_COST), months: Math.round(SUB_DAYS / 30.4) })}</li>
      </ul>
      <div className="row wrap">
        <label className="inline">
          {t('sub.name')}
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="inline">
          {t('sub.color')}
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
      </div>
      <div className="sub-kinds">
        {(['budget', 'regional'] as SubKind[]).map((k) => (
          <label key={k} className={'sub-kind' + (kind === k ? ' on' : '')}>
            <input type="radio" name="subkind" checked={kind === k} onChange={() => setKind(k)} />
            <b>{t('sub.kind.' + k)}</b>
            <span className="muted small">{t('sub.kindHelp.' + k, { km: REGIONAL_KM.toLocaleString('nl-NL') })}</span>
          </label>
        ))}
      </div>
      {clash && <div className="alert bad small">{t('err.realName', { name: clash })}</div>}
      <button className="primary" disabled={!!problem || !!clash} onClick={() => act((g) => foundSubsidiary(g, name, kind, color))}>
        {t('sub.found', { cost: money(SUB_COST) })}
      </button>
    </div>
  )
}

/** Pick routes on one side; everything that flies with them moves along. */
function MoveTool({ toSub }: { toSub: boolean }) {
  const { s, t, lang, act } = useRunningGame()
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const list = s.routes
    .filter((r) => !!r.sub !== toSub && (!q || (r.from + r.to + airport(r.from).city + airport(r.to).city).toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => a.distance - b.distance)
  const group = useMemo(() => moveGroup(s, [], [...picked]), [s, picked])
  const blocked = toSub && (!subReady(s) || subTooBig(s))
  const toggle = (id: string) => setPicked((x) => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const nf = (n: number) => n.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB')
  return (
    <div className="card">
      <h4>{t(toSub ? 'sub.moveTo' : 'sub.moveBack', { name: s.subsidiary!.name })}</h4>
      <p className="muted small">{t('sub.moveHelp')}</p>
      <div className="row wrap">
        <input placeholder={t('sub.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="plain-btn" onClick={() => setPicked(new Set())}>{t('replace.none')}</button>
      </div>
      <div className="replace-list">
        {list.length === 0 && <p className="muted small">{t('sub.noRoutes')}</p>}
        {list.map((r) => {
          const planes = s.planes.filter((p) => p.schedule.some((a) => a.routeId === r.id)).length
          return (
            <label key={r.id} className="replace-item">
              <input type="checkbox" checked={picked.has(r.id)} onChange={() => toggle(r.id)} />
              <b>{r.from} ⇄ {r.to}</b> <span className="muted small">· {airport(r.to).city} · {nf(r.distance)} km · {t('sub.planesOn', { n: planes })}</span>
            </label>
          )
        })}
      </div>
      {picked.size > 0 && (
        <p className="small">{t('sub.groupInfo', { routes: group.routes.length, planes: group.planes.length, extra: 0 })}{group.routes.length > picked.size ? ' ' + t('sub.groupExtra', { extra: group.routes.length - picked.size }) : ''}</p>
      )}
      <button className="primary" disabled={!picked.size || blocked} onClick={() => { if (act((g) => moveToBrand(g, [], [...picked], toSub))) setPicked(new Set()) }}>
        {t(toSub ? 'sub.moveToBtn' : 'sub.moveBackBtn', { routes: group.routes.length, planes: group.planes.length })}
      </button>
    </div>
  )
}

export function SubsidiaryTab() {
  const { s, t, money, date, act } = useRunningGame()
  const sub = s.subsidiary
  const [name, setName] = useState(sub?.name ?? '')
  const [color, setColor] = useState(sub?.color ?? SUB_DEFAULT_COLOR)
  if (!sub) return <FoundForm />
  const editClash = realNameClash(name, s.settings.realAirlines)
  const ready = subReady(s)
  const rev = brandRevenue12(s)
  const n = brandCounts(s)
  const too = subTooBig(s)
  const share = rev.parent > 0 ? Math.min(1, rev.sub / rev.parent) : 0
  return (
    <>
      <div className="card">
        <div className="row spread">
          <h4 className="row"><span className="sub-dot" style={{ background: sub.color }} /> {sub.name}</h4>
          <span className="pill">{t('sub.kind.' + sub.kind)}</span>
        </div>
        {!ready && <div className="alert info small">{t('sub.building', { date: date(sub.readyDay) })}</div>}
        <div className="facts">
          <span>{t('sub.rep')}: <b>{Math.round(sub.reputation)}</b></span>
          <span>{t('sub.stars')}: <Stars value={sub.stars} /></span>
          <span>{t('sub.planes')}: <b>{n.subPlanes}</b></span>
          <span>{t('sub.routes')}: <b>{n.subRoutes}</b></span>
        </div>
        <p className="small">{t('sub.revenue', { sub: money(rev.sub), parent: money(rev.parent) })}</p>
        <div className="sub-bar"><div style={{ width: share * 100 + '%', background: too ? 'var(--bad)' : sub.color }} /></div>
        <p className={'small ' + (too ? 'bad' : 'muted')}>{t(too ? 'sub.tooBig' : 'sub.limitHelp')}</p>
        <p className="muted small">{t('sub.effects', { pct: Math.round((1 - SUB_COST_FACTOR) * 100) })}</p>
        <details>
          <summary className="small">{t('sub.edit')}</summary>
          <div className="row wrap">
            <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            <button disabled={!!editClash} onClick={() => act((g) => editSubsidiary(g, name, color))}>{t('sub.save')}</button>
          </div>
          {editClash && <div className="alert bad small">{t('err.realName', { name: editClash })}</div>}
        </details>
      </div>
      {ready && <MoveTool toSub />}
      {ready && n.subRoutes > 0 && <MoveTool toSub={false} />}
    </>
  )
}
