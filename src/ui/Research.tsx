import { useState } from 'react'
import { useRunningGame } from '../game'
import { airport } from '../engine/data'
import { demandEstimate, fuzzy, rangeText, researchLevel } from '../engine/research'
import { CLASSES, type Cabin, type RouteStats } from '../engine/types'
import { AirportSearch } from './AirportSearch'

const sum = (c: Cabin) => CLASSES.reduce((v, k) => v + c[k], 0)


const NO_STATS: NonNullable<RouteStats['classes']> = {}

/** What we know about the demand on a city pair: always an estimate, more accurate with a better market researcher.
 *  For a route you already fly, stats (both directions together) adds your own seats and passengers to the table. */
export function DemandBox({ from, to, stats = NO_STATS }: { from: string; to: string; stats?: RouteStats['classes'] }) {
  const { s, t, lang } = useRunningGame()
  if (!from || !to || from === to) return null
  const n = (v: number) => v.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB')
  const est = demandEstimate(s, from, to)
  const lvl = researchLevel(s)
  const flown = CLASSES.some((c) => stats[c])
  const market = Object.fromEntries(CLASSES.map((c) => { const x = stats[c]; return [c, x ? fuzzy(s, from, to, x.market / 2, c) : est.range[c]] })) as typeof est.range
  // The total is the sum of the classes below it, so the numbers add up.
  const total = (k: 'lo' | 'hi') => CLASSES.reduce((v, c) => v + market[c][k], 0)
  return (
    <div className="card inset demand">
      <h4>{t('res.demand')}</h4>
      <p className="small">
        {t('res.marketRange', { lo: n(total('lo')), hi: n(total('hi')) })} · {t('res.expect', { n: n(sum(est.expect)) })}
        <span className="muted"> · {t(lvl ? 'res.accuracyNow' : 'res.accuracyRough', { pct: Math.round(est.error * 100) })}</span>
      </p>
      <table className="agenda small">
        <tbody>
          <tr>
            <td />
            <td className="muted">{t(flown ? 'route.clsMarket' : 'res.marketCol')}</td>
            <td className="muted">{t('res.expectCol')}</td>
            {flown && <><td className="muted">{t('route.clsSeats')}</td><td className="muted">{t('route.clsPax')}</td><td className="muted">{t('route.load')}</td></>}
          </tr>
          {CLASSES.map((c) => {
            const x = stats[c]
            const load = x && x.seats > 0 ? x.pax / x.seats : null
            return (
              <tr key={c}>
                <td>{t('cls.' + c)}</td>
                <td>{rangeText(market[c], n)}</td>
                <td>~{n(est.expect[c])}</td>
                {flown && <><td>{x && load !== null ? n(Math.round(x.seats / 2)) : '–'}</td><td>{x && load !== null ? n(Math.round(x.pax / 2)) : '–'}</td><td className={load !== null && load >= 0.98 ? 'good' : ''}>{load !== null ? Math.round(load * 100) + '%' : '–'}</td></>}
              </tr>
            )
          })}
        </tbody>
      </table>
      {!lvl && <p className="muted small">{t('res.needAgent')}</p>}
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
