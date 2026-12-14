import { useState } from 'react'
import { useRunningGame } from '../game'
import { airport } from '../engine/data'
import {
  ALLIANCE_MIN_PLANES, ALLIANCE_MIN_REP, CODESHARE_MIN_PLANES, allianceDailyFee, allianceJoinCost, allianceProblem, codeshareCost, codeshareProblem,
  competitionFactor, homeRival, maxCodeshares, partnerIds, rivalsOn,
} from '../engine/ai'
import { deliveredCount, endCodeshare, joinAlliance, leaveAlliance, signCodeshare } from '../engine/sim'
import type { AIAirline } from '../engine/types'

const pct = (v: number) => Math.round(v * 100) + '%'

export function Competition() {
  const { s, t, money, date, act } = useRunningGame()
  const [open, setOpen] = useState<string | null>(null)
  const have = deliveredCount(s)
  const partners = partnerIds(s)
  const rival = homeRival(s)
  const mine = s.playerAlliance ? s.alliances.find((a) => a.id === s.playerAlliance!.id) : null
  // Your routes where a computer airline also flies.
  const contested = s.routes
    .map((r) => ({ r, rivals: rivalsOn(s, r.from, r.to), f: competitionFactor(s, r, partners) }))
    .filter((x) => x.rivals.length > 0)
    .sort((a, b) => a.f - b.f)
  const allianceName = (id: string | null) => s.alliances.find((a) => a.id === id)?.name
  return (
    <div>
      <p className="muted small">{t('comp.intro')}</p>
      <div className="card">
        <h4>{t('comp.alliances')}</h4>
        {mine ? (
          <p className="good">{t('comp.member', { name: mine.name, date: date(s.playerAlliance!.since), fee: money(allianceDailyFee(s) * 365) })}</p>
        ) : (
          <p className="small">{t('comp.allianceHelp', { n: ALLIANCE_MIN_PLANES, rep: ALLIANCE_MIN_REP })}</p>
        )}
        {s.alliances.map((al) => {
          const members = s.ai.filter((a) => a.alliance === al.id)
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
              <p className="small">{members.map((m) => `${m.name} (${m.hub})`).join(' · ') || t('comp.noMembers')}</p>
            </div>
          )
        })}
        <p className="muted small">{t('comp.allianceEffect')}</p>
      </div>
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
                <span className="grow"><b>{ai.name}</b> <span className="muted small">{ai.hub} · {t('comp.since', { date: date(c.since) })}</span></span>
                <button className="danger" onClick={() => act((g) => endCodeshare(g, ai.id))}>{t('comp.endCodeshare')}</button>
              </div>
            )
          })
        )}
      </div>
      <div className="card">
        <h4>{t('comp.airlines')}</h4>
        {s.ai.map((ai) => (
          <AICard key={ai.id} ai={ai} open={open === ai.id} onToggle={() => setOpen(open === ai.id ? null : ai.id)}
            partner={partners.has(ai.id)} isRival={rival?.id === ai.id} alliance={allianceName(ai.alliance)} have={have} cost={money(codeshareCost(s))} />
        ))}
      </div>
      <div className="card">
        <h4>{t('comp.contested')}</h4>
        {contested.length === 0 ? (
          <p className="muted small">{t('comp.noContested')}</p>
        ) : (
          <table className="agenda">
            <tbody>
              {contested.map(({ r, rivals, f }) => (
                <tr key={r.id}>
                  <td><b>{r.from} ⇄ {r.to}</b></td>
                  <td className="small">{rivals.map((x) => `${x.ai.name} ${x.weekly}/${t('fleet.wk')}`).join(', ')}</td>
                  <td className={f < 0.85 ? 'bad' : 'muted'}>{t('comp.shareLoss', { pct: pct(1 - f) })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function AICard({ ai, open, onToggle, partner, isRival, alliance, have, cost }: {
  ai: AIAirline; open: boolean; onToggle: () => void; partner: boolean; isRival: boolean; alliance?: string; have: number; cost: string
}) {
  const { s, t, act } = useRunningGame()
  const problem = codeshareProblem(s, ai.id, have)
  const weekly = ai.routes.reduce((v, r) => v + r.weekly, 0)
  return (
    <div className="card inset">
      <button className="card-head" onClick={onToggle}>
        <span>
          <span className="dot" style={{ background: ai.color }} /> <b>{ai.name}</b> <span className="muted small">{ai.hub} · {airport(ai.hub).city}</span>
        </span>
        <span className="small">
          {isRival && <span className="chip bad">{t('comp.homeRival')}</span>} {partner && <span className="chip good">{t('comp.partner')}</span>} {alliance ?? t('comp.unaligned')}
        </span>
      </button>
      {open && (
        <div className="card-body">
          <div className="facts small">
            <span>{t('comp.routes')}: {ai.routes.length}</span>
            <span>{t('comp.flightsWeek')}: {weekly}</span>
            <span>{t('comp.strength')}: {pct(ai.strength)}</span>
          </div>
          <p className="small">{ai.routes.map((r) => r.to).sort().join(' · ')}</p>
          {!partner && (problem ? (
            <p className="muted small">{t('comp.noCodeshare')}: {t(problem, { n: CODESHARE_MIN_PLANES, have })}</p>
          ) : (
            <button onClick={() => act((g) => signCodeshare(g, ai.id))}>{t('comp.signCodeshare', { cost })}</button>
          ))}
        </div>
      )}
    </div>
  )
}
