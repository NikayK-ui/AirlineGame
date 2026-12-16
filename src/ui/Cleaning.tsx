import { useState } from 'react'
import { useRunningGame } from '../game'
import { RENEW_DAYS, CLEAN_LEVELS, TERM_FACTOR, cleaningAt, cleaningExitCost, cleaningMonthly, endCleaning, signCleaning } from '../engine/actions'
import type { CleanLevel } from '../engine/types'

/** Cleaning contract at one of your bases (Airports tab, next to the winter service). */
export function CleaningCard({ iata }: { iata: string }) {
  const { s, t, money, date, act } = useRunningGame()
  const [level, setLevel] = useState<CleanLevel>(2)
  const [years, setYears] = useState(2)
  const c = cleaningAt(s, iata)
  const picker = (
    <>
          <div className="buttons">
        {CLEAN_LEVELS.map((l) => (
          <button key={l} className={level === l ? 'primary' : ''} onClick={() => setLevel(l)}>{t('clean.level' + l)}</button>
        ))}
      </div>
      <div className="buttons">
        {[1, 2, 3].map((y) => (
          <button key={y} className={years === y ? 'primary' : ''} onClick={() => setYears(y)}>
            {t('clean.years', { n: y })}{TERM_FACTOR[y] < 1 ? ` (−${Math.round((1 - TERM_FACTOR[y]) * 100)}%)` : ''}
          </button>
        ))}
      </div>
    </>
  )
  const trouble = c?.trouble && s.day < c.trouble.until ? c.trouble : null
  return (
    <div className="card inset" data-help="cleaning">
      <h4>{t('clean.title')}</h4>
      {c ? (
        <>
          <p>
            {t('clean.have', { level: t('clean.level' + c.level), date: date(c.until) })}{' '}
            <span className="muted small">({t('clean.perMonth', { cost: money(cleaningMonthly(s, iata, c.level, c.years)) })})</span>
          </p>
          {trouble && <p className="small bad">{t(trouble.kind === 'strike' ? 'clean.troubleStrike' : 'clean.troubleSloppy', { date: date(trouble.until) })}</p>}
          {c.next ? (
            <p className="small good">{t('clean.nextSet', { level: t('clean.level' + c.next.level), n: c.next.years })}</p>
          ) : c.until - s.day <= RENEW_DAYS && (
            <>
              <p className="small">{t('clean.renewHint')}</p>
              {picker}
              <button className="primary" onClick={() => act((g) => signCleaning(g, iata, level, years))}>{t('clean.renew', { cost: money(cleaningMonthly(s, iata, level, years)) })}</button>
            </>
          )}
          <button onClick={() => act((g) => endCleaning(g, iata))}>{t('clean.end', { cost: money(cleaningExitCost(s, iata)) })}</button>
        </>
      ) : (
        <>
          <p className="bad small">{t('clean.none')}</p>
          {picker}
          <button className="primary" onClick={() => act((g) => signCleaning(g, iata, level, years))}>
            {t('clean.sign', { cost: money(cleaningMonthly(s, iata, level, years)) })}
          </button>
        </>
      )}
      <p className="muted small">{t('clean.help')}</p>
    </div>
  )
}
