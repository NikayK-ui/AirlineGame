import { useState } from 'react'
import { useRunningGame } from '../game'
import { aircraft } from '../engine/data'
import { yearOf } from '../engine/economy'
import { CARGO_DIVISION_PLANES, cargoDivisionCost, conversionInfo, flightCargoKg, isFreighter, refCargoRate, routeCargoRate } from '../engine/cargo'
import { convertPlane, deliveredCount, openCargoDivision, planeAgeYears } from '../engine/actions'

const pct = (v: number) => Math.round(v * 100) + '%'
export const rate = (v: number) => '€' + v.toFixed(2)
export const tonnes = (kg: number) => (kg / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' t'

export function Cargo() {
  const { s, t, money, date, act } = useRunningGame()
  const [name, setName] = useState(s.settings.airlineName + ' Cargo')
  const have = deliveredCount(s)
  const last = s.ledger.slice(-30)
  const rev = last.reduce((v, d) => v + (d.cargoRevenue ?? 0), 0)
  const cost = last.reduce((v, d) => v + (d.cargoCosts ?? 0), 0)
  const carried = s.routes.reduce((v, r) => v + (r.stats.cargo ?? 0), 0)
  const cap = s.routes.reduce((v, r) => v + (r.stats.cargoCap ?? 0), 0)
  const freighters = s.planes.filter(isFreighter)
  const year = yearOf(s)
  const convertible = s.planes.filter((p) => !isFreighter(p) && aircraft(p.typeId).convert)
  const routes = s.routes.filter((r) => (r.stats.cargoCap ?? 0) > 0).sort((a, b) => (b.stats.cargoRevenue ?? 0) - (a.stats.cargoRevenue ?? 0))
  return (
    <div>
      <div className="card">
        <h4>{t('cargo.division')}</h4>
        {s.cargoDivision ? (
          <p className="good">{t('cargo.divisionOpen', { name: s.cargoDivision.name, date: date(s.cargoDivision.openedDay) })}</p>
        ) : (
          <>
            <p className="small">{t('cargo.divisionHelp', { n: CARGO_DIVISION_PLANES })}</p>
            {have < CARGO_DIVISION_PLANES ? (
              <p className="muted">{t('cargo.divisionNeed', { n: CARGO_DIVISION_PLANES, have })}</p>
            ) : (
              <div className="row wrap">
                <input value={name} onChange={(e) => setName(e.target.value)} />
                <button className="primary" onClick={() => act((g) => openCargoDivision(g, name))}>{t('cargo.openDivision', { cost: money(cargoDivisionCost(s)) })}</button>
              </div>
            )}
          </>
        )}
        <p className="muted small">{t('cargo.bellyHelp')}</p>
        <p className="muted small">⭐ {t('cargo.specialHelp')}</p>
      </div>
      <div className="card">
        <h4>{t('cargo.summary')}</h4>
        <div className="facts">
          <span>{t('cargo.carried')}: {tonnes(carried)} / {tonnes(cap)} ({pct(cap ? carried / cap : 0)})</span>
          <span>{t('cargo.revenue30')}: {money(rev)}</span>
          <span>{t('cargo.costs30')}: {money(cost)}</span>
          <span>{t('cargo.freighters')}: {freighters.length}</span>
        </div>
      </div>
      {routes.length > 0 && (
        <div className="card">
          <h4>{t('cargo.routes')}</h4>
          <table className="agenda">
            <tbody>
              {routes.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.from} ⇄ {r.to}</b></td>
                  <td>{tonnes(r.stats.cargo ?? 0)} / {tonnes(r.stats.cargoCap ?? 0)}{(r.stats.cargoSpecial ?? 0) > 0 && <span className="muted"> · ⭐ {tonnes(r.stats.cargoSpecial ?? 0)}</span>}</td>
                  <td className="muted">{rate(routeCargoRate(s, r))}/kg</td>
                  <td>{money(r.stats.cargoRevenue ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">{t('cargo.routesHelp')}</p>
        </div>
      )}
      <div className="card">
        <h4>{t('cargo.freighters')}</h4>
        {freighters.length === 0 ? (
          <p className="muted small">{t('cargo.noFreighters')}</p>
        ) : (
          <table className="agenda">
            <tbody>
              {freighters.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.reg}</b> {aircraft(p.typeId).name}{p.freighter ? ' (' + t('cargo.converted') + ')' : ''}</td>
                  <td>{tonnes(flightCargoKg(p, 1000))}</td>
                  <td className="muted">{t('fleet.status.' + p.status, { date: date(p.statusUntil) })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="card">
        <h4>{t('cargo.conversion')}</h4>
        <p className="muted small">{t('cargo.conversionHelp')}</p>
        {convertible.length === 0 ? (
          <p className="muted small">{t('cargo.noConvertible')}</p>
        ) : (
          convertible.map((p) => {
            const type = aircraft(p.typeId)
            const info = conversionInfo(s, p, year, planeAgeYears(s, p))
            return (
              <div key={p.id} className="row wrap">
                <span className="grow">
                  <b>{p.reg}</b> {type.name} <span className="muted small">{planeAgeYears(s, p).toFixed(0)} {t('fleet.years')} · {tonnes(type.convert!.payload)} · {type.convert!.days} {t('cargo.days')}</span>
                </span>
                {info.problem ? (
                  <span className="muted small">{t(info.problem, { year: type.convert!.from })}</span>
                ) : (
                  <button onClick={() => act((g) => convertPlane(g, p.id))}>{t('cargo.convert', { cost: money(info.cost) })}</button>
                )}
              </div>
            )
          })
        )}
      </div>
      <p className="muted small">{t('cargo.marketRate', { p: rate(refCargoRate(s, 5000)) })}</p>
    </div>
  )
}
