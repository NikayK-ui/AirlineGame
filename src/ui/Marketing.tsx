import { useState } from 'react'
import { useRunningGame } from '../game'
import { airport } from '../engine/data'
import { CAMPAIGN_DAYS, CAMPAIGN_KINDS, EVENT, EVENT_SIZES, MEGA_PER_YEAR, TIER_SHARE, campaignCost, campaignProblem, eventAirports, loyaltyLaunchCost, loyaltyStrength, repeatFactor } from '../engine/marketing'
import { launchLoyalty, startCampaign } from '../engine/actions'
import type { CampaignKind, EventSize } from '../engine/types'
import { LiveryCard } from './Livery'

const pct = (v: number) => Math.round(v * 100) + '%'

export function Marketing() {
  return (
    <div>
      <LiveryCard />
      <Campaigns />
      <LoyaltyCard />
    </div>
  )
}

function Campaigns() {
  const { s, t, money, date, act } = useRunningGame()
  const [kind, setKind] = useState<CampaignKind>('route')
  const [routeId, setRouteId] = useState('')
  const [country, setCountry] = useState('')
  const [eventAt, setEventAt] = useState('')
  const [size, setSize] = useState<EventSize>('small')
  const countries = [...new Set(s.routes.flatMap((r) => [airport(r.from).country, airport(r.to).country]))].sort()
  const needsRoute = kind === 'route' || kind === 'opening'
  const target = needsRoute ? routeId || undefined : kind === 'region' ? country || undefined : kind === 'event' ? eventAt || undefined : undefined
  const problem = campaignProblem(s, kind, target, size)
  const rf = kind === 'event' ? 1 : repeatFactor(s, kind, target)
  const routeName = (id?: string) => {
    const r = s.routes.find((x) => x.id === id)
    return r ? `${r.from} ⇄ ${r.to}` : ''
  }
  return (
    <div className="card">
      <h4>{t('mkt.campaigns')}</h4>
      <p className="muted small">{t('mkt.intro')}</p>
      <div className="seg wrap">
        {CAMPAIGN_KINDS.map((k) => (
          <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{t('mkt.kind.' + k)}</button>
        ))}
      </div>
      <p className="small">{t('mkt.desc.' + kind, { days: CAMPAIGN_DAYS[kind] })}</p>
      {kind === 'event' && (
        <>
          <div className="seg wrap">
            {EVENT_SIZES.map((k) => (
              <button key={k} className={size === k ? 'on' : ''} onClick={() => setSize(k)}>{t('mkt.event.' + k)}</button>
            ))}
          </div>
          <p className="small">
            {t('mkt.eventSize', { pct: Math.round(EVENT[size].effect * 100), days: EVENT[size].days })}
            {size === 'mega' && ' ' + t('mkt.megaLimit', { n: MEGA_PER_YEAR })}
          </p>
        </>
      )}
      <div className="row wrap">
        {needsRoute && (
          <select value={routeId} onChange={(e) => setRouteId(e.target.value)}>
            <option value="">{t('mkt.pickRoute')}</option>
            {s.routes
              .filter((r) => kind === 'route' || s.day - r.openedDay <= 60)
              .map((r) => <option key={r.id} value={r.id}>{r.from} ⇄ {r.to}</option>)}
          </select>
        )}
        {kind === 'region' && (
          <select value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="">{t('mkt.pickCountry')}</option>
            {countries.map((c) => <option key={c} value={c}>{t('mkt.country', { country: c })}</option>)}
          </select>
        )}
        {kind === 'event' && (
          <select value={eventAt} onChange={(e) => setEventAt(e.target.value)}>
            <option value="">{t('mkt.pickAirport')}</option>
            {eventAirports(s).map((i) => <option key={i} value={i}>{i} · {airport(i).city}</option>)}
          </select>
        )}
        <button className="primary" disabled={!!problem} onClick={() => act((g) => startCampaign(g, kind, target, kind === 'event' ? size : undefined))}>
          {t('mkt.start', { p: money(campaignCost(s, kind, target, size)) })}
        </button>
      </div>
      {rf < 1 && <p className="small bad">{t('mkt.repeat', { pct: pct(rf) })}</p>}
      {problem && target && <p className="small bad">{t(problem, { n: MEGA_PER_YEAR })}</p>}
      {s.campaigns.length > 0 && (
        <table className="fin small">
          <tbody>
            {s.campaigns.map((c) => (
              <tr key={c.id}>
                <td>
                  <b>{c.kind === 'event' ? t('mkt.event.' + (c.size ?? 'small')) : t('mkt.kind.' + c.kind)}</b>{' '}
                  {c.kind === 'event' && c.target ? `${c.target} · ${airport(c.target).city}` : c.kind === 'region' && c.target ? t('mkt.country', { country: c.target }) : routeName(c.target)}
                  {c.byAgent && <span className="muted small"> · {t('mkt.byAgent')}</span>}
                </td>
                <td className="muted">{c.endDay > s.day ? t('fuel.until', { date: date(c.endDay) }) : t('fuel.ended')}</td>
                <td>{money(c.cost)}</td>
                <td className="good">
                  {c.kind === 'event' ? t('mkt.eventEffect', { pct: Math.round(c.effect * 100) }) : c.kind === 'brand' || c.kind === 'sponsor' ? t('mkt.repEffect', { n: c.effect.toFixed(1) }) : t('mkt.paxEffect', { n: Math.round(c.extraPax).toLocaleString() })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function LoyaltyCard() {
  const { s, t, money, date, act } = useRunningGame()
  const [name, setName] = useState(s.settings.airlineName + ' Miles')
  const l = s.loyalty
  if (!l) {
    return (
      <div className="card">
        <h4>{t('loy.title')}</h4>
        <p className="small">{t('loy.intro')}</p>
        <div className="row wrap">
          <input value={name} onChange={(e) => setName(e.target.value)} className="grow" />
          <button className="primary" onClick={() => act((g) => launchLoyalty(g, name))}>{t('loy.launch', { p: money(loyaltyLaunchCost(s)) })}</button>
        </div>
      </div>
    )
  }
  const last = s.ledger.slice(-30)
  const cost = last.reduce((v, d) => v + (d.loyalty ?? 0), 0)
  const income = last.reduce((v, d) => v + (d.pointsSales ?? 0), 0)
  const strength = loyaltyStrength(s)
  return (
    <div className="card">
      <h4>{l.name}</h4>
      <p className="muted small">{t('loy.since', { date: date(l.startedDay) })}</p>
      <div className="facts">
        <span>{t('loy.members')}: <b>{Math.round(l.members).toLocaleString()}</b></span>
        <span>{t('loy.strength')}: <b>{pct(strength)}</b></span>
        <span>{t('loy.cost30')}: <b className="bad">{money(cost)}</b></span>
        <span>{t('loy.income30')}: <b className="good">{money(income)}</b></span>
      </div>
      <div className="row wrap small">
        {(Object.keys(TIER_SHARE) as (keyof typeof TIER_SHARE)[]).map((k) => (
          <span key={k} className="chip">{t('loy.tier.' + k)}: {Math.round(l.members * TIER_SHARE[k]).toLocaleString()}</span>
        ))}
      </div>
      <p className="muted small">{t('loy.help')}</p>
    </div>
  )
}
