import { useState } from 'react'
import { useRunningGame } from '../game'
import { RESERVE_DEFAULT, RESERVE_MAX, SALARY_FACTOR, STRIKE_WARN_BELOW, bonusCost, bonusProblem, giveBonus, satisfactionParts, setReserveCrew, setSalary, shortageAt, staffView, type SalaryLevel } from '../engine/actions'

/** Satisfaction as a coloured bar. */
export function SatisfactionBar({ value }: { value: number }) {
  const v = Math.round(value)
  const cls = v >= 70 ? 'good' : v < 40 ? 'bad' : ''
  return (
    <div className="meter" title={v + '%'}>
      <div className={'meter-fill ' + cls} style={{ width: v + '%' }} />
      <span className="meter-label">{v}%</span>
    </div>
  )
}

/** Staff card (Finance tab): salary level, reserve crew, a one-off bonus, and the satisfaction meter. */
export function StaffCard() {
  const { s, t, money, act, date, lang } = useRunningGame()
  const st = staffView(s)
  const [reserve, setReserve] = useState(Math.round(st.reserve * 100))
  const last = s.ledger.slice(-30)
  const crewMonth = last.length ? (last.reduce((v, l) => v + l.crew, 0) / last.length) * 30 : 0
  // Crew bill without the current salary and reserve factor, so other choices can be shown next to it.
  const factorNow = SALARY_FACTOR[st.salary] * ((1 + st.reserve) / (1 + RESERVE_DEFAULT))
  const crewBase = factorNow > 0 ? crewMonth / factorNow : 0
  const costFor = (salary: SalaryLevel, res: number) => crewBase * SALARY_FACTOR[salary] * ((1 + res) / (1 + RESERVE_DEFAULT))
  const onTime = s.routes.reduce((v, r) => v + r.stats.onTime * r.stats.seats, 0) / Math.max(1, s.routes.reduce((v, r) => v + r.stats.seats, 0)) || 1
  const parts = satisfactionParts(s, onTime, 0)
  const problem = bonusProblem(s)
  const striking = st.strikeUntil !== undefined && s.day < st.strikeUntil
  return (
    <div className="card" data-help="staff">
      <h4>{t('staff.title')}</h4>
      <p className="muted small">{t('staff.help')}</p>
      {striking && <div className="alert bad small">{t('staff.striking', { date: date(st.strikeUntil!) })}</div>}
      {!striking && st.strikeWarn !== undefined && <div className="alert warn small">{t('staff.warned', { pct: STRIKE_WARN_BELOW + 5 })}</div>}
      <div className="row">
        <span className="grow">{t('staff.satisfaction')}</span>
        <SatisfactionBar value={st.satisfaction} />
      </div>
      <p className="muted small">{parts.map((p) => `${t(p.key)} ${p.value > 0 && p.key !== 'staff.pBase' ? '+' : ''}${p.value}`).join(' · ')}</p>

      <h5>{t('staff.salary')}</h5>
      <div className="buttons">
        {(['low', 'market', 'high'] as SalaryLevel[]).map((k) => (
          <button key={k} className={st.salary === k ? 'primary' : ''} onClick={() => act((g) => setSalary(g, k))}>
            {t('staff.sal.' + k)} ({Math.round(SALARY_FACTOR[k] * 100)}%)
          </button>
        ))}
      </div>
      {crewBase > 0 && (
        <p className="muted small">{t('staff.salaryCost', { low: money(costFor('low', st.reserve)), market: money(costFor('market', st.reserve)), high: money(costFor('high', st.reserve)) })}</p>
      )}

      <h5>{t('staff.reserve')}</h5>
      <div className="row">
        <input type="range" min={0} max={RESERVE_MAX * 100} step={1} value={reserve} onChange={(e) => setReserve(Number(e.target.value))} onPointerUp={() => act((g) => setReserveCrew(g, reserve / 100))} onKeyUp={() => act((g) => setReserveCrew(g, reserve / 100))} />
        <b>{reserve}%</b>
      </div>
      <p className="muted small">
        {t('staff.reserveEffect', { pct: (shortageAt(reserve / 100, st.satisfaction) * 100).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) })}
        {crewBase > 0 && ' ' + t('staff.reserveCost', { cost: money(costFor(st.salary, reserve / 100)) })}
      </p>

      <h5>{t('staff.bonus')}</h5>
      <button disabled={!!problem} onClick={() => act((g) => { giveBonus(g) })}>{t('staff.bonusBtn', { cost: money(bonusCost(s)) })}</button>
      {problem && <p className="muted small">{t(problem, { date: date((st.lastBonus ?? 0) + 90) })}</p>}
    </div>
  )
}
