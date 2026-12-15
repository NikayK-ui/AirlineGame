import { useState } from 'react'
import { useRunningGame } from '../game'
import { aircraft } from '../engine/data'
import {
  FACILITIES, RETROFIT_MIN_PLANES, deliveredCount, facilityProblem, hasFacility, retrofitCost, retrofitProblem, retrofitProgram, startFacility, startRetrofit,
  type FacilityKind, type RetrofitKind,
} from '../engine/actions'
import type { Plane } from '../engine/types'

// ---------- big investments for the late game ----------

const KINDS: FacilityKind[] = ['training', 'mro', 'kitchen']
const RETRO: RetrofitKind[] = ['winglets', 'engine', 'seats']

/** One facility: what it does, its price and running costs, and a build button or its state. */
function FacilityRow({ kind, iata }: { kind: FacilityKind; iata?: string }) {
  const { s, t, lang, money, date, act } = useRunningGame()
  const f = FACILITIES[kind]
  const project = (s.projects ?? []).find((p) => p.kind === kind && (!f.perBase || p.iata === iata))
  const done = hasFacility(s, kind, iata)
  const problem = facilityProblem(s, kind, iata)
  return (
    <div className="fac-row">
      <div className="grow">
        <b>{t('fac.' + kind)}</b>{iata ? <span className="muted"> · {iata}</span> : null}
        <div className="muted small">{t('fac.help.' + kind)}</div>
        <div className="muted small">
          {t('fac.price', { cost: money(f.cost), yearly: money(f.yearly), years: (f.days / 365).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB', { maximumFractionDigits: 1 }) })}
          {f.income ? ' · ' + t('fac.income', { v: money(f.income) }) : ''}
        </div>
      </div>
      {done ? (
        <span className="pill good">✓ {t('fac.ready')}</span>
      ) : project ? (
        <span className="pill">{t('fac.until', { date: date(project.readyDay) })}</span>
      ) : problem === 'fac.needPlanes' ? (
        <span className="muted small">{t('fac.needPlanes', { n: f.minPlanes, have: deliveredCount(s) })}</span>
      ) : (
        <button className="primary" disabled={!!problem} title={problem ? t(problem) : ''} onClick={() => act((g) => startFacility(g, kind, iata))}>
          {t('fac.build')}
        </button>
      )}
    </div>
  )
}

/** The facilities of one base, for the airport card. */
export function BaseFacilities({ iata }: { iata: string }) {
  const { t } = useRunningGame()
  return (
    <div className="card inset">
      <h4>{t('fac.title')}</h4>
      <FacilityRow kind="mro" iata={iata} />
      <FacilityRow kind="kitchen" iata={iata} />
    </div>
  )
}

/** Everything in one place, for the finance tab: the training centre, facilities per base and fleet retrofits. */
export function Investments() {
  const { s, t } = useRunningGame()
  const active = s.planes.filter((p) => p.status === 'active' || p.status === 'reserve')
  return (
    <div className="card">
      <h3>{t('fac.title')}</h3>
      <p className="muted small">{t('fac.intro')}</p>
      {KINDS.flatMap((k) => (FACILITIES[k].perBase ? s.bases.map((b) => <FacilityRow key={k + b.iata} kind={k} iata={b.iata} />) : [<FacilityRow key={k} kind={k} />]))}
      <h4>{t('fac.retrofits')}</h4>
      <p className="muted small">{t('fac.retroHelp', { n: RETROFIT_MIN_PLANES })}</p>
      {RETRO.map((kind) => {
        const done = s.planes.filter((p) => p.retrofits?.includes(kind)).length
        // One row per aircraft type in your fleet that this programme exists for.
        const types = new Map<string, Plane[]>()
        for (const p of s.planes) if (retrofitProgram(s, p, kind)) types.set(p.typeId, [...(types.get(p.typeId) ?? []), p])
        return (
          <details key={kind} className="fac-kind">
            <summary>
              <b>{t('fac.retro.' + kind)}</b> <span className="muted small">{t('fac.retroDone', { done, fit: active.filter((p) => !retrofitProblem(s, p, kind) || retrofitProblem(s, p, kind) === 'err.noCash').length })}</span>
            </summary>
            {types.size === 0 && <p className="muted small">{t('fac.retroNoTypes')}</p>}
            {[...types.entries()].sort((a, b) => aircraft(a[0]).name.localeCompare(aircraft(b[0]).name)).map(([typeId, planes]) => (
              <TypeRetrofit key={typeId} kind={kind} typeId={typeId} planes={planes} />
            ))}
          </details>
        )
      })}
    </div>
  )
}

/** One aircraft type: how many of its planes go to the hangar now. Reserves go first, so the timetable keeps flying. */
function TypeRetrofit({ kind, typeId, planes }: { kind: RetrofitKind; typeId: string; planes: Plane[] }) {
  const { s, t, lang, money, act } = useRunningGame()
  const prog = retrofitProgram(s, planes[0], kind)!
  const ok = (p: Plane) => (p.status === 'active' || p.status === 'reserve') && (!retrofitProblem(s, p, kind) || retrofitProblem(s, p, kind) === 'err.noCash')
  const fit = planes.filter(ok).sort((a, b) => (a.status === 'reserve' ? 0 : 1) - (b.status === 'reserve' ? 0 : 1))
  const reserves = fit.filter((p) => p.status === 'reserve').length
  const has = planes.filter((p) => p.retrofits?.includes(kind)).length
  const away = planes.filter((p) => p.status === 'retrofit').length
  const [n, setN] = useState(() => Math.max(1, reserves))
  const count = Math.max(0, Math.min(n, fit.length))
  const pick = fit.slice(0, count)
  const total = pick.reduce((v, p) => v + retrofitCost(s, p, kind), 0)
  return (
    <div className="fac-row">
      <div className="grow">
        {aircraft(typeId).name}
        <div className="muted small">
          {t('fac.from', { year: prog.from })} · −{(prog.saving * 100).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB')}% {t('fac.fuel')} · {t('fac.typeCount', { has, n: planes.length })}
          {away ? ' · ' + t('fac.inHangar', { n: away }) : ''}
          {fit.length ? ' · ' + t('fac.reservesFirst', { r: reserves }) : ''}
        </div>
      </div>
      {fit.length > 0 && (
        <input type="number" className="num" min={1} max={fit.length} value={count} onChange={(e) => setN(Number(e.target.value) || 1)} />
      )}
      <button disabled={!count || total > s.cash} onClick={() => act((g) => { for (const p of pick) startRetrofit(g, p.id, kind) })}>
        {t('fac.retroAll', { n: count, cost: money(total) })}
      </button>
    </div>
  )
}

/** Retrofit buttons on a plane card. */
export function PlaneRetrofits({ p }: { p: Plane }) {
  const { s, t, lang, money, act } = useRunningGame()
  const rows = RETRO.map((kind) => ({ kind, prog: retrofitProgram(s, p, kind), problem: retrofitProblem(s, p, kind) })).filter((r) => r.prog)
  if (!rows.length) return null
  return (
    <div className="retro">
      <span className="muted small">{t('fac.retrofits')}:</span>
      {rows.map(({ kind, prog, problem }) =>
        p.retrofits?.includes(kind) ? (
          <span key={kind} className="pill good">✓ {t('fac.retro.' + kind)}</span>
        ) : (
          <button key={kind} disabled={!!problem} title={problem ? t(problem, { n: RETROFIT_MIN_PLANES, year: prog!.from }) : ''} onClick={() => act((g) => startRetrofit(g, p.id, kind))}>
            {t('fac.retroOne', { what: t('fac.retro.' + kind), pct: (prog!.saving * 100).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB'), cost: money(retrofitCost(s, p, kind)), days: prog!.days })}
            {problem === 'err.notYet' ? ' · ' + t('fac.from', { year: prog!.from }) : ''}
          </button>
        ),
      )}
    </div>
  )
}
