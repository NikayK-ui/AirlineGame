import { useMemo, useState } from 'react'
import { useRunningGame } from '../game'
import { AIRCRAFT, aircraft, availableNew } from '../engine/data'
import {
  EXTEND_YEARS, buyOutLease, buyoutPrice, cancelReplace, extendLease, extendMonthly, leaseMonthly, leasesEnding, orderTotal, planeAgeYears, replacePlanes,
  routeProblem, setLeaseAutoExtend,
} from '../engine/actions'
import { yearOf } from '../engine/economy'
import type { Plane } from '../engine/types'
import { NumInput } from './NumInput'

// ---------- lease contracts and fleet renewal ----------

/** Lease end, buy-out and extension on a plane card. Also shows a planned replacement. */
export function PlaneContract({ p }: { p: Plane }) {
  const { s, t, money, date, act } = useRunningGame()
  const newer = p.replacedBy ? s.planes.find((x) => x.id === p.replacedBy) : undefined
  const older = p.replaces ? s.planes.find((x) => x.id === p.replaces) : undefined
  return (
    <>
      {!p.owned && p.leaseEnd !== undefined && (
        <div className={'lease-box' + (p.leaseEnd - s.day <= 90 ? ' soon' : '')}>
          <div>
            {t('lease.until', { date: date(p.leaseEnd), months: Math.max(0, Math.round((p.leaseEnd - s.day) / 30.4)) })}
            <div className="muted small">{t('lease.help')}</div>
          </div>
          <div className="buttons">
            <button onClick={() => act((g) => buyOutLease(g, p.id))}>{t('lease.buyOut', { cost: money(buyoutPrice(s, p)) })}</button>
            <button onClick={() => act((g) => extendLease(g, p.id))}>{t('lease.extend', { years: EXTEND_YEARS, cost: money(extendMonthly(s, p)) })}</button>
          </div>
        </div>
      )}
      {newer && (
        <div className="alert info small row spread">
          <span>{t('replace.willBe', { reg: newer.reg, type: aircraft(newer.typeId).name, date: date(newer.statusUntil) })}</span>
          <button className="plain-btn" onClick={() => act((g) => cancelReplace(g, p.id))}>{t('replace.cancel')}</button>
        </div>
      )}
      {older && <div className="alert info small">{t('replace.takesOver', { reg: older.reg })}</div>}
    </>
  )
}

/** The leases that end within half a year, with buy-out and extension buttons. */
export function LeasesEnding() {
  const { s, t, money, date, act } = useRunningGame()
  const list = leasesEnding(s, 180)
  const anyLease = s.planes.some((p) => !p.owned)
  if (!anyLease) return null
  const total = list.reduce((v, p) => v + buyoutPrice(s, p), 0)
  return (
    <div className="card">
      <h4>{t('lease.endingTitle', { n: list.length })}</h4>
      <label className="inline small">
        <input type="checkbox" checked={!!s.leaseAutoExtend} onChange={(e) => { const on = e.target.checked; act((g) => setLeaseAutoExtend(g, on)) }} /> {t('lease.autoExtend', { years: EXTEND_YEARS })}
      </label>
      {list.length > 0 && <p className="muted small">{t('lease.endingHelp')}</p>}
      {list.length > 0 && <table className="agenda">
        <tbody>
          {list.map((p) => (
            <tr key={p.id} className={p.leaseEnd! - s.day <= 30 ? 'bad' : ''}>
              <td>{date(p.leaseEnd!)}</td>
              <td><b>{p.reg}</b> {aircraft(p.typeId).name} <span className="muted small">{planeAgeYears(s, p).toFixed(0)} {t('fleet.years')}</span></td>
              <td><button onClick={() => act((g) => buyOutLease(g, p.id))}>{t('lease.buyOutShort', { cost: money(buyoutPrice(s, p)) })}</button></td>
              <td><button onClick={() => act((g) => extendLease(g, p.id))}>{t('lease.extendShort', { years: EXTEND_YEARS })}</button></td>
            </tr>
          ))}
        </tbody>
      </table>}
      {list.length > 1 && (
        <button disabled={total > s.cash} onClick={() => act((g) => { for (const p of list) buyOutLease(g, p.id) })}>{t('lease.buyOutAll', { n: list.length, cost: money(total) })}</button>
      )}
    </div>
  )
}

/** Pick old planes (by type and age) and order new ones that take over their routes on delivery. */
export function ReplaceTool() {
  const { s, t, lang, money, act } = useRunningGame()
  const [open, setOpen] = useState(false)
  const [fromType, setFromType] = useState('')
  const [minAge, setMinAge] = useState(15)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [toType, setToType] = useState('')
  const [lease, setLease] = useState(false)
  const types = [...new Set(s.planes.map((p) => p.typeId))].map((id) => aircraft(id)).sort((a, b) => a.name.localeCompare(b.name))
  const candidates = s.planes
    .filter((p) => p.status !== 'delivery' && !p.replacedBy && (!fromType || p.typeId === fromType) && planeAgeYears(s, p) >= minAge)
    .sort((a, b) => a.builtDay - b.builtDay)
  const chosen = candidates.filter((p) => picked.has(p.id))
  const year = yearOf(s)
  const freighter = chosen.some((p) => p.freighter || aircraft(p.typeId).freighter)
  const newTypes = useMemo(() => AIRCRAFT.filter((a) => availableNew(a, year) && !!a.freighter === freighter).sort((a, b) => a.seats - b.seats || a.name.localeCompare(b.name)), [year, freighter])
  const target = newTypes.find((a) => a.id === toType)
  // Routes the new type cannot fly (range or runway): checked against a stand-in plane of the new type.
  const cannot = target
    ? chosen.reduce((n, p) => n + p.schedule.filter((a) => { const r = s.routes.find((x) => x.id === a.routeId); return r && routeProblem(s, { ...p, typeId: target.id }, r) }).length, 0)
    : 0
  const cost = target ? (lease ? leaseMonthly(s, target.id) * chosen.length : orderTotal(s, target.id, chosen.length)) : 0
  const toggle = (id: string) => setPicked((x) => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n })
  return (
    <div className="card">
      <button className="card-head" onClick={() => setOpen(!open)}>
        <b>{t('replace.title')}</b>
        <span className="muted small">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="card-body">
          <p className="muted small">{t('replace.help')}</p>
          <div className="row wrap">
            <select value={fromType} onChange={(e) => { setFromType(e.target.value); setPicked(new Set()) }}>
              <option value="">{t('fleet.allTypes')}</option>
              {types.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <label className="inline">
              {t('replace.minAge')}
              <NumInput className="num" min={0} max={60} value={minAge} onChange={(n) => { setMinAge(n); setPicked(new Set()) }} />
              {t('fleet.years')}
            </label>
            <button className="plain-btn" onClick={() => setPicked(new Set(candidates.map((p) => p.id)))}>{t('replace.all', { n: candidates.length })}</button>
            <button className="plain-btn" onClick={() => setPicked(new Set())}>{t('replace.none')}</button>
          </div>
          <div className="replace-list">
            {candidates.length === 0 && <p className="muted small">{t('replace.noneFound')}</p>}
            {candidates.map((p) => (
              <label key={p.id} className="replace-item">
                <input type="checkbox" checked={picked.has(p.id)} onChange={() => toggle(p.id)} />
                <b>{p.reg}</b> {aircraft(p.typeId).name}
                <span className="muted small"> · {planeAgeYears(s, p).toFixed(0)} {t('fleet.years')} · {p.base} · {p.owned ? t('fleet.owned') : t('fleet.leased')}</span>
              </label>
            ))}
          </div>
          <div className="row wrap">
            <select value={toType} onChange={(e) => setToType(e.target.value)}>
              <option value="">{t('replace.pickNew')}</option>
              {newTypes.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.seats || a.payload + ' t'} · {a.range.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB')} km</option>)}
            </select>
            <div className="seg">
              <button className={!lease ? 'on' : ''} onClick={() => setLease(false)}>{t('replace.buy')}</button>
              <button className={lease ? 'on' : ''} onClick={() => setLease(true)}>{t('replace.lease')}</button>
            </div>
          </div>
          {target && cannot > 0 && <div className="alert warn small">{t('replace.cannot', { n: cannot })}</div>}
          <button className="primary" disabled={!chosen.length || !target} onClick={() => act((g) => replacePlanes(g, chosen.map((p) => p.id), target!.id, lease))}>
            {t(lease ? 'replace.goLease' : 'replace.goBuy', { n: chosen.length, cost: money(cost) })}
          </button>
        </div>
      )}
    </div>
  )
}
