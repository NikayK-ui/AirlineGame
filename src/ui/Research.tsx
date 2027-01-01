import { useState } from 'react'
import { useRunningGame } from '../game'
import { airport } from '../engine/data'
import { cargoEstimate, cargoResearchLevel, demandEstimate, fuzzy, rangeText, researchLevel, type Fuzzy } from '../engine/research'
import { CLASSES, type Cabin, type Route, type RouteStats } from '../engine/types'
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

/** What we know about the cargo demand on a city pair, next to the cargo space you fly on it. */
export function CargoDemandBox({ from, to, r }: { from: string; to: string; r?: Route }) {
  const { s, t, lang } = useRunningGame()
  if (!from || !to || from === to) return null
  const est = cargoEstimate(s, from, to, r)
  const lvl = cargoResearchLevel(s)
  // Thin routes in kilos, the rest in tonnes.
  const num = (kg: number, unit: number) => (kg / unit).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB', { maximumFractionDigits: 1 })
  const weight = (kg: number) => (kg < 1000 ? num(kg, 1) + ' kg' : num(kg, 1000) + ' t')
  const range = (f: Fuzzy) => (f.hi < 1000 ? rangeText(f, (v) => num(v, 1)) + ' kg' : rangeText(f, (v) => num(v, 1000)) + ' t')
  const cap = (r?.stats.cargoCap ?? 0) / 2
  const carried = (r?.stats.cargo ?? 0) / 2
  return (
    <div className="card inset demand">
      <h4>{t('res.cargoDemand')}</h4>
      <p className="small">
        {t('res.cargoPerDay')}
        <span className="muted"> · {t(lvl ? 'res.accuracyNow' : 'res.accuracyRough', { pct: Math.round(est.error * 100) })}</span>
      </p>
      <table className="agenda small">
        <tbody>
          <tr><td /><td className="muted">{t('res.marketCol')}</td><td className="muted">{t('res.expectCol')}</td></tr>
          <tr><td>{t('res.cargoGeneral')}</td><td>{range(est.general)}</td><td>~{weight(est.expect)}</td></tr>
          <tr><td>⭐ {t('cargo.special1')}</td><td>{range(est.special)}</td><td>{est.expectSpecial === null ? '–' : '~' + weight(est.expectSpecial)}</td></tr>
        </tbody>
      </table>
      {cap > 0 && <p className="small">{t('res.cargoNow', { cap: weight(Math.round(cap)), got: weight(Math.round(carried)), pct: Math.round((carried / cap) * 100) })}</p>}
      <p className="muted small">{t(est.own ? 'res.cargoOwn' : 'res.cargoNormal')}{est.expectSpecial === null && ' ' + t('res.cargoSpecialNeeds')}</p>
      {!lvl && <p className="muted small">{t('res.cargoNeedAgent')}</p>}
    </div>
  )
}

/** In the Agents tab: look up the demand for seats or cargo on any city pair. */
export function ResearchPanel({ cargo = false }: { cargo?: boolean }) {
  const { s, t } = useRunningGame()
  const [from, setFrom] = useState(s.bases[0]?.iata ?? '')
  const [to, setTo] = useState('')
  if (!(cargo ? cargoResearchLevel(s) : researchLevel(s))) return null
  return (
    <div className="card inset">
      <h4>{t(cargo ? 'res.cargoLookup' : 'res.lookup')}</h4>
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
      {to && (cargo ? <CargoDemandBox from={from} to={to} /> : <DemandBox from={from} to={to} />)}
    </div>
  )
}
