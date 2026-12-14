import { useMemo, useState } from 'react'
import { useRunningGame } from '../game'
import { AIRCRAFT, aircraft, airport, availableNew } from '../engine/data'
import { cabinSpace, newPrice, refFare, yearFrac, yearOf } from '../engine/economy'
import {
  assign, baseCost, baseOf, buyNew, buyPrice, buyUsed, checkCost, closeRoute, companyValue, delayChance, effectiveRunway,
  firstPlaneCap, isOver, leaseMonthly, leaseNew, maxExtraWeekly, openBase, openRoute, planeAgeYears, planeHoursPerWeek,
  repayLoan, routeProblem, sellPlane, setCabin, setPrices, setReserve, setTurnaround, slotsAt, slotsUsed, startCheck,
  startUpgrade, upgradeCost,
} from '../engine/sim'
import { CLASSES, type Cabin, type LedgerDay, type Plane, type Route } from '../engine/types'
import { AirportSearch } from './AirportSearch'

const pct = (v: number) => Math.round(v * 100) + '%'

function sumLedger(days: LedgerDay[]) {
  const z = { revenue: 0, fuel: 0, maintenance: 0, crew: 0, fees: 0, leases: 0, overhead: 0, interest: 0, pax: 0 }
  for (const d of days) for (const k of Object.keys(z) as (keyof typeof z)[]) z[k] += d[k]
  const costs = z.fuel + z.maintenance + z.crew + z.fees + z.leases + z.overhead + z.interest
  return { ...z, costs, result: z.revenue - costs }
}

// ---------------- Overview ----------------

export function Overview() {
  const { s, t, money, date } = useRunningGame()
  const today = sumLedger(s.ledger.slice(-1))
  const month = sumLedger(s.ledger.slice(-30))
  return (
    <div>
      {s.financeState === 'warning' && <div className="alert warn">{t('ov.warning', { date: date(s.financeDeadline) })}</div>}
      {s.financeState === 'administration' && <div className="alert bad">{t('ov.administration', { date: date(s.financeDeadline) })}</div>}
      {s.financeState === 'bankrupt' && <div className="alert bad">{t('ov.bankrupt')}</div>}
      {isOver(s) && <div className="alert">{t('ov.over', { value: money(companyValue(s)) })}</div>}
      {s.planes.length === 0 && (
        <div className="alert info">
          <p>{t('ov.welcome', { name: s.settings.airlineName })}</p>
          <p>{t('ov.step2')}</p>
        </div>
      )}
      <div className="tiles">
        <Tile label={t('ov.value')} value={money(companyValue(s))} />
        <Tile label={t('ov.planes')} value={String(s.planes.length)} />
        <Tile label={t('ov.routes')} value={String(s.routes.length)} />
        {s.loan > 0 && <Tile label={t('ov.loan')} value={money(s.loan)} bad />}
      </div>
      <h3>{t('ov.today')}</h3>
      <div className="tiles">
        <Tile label={t('ov.pax')} value={Math.round(today.pax).toLocaleString()} />
        <Tile label={t('ov.revenue')} value={money(today.revenue)} />
        <Tile label={t('ov.costs')} value={money(today.costs)} />
        <Tile label={t('ov.profit')} value={money(today.result)} bad={today.result < 0} />
      </div>
      <h3>{t('ov.month')}</h3>
      <div className="tiles">
        <Tile label={t('ov.pax')} value={Math.round(month.pax).toLocaleString()} />
        <Tile label={t('ov.revenue')} value={money(month.revenue)} />
        <Tile label={t('ov.costs')} value={money(month.costs)} />
        <Tile label={t('ov.profit')} value={money(month.result)} bad={month.result < 0} />
      </div>
      <h3>{t('ov.events')}</h3>
      {s.events.length === 0 ? (
        <p className="muted">{t('ov.noEvents')}</p>
      ) : (
        <ul className="plain">
          {s.events.map((e) => (
            <li key={e.id}>
              ⚡ {t('event.start.' + e.kind, { region: e.region?.name ?? '', pct: Math.round((e.factor - 1) * 100) })} <span className="muted">→ {date(e.endDay)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Tile({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className={'tile' + (bad ? ' bad' : '')}>
      <div className="tile-label">{label}</div>
      <div className="tile-value">{value}</div>
    </div>
  )
}

// ---------------- Fleet ----------------

export function Fleet({ focus, onFocus }: { focus: string | null; onFocus: (id: string | null) => void }) {
  const { s, t } = useRunningGame()
  if (s.planes.length === 0) return <p className="muted">{t('fleet.empty')}</p>
  return (
    <div className="list">
      {s.planes.map((p) => (
        <PlaneCard key={p.id} p={p} open={focus === p.id} onToggle={() => onFocus(focus === p.id ? null : p.id)} />
      ))}
    </div>
  )
}

function statusText(p: Plane, t: (k: string, x?: Record<string, string | number>) => string, date: (d: number) => string) {
  return t('fleet.status.' + p.status, { date: date(p.statusUntil) })
}

function PlaneCard({ p, open, onToggle }: { p: Plane; open: boolean; onToggle: () => void }) {
  const { s, t, money, date, act } = useRunningGame()
  const type = aircraft(p.typeId)
  const hours = planeHoursPerWeek(s, p)
  return (
    <div className={'card plane ' + p.status}>
      <button className="card-head" onClick={onToggle}>
        <span>
          <b>{p.reg}</b> {type.name}
        </span>
        <span className="muted small">
          {statusText(p, t, date)} · {pct(hours / 168)} · {Math.round(p.condition)}%
        </span>
      </button>
      {open && (
        <div className="card-body">
          <div className="facts">
            <span>{t('fleet.age')}: {planeAgeYears(s, p).toFixed(1)} {t('fleet.years')}</span>
            <span>{t('fleet.condition')}: {Math.round(p.condition)}%</span>
            <span>{t('fleet.base')}: {p.base}</span>
            <span>{p.owned ? t('fleet.owned') : t('fleet.leased') + ' ' + money(p.leaseMonthly) + '/m'}</span>
            <span>{t('fleet.delay')}: {pct(delayChance(s, p))}</span>
          </div>
          <CabinEditor p={p} />
          <label className="inline">
            {t('fleet.turnaround')}
            <input type="number" min={30} max={180} step={5} defaultValue={p.turnaround} onBlur={(e) => act((g) => setTurnaround(g, p.id, Number(e.target.value)))} />
          </label>
          <h4>{t('fleet.schedule')}</h4>
          <p className="muted small">{t('fleet.hours', { h: hours.toFixed(0) })}</p>
          <div className="bar"><div style={{ width: pct(Math.min(1, hours / 168)) }} /></div>
          {p.schedule.map((a) => {
            const r = s.routes.find((x) => x.id === a.routeId)
            if (!r) return null
            return (
              <div key={a.routeId} className="row">
                <span className="grow">{r.from} ⇄ {r.to}</span>
                <input type="number" className="num" min={0} value={a.weekly} onChange={(e) => act((g) => assign(g, p.id, r.id, Number(e.target.value)))} />
                <span className="muted small">/wk</span>
              </div>
            )
          })}
          {p.status !== 'reserve' && <AssignRow p={p} />}
          <div className="buttons">
            {p.status === 'reserve' ? (
              <button onClick={() => act((g) => setReserve(g, p.id, false))}>{t('fleet.endReserve')}</button>
            ) : (
              <button onClick={() => act((g) => setReserve(g, p.id, true))} title={t('fleet.reserveHelp')}>{t('fleet.makeReserve')}</button>
            )}
            <button onClick={() => act((g) => startCheck(g, p.id))}>{t('fleet.check', { cost: money(checkCost(s, p)) })}</button>
            <button className="danger" onClick={() => act((g) => sellPlane(g, p.id))}>
              {p.owned ? t('fleet.sell', { value: money(p.value * 0.9) }) : t('fleet.return', { fee: money(p.leaseMonthly * 3) })}
            </button>
          </div>
          <p className="muted small">{t('fleet.reserveHelp')}</p>
        </div>
      )}
    </div>
  )
}

function CabinEditor({ p }: { p: Plane }) {
  const { t, act } = useRunningGame()
  const type = aircraft(p.typeId)
  const [c, setC] = useState<Cabin>(p.cabin)
  const used = cabinSpace(c)
  return (
    <div className="cabin">
      <h4>{t('fleet.cabin')}</h4>
      <div className="grid4">
        {CLASSES.map((k) => (
          <label key={k}>
            {t('cls.' + k)}
            <input type="number" min={0} value={c[k]} onChange={(e) => setC({ ...c, [k]: Math.max(0, Number(e.target.value)) })} />
          </label>
        ))}
      </div>
      <p className={'small ' + (used > type.seats ? 'bad' : 'muted')}>{t('fleet.cabinSpace', { used: used.toFixed(0), max: type.seats })}</p>
      <button onClick={() => act((g) => setCabin(g, p.id, c))}>{t('fleet.saveCabin')}</button>
    </div>
  )
}

function AssignRow({ p }: { p: Plane }) {
  const { s, t, act } = useRunningGame()
  const [routeId, setRouteId] = useState('')
  const [weekly, setWeekly] = useState(7)
  const r = s.routes.find((x) => x.id === routeId)
  const max = r ? maxExtraWeekly(s, p, r) + (p.schedule.find((a) => a.routeId === r.id)?.weekly ?? 0) : 0
  return (
    <div className="row wrap">
      <select value={routeId} onChange={(e) => setRouteId(e.target.value)}>
        <option value="">{t('fleet.pickRoute')}</option>
        {s.routes.map((x) => {
          const problem = routeProblem(s, p, x)
          return (
            <option key={x.id} value={x.id} disabled={!!problem}>
              {x.from} ⇄ {x.to} ({x.distance} km){problem ? ' – ' + t(problem) : ''}
            </option>
          )
        })}
      </select>
      <input type="number" className="num" min={1} value={weekly} onChange={(e) => setWeekly(Number(e.target.value))} />
      {r && <button className="link" onClick={() => setWeekly(max)}>{t('fleet.max', { n: max })}</button>}
      <button className="primary" disabled={!r} onClick={() => r && act((g) => assign(g, p.id, r.id, weekly))}>
        {t('fleet.assign')}
      </button>
    </div>
  )
}

// ---------------- Routes ----------------

export function Routes({ focus, onFocus }: { focus: string | null; onFocus: (id: string | null) => void }) {
  const { s, t } = useRunningGame()
  return (
    <div>
      <OpenRoute />
      {s.routes.length === 0 && <p className="muted">{t('route.empty')}</p>}
      <div className="list">
        {s.routes.map((r) => (
          <RouteCard key={r.id} r={r} open={focus === r.id} onToggle={() => onFocus(focus === r.id ? null : r.id)} />
        ))}
      </div>
    </div>
  )
}

export function OpenRoute({ presetTo }: { presetTo?: string }) {
  const { s, t, act } = useRunningGame()
  const [from, setFrom] = useState(s.bases[0]?.iata ?? '')
  const [to, setTo] = useState(presetTo ?? '')
  return (
    <div className="card">
      <h4>{t('route.open')}</h4>
      <div className="row wrap">
        <label className="inline">
          {t('route.from')}
          <select value={from} onChange={(e) => setFrom(e.target.value)}>
            {s.bases.map((b) => (
              <option key={b.iata} value={b.iata}>{b.iata} · {airport(b.iata).city}</option>
            ))}
          </select>
        </label>
        {presetTo ? (
          <b>→ {presetTo}</b>
        ) : (
          <>
            <AirportSearch placeholder={t('route.to')} onPick={(a) => setTo(a.iata)} />
            {to && <b>→ {to}</b>}
          </>
        )}
        <button className="primary" disabled={!to} onClick={() => act((g) => { openRoute(g, from, to); setTo(presetTo ?? '') })}>
          {t('route.open')}
        </button>
      </div>
    </div>
  )
}

function RouteCard({ r, open, onToggle }: { r: Route; open: boolean; onToggle: () => void }) {
  const { s, t, money, act } = useRunningGame()
  const [prices, setP] = useState<Cabin>(r.prices)
  const load = r.stats.seats ? r.stats.pax / r.stats.seats : 0
  const profit = r.stats.revenue - r.stats.cost
  const planes = s.planes.filter((p) => p.schedule.some((a) => a.routeId === r.id))
  return (
    <div className="card">
      <button className="card-head" onClick={onToggle}>
        <span>
          <b>{r.from} ⇄ {r.to}</b> <span className="muted small">{r.distance} km</span>
        </span>
        <span className={'small ' + (profit < 0 ? 'bad' : 'good')}>
          {t('route.load')} {pct(load)} · {money(profit)}
        </span>
      </button>
      {open && (
        <div className="card-body">
          <div className="facts">
            <span>{airport(r.from).city} → {airport(r.to).city}</span>
            <span>{t('route.load')}: {pct(load)} ({Math.round(r.stats.pax)}/{Math.round(r.stats.seats)})</span>
            <span>{t('route.ontime')}: {pct(r.stats.onTime)}</span>
            <span>{t('route.profit')}: {money(profit)}</span>
          </div>
          <h4>{t('route.prices')}</h4>
          <div className="grid4">
            {CLASSES.map((k) => (
              <label key={k}>
                {t('cls.' + k)}
                <input type="number" min={1} value={prices[k]} onChange={(e) => setP({ ...prices, [k]: Number(e.target.value) })} />
                <span className="muted small">{t('route.suggested', { p: money(Math.round(refFareFor(s, r, k))) })}</span>
              </label>
            ))}
          </div>
          <button onClick={() => act((g) => setPrices(g, r.id, prices))}>{t('route.save')}</button>
          <h4>{t('route.planes')}</h4>
          {planes.length === 0 ? (
            <p className="muted small">{t('route.none')}</p>
          ) : (
            <ul className="plain">
              {planes.map((p) => (
                <li key={p.id}>{p.reg} {aircraft(p.typeId).name}: {p.schedule.find((a) => a.routeId === r.id)?.weekly}× /wk</li>
              ))}
            </ul>
          )}
          <button className="danger" onClick={() => act((g) => closeRoute(g, r.id))}>{t('route.close')}</button>
        </div>
      )}
    </div>
  )
}

function refFareFor(s: Parameters<typeof refFare>[0], r: Route, k: (typeof CLASSES)[number]) {
  return refFare(s, r.distance, k)
}

// ---------------- Market ----------------

export function Market() {
  const { s, t, money, act } = useRunningGame()
  const [tab, setTab] = useState<'new' | 'used'>('new')
  const [q, setQ] = useState('')
  const [base, setBase] = useState(s.bases[0]?.iata ?? '')
  const year = yearOf(s)
  const list = useMemo(
    () =>
      AIRCRAFT.filter((a) => availableNew(a, year) && (!q || a.name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => a.seats - b.seats),
    [year, q],
  )
  return (
    <div>
      <div className="row wrap">
        <div className="seg">
          <button className={tab === 'new' ? 'on' : ''} onClick={() => setTab('new')}>{t('market.new')}</button>
          <button className={tab === 'used' ? 'on' : ''} onClick={() => setTab('used')}>{t('market.used')}</button>
        </div>
        <label className="inline">
          {t('market.base')}
          <select value={base} onChange={(e) => setBase(e.target.value)}>
            {s.bases.map((b) => <option key={b.iata}>{b.iata}</option>)}
          </select>
        </label>
      </div>
      {s.firstPlaneDeal && <div className="alert info">{t('market.deal', { p: money(firstPlaneCap(s)) })}</div>}
      {tab === 'new' && (
        <>
          <input placeholder={t('market.filter')} value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="list">
            {list.map((a) => (
              <div key={a.id} className="card type">
                <div className="row spread">
                  <b>{a.name}</b>
                  <span className="muted small">{a.maker}</span>
                </div>
                <div className="facts small">
                  <span>{a.seats} {t('market.seats')}</span>
                  <span>{t('market.range')} {a.range.toLocaleString()} km</span>
                  <span>{a.speed} km/h</span>
                  <span>{t('market.runway')} {a.runway} m</span>
                  <span>{t('market.fuel')} {a.fuel.toLocaleString()} kg/h</span>
                </div>
                {a.note && <p className="muted small">{a.note}</p>}
                <div className="buttons">
                  <button className="primary" onClick={() => act((g) => { buyNew(g, a.id, base) })}>
                    {t('market.buy', { p: money(buyPrice(s, a.id)) })}
                  </button>
                  <button onClick={() => act((g) => { leaseNew(g, a.id, base) })}>{t('market.lease', { p: money(leaseMonthly(s, a.id)) })}</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {tab === 'used' && (
        <div className="list">
          {s.usedMarket.map((o) => {
            const a = aircraft(o.typeId)
            return (
              <div key={o.id} className="card type">
                <div className="row spread">
                  <b>{a.name}</b>
                  <span className="muted small">{t('market.age', { n: Math.round((s.day - o.builtDay) / 365) })} · {o.condition}%</span>
                </div>
                <div className="facts small">
                  <span>{a.seats} {t('market.seats')}</span>
                  <span>{t('market.range')} {a.range.toLocaleString()} km</span>
                  <span>{t('market.runway')} {a.runway} m</span>
                  <span className="muted">{t('market.new')}: {money(newPrice(a, yearFrac(s)))}</span>
                </div>
                <button className="primary" onClick={() => act((g) => { buyUsed(g, o.id, base) })}>{t('market.buy', { p: money(o.price) })}</button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ---------------- Airports ----------------

export function Airports({ selected, onSelect }: { selected: string | null; onSelect: (iata: string) => void }) {
  const { s, t } = useRunningGame()
  return (
    <div>
      <AirportSearch placeholder={t('ap.search')} onPick={(a) => onSelect(a.iata)} />
      {selected ? <AirportCard iata={selected} /> : <p className="muted">{t('ap.selectHint')}</p>}
      <h4>{t('ap.bases')}</h4>
      <div className="row wrap">
        {s.bases.map((b) => (
          <button key={b.iata} onClick={() => onSelect(b.iata)}>{b.iata} · {airport(b.iata).city}</button>
        ))}
      </div>
    </div>
  )
}

function AirportCard({ iata }: { iata: string }) {
  const { s, t, money, date, act } = useRunningGame()
  const a = airport(iata)
  const b = baseOf(s, iata)
  return (
    <div className="card">
      <h3>{a.iata} · {a.city}</h3>
      <p className="muted">{a.name} ({a.country}) · {t('ap.size.' + a.size)}</p>
      <div className="facts">
        <span>{t('ap.runway')}: {effectiveRunway(s, a)} m</span>
        <span>{t('ap.slots')}: {slotsUsed(s, iata)} {t('ap.used')} / {slotsAt(s, a)}</span>
      </div>
      {b ? (
        <>
          <p className="good">{t('ap.isBase')}</p>
          {b.upgrade ? (
            <p>{t('ap.upgradeBusy', { date: date(b.upgrade.readyDay) })}</p>
          ) : (
            <div className="buttons">
              <button onClick={() => act((g) => startUpgrade(g, iata, 'runway'))}>{t('ap.upgradeRunway', { cost: money(upgradeCost(s, 'runway', iata)) })}</button>
              <button onClick={() => act((g) => startUpgrade(g, iata, 'extraRunway'))}>{t('ap.upgradeExtra', { cost: money(upgradeCost(s, 'extraRunway', iata)) })}</button>
            </div>
          )}
        </>
      ) : (
        <>
          <button onClick={() => act((g) => openBase(g, iata))}>{t('ap.openBase', { cost: money(baseCost(s, iata)) })}</button>
          <OpenRoute key={iata} presetTo={iata} />
        </>
      )}
    </div>
  )
}

// ---------------- News ----------------

export function News() {
  const { s, t, date } = useRunningGame()
  return (
    <ul className="news">
      {s.news.map((n, i) => (
        <li key={i}>
          <span className="muted small">{date(n.day)}</span> {t(n.key, n.params)}
        </li>
      ))}
    </ul>
  )
}

// ---------------- Finance ----------------

export function Finance() {
  const { s, t, money, act } = useRunningGame()
  const m = sumLedger(s.ledger.slice(-30))
  const rows: [string, number][] = [
    ['fin.revenue', m.revenue], ['fin.fuel', -m.fuel], ['fin.maintenance', -m.maintenance], ['fin.crew', -m.crew],
    ['fin.fees', -m.fees], ['fin.leases', -m.leases], ['fin.overhead', -m.overhead], ['fin.interest', -m.interest],
  ]
  return (
    <div>
      <h4>{t('fin.last30')}</h4>
      <table className="fin">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}><td>{t(k)}</td><td className={v < 0 ? 'bad' : ''}>{money(v)}</td></tr>
          ))}
          <tr className="total"><td>{t('fin.result')}</td><td className={m.result < 0 ? 'bad' : 'good'}>{money(m.result)}</td></tr>
        </tbody>
      </table>
      <CashChart />
      {s.loan > 0 && (
        <div className="card">
          <p>{t('ov.loan')}: <b>{money(s.loan)}</b></p>
          <button onClick={() => act((g) => repayLoan(g, g.loan))}>{t('fin.repay')}</button>
        </div>
      )}
    </div>
  )
}

function CashChart() {
  const { s, t } = useRunningGame()
  const days = s.ledger.slice(-90)
  if (days.length < 2) return null
  const vals = days.map((d) => d.revenue - (d.fuel + d.maintenance + d.crew + d.fees + d.leases + d.overhead + d.interest))
  const max = Math.max(...vals.map(Math.abs), 1)
  const w = 300
  const h = 80
  const bw = w / vals.length
  return (
    <div>
      <h4>{t('fin.result')} / {t('fin.day').toLowerCase()} (90)</h4>
      <svg viewBox={`0 0 ${w} ${h}`} className="chart" preserveAspectRatio="none">
        <line x1={0} x2={w} y1={h / 2} y2={h / 2} stroke="#ced4da" />
        {vals.map((v, i) => (
          <rect key={i} x={i * bw} width={Math.max(1, bw - 0.5)} y={v >= 0 ? h / 2 - (v / max) * (h / 2) : h / 2} height={(Math.abs(v) / max) * (h / 2)} fill={v >= 0 ? '#2f9e44' : '#e03131'} />
        ))}
      </svg>
    </div>
  )
}
