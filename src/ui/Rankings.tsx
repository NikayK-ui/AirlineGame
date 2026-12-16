import { useUi } from './uiState'
import { MilestonesCard } from './Profile'
import { useState } from 'react'
import { useRunningGame } from '../game'
import { airport } from '../engine/data'
import { companyValue, deliveredCount } from '../engine/actions'
import { distanceKm } from '../engine/geo'
import type { AIAirline, GameState } from '../engine/types'
import { aiStars } from '../engine/stars'
import { rivalName } from '../engine/ai'
import { Stars } from './Stars'
import { lastMonthResult } from '../engine/history'

interface Row {
  id: string
  name: string
  color: string
  hub: string
  me: boolean
  human?: boolean
  pax: number
  fleet: number
  destinations: number
  flights: number
  value: number
  revenue: number
  profit: number
  stars: number
}

/** Rough fleet size of a computer airline from its schedule: block hours per week over ~75 flying hours per aircraft. */
function aiFleet(ai: AIAirline): number {
  const h = airport(ai.hub)
  let hours = 0
  for (const r of ai.routes) {
    const b = airport(r.to)
    hours += r.weekly * 2 * (distanceKm(h.lat, h.lon, b.lat, b.lon) / 780 + 0.6)
  }
  return Math.max(1, Math.round(hours / 75))
}

function rows(s: GameState): Row[] {
  const me: Row = {
    id: 'me', name: s.settings.airlineName, color: '#f08c00', hub: s.settings.homeIata, me: true,
    pax: s.routes.reduce((v, r) => v + r.stats.pax, 0), fleet: deliveredCount(s), destinations: new Set(s.routes.flatMap((r) => [r.from, r.to])).size,
    flights: s.planes.reduce((v, p) => v + p.schedule.reduce((w, a) => w + a.weekly, 0), 0), value: companyValue(s), stars: s.stars ?? 0,
    ...lastMonthResult(s),
  }
  const ai = s.ai.filter((a) => !a.human).map((a) => ({
    id: a.id, name: a.name, color: a.color, hub: a.hub, me: false,
    pax: a.routes.reduce((v, r) => v + (r.pax ?? 0), 0), fleet: aiFleet(a), destinations: a.routes.length + 1,
    flights: a.routes.reduce((v, r) => v + r.weekly, 0), value: Math.max(0, a.cash) + aiFleet(a) * 30e6, stars: aiStars(a),
    revenue: a.monthRevenue ?? 0, profit: a.monthProfit ?? 0,
  }))
  // Another player shows up once per base in s.ai: one row per player here.
  const humans = new Map<string, Row>()
  for (const a of s.ai.filter((x) => x.human)) {
    const r = humans.get(a.human!) ?? { id: a.human!, human: true, name: rivalName(a), color: a.color, hub: a.hub, me: false, pax: 0, fleet: 0, destinations: 0, flights: 0, value: 0, stars: aiStars(a), revenue: 0, profit: 0 }
    r.pax += a.routes.reduce((v, x) => v + (x.pax ?? 0), 0)
    r.fleet = a.fleet ?? r.fleet + aiFleet(a)
    r.destinations += a.routes.length + 1
    r.flights += a.routes.reduce((v, x) => v + x.weekly, 0)
    r.value += aiFleet(a) * 30e6
    // The same whole-airline month figures sit on every base entry of a player.
    r.revenue = a.monthRevenue ?? 0
    r.profit = a.monthProfit ?? 0
    if (!r.hub.split(' ').includes(a.hub)) r.hub += ' ' + a.hub
    humans.set(a.human!, r)
  }
  ai.push(...humans.values())
  return [me, ...ai]
}

const KEYS = ['pax', 'fleet', 'destinations', 'flights', 'revenue', 'profit', 'value', 'stars'] as const
type Key = (typeof KEYS)[number]

export function Rankings() {
  const { s, t, money } = useRunningGame()
  const { openProfile } = useUi()
  const [by, setBy] = useState<Key>('pax')
  const list = rows(s).sort((a, b) => b[by] - a[by])
  const myPos = list.findIndex((r) => r.me) + 1
  const fmt = (r: Row) => (by === 'value' || by === 'revenue' || by === 'profit' ? money(r[by]) : by === 'stars' ? <Stars value={r.stars || undefined} /> : Math.round(r[by]).toLocaleString())
  return (
    <div>
      <div className="card">
        <h4>{t('rank.title')}</h4>
        <div className="row wrap">
          {KEYS.map((k) => {
            const pos = rows(s).sort((a, b) => b[k] - a[k]).findIndex((r) => r.me) + 1
            return <span key={k} className="chip">{t('rank.by.' + k)}: #{pos}</span>
          })}
        </div>
        <p className="muted small">{t('rank.help')}</p>
      </div>
      <MilestonesCard />
      <div className="seg wrap">
        {KEYS.map((k) => <button key={k} className={by === k ? 'on' : ''} onClick={() => setBy(k)}>{t('rank.by.' + k)}</button>)}
      </div>
      <p className="small">{t('rank.you', { pos: myPos, n: list.length })}</p>
      <table className="agenda rank">
        <tbody>
          {list.map((r, i) => (
            <tr key={r.id} className={r.me ? 'me' : ''}>
              <td>{i + 1}</td>
              <td><span className="dot" style={{ background: r.color }} /> <button className="link" onClick={() => openProfile(r.me ? 'me' : r.human ? 'u:' + r.id : r.id)}><b>{r.name}</b></button> <span className="muted small">{r.hub}</span></td>
              <td className="num">{fmt(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
