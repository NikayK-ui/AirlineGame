import { useMemo } from 'react'
import { useRunningGame } from '../game'
import { aircraft } from '../engine/data'
import { ADVISER_COST, buyReserveAdviser, reserveAdvice } from '../engine/actions'
import type { ReserveLine } from '../engine/reserves'

/** In the reserves card (Fleet tab): a one-off purchase that advises how many reserves to keep per base and type. */
export function ReserveAdviser() {
  const { s, t, money, act } = useRunningGame()
  if (s.reserveAdviser === undefined) {
    const blocked = s.cash < ADVISER_COST || s.financeState === 'administration'
    return (
      <div className="card inset">
        <h4>{t('adv.title')}</h4>
        <p className="muted small">{t('adv.offer')}</p>
        <button disabled={blocked} onClick={() => act((g) => buyReserveAdviser(g))}>{t('adv.buy', { cost: money(ADVISER_COST) })}</button>
      </div>
    )
  }
  return <Advice />
}

function Advice() {
  const { s, t, lang } = useRunningGame()
  // Only work it out again when the day, the fleet or the timetable changes.
  const key = [s.day, s.maintThreshold, s.agents.maintenance?.level, s.routes.length,
    ...s.planes.map((p) => `${p.id}${p.status}${p.base}${p.sub ? 1 : 0}${p.schedule.map((a) => a.routeId + a.weekly).join()}`)].join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const advice = useMemo(() => reserveAdvice(s), [key])
  const pct = (v: number, d = 0) => (v * 100).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB', { maximumFractionDigits: d })
  const verdict = (l: ReserveLine) => {
    if (l.have < l.advised) return <span className="bad">{t('adv.more', { n: l.advised - l.have })}</span>
    if (l.have > l.advised) return <span className="muted">{t('adv.less', { n: l.have - l.advised })}</span>
    if (l.advised > 0) return <span className="good">{t('adv.ok')}</span>
    return <span className="muted">{t(l.covered ? 'adv.other' : 'adv.few')}</span>
  }
  return (
    <div className="card inset">
      <h4>{t('adv.title')}</h4>
      {advice.length === 0 && <p className="muted small">{t('adv.noFleet')}</p>}
      {advice.map((a) => (
        <div key={a.base + a.sub}>
          <h5>{a.base}{a.sub && s.subsidiary ? ' · ' + s.subsidiary.name : ''}</h5>
          <table className="fin">
            <thead>
              <tr><th>{t('adv.type')}</th><th className="num">{t('adv.flying')}</th><th className="num">{t('adv.have')}</th><th className="num">{t('adv.advised')}</th></tr>
            </thead>
            <tbody>
              {a.lines.map((l) => (
                <tr key={l.typeId + l.freighter}>
                  <td>{aircraft(l.typeId).name}{l.freighter && !aircraft(l.typeId).freighter ? ' (F)' : ''}<div className="small">{verdict(l)}</div></td>
                  <td>{l.flying}</td>
                  <td>{l.have}</td>
                  <td><b>{l.advised}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
          {a.lost > 0 && <p className="muted small">{t('adv.effect', { lost: pct(a.lost, 1), now: pct(a.now), then: pct(a.then) })}</p>}
        </div>
      ))}
      <p className="muted small">{t('adv.note')}</p>
    </div>
  )
}
