import { useState } from 'react'
import { useRunningGame } from '../game'
import { airport } from '../engine/data'
import { RESEARCH_DAYS, RESEARCH_MAX, activeStudies, researchLevel, studyOf, studyProblem } from '../engine/research'
import { startStudy } from '../engine/actions'
import { CLASSES, type Cabin } from '../engine/types'
import { AirportSearch } from './AirportSearch'

const sum = (c: Cabin) => CLASSES.reduce((v, k) => v + c[k], 0)

/** What we know about the demand on a city pair: a finished study, a running one, or a button to start one. */
export function DemandBox({ from, to }: { from: string; to: string }) {
  const { s, t, date, act } = useRunningGame()
  if (!from || !to || from === to) return null
  const st = studyOf(s, from, to)
  const running = activeStudies(s).find((x) => (x.from === from && x.to === to) || (x.from === to && x.to === from))
  const lvl = researchLevel(s)
  const problem = studyProblem(s, from, to)
  return (
    <div className="card inset demand">
      <h4>{t('res.demand')}</h4>
      {st?.result ? (
        <>
          <p className="small">
            {t('res.market', { n: sum(st.result).toLocaleString() })} · {t('res.expect', { n: sum(st.expect!).toLocaleString() })}
            <span className="muted"> · {t('res.accuracy', { pct: Math.round((st.error ?? 0) * 100), date: date(st.readyDay) })}</span>
          </p>
          {st.level >= 2 ? (
            <table className="agenda small">
              <tbody>
                <tr><td /><td className="muted">{t('res.marketCol')}</td><td className="muted">{t('res.expectCol')}</td></tr>
                {CLASSES.map((c) => (
                  <tr key={c}><td>{t('cls.' + c)}</td><td>{st.result![c].toLocaleString()}</td><td>{st.expect![c].toLocaleString()}</td></tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted small">{t('res.l1')}</p>
          )}
        </>
      ) : running ? (
        <p className="small">{t('res.running', { date: date(running.readyDay) })}</p>
      ) : (
        <p className="muted small">{lvl ? t('res.unknown') : t('res.needAgent')}</p>
      )}
      {lvl > 0 && !running && (
        problem && problem !== 'err.studyRunning' ? <p className="muted small">{t(problem, { n: RESEARCH_MAX[lvl - 1] })}</p> : (
          <button onClick={() => act((g) => startStudy(g, from, to))}>{st ? t('res.again', { n: RESEARCH_DAYS[lvl - 1] }) : t('res.start', { n: RESEARCH_DAYS[lvl - 1] })}</button>
        )
      )}
    </div>
  )
}

/** In the Agents tab: start studies and see all results. */
export function ResearchPanel() {
  const { s, t, date } = useRunningGame()
  const [from, setFrom] = useState(s.bases[0]?.iata ?? '')
  const [to, setTo] = useState('')
  const lvl = researchLevel(s)
  if (!lvl) return null
  const done = s.studies.filter((x) => x.result).sort((a, b) => b.readyDay - a.readyDay)
  return (
    <div className="card inset">
      <h4>{t('res.studies')}</h4>
      <p className="muted small">{t('res.capacity', { n: activeStudies(s).length, max: RESEARCH_MAX[lvl - 1] })}</p>
      <div className="row wrap">
        <label className="inline">
          {t('route.from')}
          <select value={from} onChange={(e) => setFrom(e.target.value)}>
            {[...new Set([...s.bases.map((b) => b.iata), ...s.routes.flatMap((r) => [r.from, r.to])])].map((i) => <option key={i} value={i}>{i} · {airport(i).city}</option>)}
          </select>
        </label>
        <AirportSearch placeholder={t('route.to')} onPick={(a) => setTo(a.iata)} />
        {to && <b>→ {to}</b>}
      </div>
      {to && <DemandBox from={from} to={to} />}
      {activeStudies(s).map((x) => (
        <p key={x.id} className="small">⏳ {x.from} ⇄ {x.to} · {t('res.running', { date: date(x.readyDay) })}</p>
      ))}
      {done.length > 0 && (
        <table className="agenda small">
          <tbody>
            {done.map((x) => (
              <tr key={x.id}>
                <td><b>{x.from} ⇄ {x.to}</b></td>
                <td>{t('res.market', { n: sum(x.result!).toLocaleString() })}</td>
                <td>{t('res.expect', { n: sum(x.expect!).toLocaleString() })}</td>
                <td className="muted">{date(x.readyDay)} · ±{Math.round((x.error ?? 0) * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
