import { useRunningGame } from '../game'
import { aircraft } from '../engine/data'
import { isFreighter } from '../engine/cargo'
import { ADVISER_COST, buyReserveAdvice } from '../engine/actions'
import type { ReserveAdvice, ReserveLine } from '../engine/types'

/** In the reserves card (Fleet tab): pay per advice on how many reserves to keep per base and type. The advice stays as
 *  it was on the day it was bought; only the count of reserves next to it follows the fleet. */
export function ReserveAdviser() {
  const { s, t, money, act, date, lang } = useRunningGame()
  const report = s.reserveReport
  const blocked = s.cash < ADVISER_COST || s.financeState === 'administration' || !s.planes.some((p) => p.schedule.length > 0 && p.status !== 'delivery')
  const pct = (v: number, d = 0) => (v * 100).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB', { maximumFractionDigits: d })
  const reservesNow = (a: ReserveAdvice, l: ReserveLine) => s.planes.filter((p) =>
    p.base === a.base && !!p.sub === a.sub && p.typeId === l.typeId && isFreighter(p) === l.freighter && (p.status === 'reserve' || p.backToReserve)).length
  const verdict = (l: ReserveLine, have: number) => {
    if (have < l.advised) return <span className="bad">{t('adv.more', { n: l.advised - have })}</span>
    if (have > l.advised) return <span className="muted">{t('adv.less', { n: have - l.advised })}</span>
    if (l.advised > 0) return <span className="good">{t('adv.ok')}</span>
    return <span className="muted">{t(l.covered ? 'adv.other' : 'adv.few')}</span>
  }
  return (
    <div className="card inset">
      <h4>{t('adv.title')}</h4>
      <p className="muted small">{report ? t('adv.date', { date: date(report.day) }) : t('adv.offer')}</p>
      {report?.bases.map((a) => (
        <div key={a.base + a.sub}>
          <h5>{a.base}{a.sub && s.subsidiary ? ' · ' + s.subsidiary.name : ''}</h5>
          <table className="fin">
            <thead>
              <tr><th>{t('adv.type')}</th><th className="num">{t('adv.flying')}</th><th className="num">{t('adv.have')}</th><th className="num">{t('adv.advised')}</th></tr>
            </thead>
            <tbody>
              {a.lines.map((l) => {
                const have = reservesNow(a, l)
                return (
                  <tr key={l.typeId + l.freighter}>
                    <td>{aircraft(l.typeId).name}{l.freighter && !aircraft(l.typeId).freighter ? ' (F)' : ''}<div className="small">{verdict(l, have)}</div></td>
                    <td>{l.flying}</td>
                    <td>{have}</td>
                    <td><b>{l.advised}</b></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {a.lost > 0 && <p className="muted small">{t('adv.effect', { lost: pct(a.lost, 1), now: pct(a.now), then: pct(a.then) })}</p>}
        </div>
      ))}
      {report && <p className="muted small">{t('adv.note')}</p>}
      <button disabled={blocked} onClick={() => act((g) => buyReserveAdvice(g))}>{t(report ? 'adv.again' : 'adv.buy', { cost: money(ADVISER_COST) })}</button>
    </div>
  )
}
