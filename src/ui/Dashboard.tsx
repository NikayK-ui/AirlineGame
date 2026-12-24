import { useState } from 'react'
import { useRunningGame } from '../game'
import { ledgerCosts, ledgerIncome } from '../engine/sim'
import type { GameState, MonthStat, Route } from '../engine/types'
import { BarChart, LineChart, Sparkline } from './Charts'

// ---------- the dashboard: how the airline does over months and years ----------

const LIGHT = { blue: '#257de0', orange: '#f47230', aqua: '#00b894', violet: '#6a4ce2', good: '#008a17', bad: '#ec4647' }
const DARK = { blue: '#338ced', orange: '#e76624', aqua: '#00a888', violet: '#9887ef', good: '#0aac23', bad: '#eb6263' }

type Range = 12 | 36 | 0

function monthLabel(s: GameState, lang: string, m: number): string {
  const year = s.settings.startYear + Math.floor(m / 12)
  const mon = new Date(Date.UTC(2001, m % 12, 1)).toLocaleDateString(lang === 'nl' ? 'nl-NL' : 'en-GB', { month: 'short', timeZone: 'UTC' }).replace('.', '')
  return `${mon} '${String(year).slice(-2)}`
}

function shortMoney(lang: string, v: number): string {
  const a = Math.abs(v)
  const sign = v < 0 ? '-' : ''
  if (a >= 1e9) return sign + '€' + (a / 1e9).toFixed(1) + (lang === 'nl' ? ' mld' : 'B')
  if (a >= 1e6) return sign + '€' + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + (lang === 'nl' ? ' mln' : 'M')
  if (a >= 1e3) return sign + '€' + Math.round(a / 1e3) + 'k'
  return sign + '€' + Math.round(a)
}

/** Profit and load of one route per month, over the last two years. */
export function RouteChart({ r }: { r: Route }) {
  const { s, t, lang, dark } = useRunningGame()
  const C = dark ? DARK : LIGHT
  const hist = r.hist ?? []
  if (hist.length < 2) return <p className="muted small">{t('route.chartSoon')}</p>
  const labels = hist.map((h) => monthLabel(s, lang, h.m))
  const loads = hist.map((h) => (h.seats > 0 ? (h.pax / h.seats) * 100 : null))
  return (
    <>
      <div className="dash-grid route-chart">
        <div>
          <h4>{t('route.chartProfit')}</h4>
          <BarChart labels={labels} height={130} name={t('dash.profit')} color={C.good} negColor={C.bad} format={(v) => shortMoney(lang, v)} values={hist.map((h) => (h.revenue - h.cost) / Math.max(1, h.days))} />
        </div>
        {loads.some((v) => v !== null) && (
          <div>
            <h4>{t('route.chartLoad')}</h4>
            <LineChart labels={labels} height={130} format={(v) => Math.round(v) + '%'} series={[{ name: t('dash.load'), color: C.aqua, values: loads }]} />
          </div>
        )}
      </div>
      <p className="muted small">{t('route.chartNote')}</p>
    </>
  )
}

export function Dashboard() {
  const { s, t, lang, money, dark } = useRunningGame()
  const [range, setRange] = useState<Range>(12)
  const [table, setTable] = useState(false)
  const C = dark ? DARK : LIGHT
  const all = s.history ?? []
  const hist = range ? all.slice(-range) : all
  const loc = lang === 'nl' ? 'nl-NL' : 'en-GB'
  const label = (h: MonthStat) => monthLabel(s, lang, h.m)
  const labels = hist.map(label)
  const perDay = (h: MonthStat, v: number) => v / Math.max(1, h.days)
  const short = (v: number) => shortMoney(lang, v)
  const num = (v: number) => Math.round(v).toLocaleString(loc)
  const pct = (v: number) => Math.round(v) + '%'

  // Headline numbers: this month so far against last month, per day.
  const cur = all[all.length - 1]
  const prev = all[all.length - 2]
  const tile = (key: string, f: (h: MonthStat) => number, fmt: (v: number) => string, points = false) => {
    const now = cur ? f(cur) : 0
    const before = prev ? f(prev) : null
    const diff = before === null ? null : points ? now - before : before !== 0 ? ((now - before) / Math.abs(before)) * 100 : null
    return (
      <div className="stat-tile" key={key}>
        <span className="muted small">{t(key)}</span>
        <b>{fmt(now)}</b>
        {diff !== null && Math.abs(diff) >= 0.5 && (
          <span className={'small ' + (diff > 0 ? 'good' : 'bad')}>
            {diff > 0 ? '▲' : '▼'} {Math.abs(Math.round(diff))}{points ? ' ' + t('dash.points') : '%'} <span className="muted">{t('dash.vsLast')}</span>
          </span>
        )}
      </div>
    )
  }
  const load = (h: MonthStat) => (h.seats > 0 ? (h.pax / h.seats) * 100 : 0)

  // Where the money went in the last 30 days.
  const days = s.ledger.slice(-30)
  const sum = (f: (l: (typeof days)[number]) => number) => days.reduce((v, l) => v + f(l), 0)
  const costRows: [string, number][] = [
    ['fin.fuel', sum((l) => l.fuel)], ['fin.maintenance', sum((l) => l.maintenance)], ['fin.crew', sum((l) => l.crew)], ['fin.fees', sum((l) => l.fees)],
    ['fin.gates', sum((l) => l.gates)], ['fin.service', sum((l) => l.service)], ['fin.leases', sum((l) => l.leases)], ['fin.overhead', sum((l) => l.overhead)], ['fin.sales', sum((l) => l.sales ?? 0)],
    ['fin.tax', sum((l) => l.tax ?? 0)], ['dash.other', sum((l) => (l.compensation ?? 0) + (l.connections ?? 0) + (l.agents ?? 0) + (l.marketing ?? 0) + (l.loyalty ?? 0) + (l.lounges ?? 0) + (l.cargoCosts ?? 0) + (l.alliance ?? 0) + (l.facilities ?? 0) + (l.cleaning ?? 0) + l.interest)],
  ]
  const costTotal = sum((l) => ledgerCosts(l)) || 1
  costRows.sort((a, b) => b[1] - a[1])
  const income30 = sum((l) => ledgerIncome(l))

  // Routes: best and worst by profit per day, with their load over the months.
  const routes = [...s.routes].filter((r) => r.stats.seats > 0).sort((a, b) => b.stats.revenue - b.stats.cost - (a.stats.revenue - a.stats.cost))
  const routeRow = (r: (typeof routes)[number]) => {
    const p = r.stats.revenue - r.stats.cost
    const loads = (r.hist ?? []).filter((h) => h.seats > 0).map((h) => (h.pax / h.seats) * 100)
    return (
      <tr key={r.id}>
        <td><b>{r.from}–{r.to}</b></td>
        <td className={p < 0 ? 'bad' : ''}>{money(p)}</td>
        <td>{pct((r.stats.pax / r.stats.seats) * 100)}</td>
        <td><Sparkline values={loads} color={C.aqua} /></td>
      </tr>
    )
  }

  if (all.length === 0) return <p className="muted">{t('dash.empty')}</p>

  return (
    <div className="dashboard">
      <div className="row spread wrap">
        <div className="seg">
          {([12, 36, 0] as Range[]).map((r) => (
            <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{t('dash.range.' + r)}</button>
          ))}
        </div>
        <label className="inline small"><input type="checkbox" checked={table} onChange={(e) => setTable(e.target.checked)} /> {t('dash.table')}</label>
      </div>

      <div className="stat-tiles">
        {tile('dash.revenue', (h) => perDay(h, h.income), short)}
        {tile('dash.profit', (h) => perDay(h, h.income - h.costs), short)}
        {tile('dash.pax', (h) => perDay(h, h.pax), num)}
        {tile('dash.load', load, pct, true)}
      </div>
      <p className="muted small">{t('dash.perDayNote')}</p>

      {table ? (
        <div className="table-scroll">
          <table className="fin small">
            <thead>
              <tr><th>{t('dash.month')}</th><th>{t('dash.revenue')}</th><th>{t('dash.costs')}</th><th>{t('dash.profit')}</th><th>{t('dash.pax')}</th><th>{t('dash.load')}</th><th>{t('dash.planes')}</th><th>{t('dash.cash')}</th></tr>
            </thead>
            <tbody>
              {[...hist].reverse().map((h) => (
                <tr key={h.m}>
                  <td>{label(h)}</td><td>{short(perDay(h, h.income))}</td><td>{short(perDay(h, h.costs))}</td>
                  <td className={h.income < h.costs ? 'bad' : ''}>{short(perDay(h, h.income - h.costs))}</td>
                  <td>{num(perDay(h, h.pax))}</td><td>{h.seats ? pct(load(h)) : '—'}</td><td>{h.planes || '—'}</td><td>{h.cash ? short(h.cash) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <h4>{t('dash.incomeCosts')}</h4>
          <LineChart
            labels={labels}
            format={short}
            series={[
              { name: t('dash.revenue'), color: C.blue, values: hist.map((h) => perDay(h, h.income)) },
              { name: t('dash.costs'), color: C.orange, values: hist.map((h) => perDay(h, h.costs)) },
            ]}
          />
          <h4>{t('dash.profit')}</h4>
          <BarChart labels={labels} format={short} name={t('dash.profit')} color={C.good} negColor={C.bad} values={hist.map((h) => perDay(h, h.income - h.costs))} />
          <div className="dash-grid">
            <div>
              <h4>{t('dash.pax')}</h4>
              <BarChart labels={labels} format={num} axisFormat={(v) => (v >= 1000 ? Math.round(v / 1000) + 'k' : String(Math.round(v)))} name={t('dash.pax')} color={C.blue} values={hist.map((h) => perDay(h, h.pax))} height={130} />
            </div>
            <div>
              <h4>{t('dash.load')}</h4>
              <LineChart labels={labels} format={pct} height={130} series={[{ name: t('dash.load'), color: C.aqua, values: hist.map((h) => (h.seats ? load(h) : null)) }]} />
            </div>
            <div>
              <h4>{t('dash.cash')}</h4>
              <LineChart labels={labels} format={short} height={130} series={[{ name: t('dash.cash'), color: C.violet, values: hist.map((h) => (h.cash ? h.cash : null)) }]} />
            </div>
            <div>
              <h4>{t('dash.planes')}</h4>
              <LineChart labels={labels} format={num} height={130} series={[{ name: t('dash.planes'), color: C.blue, values: hist.map((h) => (h.planes ? h.planes : null)) }]} />
            </div>
          </div>
        </>
      )}

      <h4>{t('dash.costSplit')}</h4>
      <div className="cost-bars">
        {costRows.filter(([, v]) => v > 0).map(([k, v]) => (
          <div key={k} className="cost-bar">
            <span className="small">{t(k, { n: '' }).replace(/\s*\(.*\)$/, '')}</span>
            <div className="cost-track"><div style={{ width: (v / costRows[0][1]) * 100 + '%', background: C.orange }} /></div>
            <span className="small num">{short(v)} · {Math.round((v / costTotal) * 100)}%</span>
          </div>
        ))}
      </div>
      <p className="muted small">{t('dash.costNote', { inc: short(income30), cost: short(costTotal) })}</p>

      <div className="dash-grid">
        <div>
          <h4>{t('dash.best')}</h4>
          <table className="fin small"><tbody>{routes.slice(0, 8).map(routeRow)}</tbody></table>
        </div>
        <div>
          <h4>{t('dash.worst')}</h4>
          <table className="fin small"><tbody>{routes.slice(-5).reverse().map(routeRow)}</tbody></table>
        </div>
      </div>
      <p className="muted small">{t('dash.routeNote')}</p>
    </div>
  )
}
