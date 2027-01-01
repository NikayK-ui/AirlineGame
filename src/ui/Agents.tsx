import { useState } from 'react'
import { useRunningGame } from '../game'
import { ResearchPanel } from './Research'
import { setFuelRule, setMaintThreshold, setMarketingBudget } from '../engine/actions'
import { DEFAULT_BUDGET, marketingRoom } from '../engine/marketing'
import { money2020 } from '../engine/economy'
import { AGENTS, agentBuyBelow, agentMonthly, CONTRACT_MONTHS, contractPrice, fuelRule, hedgedShare, marketFuelPrice } from '../engine/fuel'
import { buyFuelContract, deliveredCount, fireAgent, hireAgent } from '../engine/actions'
import { NumInput } from './NumInput'

const pct = (v: number) => Math.round(v * 100) + '%'

// ---------------- Agents tab ----------------

export function Agents() {
  const { s, t, money, act } = useRunningGame()
  const have = deliveredCount(s)
  return (
    <div>
      <p className="muted small">{t('agent.intro')}</p>
      {AGENTS.map((d) => {
        const cur = s.agents[d.kind]
        const locked = have < d.minPlanes
        return (
          <div key={d.kind} className={'card' + (d.available ? '' : ' dim')}>
            <div className="row spread">
              <h4>{t('agent.' + d.kind)}</h4>
              {cur && <span className="chip good">{t('agent.level', { n: cur.level })}</span>}
            </div>
            <p className="small">{t('agent.desc.' + d.kind)}</p>
            {!d.available ? (
              <p className="muted small">{t('agent.soon')}</p>
            ) : locked && !cur ? (
              <p className="muted small">{t('agent.locked', { n: d.minPlanes, have })}</p>
            ) : (
              <>
                <div className="levels">
                  {([1, 2, 3] as const).map((lvl) => (
                    <div key={lvl} className={'level' + (cur?.level === lvl ? ' on' : '')}>
                      <b>{t('agent.level', { n: lvl })}</b>
                      <span className="muted small">{t('agent.salary', { p: money(money2020(s, agentMonthly(s, d, lvl))) + (d.perPlane ? ' ' + t('agent.perPlane', { p: money(money2020(s, d.perPlane[lvl - 1])) }) : '') })}</span>
                      <span className="small">{t('agent.lvl.' + d.kind + '.' + lvl)}</span>
                      {cur?.level === lvl ? (
                        <span className="small good">{t('agent.current')}</span>
                      ) : (
                        <button onClick={() => act((g) => hireAgent(g, d.kind, lvl))}>{cur ? t('agent.switch') : t('agent.hire')}</button>
                      )}
                    </div>
                  ))}
                </div>
                {cur && <button className="danger" onClick={() => act((g) => fireAgent(g, d.kind))}>{t('agent.fire')}</button>}
                {d.kind === 'research' && <ResearchPanel />}
                {d.kind === 'cargoResearch' && <ResearchPanel cargo />}
                {d.kind === 'maintenance' && cur && <MaintThreshold />}
                {d.kind === 'fuel' && cur?.level === 3 && <FuelBuyerRule />}
                {d.kind === 'price' && cur && <PriceAgentInfo />}
                {d.kind === 'marketing' && cur && <MarketingBudget />}
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ---------------- Fuel (in Finance) ----------------

export function FuelPanel() {
  const { s, t, money, date, act } = useRunningGame()
  const [share, setShare] = useState(0.3)
  const [months, setMonths] = useState<number>(6)
  const market = marketFuelPrice(s)
  const hist = s.fuelHistory
  const avg = hist.length ? hist.reduce((v, x) => v + x, 0) / hist.length : market
  const hedged = hedgedShare(s)
  const contracts = [...s.fuelContracts].sort((a, b) => b.startDay - a.startDay)
  return (
    <div className="card" data-help="fuel">
      <h4>{t('fuel.title')}</h4>
      <p>
        <b>{t('fuel.market', { p: money(market * 1000) })}</b> <span className="muted small">· {t('fuel.avg', { p: money(avg * 1000) })}</span>
      </p>
      <FuelChart values={hist} />
      <p>{t('fuel.hedged', { pct: pct(hedged) })}</p>
      <div className="bar"><div style={{ width: pct(hedged) }} /></div>
      <p className="muted small">{t('fuel.help')}</p>
      <div className="row wrap">
        <label className="inline">
          {t('fuel.share')}
          <select value={share} onChange={(e) => setShare(Number(e.target.value))}>
            {[0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((v) => (
              <option key={v} value={v} disabled={hedged + v > 1.0001}>{pct(v)}</option>
            ))}
          </select>
        </label>
        <label className="inline">
          {t('fuel.months')}
          <select value={months} onChange={(e) => setMonths(Number(e.target.value))}>
            {CONTRACT_MONTHS.map((m) => <option key={m} value={m}>{t('fuel.monthsN', { n: m })}</option>)}
          </select>
        </label>
        <button className="primary" disabled={hedged + share > 1.0001} onClick={() => act((g) => buyFuelContract(g, share, months))}>
          {t('fuel.buy', { p: money(contractPrice(s, months) * 1000) })}
        </button>
      </div>
      <h4>{t('fuel.contracts')}</h4>
      {contracts.length === 0 ? (
        <p className="muted small">{t('fuel.none')}</p>
      ) : (
        <table className="fin small">
          <tbody>
            {contracts.map((c) => (
              <tr key={c.id}>
                <td>{pct(c.share)} · {money(c.price * 1000)}/t{c.byAgent ? ' · ' + t('fuel.byAgent') : ''}</td>
                <td className="muted">{c.endDay > s.day ? t('fuel.until', { date: date(c.endDay) }) : t('fuel.ended')}</td>
                <td className={c.result < 0 ? 'bad' : 'good'}>{t('fuel.result', { p: money(c.result) })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function FuelChart({ values }: { values: number[] }) {
  if (values.length < 2) return null
  const w = 300
  const h = 70
  const max = Math.max(...values) * 1.05
  const min = Math.min(...values) * 0.95
  const x = (i: number) => (i / (values.length - 1)) * w
  const y = (v: number) => h - ((v - min) / Math.max(1e-9, max - min)) * h
  const d = values.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="chart" preserveAspectRatio="none">
      <path d={d} fill="none" stroke="#f08c00" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** The level 3 fuel buyer: its own judgement, or the player's price limit and share. */
export function FuelBuyerRule() {
  const { s, t, money, act } = useRunningGame()
  const r = fuelRule(s)
  return (
    <div className="card inset">
      <p className="small">{t('fuel.market', { p: money(marketFuelPrice(s) * 1000) })}</p>
      <label className="inline">
        <input type="checkbox" checked={r.on} onChange={(e) => { const on = e.target.checked; act((g) => setFuelRule(g, on, r.below, r.share)) }} /> {t('fuelRule.own')}
      </label>
      {r.on ? (
        <div className="row wrap">
          <label className="inline">
            {t('fuelRule.below')}
            <NumInput value={Math.round(r.below * 1000)} min={1} max={100_000} step={5} style={{ width: 90 }} onChange={(v) => act((g) => setFuelRule(g, true, v / 1000, r.share))} />
          </label>
          <label className="inline">
            {t('fuelRule.share')}
            <select value={r.share} onChange={(e) => { const v = Number(e.target.value); act((g) => setFuelRule(g, true, r.below, v)) }}>
              {[0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((v) => <option key={v} value={v}>{pct(v)}</option>)}
            </select>
          </label>
        </div>
      ) : (
        <p className="small">{t('fuelRule.auto', { p: money(agentBuyBelow(s, 3) * 1000) })}</p>
      )}
      <p className="muted small">{t(s.settings.historicEvents ? 'fuelRule.help' : 'fuelRule.helpNoHistory')}</p>
    </div>
  )
}

export function MaintThreshold() {
  const { s, t, act } = useRunningGame()
  const v = s.maintThreshold ?? 60
  return (
    <div className="card inset">
      <label className="inline">
        {t('mnt.threshold', { pct: v })}
        <input type="range" min={20} max={95} step={5} value={v} onChange={(e) => act((g) => setMaintThreshold(g, Number(e.target.value)))} />
      </label>
      <p className="muted small">{t('mnt.thresholdHelp')}</p>
    </div>
  )
}

export function PriceAgentInfo() {
  const { s, t, date } = useRunningGame()
  const a = s.agents.price!
  const manual = s.routes.filter((r) => r.manualPrice).length
  return (
    <div className="card inset">
      <p className="small">{a.last ? t('price.last', { date: date(a.last.day), n: a.last.routes, up: a.last.up, down: a.last.down }) : t('price.none')}</p>
      <p className="muted small">{t('price.help', { manual })}</p>
    </div>
  )
}

export function MarketingBudget() {
  const { s, t, money, act } = useRunningGame()
  const v = s.marketingBudget ?? DEFAULT_BUDGET
  const room = marketingRoom(s)
  const mine = s.campaigns.filter((c) => c.byAgent && c.endDay > s.day).length
  return (
    <div className="card inset">
      <label className="inline">
        {t('mktAgent.budget', { pct: (v * 100).toFixed(1) })}
        <input type="range" min={0.5} max={5} step={0.5} value={v * 100} onChange={(e) => act((g) => setMarketingBudget(g, Number(e.target.value) / 100))} />
      </label>
      <p className="small">{t('mktAgent.spent', { spent: money(room.spent), budget: money(room.budget), n: mine })}</p>
      <p className="muted small">{t('mktAgent.help')}</p>
    </div>
  )
}
