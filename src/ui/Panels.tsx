import { StaffCard } from './Staff'
import { CleaningCard } from './Cleaning'
import { staffView } from '../engine/actions'
import { countByFamily, familyCrewDiscount, familyEntryFor, familyFixedPerDay, familyMaintDiscount, familyOfType } from '../engine/families'
import { EventNote } from './EventNote'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRunningGame } from '../game'
import { AIRCRAFT, aircraft, airport, availableNew } from '../engine/data'
import {
  gateFee, starterType, maintPerHour, newPrice, refFare, standardTurnaround, yearFrac, yearOf,
} from '../engine/economy'
import { distanceKm } from '../engine/geo'
import { CONNECT_TIMES, connectTimeOf } from '../engine/connections'
import { baseProblem, routeRightsProblem } from '../engine/rules'
import {
  HUB_MIN_PLANES, USED_MARKET_FROM_DAY, assign, bulkDiscount, deliveredCount, baseCost, baseOf, buyNew, buyPrice, buyUsed, checkCost, closeRoute,
  companyValue, delayChance, deliveryPace, isSmallAircraft, isWidebody, lineBusyUntil, orderSchedule, productionLine, effectiveRunway, firstPlaneCap, gateFactor, firstDealMaxSeats, LEASE_PREPAY_MONTHS, leasePrepay,
  isOver, leaseMonthly, leaseNew, subOrder, subReady, ledgerCosts, ledgerIncome, orderTotal, maxExtraWeekly, minTurnaround, openBase, openRoute, planeAgeYears,
  convertPlane, staffCount, planeHoursPerWeek, repayLoan, setCargoPrice, routeProblem, sellPlane, setPrices, resetPrices, setManualPrice, setReg, setReserve,
  pickReserve, setConnectTime, setTurnaround, slotsAt, slotsUsed, startCheck, startUpgrade, blockingWork, upgradeCost, worksOf,
} from '../engine/actions'
import { CLASSES, type AircraftType, type LedgerDay, type Plane, type Route } from '../engine/types'
import { AircraftPhoto } from './AircraftPhoto'
import { PlaneThumb } from './Livery'
import { AirportMap } from './AirportMap'
import { PlaneProduct } from './Templates'
import { BaseFacilities, Investments, PlaneRetrofits } from './Facilities'
import { SubBadge } from './Subsidiary'
import { LeasesEnding, PlaneContract, ReplaceTool } from './FleetRenewal'
import { FuelPanel, MaintThreshold } from './Agents'
import { ReserveAdviser } from './ReserveAdviser'
import { AirportSearch } from './AirportSearch'
import { starParts } from '../engine/stars'
import { Stars } from './Stars'
import { useUi } from './uiState'
import { bellyKg, conversionInfo, fillableCargoWeekly, flightCargoKg, isFreighter, refCargoRate, routeCargoRate, specialLevel, typeSpecialLevel } from '../engine/cargo'
import { rate, tonnes } from './Cargo'
import { DemandBox } from './Research'
import { routeBlockHours, showersOnRoute, snowAtAirport } from '../engine/winds'
import { WINTER_DAYS, WINTER_LEFT, otherDepartures, playerDepartures, winterIncome, winterYearly } from '../engine/winter'
import { monthOf } from '../engine/weather'

/** Hours as 7:05. */
function hm(h: number): string {
  const m = Math.round(h * 60)
  return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0')
}
import { demandEstimate, fillableWeekly, fuzzy, rangeText, researchLevel } from '../engine/research'
import { rivalName, rivalsOn } from '../engine/ai'
import { NumInput } from './NumInput'

const pct = (v: number) => Math.round(v * 100) + '%'

function sumLedger(days: LedgerDay[]) {
  const z = { revenue: 0, fuel: 0, maintenance: 0, crew: 0, fees: 0, gates: 0, service: 0, onboardSales: 0, pointsSales: 0, compensation: 0, connections: 0, agents: 0, marketing: 0, loyalty: 0, lounges: 0, cargoRevenue: 0, cargoCosts: 0, alliance: 0, allianceIncome: 0, facilities: 0, facilityIncome: 0, cleaning: 0, sales: 0, tax: 0, leases: 0, overhead: 0, interest: 0, pax: 0 }
  for (const d of days) for (const k of Object.keys(z) as (keyof typeof z)[]) z[k] += d[k] ?? 0
  const L = { day: 0, ...z }
  const costs = ledgerCosts(L)
  return { ...z, costs, result: ledgerIncome(L) - costs }
}

function distKm(a: string, b: string) {
  const x = airport(a)
  const y = airport(b)
  return distanceKm(x.lat, x.lon, y.lat, y.lon)
}

function Tile({ label, value, bad, sub }: { label: string; value: string; bad?: boolean; sub?: string }) {
  return (
    <div className={'tile' + (bad ? ' bad' : '')}>
      <div className="tile-label">{label}</div>
      <div className="tile-value">{value}</div>
      {sub && <div className="tile-sub">{sub}</div>}
    </div>
  )
}

// ---------------- Overview ----------------

function StarsCard() {
  const { s, t } = useRunningGame()
  const parts = starParts(s, s.subsidiary ? false : undefined)
  if (!parts) return null
  const pctTxt = (v: number) => Math.round(v * 100) + '%'
  return (
    <div className="card" data-help="reviews">
      <div className="row spread">
        <h4>{t('stars.title')}</h4>
        <span style={{ fontSize: 20 }}><Stars value={s.stars} /></span>
      </div>
      <div className="row wrap small">
        <span className="chip">{t('stars.service')}: {Math.round(Math.max(0, parts.service) * 100)}/100</span>
        <span className="chip">{t('stars.onTime')}: {pctTxt(parts.onTime)}</span>
        <span className="chip">{t('stars.cancel')}: {pctTxt(parts.cancel)}</span>
        <span className="chip">{t('stars.age')}: {parts.fleetAge.toFixed(1)}</span>
      </div>
      <p className="muted small">{t('stars.help')}</p>
    </div>
  )
}

export function Overview() {
  const { s, t, money, date } = useRunningGame()
  const today = sumLedger(s.ledger.slice(-1))
  const month = sumLedger(s.ledger.slice(-30))
  const reserves = s.planes.filter((p) => p.status === 'reserve').length
  const deliveries = s.planes.filter((p) => p.status === 'delivery').sort((a, b) => a.statusUntil - b.statusUntil)
  return (
    <div>
      {s.financeState === 'warning' && <div className="alert warn">{t('ov.warning', { date: date(s.financeDeadline) })}</div>}
      {s.financeState === 'administration' && <div className="alert bad">{t('ov.administration', { date: date(s.financeDeadline) })}</div>}
      {s.financeState === 'bankrupt' && <div className="alert bad">{t('ov.bankrupt')}</div>}
      {s.staff?.strikeUntil !== undefined && s.day < s.staff.strikeUntil && <div className="alert bad">{t('staff.striking', { date: date(s.staff.strikeUntil) })}</div>}
      {s.bases.filter((b) => s.routes.some((r) => r.from === b.iata || r.to === b.iata)).map((b) => !b.cleaning
        ? <div key={'cl' + b.iata} className="alert warn">{t('clean.alertNone', { iata: b.iata })}</div>
        : b.cleaning.until - s.day <= 30 && !b.cleaning.next ? <div key={'cl' + b.iata} className="alert warn">{t('clean.alertEnding', { iata: b.iata, date: date(b.cleaning.until) })}</div> : null)}
      {s.staff?.strikeWarn !== undefined && !(s.staff.strikeUntil !== undefined && s.day < s.staff.strikeUntil) && <div className="alert warn">{t('staff.warned', { pct: 30 })}</div>}
      {isOver(s) && <div className="alert">{t('ov.over', { value: money(companyValue(s)) })}</div>}
      {s.bases.filter((b) => slotsUsed(s, b.iata) >= slotsAt(s, airport(b.iata)) * 0.9).map((b) => (
        <div key={'slots' + b.iata} className="alert warn small">{t('ov.slotsFull', { iata: b.iata, used: slotsUsed(s, b.iata), max: slotsAt(s, airport(b.iata)) })}</div>
      ))}
      {s.routes.filter((r) => r.stats.seats > 0 && r.stats.pax / r.stats.seats < 0.4 && r.stats.revenue < r.stats.cost).slice(0, 5).map((r) => (
        <div key={'empty' + r.id} className="alert warn small">{t('ov.emptyRoute', { from: r.from, to: r.to, pct: Math.round((r.stats.pax / r.stats.seats) * 100), loss: money(r.stats.cost - r.stats.revenue) })}</div>
      ))}
      {s.planes.length === 0 && (
        <div className="alert info">
          <p>{t('ov.welcome', { name: s.settings.airlineName })}</p>
          <p>{t('ov.step2')}</p>
        </div>
      )}
      <StarsCard />
      <div className="tiles">
        <Tile label={t('ov.value')} value={money(companyValue(s))} />
        <Tile label={t('ov.planes')} value={String(s.planes.length - deliveries.length)} sub={deliveries.length ? t('ov.onOrder', { n: deliveries.length }) : undefined} />
        <div data-help="reserves"><Tile label={t('ov.reserves')} value={String(reserves)} /></div>
        <Tile label={t('ov.routes')} value={String(s.routes.length)} />
        {s.planes.length > 0 && <Tile label={t('ov.staff')} value={Math.round(staffView(s).satisfaction) + '%'} bad={staffView(s).satisfaction < 40} />}
        {s.loan > 0 && <Tile label={t('ov.loan')} value={money(s.loan)} bad />}
      </div>
      {deliveries.length > 0 && (
        <>
          <h3>{t('ov.nextDelivery')}</h3>
          <p>
            {deliveries[0].reg} · {aircraft(deliveries[0].typeId).name}: {date(deliveries[0].statusUntil)} ({t('fleet.inDays', { n: deliveries[0].statusUntil - s.day })})
          </p>
        </>
      )}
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
              ⚡ {t('event.start.' + (e.kind === 'storm' ? (e.weather ?? 'storm') : e.kind), { region: e.region?.name ?? '', pct: Math.round((e.factor - 1) * 100) })} <span className="muted">→ {date(e.endDay)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ---------------- Fleet ----------------

type FleetFilter = 'all' | 'active' | 'reserve' | 'delivery' | 'service'

function inFilter(p: Plane, f: FleetFilter) {
  if (f === 'all') return true
  if (f === 'service') return p.status === 'check' || p.status === 'broken' || p.status === 'convert' || p.status === 'retrofit'
  return p.status === f
}

// ---------- sorting planes (Fleet and Maintenance lists) ----------

type PlaneSort = 'reg' | 'useLow' | 'useHigh' | 'condLow' | 'condHigh' | 'ageOld' | 'ageNew' | 'type'
const PLANE_SORTS: PlaneSort[] = ['reg', 'useLow', 'useHigh', 'condLow', 'condHigh', 'ageOld', 'ageNew', 'type']

/** A sort choice that is remembered on this device per list. */
function usePlaneSort(key: string, dflt: PlaneSort): [PlaneSort, (v: PlaneSort) => void] {
  const [v, setV] = useState<PlaneSort>(() => {
    const saved = localStorage.getItem('airline-game-sort-' + key) as PlaneSort | null
    return saved && PLANE_SORTS.includes(saved) ? saved : dflt
  })
  return [v, (x) => { setV(x); localStorage.setItem('airline-game-sort-' + key, x) }]
}

function sortPlanes(s: Parameters<typeof planeHoursPerWeek>[0], list: Plane[], by: PlaneSort): Plane[] {
  const use = new Map(list.map((p) => [p.id, planeHoursPerWeek(s, p)]))
  const cmp: Record<PlaneSort, (a: Plane, b: Plane) => number> = {
    reg: () => 0,
    useLow: (a, b) => use.get(a.id)! - use.get(b.id)!,
    useHigh: (a, b) => use.get(b.id)! - use.get(a.id)!,
    condLow: (a, b) => a.condition - b.condition,
    condHigh: (a, b) => b.condition - a.condition,
    ageOld: (a, b) => a.builtDay - b.builtDay,
    ageNew: (a, b) => b.builtDay - a.builtDay,
    type: (a, b) => aircraft(a.typeId).name.localeCompare(aircraft(b.typeId).name),
  }
  return [...list].sort((a, b) => cmp[by](a, b) || a.reg.localeCompare(b.reg, undefined, { numeric: true }))
}

function PlaneSortSelect({ value, onChange }: { value: PlaneSort; onChange: (v: PlaneSort) => void }) {
  const { t } = useRunningGame()
  return (
    <label className="inline small">
      {t('fleet.sortBy')}
      <select value={value} onChange={(e) => onChange(e.target.value as PlaneSort)}>
        {PLANE_SORTS.map((k) => <option key={k} value={k}>{t('fleet.sort.' + k)}</option>)}
      </select>
    </label>
  )
}

export function Fleet({ focus, onFocus }: { focus: string | null; onFocus: (id: string | null) => void }) {
  const { s, t, date } = useRunningGame()
  const [filter, setFilter] = useState<FleetFilter>('all')
  const [maker, setMaker] = useState('')
  const [typeId, setTypeId] = useState('')
  const [sortBy, setSortBy] = usePlaneSort('fleet', 'reg')
  const makers = [...new Set(s.planes.map((p) => aircraft(p.typeId).maker))].sort()
  const typesOfMaker = [...new Set(s.planes.filter((p) => !maker || aircraft(p.typeId).maker === maker).map((p) => p.typeId))]
    .map((id) => aircraft(id)).sort((a, b) => a.name.localeCompare(b.name))
  const byType = (p: Plane) => (!maker || aircraft(p.typeId).maker === maker) && (!typeId || p.typeId === typeId)
  const deliveries = s.planes.filter((p) => p.status === 'delivery').sort((a, b) => a.statusUntil - b.statusUntil)
  const reservesByBase = new Map<string, number>()
  for (const p of s.planes) if (p.status === 'reserve') reservesByBase.set(p.base, (reservesByBase.get(p.base) ?? 0) + 1)
  // How many flying planes per base a reserve there could take over (range, runway, passenger or freighter).
  const spares = s.planes.filter((p) => p.status === 'reserve')
  const coverage = new Map<string, { ok: number; all: number }>()
  for (const p of s.planes) {
    if (p.status !== 'active' || p.schedule.length === 0 || !reservesByBase.has(p.base)) continue
    const c = coverage.get(p.base) ?? { ok: 0, all: 0 }
    c.all++
    if (pickReserve(s, p, spares)) c.ok++
    coverage.set(p.base, c)
  }
  if (s.planes.length === 0) return <p className="muted">{t('fleet.empty')}</p>
  return (
    <div>
      <FamiliesCard />
      {deliveries.length > 0 && (
        <div className="card">
          <h4>{t('fleet.agenda')}</h4>
          <table className="agenda">
            <tbody>
              {deliveries.map((p) => (
                <tr key={p.id}>
                  <td>{date(p.statusUntil)}</td>
                  <td><b>{p.reg}</b> {aircraft(p.typeId).name}</td>
                  <td className="muted">{t('fleet.inDays', { n: p.statusUntil - s.day })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <LeasesEnding />
      <ReplaceTool />
      <div className="card">
        <h4>{t('fleet.reserves')}</h4>
        {reservesByBase.size === 0 ? (
          <p className="muted small">{t('fleet.noReserves')}</p>
        ) : (
          <div className="row wrap">
            {[...reservesByBase].map(([b, n]) => (
              <span key={b} className="chip">
                {b}: {n}
                {coverage.get(b) && <span className={coverage.get(b)!.ok < coverage.get(b)!.all ? 'bad' : 'muted'}> · {t('fleet.covers', { ok: coverage.get(b)!.ok, all: coverage.get(b)!.all })}</span>}
              </span>
            ))}
          </div>
        )}
        <p className="muted small">{t('fleet.reserveHelp')}</p>
        <ReserveAdviser />
      </div>
      <div className="seg wrap">
        {(['all', 'active', 'reserve', 'delivery', 'service'] as FleetFilter[]).map((f) => (
          <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
            {t('fleet.filter.' + f)} ({s.planes.filter((p) => inFilter(p, f) && byType(p)).length})
          </button>
        ))}
      </div>
      <div className="row wrap">
        <select value={maker} onChange={(e) => { setMaker(e.target.value); setTypeId('') }}>
          <option value="">{t('fleet.allMakers')}</option>
          {makers.map((m) => <option key={m} value={m}>{m} ({s.planes.filter((p) => aircraft(p.typeId).maker === m).length})</option>)}
        </select>
        <select value={typeId} onChange={(e) => setTypeId(e.target.value)}>
          <option value="">{t('fleet.allTypes')}</option>
          {typesOfMaker.map((a) => <option key={a.id} value={a.id}>{a.name} ({s.planes.filter((p) => p.typeId === a.id).length})</option>)}
        </select>
        <PlaneSortSelect value={sortBy} onChange={setSortBy} />
      </div>
      <div className="list">
        {sortPlanes(s, s.planes.filter((p) => inFilter(p, filter) && byType(p)), sortBy).map((p) => (
          <PlaneCard key={p.id} p={p} open={focus === p.id} onToggle={() => onFocus(focus === p.id ? null : p.id)} />
        ))}
      </div>
    </div>
  )
}

function PlaneCard({ p, open, onToggle }: { p: Plane; open: boolean; onToggle: () => void }) {
  const { s, t, money, date, act } = useRunningGame()
  const { setRange } = useUi()
  const type = aircraft(p.typeId)
  const hours = planeHoursPerWeek(s, p)
  const [reg, setRegInput] = useState(p.reg)
  const conv = type.convert && !isFreighter(p) ? conversionInfo(s, p, yearOf(s), planeAgeYears(s, p)) : null
  useEffect(() => {
    if (open) setRange({ iata: p.base, km: type.range, label: type.name })
  }, [open, p.base, type, setRange])
  return (
    <div className={'card plane ' + p.status}>
      <button className="card-head" onClick={onToggle}>
        <span>
          <PlaneThumb typeId={p.typeId} sub={p.sub} special={p.special} width={56} /> <b>{p.reg}</b> {type.name} <SubBadge show={!!p.sub} />
        </span>
        <span className="muted small">
          {t('fleet.status.' + p.status, { date: date(p.statusUntil) })} · {t('fleet.use')} {pct(hours / 168)} · {t('fleet.condition')} {Math.round(p.condition)}%
        </span>
      </button>
      {open && (
        <div className="card-body">
          <div className="plane-top">
            <AircraftPhoto type={type} />
            <div className="facts">
              <span>{t('fleet.age')}: {planeAgeYears(s, p).toFixed(1)} {t('fleet.years')}</span>
              <span>{t('fleet.condition')}: {Math.round(p.condition)}%</span>
              <span>{t('fleet.base')}: {p.base}</span>
              <span>{p.owned ? t('fleet.owned') : t('fleet.leased') + ' ' + money(p.leaseMonthly) + '/m'}</span>
              <span>{t('market.range')}: {type.range.toLocaleString()} km</span>
            </div>
          </div>
          {p.status === 'delivery' && <div className="alert info small">{t('fleet.prePlan', { date: date(p.statusUntil) })}</div>}
          <PlaneContract p={p} />
          <div className="row">
            <label className="inline">
              {t('fleet.reg')}
              <input value={reg} onChange={(e) => setRegInput(e.target.value.toUpperCase())} className="reg" />
            </label>
            <button disabled={reg === p.reg} onClick={() => act((g) => setReg(g, p.id, reg))}>{t('fleet.saveReg')}</button>
          </div>
          {isFreighter(p) ? (
            <p className="small">{t('cargo.payload')}: <b>{tonnes(flightCargoKg(p, 1000))}</b>{specialLevel(p) > 0 && <> · ⭐ {t(specialLevel(p) === 2 ? 'cargo.special2' : 'cargo.special1')}</>}</p>
          ) : (
            <>
              <PlaneProduct p={p} />
              {type.hold ? <p className="muted small">{t('cargo.bellyPlane', { kg: tonnes(flightCargoKg(p, 1000)) })}</p> : null}
            </>
          )}
          <Turnaround p={p} />
          <h4>{t('fleet.schedule')}</h4>
          <p className="muted small">{t('fleet.hours', { h: hours.toFixed(0) })}</p>
          <div className="bar"><div style={{ width: pct(Math.min(1, hours / 168)) }} /></div>
          {p.schedule.map((a) => {
            const r = s.routes.find((x) => x.id === a.routeId)
            if (!r) return null
            const max = maxExtraWeekly(s, p, r) + a.weekly
            return (
              <div key={a.routeId} className="row">
                <span className="grow">{r.from} ⇄ {r.to} <span className="muted small">{(() => { const b = routeBlockHours(type, r, null); return hm(b.out) + ' / ' + hm(b.back) })()}</span></span>
                <NumInput className="num" min={0} max={max} value={a.weekly} onChange={(n) => act((g) => assign(g, p.id, r.id, n))} />
                <span className="muted small">/{t('fleet.wk')} · {t('fleet.max', { n: max })}</span>
              </div>
            )
          })}
          {p.status !== 'reserve' && <AssignRow p={p} />}
          {conv && conv.problem && conv.problem !== 'err.alreadyFreighter' && (
            <p className="muted small">{t('cargo.convertNo')}: {t(conv.problem, { year: type.convert?.from ?? 0 })}</p>
          )}
          <PlaneRetrofits p={p} />
          <div className="buttons">
            {p.status === 'reserve' ? (
              <button onClick={() => act((g) => setReserve(g, p.id, false))}>{t('fleet.endReserve')}</button>
            ) : (
              <button disabled={p.status !== 'active'} onClick={() => act((g) => setReserve(g, p.id, true))}>{t('fleet.makeReserve')}</button>
            )}
            <button onClick={() => act((g) => startCheck(g, p.id))}>{t('fleet.check', { cost: money(checkCost(s, p)) })}</button>
            {conv && !conv.problem && (
              <button onClick={() => act((g) => convertPlane(g, p.id))}>{t('cargo.convert', { cost: money(conv.cost) })}</button>
            )}
            <button className="danger" onClick={() => act((g) => sellPlane(g, p.id))}>
              {p.owned ? t('fleet.sell', { value: money(p.value * 0.9) }) : t('fleet.return', { fee: money(p.leaseMonthly * 3) })}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Turnaround({ p }: { p: Plane }) {
  const { s, t, act } = useRunningGame()
  const type = aircraft(p.typeId)
  const std = standardTurnaround(type)
  const min = minTurnaround(type)
  const [v, setV] = useState(p.turnaround)
  const preview = { ...p, turnaround: v }
  const firstA = p.schedule[0]
  const first = firstA && s.routes.find((r) => r.id === firstA.routeId)
  const maxNow = first ? maxExtraWeekly(s, preview, first) + firstA.weekly : null
  return (
    <div className="card inset">
      <h4>{t('fleet.turnaround')}</h4>
      <p className="muted small">{t('fleet.turnaroundHelp', { std, min })}</p>
      <div className="row">
        <input type="range" min={min} max={Math.max(std * 2, 120)} step={5} value={v} onChange={(e) => setV(Number(e.target.value))} className="grow" />
        <b>{v} min</b>
      </div>
      <div className="facts small">
        <span>{t('fleet.delay')}: <b className={delayChance(s, p, v) > 0.2 ? 'bad' : ''}>{pct(delayChance(s, p, v))}</b></span>
        {first && maxNow !== null && <span>{t('fleet.maxOnRoute', { route: first.from + '-' + first.to, n: maxNow })}</span>}
        {v < std && <span className="bad">{t('fleet.belowStd')}</span>}
      </div>
      <button disabled={v === p.turnaround} onClick={() => act((g) => setTurnaround(g, p.id, v))}>{t('fleet.saveTurnaround')}</button>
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
      <NumInput className="num" min={1} value={weekly} onChange={setWeekly} />
      {r && <button className="link" onClick={() => setWeekly(max)}>{t('fleet.max', { n: max })}</button>}
      <button className="primary" disabled={!r} onClick={() => r && act((g) => assign(g, p.id, r.id, weekly))}>
        {t('fleet.assign')}
      </button>
    </div>
  )
}

// ---------------- Maintenance ----------------

export function Maintenance() {
  const { s, t, money, act } = useRunningGame()
  const counts = countByFamily(s)
  const year = yearFrac(s)
  const fams = [...counts.entries()].sort((a, b) => b[1] - a[1])
  const [sortBy, setSortBy] = usePlaneSort('maintenance', 'condLow')
  const worn = sortPlanes(s, s.planes.filter((p) => p.status !== 'delivery'), sortBy)
  const fixed = (f: string) => { const x = familyFixedPerDay(s, f); return x.maint + x.crew }
  const totalBase = fams.reduce((v, [f]) => v + fixed(f), 0)
  const typesOf = (f: string) => [...new Set(s.planes.filter((p) => p.status !== 'delivery' && familyOfType(p.typeId) === f).map((p) => p.typeId))]
  return (
    <div>
      <p className="muted">{t('mnt.help')}</p>
      {s.agents.maintenance ? <MaintThreshold /> : <p className="muted small">{t('mnt.noAgent')}</p>}
      {fams.length === 0 ? (
        <p className="muted">{t('fleet.empty')}</p>
      ) : (
        <table className="fin" data-help="families">
          <thead>
            <tr><th>{t('fam.family')}</th><th>#</th><th>{t('mnt.base')}</th><th>{t('mnt.perHour')}</th><th>{t('fam.maintDisc')}</th><th>{t('fam.crewDisc')}</th></tr>
          </thead>
          <tbody>
            {fams.map(([f, n]) => {
              const ids = typesOf(f)
              const d = familyMaintDiscount(n)
              const c = familyCrewDiscount(n)
              const avgHour = ids.reduce((v, id) => v + maintPerHour(aircraft(id), year), 0) / Math.max(1, ids.length)
              return (
                <tr key={f}>
                  <td>{f}<div className="muted small">{ids.map((id) => aircraft(id).name).join(', ')}</div></td>
                  <td>{n}</td>
                  <td>{money(fixed(f))}</td>
                  <td>{money(avgHour * (1 - d))}</td>
                  <td className={d > 0 ? 'good' : 'muted'}>{pct(d)}</td>
                  <td className={c > 0 ? 'good' : 'muted'}>{pct(c)}</td>
                </tr>
              )
            })}
            <tr className="total"><td>{t('mnt.totalBase')}</td><td></td><td>{money(totalBase)}</td><td></td><td></td><td></td></tr>
          </tbody>
        </table>
      )}
      <p className="muted small">{t('mnt.ageNote')}</p>
      <div className="row spread">
        <h4>{t('mnt.condition')}</h4>
        <PlaneSortSelect value={sortBy} onChange={setSortBy} />
      </div>
      <div className="list">
        {worn.map((p) => (
          <div key={p.id} className="row">
            <span className="grow"><b>{p.reg}</b> {aircraft(p.typeId).name} <span className="muted small">{planeAgeYears(s, p).toFixed(1)} {t('fleet.years')}</span></span>
            <span className="muted small">{t('fleet.use')} {pct(planeHoursPerWeek(s, p) / 168)}</span>
            <span className={p.condition < 50 ? 'bad' : ''}>{Math.round(p.condition)}%</span>
            <button disabled={p.status === 'check'} onClick={() => act((g) => startCheck(g, p.id))}>{t('mnt.check', { cost: money(checkCost(s, p)) })}</button>
          </div>
        ))}
      </div>
    </div>
  )
}

// ---------------- Routes ----------------

type RouteStatus = 'all' | 'loss' | 'low' | 'full' | 'idle' | 'rivals'
type RouteSort = 'name' | 'profit' | 'load' | 'distance' | 'pax'
const CONTINENTS = ['EU', 'NA', 'SA', 'AS', 'AF', 'OC']

export function Routes({ focus, onFocus }: { focus: string | null; onFocus: (id: string | null) => void }) {
  const { s, t, act } = useRunningGame()
  const [q, setQ] = useState('')
  const [base, setBase] = useState('')
  const [cont, setCont] = useState('')
  const [type, setType] = useState('')
  const [status, setStatus] = useState<RouteStatus>('all')
  const [sort, setSort] = useState<RouteSort>('name')
  const [armed, setArmed] = useState(false)
  const flying = useMemo(() => {
    const m = new Map<string, Set<string>>()
    for (const p of s.planes) for (const a of p.schedule) {
      if (!m.has(a.routeId)) m.set(a.routeId, new Set())
      m.get(a.routeId)!.add(p.typeId)
    }
    return m
  }, [s.planes, s.day])
  const types = [...new Set(s.planes.map((p) => p.typeId))].map(aircraft).sort((a, b) => a.name.localeCompare(b.name))
  const load = (r: Route) => (r.stats.seats ? r.stats.pax / r.stats.seats : 0)
  const list = s.routes.filter((r) => {
    const far = r.from === base ? r.to : r.from
    if (q) {
      const needle = q.toLowerCase()
      const hit = [r.from, r.to, airport(r.from).city, airport(r.to).city].some((x) => x.toLowerCase().includes(needle))
      if (!hit) return false
    }
    if (base && r.from !== base && r.to !== base) return false
    if (cont && airport(far).continent !== cont && airport(r.to).continent !== cont) return false
    if (type && !flying.get(r.id)?.has(type)) return false
    if (status === 'loss' && r.stats.revenue >= r.stats.cost) return false
    if (status === 'low' && !(r.stats.seats > 0 && load(r) < 0.6)) return false
    if (status === 'full' && !(load(r) > 0.95)) return false
    if (status === 'idle' && flying.has(r.id)) return false
    if (status === 'rivals' && rivalsOn(s, r.from, r.to).length === 0) return false
    return true
  })
  const profit = (r: Route) => r.stats.revenue - r.stats.cost
  list.sort((a, b) =>
    sort === 'profit' ? profit(b) - profit(a) : sort === 'load' ? load(b) - load(a) : sort === 'distance' ? b.distance - a.distance
      : sort === 'pax' ? b.stats.pax - a.stats.pax : (a.from + a.to).localeCompare(b.from + b.to))
  return (
    <div>
      <OpenRoute onOpened={(id) => { onFocus(id); setQ(''); setStatus('all') }} />
      {s.routes.length === 0 && <p className="muted">{t('route.empty')}</p>}
      {s.routes.length > 0 && (
        <div className="card filters">
          <div className="row wrap">
            <input placeholder={t('route.search')} value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="small" onClick={() => { if (!armed) { setArmed(true); setTimeout(() => setArmed(false), 4000) } else { setArmed(false); act((g) => resetPrices(g)) } }}>{t(armed ? 'route.resetAllSure' : 'route.resetAll')}</button>
            {s.bases.length > 1 && (
              <select value={base} onChange={(e) => setBase(e.target.value)}>
                <option value="">{t('route.allBases')}</option>
                {s.bases.map((b) => <option key={b.iata} value={b.iata}>{b.iata}</option>)}
              </select>
            )}
            <select value={cont} onChange={(e) => setCont(e.target.value)}>
              <option value="">{t('route.allContinents')}</option>
              {CONTINENTS.map((c) => <option key={c} value={c}>{t('cont.' + c)}</option>)}
            </select>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">{t('route.allTypes')}</option>
              {types.map((ty) => <option key={ty.id} value={ty.id}>{ty.name}</option>)}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value as RouteSort)}>
              {(['name', 'profit', 'load', 'pax', 'distance'] as RouteSort[]).map((k) => <option key={k} value={k}>{t('route.sort.' + k)}</option>)}
            </select>
          </div>
          <div className="seg wrap">
            {(['all', 'loss', 'low', 'full', 'idle', 'rivals'] as RouteStatus[]).map((k) => (
              <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{t('route.status.' + k)}</button>
            ))}
          </div>
          <p className="muted small">{t('route.shown', { n: list.length, total: s.routes.length })}</p>
        </div>
      )}
      <div className="list">
        {list.map((r) => (
          <RouteCard key={r.id} r={r} open={focus === r.id} onToggle={() => onFocus(focus === r.id ? null : r.id)} />
        ))}
      </div>
    </div>
  )
}

function OpenRoute({ presetTo, onOpened }: { presetTo?: string; onOpened?: (id: string) => void }) {
  const { s, t, act } = useRunningGame()
  const { range, setRange } = useUi()
  const [from, setFrom] = useState(s.bases[0]?.iata ?? '')
  const [to, setTo] = useState(presetTo ?? '')
  const fleetTypes = [...new Set(s.planes.map((p) => p.typeId))].map(aircraft)
  const dist = to && from && to !== from ? Math.round(distKm(from, to)) : null
  const rights = to && from && to !== from ? routeRightsProblem(s, from, to) : null
  const [forSub, setForSub] = useState(false)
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
        {dist !== null && <span className="muted">{dist.toLocaleString()} km</span>}
        <button className="primary" disabled={!to || !!rights} onClick={() => {
          let id = ''
          if (act((g) => { id = openRoute(g, from, to, forSub && subReady(g)).id })) {
            setTo(presetTo ?? '')
            onOpened?.(id)
          }
        }}>
          {t('route.open')}
        </button>
        {s.subsidiary && subReady(s) && (
          <label className="inline small">
            <input type="checkbox" checked={forSub} onChange={(e) => setForSub(e.target.checked)} /> {t('sub.forSub', { name: s.subsidiary.name })}
          </label>
        )}
      </div>
      {rights && <div className="alert warn small">{t(rights.key, rights.params)}</div>}
      {to && from && to !== from && !rights && <DemandBox from={from} to={to} />}
      {fleetTypes.length > 0 && (
        <div className="row wrap small">
          <span className="muted">{t('route.showRange')}:</span>
          {fleetTypes.map((ty) => {
            const on = range?.iata === from && range.label === ty.name
            const ok = dist === null || ty.range >= dist
            return (
              <button key={ty.id} className={'chip' + (on ? ' on' : '') + (ok ? '' : ' bad')} onClick={() => setRange(on ? null : { iata: from, km: ty.range, label: ty.name })}>
                {ty.name} {dist !== null ? (ok ? '✓' : '✗') : ''}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function RouteCard({ r, open, onToggle }: { r: Route; open: boolean; onToggle: () => void }) {
  const { s, t, money, act, lang } = useRunningGame()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [open])
  const [prices, setP] = useState(r.prices)
  const agentPrices = !!s.agents.price && !r.manualPrice
  const rivals = rivalsOn(s, r.from, r.to)
  const [cargoP, setCargoP] = useState(Number(routeCargoRate(s, r).toFixed(2)))
  const load = r.stats.seats ? r.stats.pax / r.stats.seats : 0
  const profit = r.stats.revenue - r.stats.cost
  const planes = s.planes.filter((p) => p.schedule.some((a) => a.routeId === r.id))
  const byClass = r.stats.classes ?? {}
  const classLoads = CLASSES.flatMap((c) => { const x = byClass[c]; return x && x.seats > 0 ? [[c, x.pax / x.seats] as const] : [] })
  const nf = (v: number) => v.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB')
  return (
    <div className="card" ref={ref}>
      <button className="card-head" onClick={onToggle}>
        <span>
          <b>{r.from} ⇄ {r.to}</b> <SubBadge show={!!r.sub} /> <span className="muted small">{r.distance} km</span>
        </span>
        <span className={'small ' + (profit < 0 ? 'bad' : 'good')}>
          {t('route.load')} {pct(load)}{classLoads.length > 1 && <span className="muted"> ({classLoads.map(([c, v]) => `${t('cls.short.' + c)} ${pct(v)}`).join(' · ')})</span>} · {money(profit)}
        </span>
      </button>
      {open && (
        <div className="card-body">
          <div className="facts">
            <span>{airport(r.from).city} → {airport(r.to).city}</span>
            <span>{t('route.load')}: {pct(load)} ({Math.round(r.stats.pax)}/{Math.round(r.stats.seats)})</span>
            <span>{t('route.ontime')}: {pct(r.stats.onTime)}</span>
            <span>{t('route.profit')}: {money(profit)}</span>
            {r.stats.service !== undefined && <span>{t('route.service')}: {Math.round(r.stats.service * 100)}</span>}
            {(r.stats.transfer ?? 0) > 0 && <span>{t('route.transfer')}: {Math.round(r.stats.transfer ?? 0)}</span>}
            {(r.stats.missed ?? 0) >= 0.5 && (
              <span className="bad" title={t('route.missedHelp')}>
                {t('route.missed')}: {Math.round(r.stats.missed ?? 0)}
                {r.stats.missedHow && (
                  <span className="muted">
                    {' '}({t('route.missedHow', { same: Math.round(r.stats.missedHow.sameDay), hotel: Math.round(r.stats.missedHow.hotel), other: Math.round(r.stats.missedHow.other) })}
                    {r.stats.missedHow.eu >= 0.5 ? ', ' + t('route.missedEu', { n: Math.round(r.stats.missedHow.eu) }) : ''} · {money(r.stats.missedHow.vouchers + r.stats.missedHow.hotels + r.stats.missedHow.rebooking + r.stats.missedHow.euComp)})
                  </span>
                )}
              </span>
            )}
            {rivals.length > 0 && <span>{t('route.rivals')}: {rivals.map((x) => `${rivalName(x.ai)} ${x.weekly}/${t('fleet.wk')}`).join(', ')}</span>}
            {r.stats.market && r.stats.market.total > 0 && (
              <span>
                {(() => {
                  const f = fuzzy(s, r.from, r.to, r.stats.market.total)
                  return f.error <= 0.05 ? t('route.market', { n: f.mid.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB') }) : t('route.marketRange', { lo: f.lo.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB'), hi: f.hi.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB') })
                })()} · {t('route.marketYou', { n: Math.round(r.stats.market.you) })}
                {researchLevel(s) >= 2 && r.stats.market.rivals.map((m) => {
                  const ai = s.ai.find((a) => a.id === m.id)
                  return ai ? ` · ${rivalName(ai)} ~${fuzzy(s, r.from, r.to, m.pax).mid.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB')}` : ''
                })}
              </span>
            )}
            {(r.stats.cargoCap ?? 0) > 0 && <span>{t('route.cargo')}: {tonnes(r.stats.cargo ?? 0)} / {tonnes(r.stats.cargoCap ?? 0)} · {money(r.stats.cargoRevenue ?? 0)}{(r.stats.cargoSpecial ?? 0) > 0 && <> · ⭐ {t('cargo.specialRoute', { kg: tonnes(r.stats.cargoSpecial ?? 0) })}</>}</span>}
          </div>
          {CLASSES.some((c) => byClass[c]) && (
            <table className="agenda small class-table">
              <caption className="muted small">{t('route.clsCaption')}</caption>
              <tbody>
                <tr>
                  <td />
                  <td className="muted">{t('route.clsSeats')}</td>
                  <td className="muted">{t('route.clsPax')}</td>
                  <td className="muted">{t('route.load')}</td>
                  <td className="muted">{t('route.clsMarket')}</td>
                </tr>
                {CLASSES.filter((c) => byClass[c]).map((c) => {
                  const x = byClass[c]! // both directions; shown per direction like the demand box below
                  const f = fuzzy(s, r.from, r.to, x.market / 2, c)
                  const full = x.seats > 0 && x.pax / x.seats >= 0.98
                  return (
                    <tr key={c}>
                      <td>{t('cls.' + c)}</td>
                      <td>{x.seats > 0 ? Math.round(x.seats / 2) : '–'}</td>
                      <td>{x.seats > 0 ? Math.round(x.pax / 2) : '–'}</td>
                      <td className={full ? 'good' : ''}>{x.seats > 0 ? pct(x.pax / x.seats) : '–'}</td>
                      <td>{rangeText(f, nf)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          {r.stats.snow && (
            <p className="small snow-line">
              ❄ {t(r.stats.snow.cancelled >= 0.5 ? 'route.snowCancel' : 'route.snowDelay', { city: airport(r.stats.snow.at).city, pct: Math.round(r.stats.snow.level * 100), n: Math.round(r.stats.snow.cancelled) })}
            </p>
          )}
          {planes.length > 0 && (() => {
            const b = routeBlockHours(aircraft(planes[0].typeId), r, monthOf(s.day))
            return (
              <p className="muted small">
                🌬 {t('route.wind', { out: hm(b.out), back: hm(b.back) })}{showersOnRoute(s, r) > 0 ? ' · ⛈ ' + t('route.itcz') : ''}
              </p>
            )
          })()}
          <DemandBox from={r.from} to={r.to} />
          <h4>{t('route.planes')}</h4>
          {planes.length === 0 ? (
            <p className="muted small">{t('route.none')}</p>
          ) : (
            planes.map((p) => {
              const a = p.schedule.find((x) => x.routeId === r.id)!
              const max = maxExtraWeekly(s, p, r) + a.weekly
              return (
                <div key={p.id} className="row">
                  <span className="grow"><b>{p.reg}</b> {aircraft(p.typeId).name}{p.status === 'delivery' ? ' ⏳' : ''} <PlaneThumb typeId={p.typeId} sub={p.sub} special={p.special} /></span>
                  <NumInput className="num" min={0} max={max} value={a.weekly} onChange={(n) => act((g) => assign(g, p.id, r.id, n))} />
                  <span className="muted small">/{t('fleet.wk')} · {t('fleet.max', { n: max })}</span>
                </div>
              )
            })
          )}
          <AssignToRoute r={r} />
          <h4>{t('route.prices')}</h4>
          {s.agents.price && (
            <label className="map-toggle inline">
              <input type="checkbox" checked={!r.manualPrice} onChange={(e) => { const on = e.target.checked; if (!on) setP(r.prices); act((g) => setManualPrice(g, r.id, !on)) }} /> {t('route.byPriceAgent')}
            </label>
          )}
          <div className="grid4">
            {CLASSES.map((k) => (
              <label key={k}>
                {t('cls.' + k)}
                {agentPrices ? (
                  <b className="price-agent">{money(r.prices[k])}{r.stats.ratio?.[k] !== undefined ? <span className="muted small"> · {t('route.wantPct', { pct: Math.round(r.stats.ratio[k]! * 100) })}</span> : null}</b>
                ) : (
                  <NumInput min={1} value={prices[k]} onChange={(n) => setP({ ...prices, [k]: n })} />
                )}
                <span className="muted small">{t('route.suggested', { p: money(refFare(s, r.distance, k, r.from, r.to)) })}</span>
              </label>
            ))}
          </div>
          <div className="row wrap">
            <label className="inline">
              {t('route.cargoPrice')}
              <NumInput className="num" min={0.01} step={0.05} int={false} value={cargoP} onChange={setCargoP} />
            </label>
            <span className="muted small">{t('route.suggested', { p: rate(refCargoRate(s, r.distance)) })}/kg</span>
          </div>
          <div className="buttons">
            <button onClick={() => act((g) => { if (!agentPrices) setPrices(g, r.id, prices); setCargoPrice(g, r.id, cargoP) })}>{t('route.save')}</button>
            {!agentPrices && <button onClick={() => setP({ Y: refFare(s, r.distance, 'Y', r.from, r.to), W: refFare(s, r.distance, 'W', r.from, r.to), J: refFare(s, r.distance, 'J', r.from, r.to), F: refFare(s, r.distance, 'F', r.from, r.to) })}>{t('route.toSuggested')}</button>}
            <button className="danger" onClick={() => act((g) => closeRoute(g, r.id))}>{t('route.close')}</button>
          </div>
        </div>
      )}
    </div>
  )
}

function AssignToRoute({ r }: { r: Route }) {
  const { s, t, act } = useRunningGame()
  const [planeId, setPlaneId] = useState('')
  const [weekly, setWeekly] = useState(7)
  const candidates = s.planes.filter((p) => p.status !== 'reserve' && !p.schedule.some((a) => a.routeId === r.id))
  const p = s.planes.find((x) => x.id === planeId)
  const max = p ? maxExtraWeekly(s, p, r) : 0
  const study = researchLevel(s) ? { result: demandEstimate(s, r.from, r.to).market } : undefined
  return (
    <div className="row wrap">
      <select value={planeId} onChange={(e) => setPlaneId(e.target.value)}>
        <option value="">{t('route.pickPlane')}</option>
        {candidates.map((x) => {
          const problem = routeProblem(s, x, r)
          const free = maxExtraWeekly(s, x, r)
          return (
            <option key={x.id} value={x.id} disabled={!!problem || free === 0}>
              {x.reg} {aircraft(x.typeId).name} {problem ? '– ' + t(problem) : `(${t('fleet.max', { n: free })})`}{x.status === 'delivery' ? ' ⏳' : ''}
            </option>
          )
        })}
      </select>
      <NumInput className="num" min={1} value={weekly} onChange={setWeekly} />
      {p && <button className="link" onClick={() => setWeekly(max)}>{t('fleet.max', { n: max })}</button>}
      <button className="primary" disabled={!p} onClick={() => p && act((g) => assign(g, p.id, r.id, weekly))}>{t('fleet.assign')}</button>
      {p && study && (() => {
        const n = isFreighter(p) ? fillableCargoWeekly(s, r, p, max) : fillableWeekly(s, study, r, p.config.cabin, max)
        return (
          <p className="small full">
            🔎 {n > 0 ? t('res.fill', { n, type: aircraft(p.typeId).name }) : t('res.fillNone', { type: aircraft(p.typeId).name })}
            {n > 0 && n !== weekly && <> <button className="link" onClick={() => setWeekly(n)}>{t('res.fillUse', { n })}</button></>}
          </p>
        )
      })()}
    </div>
  )
}

// ---------------- Market ----------------

export function Market() {
  const { s, t, lang, money, act } = useRunningGame()
  const { setRange } = useUi()
  const [tab, setTab] = useState<'new' | 'used'>('new')
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<'pax' | 'cargo'>('pax')
  const [base, setBase] = useState(s.bases[0]?.iata ?? '')
  const [minRange, setMinRange] = useState('')
  const [maxRunway, setMaxRunway] = useState('')
  const [fitsBase, setFitsBase] = useState(false)
  const [maker, setMaker] = useState('')
  const year = yearOf(s)
  const baseRunway = base ? effectiveRunway(s, airport(base)) : 0
  const passes = (a: AircraftType) =>
    (!minRange || a.range >= Number(minRange)) && (!maxRunway || a.runway <= Number(maxRunway)) && (!fitsBase || a.runway <= baseRunway) && (!maker || a.maker === maker)
  const list = useMemo(
    () => AIRCRAFT.filter((a) => availableNew(a, year) && !!a.freighter === (kind === 'cargo') && (!q || a.name.toLowerCase().includes(q.toLowerCase())) && passes(a)).sort((a, b) => a.seats - b.seats || (a.payload ?? 0) - (b.payload ?? 0)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [year, q, kind, minRange, maxRunway, fitsBase, baseRunway, maker],
  )
  // Manufacturers on offer in the current tab (new: this year + pax/cargo; used: what's on the used market), with counts
  const makerPool: AircraftType[] =
    tab === 'new' ? AIRCRAFT.filter((a) => availableNew(a, year) && !!a.freighter === (kind === 'cargo')) : s.usedMarket.map((o) => aircraft(o.typeId))
  const makerCounts = new Map<string, number>()
  for (const a of makerPool) makerCounts.set(a.maker, (makerCounts.get(a.maker) ?? 0) + 1)
  const makers = [...makerCounts.keys()].sort((a, b) => a.localeCompare(b))
  const filters = (
    <div className="row wrap market-filters">
      <label className="inline">
        {t('market.maker')}
        <select value={maker} onChange={(e) => setMaker(e.target.value)}>
          <option value="">{t('fleet.allMakers')}</option>
          {maker && !makerCounts.has(maker) && <option value={maker}>{maker} (0)</option>}
          {makers.map((m) => <option key={m} value={m}>{m} ({makerCounts.get(m)})</option>)}
        </select>
      </label>
      <label className="inline">
        {t('market.minRange')}
        <input type="number" min={0} step={500} value={minRange} placeholder="km" onChange={(e) => setMinRange(e.target.value)} style={{ width: 90 }} />
      </label>
      <label className="inline">
        {t('market.maxRunway')}
        <input type="number" min={0} step={100} value={maxRunway} placeholder="m" onChange={(e) => setMaxRunway(e.target.value)} style={{ width: 90 }} />
      </label>
      <label className="inline">
        <input type="checkbox" checked={fitsBase} onChange={(e) => setFitsBase(e.target.checked)} />
        {t('market.fitsBase', { iata: base, m: baseRunway.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB') })}
      </label>
    </div>
  )
  return (
    <div>
      <div className="row wrap">
        <div className="seg">
          <button className={tab === 'new' ? 'on' : ''} onClick={() => setTab('new')}>{t('market.new')}</button>
          <button className={tab === 'used' ? 'on' : ''} onClick={() => setTab('used')}>{t('market.used')} ({s.usedMarket.length})</button>
        </div>
        <label className="inline">
          {t('market.base')}
          <select value={base} onChange={(e) => setBase(e.target.value)}>
            {s.bases.map((b) => <option key={b.iata}>{b.iata}</option>)}
          </select>
        </label>
      </div>
      {s.firstPlaneDeal && <div className="alert info">{t('market.deal', { p: money(firstPlaneCap(s)), type: starterType(s.foundedYear ?? s.settings.startYear).name, seats: firstDealMaxSeats(s) })}</div>}
      {tab === 'new' && (
        <>
          <div className="seg">
            <button className={kind === 'pax' ? 'on' : ''} onClick={() => setKind('pax')}>{t('market.pax')}</button>
            <button className={kind === 'cargo' ? 'on' : ''} onClick={() => setKind('cargo')}>{t('market.cargo')}</button>
          </div>
          {kind === 'cargo' && !s.cargoDivision && <div className="alert warn small">{t('market.cargoNeedDivision')}</div>}
          <input placeholder={t('market.filter')} value={q} onChange={(e) => setQ(e.target.value)} className="full" />
          {filters}
          <p className="muted small">{t('market.deliveryHelp')}</p>
          <div className="market-grid">
            {list.map((a) => (
              <TypeCard key={a.id} a={a} base={base} onRange={() => setRange({ iata: base, km: a.range, label: a.name })} />
            ))}
          </div>
        </>
      )}
      {tab === 'used' && (
        <>
          {s.usedMarket.length === 0 && <p className="muted">{t('market.usedClosed', { n: Math.max(0, USED_MARKET_FROM_DAY - s.day) })}</p>}
          {s.usedMarket.length > 0 && filters}
          <div className="market-grid">
            {s.usedMarket.filter((o) => passes(aircraft(o.typeId))).map((o) => {
              const a = aircraft(o.typeId)
              return (
                <div key={o.id} className="card type">
                  <AircraftPhoto type={a} width={220} />
                  <div className="row spread">
                    <b>{a.name}</b>
                    <span className="muted small">{t('market.age', { n: Math.round((s.day - o.builtDay) / 365) })} · {o.condition}%</span>
                  </div>
                  <div className="facts small">
                    {a.freighter ? <span>{t('cargo.payload')} {tonnes(a.payload ?? 0)}</span> : <span>{a.seats} {t('market.seats')}</span>}
                    <span>{t('market.range')} {a.range.toLocaleString()} km</span>
                    <span>{t('market.runway')} {a.runway} m</span>
                    <span className="muted">{t('market.new')}: {money(newPrice(a, yearFrac(s)))}</span>
                  </div>
                  <button className="primary" onClick={() => act((g) => { buyUsed(g, o.id, base) })}>{t('market.buy', { p: money(o.price) })}</button>
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

function TypeCard({ a, base, onRange }: { a: AircraftType; base: string; onRange: () => void }) {
  const { s, t, money, act, date } = useRunningGame()
  const templates = s.templates.filter((x) => x.typeId === a.id)
  const [tpl, setTpl] = useState('')
  const [count, setCount] = useState(1)
  const sched = orderSchedule(s, a.id, count)
  const days = sched[0]
  const busy = lineBusyUntil(s, a.id)
  const disc = bulkDiscount(count)
  const [forSub, setForSub] = useState(false)
  const toSub = forSub && !!s.subsidiary && subReady(s)
  return (
    <div className="card type">
      <AircraftPhoto type={a} width={220} />
      <div className="row spread">
        <b>{a.name} <PlaneThumb typeId={a.id} sub={toSub} width={60} /></b>
        <span className="muted small">{a.maker}</span>
      </div>
      <div className="facts small">
        {a.freighter ? <span>{t('cargo.payload')} {tonnes(a.payload ?? 0)} · {a.volume ?? 0} m³</span> : <span>{a.seats} {t('market.seats')}</span>}
        {typeSpecialLevel(a) > 0 && <span>⭐ {t(typeSpecialLevel(a) === 2 ? 'cargo.special2' : 'cargo.special1')}</span>}
        <span>{t('market.range')} {a.range.toLocaleString()} km</span>
        <span>{a.speed} km/h</span>
        {!a.freighter && a.hold ? <span>{t('market.belly', { kg: tonnes(bellyKg(a, a.seats, 1000)) })}</span> : null}
        <span>{t('market.runway')} {a.runway} m</span>
        <span>{t('market.fuel')} {a.fuel.toLocaleString()} kg/h</span>
      </div>
      {a.note && <p className="muted small">{a.note}</p>}
      <p className="small">
        <span className="chip">{t(isWidebody(a) ? 'market.wide' : isSmallAircraft(a) ? 'market.small' : 'market.narrow')}</span>{' '}
        {count > 1
          ? t('market.deliverySeries', { first: days, gap: deliveryPace(a).gap, last: sched[sched.length - 1] })
          : days === 0 ? t('market.now') : t('market.deliveryIn', { n: days })}
      </p>
      {busy !== undefined && busy > s.day && <p className="muted small">⏳ {t('market.lineBusy', { line: productionLine(a), date: date(busy) })}</p>}
      {templates.length > 0 && (
        <select value={tpl} onChange={(e) => setTpl(e.target.value)}>
          <option value="">{t('cfg.noTemplate')}</option>
          {templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      )}
      <div className="row">
        <label className="inline" title={t('market.discountHelp')}>
          {t('market.count')}
          <NumInput className="num" min={1} max={30} value={count} onChange={setCount} />
        </label>
        {disc > 0 && <span className="chip good">{t('market.discount', { pct: pct(disc), n: count })}</span>}
      </div>
      {count > 1 && <p className="small">{t('market.total', { p: money(orderTotal(s, a.id, count)) })}</p>}
      <FamilyNote typeId={a.id} />
      {s.subsidiary && subReady(s) && (
        <label className="inline small">
          <input type="checkbox" checked={forSub} onChange={(e) => setForSub(e.target.checked)} /> {t('sub.forSub', { name: s.subsidiary.name })}
        </label>
      )}
      <div className="buttons">
        <button className="primary" onClick={() => act((g) => { if (toSub) subOrder(g, a.id, base, false, tpl || undefined, count); else buyNew(g, a.id, base, tpl || undefined, count) })}>
          {t('market.buy', { p: money(count > 1 ? orderTotal(s, a.id, count) : buyPrice(s, a.id) + familyEntryFor(s, a.id)) })}
        </button>
        <button onClick={() => act((g) => { if (toSub) subOrder(g, a.id, base, true, tpl || undefined, count); else leaseNew(g, a.id, base, tpl || undefined, count) })}>
          {t('market.lease', { p: money(leaseMonthly(s, a.id) * (1 - disc) * count) })}
        </button>
        <button className="link" onClick={onRange}>{t('market.showRange')}</button>
      </div>
      {(() => {
        const prepay = leasePrepay(s, a.id, count)
        const entry = familyEntryFor(s, a.id)
        return (
          <p className={'small ' + (prepay + entry > s.cash ? 'bad' : 'muted')}>
            {t('market.leasePrepay', { n: LEASE_PREPAY_MONTHS, p: money(prepay) })}
            {entry > 0 && <> {t('market.leaseWithEntry', { entry: money(entry), total: money(prepay + entry) })}</>}
          </p>
        )
      })()}
    </div>
  )
}

/** Short overview of the fleet families with their discounts. */
function FamiliesCard() {
  const { s, t } = useRunningGame()
  const fams = [...countByFamily(s).entries()].sort((a, b) => b[1] - a[1])
  if (!fams.length) return null
  return (
    <div className="card" data-help="families">
      <h4>{t('fam.title')}</h4>
      <p className="muted small">{t('fam.summary', { n: fams.length })}</p>
      <div className="facts small">
        {fams.map(([f, n]) => {
          const d = familyMaintDiscount(n)
          return <span key={f} className={'chip' + (d >= 0.15 ? ' good' : '')}>{f} ×{n}{d > 0 ? ` · −${Math.round(d * 100)}%` : ''}</span>
        })}
      </div>
    </div>
  )
}

/** Whether buying this type brings a new fleet family (with its one-off entry cost). */
export function FamilyNote({ typeId }: { typeId: string }) {
  const { s, t, money } = useRunningGame()
  const family = familyOfType(typeId)
  const cost = familyEntryFor(s, typeId)
  if (cost > 0) return <p className="small alert warn">🎓 {t('fam.entry', { family, cost: money(cost) })}</p>
  if (!s.planes.length && !s.families?.length) return <p className="small muted">🎓 {t('fam.first', { family })}</p>
  return <p className="small muted">🎓 {t('fam.known', { family })}</p>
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

/** Winter service at a base: de-icing and snow clearing. */
function WinterCard({ iata }: { iata: string }) {
  const { s, t, money, date, act } = useRunningGame()
  const b = baseOf(s, iata)
  if (!b) return null
  const snow = snowAtAirport(s, iata)
  const work = blockingWork(b, 'winter')
  return (
    <div className="card inset">
      <h4>{t('winter.title')}</h4>
      {b.winter ? (
        <p className="good">{t('winter.have', { earned: money(b.winterEarned ?? 0) })}</p>
      ) : s.sharedWorks?.[iata]?.winter ? (
        <p>{t('winter.other', { name: s.sharedWorks[iata].winter!, pct: Math.round((1 - WINTER_LEFT) * 100) })}</p>
      ) : s.sharedWorks?.[iata]?.building?.includes('winter') ? (
        <p className="muted">{t('winter.otherBuilding')}</p>
      ) : work?.kind === 'winter' ? (
        <p>{t('ap.upgradeBusy', { date: date(work.readyDay) })}</p>
      ) : (
        <button disabled={!!work} onClick={() => act((g) => startUpgrade(g, iata, 'winter'))}>
          {t('winter.build', { cost: money(upgradeCost(s, 'winter', iata)), yearly: money(winterYearly(s, iata)), months: Math.round(WINTER_DAYS / 30.4) })}
        </button>
      )}
      <p className="muted small">{t('winter.help', { pct: Math.round((1 - WINTER_LEFT) * 100), n: Math.round(otherDepartures(s, iata) + playerDepartures(s, iata)) })}</p>
      {snow > 0.02 && <p className="small">❄ {t('winter.today', { pct: Math.round(snow * 100), v: money(b.winter ? winterIncome(s, iata) : 0) })}</p>}
    </div>
  )
}

function AirportCard({ iata }: { iata: string }) {
  const { s, t, money, date, act } = useRunningGame()
  const a = airport(iata)
  const b = baseOf(s, iata)
  const runwayWork = b && blockingWork(b, 'extraRunway')
  const buildingWork = b && blockingWork(b, 'hub')
  const baseRights = b ? null : baseProblem(s, iata)
  return (
    <div className="card">
      <h3>{a.iata} · {a.city}</h3>
      <p className="muted">{a.name} ({a.country}) · {t('ap.size.' + a.size)}</p>
      <EventNote s={s} iata={iata} />
      <div className="facts">
        <span>{t('ap.runway')}: {effectiveRunway(s, a)} m</span>
        <span>{t('ap.slots')}: {slotsUsed(s, iata)} {t('ap.used')} / {slotsAt(s, a)}</span>
        <span>{t('ap.gateFee')}: {money(gateFee(s, a, 150) * gateFactor(s, iata))}{b?.terminal ? ' (' + t('ap.ownTerminal') + ')' : ''}</span>
      </div>
      {s.sharedWorks?.[iata]?.runwayOwner && <p className="small muted">🛬 {t('ap.sharedRunway', { name: s.sharedWorks[iata].runwayOwner! })}</p>}
      <AirportMap iata={iata} />
      {b ? (
        <>
          <p className="good">{t('ap.isBase')}</p>
          {worksOf(b).map((w) => (
            <p key={w.kind}>🚧 {t('ap.work.' + w.kind)}: {t('ap.workReady', { date: date(w.readyDay) })}</p>
          ))}
          {!(runwayWork && (buildingWork || b.terminal)) && (
            <div className="buttons">
              {!runwayWork && <button onClick={() => act((g) => startUpgrade(g, iata, 'runway'))}>{t('ap.upgradeRunway', { cost: money(upgradeCost(s, 'runway', iata)) })}</button>}
              {!runwayWork && <button onClick={() => act((g) => startUpgrade(g, iata, 'extraRunway'))}>{t('ap.upgradeExtra', { cost: money(upgradeCost(s, 'extraRunway', iata)) })}</button>}
              {!b.terminal && !buildingWork && <button onClick={() => act((g) => startUpgrade(g, iata, 'terminal'))}>{t('ap.upgradeTerminal', { cost: money(upgradeCost(s, 'terminal', iata)) })}</button>}
            </div>
          )}
          <p className="muted small">{t('ap.worksHelp')}</p>
          <div className="card inset">
            <h4>{t('ap.hub')}</h4>
            {b.hub ? (
              <p className="good">{t('ap.isHub')}</p>
            ) : buildingWork?.kind === 'hub' ? null : deliveredCount(s) < HUB_MIN_PLANES ? (
              <p className="muted">{t('ap.hubNeed', { n: HUB_MIN_PLANES, have: deliveredCount(s) })}</p>
            ) : (
              <button className="primary" disabled={!!buildingWork} onClick={() => act((g) => startUpgrade(g, iata, 'hub'))}>{t('ap.buildHub', { cost: money(upgradeCost(s, 'hub', iata)) })}</button>
            )}
            <p className="muted small">{t('ap.hubHelp')}</p>
            {b.hub && (
              <label className="connect-time">
                {t('ap.connectTime')}
                <select value={connectTimeOf(b)} onChange={(e) => act((g) => setConnectTime(g, iata, Number(e.target.value)))}>
                  {CONNECT_TIMES.map((m) => (
                    <option key={m} value={m}>{t('ap.connectOpt.' + m)}</option>
                  ))}
                </select>
                <span className="muted small">{t('ap.connectHelp')}</span>
              </label>
            )}
          </div>
          <div className="card inset">
            <h4>{t('ap.lounge')}</h4>
            <p>{(b.lounge ?? 0) > 0 ? t('ap.loungeLevel.' + b.lounge) : t('ap.noLounge')}</p>
            {(b.lounge ?? 0) < 3 && buildingWork?.kind !== 'lounge' && (
              <button disabled={!!buildingWork} onClick={() => act((g) => startUpgrade(g, iata, 'lounge'))}>
                {t((b.lounge ?? 0) > 0 ? 'ap.loungeUp' : 'ap.loungeBuild', { size: t('ap.loungeSize.' + ((b.lounge ?? 0) + 1)), cost: money(upgradeCost(s, 'lounge', iata)) })}
              </button>
            )}
            <p className="muted small">{t('ap.loungeHelp')}</p>
          </div>
          <WinterCard iata={iata} />
          <CleaningCard iata={iata} />
          <BaseFacilities iata={iata} />
        </>
      ) : (
        <>
          {baseRights ? (
            <div className="alert warn small">{t(baseRights.key, baseRights.params)}</div>
          ) : (
            <button onClick={() => act((g) => openBase(g, iata))}>{t('ap.openBase', { cost: money(baseCost(s, iata)) })}</button>
          )}
          <OpenRoute key={iata} presetTo={iata} />
        </>
      )}
    </div>
  )
}

// ---------------- News ----------------

export function News() {
  const { s, t, date } = useRunningGame()
  const [scope, setScope] = useState<'world' | 'own'>('world')
  const items = s.news.filter((n) => (n.scope ?? 'own') === scope)
  return (
    <div>
      <div className="seg">
        <button className={scope === 'world' ? 'on' : ''} onClick={() => setScope('world')}>{t('news.world')}</button>
        <button className={scope === 'own' ? 'on' : ''} onClick={() => setScope('own')}>{t('news.own')}</button>
      </div>
      <ul className="news">
        {items.map((n, i) => (
          <li key={i}>
            <span className="muted small">{date(n.day)}</span> {t(n.key, n.params)}
            {typeof n.params?.until === 'number' && <span className={n.params.until >= s.day ? 'muted small' : 'muted small strike'}> {t(n.params.until >= s.day ? 'news.until' : 'news.ended', { date: date(n.params.until) })}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------------- Finance ----------------

export function Finance() {
  const { s, t, money, act } = useRunningGame()
  const m = sumLedger(s.ledger.slice(-30))
  const rows: [string, number][] = [
    ['fin.revenue', m.revenue], ['fin.cargoRevenue', m.cargoRevenue], ['fin.allianceIncome', m.allianceIncome], ['fin.facilityIncome', m.facilityIncome], ['fin.onboardSales', m.onboardSales], ['fin.pointsSales', m.pointsSales], ['fin.fuel', -m.fuel], ['fin.maintenance', -m.maintenance], ['fin.crew', -m.crew],
    ['fin.service', -m.service], ['fin.gates', -m.gates], ['fin.fees', -m.fees], ['fin.compensation', -m.compensation], ['fin.connections', -m.connections], ['fin.agents', -m.agents], ['fin.marketing', -m.marketing], ['fin.loyalty', -m.loyalty], ['fin.lounges', -m.lounges], ['fin.cargoCosts', -m.cargoCosts], ['fin.alliance', -m.alliance], ['fin.facilities', -m.facilities], ['fin.cleaning', -m.cleaning], ['fin.sales', -m.sales], ['fin.leases', -m.leases],
    ['fin.overhead', -m.overhead], ['fin.interest', -m.interest], ['fin.tax', -m.tax],
  ]
  return (
    <div>
      <h4>{t('fin.last30')}</h4>
      <table className="fin">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}><td>{t(k, { n: staffCount(s).toLocaleString() })}</td><td className={v < 0 ? 'bad' : ''}>{money(v)}</td></tr>
          ))}
          <tr className="total"><td>{t('fin.result')}</td><td className={m.result < 0 ? 'bad' : 'good'}>{money(m.result)}</td></tr>
        </tbody>
      </table>
      <CashChart />
      <Investments />
      <StaffCard />
      <FuelPanel />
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
  const vals = days.map((d) => ledgerIncome(d) - ledgerCosts(d))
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
