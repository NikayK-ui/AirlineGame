import { useState } from 'react'
import { useRunningGame } from '../game'
import { airport } from '../engine/data'
import { demandEstimate, researchLevel } from '../engine/research'
import { CLASSES, type Cabin } from '../engine/types'
import { AirportSearch } from './AirportSearch'

const sum = (c: Cabin) => CLASSES.reduce((v, k) => v + c[k], 0)

/** What we know about the demand on a city pair: always an estimate, more accurate with a better market researcher. */
export function DemandBox({ from, to }: { from: string; to: string }) {
  const { s, t, lang } = useRunningGame()
  if (!from || !to || from === to) return null
  const n = (v: number) => v.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB')
  const est = demandEstimate(s, from, to)
  const lvl = researchLevel(s)
  return (
    <div className="card inset demand">
      <h4>{t('res.demand')}</h4>
      <p className="small">
        {t('res.marketRange', { lo: n(est.total.lo), hi: n(est.total.hi) })} · {t('res.expect', { n: n(sum(est.expect)) })}
        <span className="muted"> · {t(lvl ? 'res.accuracyNow' : 'res.accuracyRough', { pct: Math.round(est.error * 100) })}</span>
      </p>
      {est.perClass ? (
        <table className="agenda small">
          <tbody>
            <tr><td /><td className="muted">{t('res.marketCol')}</td><td className="muted">{t('res.expectCol')}</td></tr>
            {CLASSES.map((c) => (
              <tr key={c}><td>{t('cls.' + c)}</td><td>{n(est.market[c])}</td><td>{n(est.expect[c])}</td></tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted small">{t(lvl ? 'res.l1' : 'res.needAgent')}</p>
      )}
    </div>
  )
}

/** In the Agents tab: look up the demand on any city pair. */
export function ResearchPanel() {
  const { s, t } = useRunningGame()
  const [from, setFrom] = useState(s.bases[0]?.iata ?? '')
  const [to, setTo] = useState('')
  const lvl = researchLevel(s)
  if (!lvl) return null
  return (
    <div className="card inset">
      <h4>{t('res.lookup')}</h4>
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
    </div>
  )
}
