import { useAway, useGame, useRunningGame } from '../game'

// ---------- catching up after you were away ----------

export function CatchUpBar({ done, total }: { done: number; total: number }) {
  const { t } = useGame()
  return (
    <div className="patch-overlay">
      <div className="card away" role="status">
        <h3>{t('away.busy')}</h3>
        <div className="bar big"><div style={{ width: (done / total) * 100 + '%' }} /></div>
        <p className="muted small">{t('away.progress', { n: done, total })}</p>
      </div>
    </div>
  )
}

export function AwayReportCard() {
  const { t, money, date, lang } = useRunningGame()
  const { report, closeReport } = useAway()
  if (!report) return null
  const { days, result, pax, delivered, news, more } = report
  const tiles: { label: string; value: string; bad?: boolean }[] = [
    { label: t('away.days'), value: String(days) },
    { label: t('ov.profit'), value: money(result), bad: result < 0 },
    { label: t('away.perDay'), value: money(result / days), bad: result < 0 },
    { label: t('ov.pax'), value: Math.round(pax).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB') },
  ]
  if (delivered) tiles.push({ label: t('away.delivered'), value: String(delivered) })
  return (
    <div className="patch-overlay" onClick={closeReport}>
      <div className="card away" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t('away.title')}>
        <h3>{t('away.title')}</h3>
        <div className="tiles">
          {tiles.map((x) => (
            <div key={x.label} className={'tile' + (x.bad ? ' bad' : '')}>
              <div className="tile-label">{x.label}</div>
              <div className="tile-value">{x.value}</div>
            </div>
          ))}
        </div>
        {news.length > 0 ? (
          <ul className="news">
            {news.map((n, i) => <li key={i}><span className="muted small">{date(n.day)}</span> {t(n.key, n.params)}</li>)}
          </ul>
        ) : <p className="muted">{t('away.quiet')}</p>}
        {more > 0 && <p className="muted small">{t('away.more', { n: more })}</p>}
        <button className="primary big" onClick={closeReport}>{t('away.close')}</button>
      </div>
    </div>
  )
}
