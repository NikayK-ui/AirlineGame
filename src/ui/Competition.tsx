import { aiStars } from '../engine/stars'
import { Stars } from './Stars'
import { useState } from 'react'
import { useRunningGame } from '../game'
import { airport } from '../engine/data'
import {
  ALLIANCE_MIN_PLANES, ALLIANCE_MIN_REP, CODESHARE_MIN_PLANES, FEE_PER_MEMBER, FOUND_MIN_PLANES, FOUND_MIN_REP, allianceDailyFee, allianceDailyIncome,
  allianceFoundCost, allianceJoinCost, allianceProblem, codeshareCost, codeshareProblem, foundProblem, homeRival, inviteProblem,
  maxCodeshares, membersOf, partnerIds, rivalName, rivalsOn,
  ME,
} from '../engine/ai'
import {
  deliveredCount, endCodeshare, expelFromAlliance, foundAlliance, inviteToAlliance, joinAlliance, leaveAlliance, renameAlliance, setAllianceFee,
  setAllianceRule, signCodeshare,
} from '../engine/actions'
import { money2020 } from '../engine/economy'
import type { AIAirline, AITier } from '../engine/types'
import { useUi } from './uiState'

const pct = (v: number) => Math.round(v * 100) + '%'

export function Competition() {
  return (
    <div>
      <AllianceCard />
      <CodeshareCard />
      <Contested />
      <Airlines />
    </div>
  )
}

function AllianceCard() {
  const { s, t, money, date, act } = useRunningGame()
  const have = deliveredCount(s)
  const [name, setName] = useState(s.settings.airlineName + ' Alliance')
  const mine = s.playerAlliance ? s.alliances.find((a) => a.id === s.playerAlliance!.id) : null
  if (mine && mine.leader === ME(s)) return <LeaderCard />
  const rivals = s.alliances.filter((a) => a.leader !== ME(s))
  const found = foundProblem(s, have)
  return (
    <div className="card">
      <h4>{t('comp.alliances')}</h4>
      {mine ? (
        <p className="good">{t('comp.member', { name: mine.name, date: date(s.playerAlliance!.since), fee: money(allianceDailyFee(s) * 365) })}</p>
      ) : (
        <p className="small">{t('comp.allianceHelp', { n: ALLIANCE_MIN_PLANES, rep: ALLIANCE_MIN_REP })}</p>
      )}
      {rivals.map((al) => {
        const members = membersOf(s, al.id)
        const leader = s.ai.find((a) => a.id === al.leader)
        const problem = allianceProblem(s, al.id, have)
        const isMine = mine?.id === al.id
        return (
          <div key={al.id} className={'card inset' + (isMine ? ' on' : '')}>
            <div className="row spread">
              <b style={{ color: al.color }}>{al.name}</b>
              {isMine ? (
                <button className="danger" onClick={() => act((g) => leaveAlliance(g))}>{t('comp.leave')}</button>
              ) : problem ? (
                <span className="muted small">{t(problem, { n: ALLIANCE_MIN_PLANES, rep: ALLIANCE_MIN_REP, have })}</span>
              ) : (
                <button className="primary" onClick={() => act((g) => joinAlliance(g, al.id))}>{t('comp.join', { cost: money(allianceJoinCost(s)) })}</button>
              )}
            </div>
            <p className="small">
              {leader && <>{t('comp.leader')}: <b>{rivalName(leader)}</b> · </>}
              {members.filter((m) => m.id !== al.leader).map((m) => `${rivalName(m)} (${m.hub})`).join(' · ') || (leader ? '' : t('comp.noMembers'))}
            </p>
          </div>
        )
      })}
      <p className="muted small">{t('comp.allianceEffect')}</p>
      {!mine && (
        <div className="card inset">
          <h4>{t('comp.found')}</h4>
          <p className="small">{t('comp.foundHelp', { n: FOUND_MIN_PLANES, rep: FOUND_MIN_REP })}</p>
          {found ? (
            <p className="muted small">{t(found, { n: FOUND_MIN_PLANES, rep: FOUND_MIN_REP, have })}</p>
          ) : (
            <div className="row wrap">
              <input value={name} onChange={(e) => setName(e.target.value)} />
              <button className="primary" onClick={() => act((g) => foundAlliance(g, name))}>{t('comp.foundButton', { cost: money(allianceFoundCost(s)) })}</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function LeaderCard() {
  const { s, t, money, date, act } = useRunningGame()
  const al = s.alliances.find((a) => a.leader === ME(s))!
  const [name, setName] = useState(al.name)
  const have = deliveredCount(s)
  const members = membersOf(s, al.id)
  const candidates = s.ai.filter((a) => !a.alliance).sort((a, b) => tierRank(a.tier) - tierRank(b.tier) || b.routes.length - a.routes.length)
  return (
    <div className="card">
      <h4>{t('comp.yourAlliance')}</h4>
      <p className="good">{t('comp.leaderOf', { name: al.name, date: date(s.playerAlliance!.since) })}</p>
      <div className="row wrap">
        <input value={name} onChange={(e) => setName(e.target.value)} />
        <button disabled={name === al.name} onClick={() => act((g) => renameAlliance(g, name))}>{t('comp.rename')}</button>
      </div>
      <h4>{t('comp.decisions')}</h4>
      <div className="row wrap">
        <label className="inline">
          {t('comp.fee')}
          <select value={al.fee ?? 'normal'} onChange={(e) => act((g) => setAllianceFee(g, e.target.value as 'low' | 'normal' | 'high'))}>
            {(['low', 'normal', 'high'] as const).map((f) => (
              <option key={f} value={f}>{t('comp.fee.' + f, { p: money(money2020(s, FEE_PER_MEMBER[f])) })}</option>
            ))}
          </select>
        </label>
        <label className="inline">
          {t('comp.rule')}
          <select value={al.rule ?? 'free'} onChange={(e) => act((g) => setAllianceRule(g, e.target.value as 'free' | 'noCompete'))}>
            <option value="free">{t('comp.rule.free')}</option>
            <option value="noCompete">{t('comp.rule.noCompete')}</option>
          </select>
        </label>
      </div>
      <p className="muted small">{t('comp.decisionsHelp')}</p>
      <p className="small">{t('comp.income', { p: money(allianceDailyIncome(s) * 365) })}</p>
      <h4>{t('comp.members')} ({members.length})</h4>
      {members.length === 0 && <p className="muted small">{t('comp.noMembers')}</p>}
      {members.map((m) => (
        <div key={m.id} className="row">
          <span className="grow"><span className="dot" style={{ background: m.color }} /> <b>{rivalName(m)}</b> <span className="muted small">{m.hub} · {t('comp.tier.' + m.tier)}</span></span>
          <button className="danger" onClick={() => act((g) => expelFromAlliance(g, m.id))}>{t('comp.expel')}</button>
        </div>
      ))}
      <h4>{t('comp.invite')}</h4>
      <p className="muted small">{t('comp.inviteHelp')}</p>
      {candidates.map((c) => {
        const problem = inviteProblem(s, c.id, have)
        return (
          <div key={c.id} className="row">
            <span className="grow"><b>{rivalName(c)}</b> <span className="muted small">{c.hub} · {t('comp.tier.' + c.tier)}{c.lowCost ? ' · ' + t('comp.lowCost') : ''}</span></span>
            {problem ? <span className="muted small">{t(problem)}</span> : <button onClick={() => act((g) => inviteToAlliance(g, c.id))}>{t('comp.inviteButton')}</button>}
          </div>
        )
      })}
      <button className="danger" onClick={() => act((g) => leaveAlliance(g))}>{t('comp.leaveOwn')}</button>
    </div>
  )
}

function tierRank(t: AITier) {
  return t === 'major' ? 0 : t === 'mid' ? 1 : 2
}

function CodeshareCard() {
  const { s, t, date, act } = useRunningGame()
  return (
    <div className="card">
      <h4>{t('comp.codeshares')}</h4>
      <p className="small">{t('comp.codeshareHelp', { n: CODESHARE_MIN_PLANES, max: maxCodeshares(s) })}</p>
      {s.codeshares.length === 0 ? (
        <p className="muted small">{t('comp.noCodeshares')}</p>
      ) : (
        s.codeshares.map((c) => {
          const ai = s.ai.find((a) => a.id === c.aiId)
          if (!ai) return null
          return (
            <div key={c.aiId} className="row">
              <span className="grow"><b>{rivalName(ai)}</b> <span className="muted small">{ai.hub} · {t('comp.since', { date: date(c.since) })}</span></span>
              <button className="danger" onClick={() => act((g) => endCodeshare(g, ai.id))}>{t('comp.endCodeshare')}</button>
            </div>
          )
        })
      )}
    </div>
  )
}

function Contested() {
  const { s, t } = useRunningGame()
  const partners = partnerIds(s)
  const contested = s.routes
    .map((r) => {
      // Your share of the travellers the airlines on this route carried today.
      const m = r.stats.market
      const all = m ? m.you + m.rivals.reduce((v, x) => v + x.pax, 0) : 0
      return { r, rivals: rivalsOn(s, r.from, r.to), f: all > 0 ? m!.you / all : 1 }
    })
    .filter((x) => x.rivals.length > 0)
    .sort((a, b) => a.f - b.f)
  return (
    <div className="card">
      <h4>{t('comp.contested')}</h4>
      <p className="muted small">{t('comp.warHelp')}</p>
      {contested.length === 0 ? (
        <p className="muted small">{t('comp.noContested')}</p>
      ) : (
        <table className="agenda">
          <tbody>
            {contested.map(({ r, rivals, f }) => (
              <tr key={r.id}>
                <td><b>{r.from} ⇄ {r.to}</b></td>
                <td className="small">
                  {rivals.map((x) => (
                    <div key={x.ai.id}>
                      {rivalName(x.ai)} {x.weekly}/{t('fleet.wk')} · {t('comp.fare', { pct: pct(x.fare) })}
                      {partners.has(x.ai.id) ? <span className="good"> · {t('comp.partner')}</span> : x.lossMonths > 0 ? <span className="bad"> · {t('comp.losing', { n: x.lossMonths })}</span> : null}
                    </div>
                  ))}
                </td>
                <td className={f < 0.5 ? 'bad' : 'muted'}>{t('comp.yourShare', { pct: pct(f) })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

/** Computer airlines plus other players; a player with several bases is one entry, with all bases and routes. */
function airlinesAndPlayers(all: AIAirline[]): AIAirline[] {
  const out: AIAirline[] = []
  const players = new Map<string, AIAirline>()
  for (const a of all) {
    if (!a.human) {
      out.push(a)
      continue
    }
    const p = players.get(a.human)
    if (!p) {
      const copy = { ...a, routes: [...a.routes] }
      players.set(a.human, copy)
      out.push(copy)
    } else {
      p.hub += ' ' + a.hub
      p.routes.push(...a.routes)
    }
  }
  return out
}

function Airlines() {
  const { s, t } = useRunningGame()
  const [tier, setTier] = useState<AITier | 'all'>('all')
  const [open, setOpen] = useState<string | null>(null)
  const partners = partnerIds(s)
  const rival = homeRival(s)
  const all = airlinesAndPlayers(s.ai)
  const list = all.filter((a) => tier === 'all' || a.tier === tier).sort((a, b) => tierRank(a.tier) - tierRank(b.tier) || b.routes.length - a.routes.length)
  const nPlayers = all.filter((a) => a.human).length
  return (
    <div className="card">
      <h4>{t('comp.airlines')} ({all.length})</h4>
      <p className="muted small">{t('comp.intro')}{nPlayers > 0 && ' ' + t('comp.playersIntro', { n: nPlayers })}</p>
      <div className="seg">
        {(['all', 'major', 'mid', 'small'] as const).map((k) => (
          <button key={k} className={tier === k ? 'on' : ''} onClick={() => setTier(k)}>
            {k === 'all' ? t('fleet.filter.all') : t('comp.tier.' + k)} ({all.filter((a) => k === 'all' || a.tier === k).length})
          </button>
        ))}
      </div>
      {list.map((ai) => (
        <AICard key={ai.id} ai={ai} open={open === ai.id} onToggle={() => setOpen(open === ai.id ? null : ai.id)} partner={partners.has(ai.id)} isRival={rival?.id === ai.id} />
      ))}
    </div>
  )
}

function AICard({ ai, open, onToggle, partner, isRival }: { ai: AIAirline; open: boolean; onToggle: () => void; partner: boolean; isRival: boolean }) {
  const { s, t, money, date, act } = useRunningGame()
  const { focusAirline, setFocusAirline, openProfile } = useUi()
  const problem = codeshareProblem(s, ai.id, deliveredCount(s))
  const weekly = ai.routes.reduce((v, r) => v + r.weekly, 0)
  const alliance = s.alliances.find((a) => a.id === ai.alliance)
  return (
    <div className="card inset">
      <button className="card-head" onClick={onToggle}>
        <span>
          <span className="dot" style={{ background: ai.color }} /> <b>{rivalName(ai)}</b> <span className="muted small">{ai.human ? ai.hub : ai.hub + ' · ' + airport(ai.hub).city}</span>
        </span>
        <span className="small">
          {ai.human && <span className="chip">👤 {t('comp.player')}</span>}
          <span className="chip">{t('comp.tier.' + ai.tier)}</span>
          <Stars value={aiStars(ai)} title={t('rank.stars')} />
          {ai.lowCost && <span className="chip">{t('comp.lowCost')}</span>}
          {isRival && <span className="chip bad">{t('comp.homeRival')}</span>}
          {partner && <span className="chip good">{t('comp.partner')}</span>} {alliance?.name ?? t('comp.unaligned')}
        </span>
      </button>
      {open && (
        <div className="card-body">
          <div className="facts small">
            <span>{t('comp.routes')}: {ai.routes.length}</span>
            <span>{t('comp.flightsWeek')}: {weekly}</span>
            {ai.human ? <span>{t('comp.fleet')}: {ai.fleet ?? 0}</span> : <span>{t('comp.strength')}: {pct(ai.strength)}</span>}
            {!ai.human && <span>{t('comp.cash')}: {money(ai.cash)}</span>}
            {ai.monthProfit !== undefined && <span className={ai.monthProfit < 0 ? 'bad' : 'good'}>{t('comp.monthProfit')}: {money(ai.monthProfit)}</span>}
            {ai.founded > 0 && <span>{t('comp.founded', { date: date(ai.founded) })}</span>}
          </div>
          <div className="buttons">
            <button className="primary" onClick={() => openProfile(ai.human ? 'u:' + ai.human : ai.id)}>{t('prof.view')}</button>
            <button className="link" onClick={() => setFocusAirline(focusAirline === ai.id ? null : ai.id)}>{t(focusAirline === ai.id ? 'comp.hideOnMap' : 'comp.showOnMap')}</button>
          </div>
          <p className="small">{[...ai.routes].sort((a, b) => a.to.localeCompare(b.to)).map((r) => `${r.to}${r.lossMonths > 0 ? '↓' : ''}`).join(' · ')}</p>
          {!partner && (problem ? (
            <p className="muted small">{t('comp.noCodeshare')}: {t(problem, { n: CODESHARE_MIN_PLANES, have: deliveredCount(s) })}</p>
          ) : (
            <button onClick={() => act((g) => signCodeshare(g, ai.id))}>{t('comp.signCodeshare', { cost: money(codeshareCost(s)) })}</button>
          ))}
        </div>
      )}
    </div>
  )
}
