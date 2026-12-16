import { Fragment, useEffect, useMemo, useState } from 'react'
import { useRunningGame } from '../game'
import { aircraft, airport } from '../engine/data'
import { aiPublicView, publicView, type PublicAirline } from '../engine/profile'
import { badgesOf, TIERS } from '../engine/milestones'
import { aiStars } from '../engine/stars'
import { familyOfType } from '../engine/families'
import { BarChart } from './Charts'
import { LogoBadge, liveryOf, planeLivery } from './Livery'
import { AircraftArt } from './AircraftArt'
import { Stars } from './Stars'
import { useUi } from './uiState'

// ---------- profile of an airline: yours, another player's (👤) or a computer airline ----------
// Profile keys: 'me', 'u:<uid>' for another player, or the id of a computer airline.

/** The public view of the airline behind a profile key; null while another player's view is on its way. */
export function useProfile(key: string | null): PublicAirline | null {
  const { s, profiles, requestProfile } = useRunningGame()
  const uid = key?.startsWith('u:') ? key.slice(2) : null
  // Another player's airline comes from the server: ask once when opened and again every game day.
  useEffect(() => {
    if (uid) requestProfile(uid)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, s.day])
  return useMemo(() => {
    if (!key) return null
    if (key === 'me') return publicView(s, 'me')
    if (uid) return profiles[uid] ?? null
    const ai = s.ai.find((a) => a.id === key)
    return ai ? aiPublicView(s, ai) : null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, uid, s.day, s.ai.length, profiles, s.planes.length, s.routes.length])
}

/** Name with the 👤 marker for a real player. */
export function airlineLabel(a: PublicAirline): string {
  return a.player ? `${a.name} (👤 ${a.player})` : a.name
}

export function Profile({ id, onClose }: { id: string; onClose: () => void }) {
  const { s, t, money, lang, dark } = useRunningGame()
  const { spectate, setSpectate, focusAirline, setFocusAirline } = useUi()
  const a = useProfile(id)
  const [openType, setOpenType] = useState<string | null>(null)
  const [sortBy, setSortBy] = useState<'weekly' | 'distance' | 'name'>('weekly')
  if (!a) return <div><button className="link" onClick={onClose}>← {t('prof.back')}</button><p className="muted">{t('prof.loading')}</p></div>
  const me = id === 'me'
  const ai = s.ai.find((x) => x.id === id)
  const stars = a.stars ?? (ai ? aiStars(ai) : undefined)
  const alliance = a.alliance ? s.alliances.find((x) => x.id === a.alliance)?.name : null
  const flying = a.planes.filter((p) => p.status !== 'delivery')
  const year = s.settings.startYear + s.day / 365
  const ageOf = (builtDay: number) => Math.max(0, year - (s.settings.startYear + builtDay / 365))
  // Fleet per type.
  const types = new Map<string, typeof flying>()
  for (const p of flying) types.set(p.typeId, [...(types.get(p.typeId) ?? []), p])
  const typeRows = [...types.entries()].sort((x, y) => y[1].length - x[1].length)
  // Routes with their frequency and the types that fly them.
  const weekly = new Map<string, number>()
  const typesOn = new Map<string, Set<string>>()
  for (const p of flying) for (const x of p.schedule) {
    weekly.set(x.routeId, (weekly.get(x.routeId) ?? 0) + x.weekly)
    typesOn.set(x.routeId, (typesOn.get(x.routeId) ?? new Set()).add(aircraft(p.typeId).name))
  }
  const routes = a.routes.filter((r) => (weekly.get(r.id) ?? 0) > 0)
  routes.sort((x, y) => sortBy === 'weekly' ? (weekly.get(y.id) ?? 0) - (weekly.get(x.id) ?? 0) : sortBy === 'distance' ? y.distance - x.distance : (x.from + x.to).localeCompare(y.from + y.to))
  const lastMonth = a.history[a.history.length - 1]
  const loc = lang === 'nl' ? 'nl-NL' : 'en-GB'
  const hist = a.history.slice(-24)
  const label = (m: number) => new Date(Date.UTC(2001, m % 12, 1)).toLocaleDateString(loc, { month: 'short', timeZone: 'UTC' }).replace('.', '') + ` '${String(s.settings.startYear + Math.floor(m / 12)).slice(-2)}`
  const badges = badgesOf(a)
  const watching = spectate === id
  const humanFocus = a.human ? s.ai.find((x) => x.human === a.human)?.id : undefined
  const focusId = ai ? ai.id : humanFocus
  return (
    <div className="profile" data-help="profile">
      <button className="link" onClick={onClose}>← {t('prof.back')}</button>
      <div className="card">
        <div className="row">
          <LogoBadge livery={a.livery} name={a.name} size={40} />
          <div className="grow">
            <h3 style={{ margin: 0 }}>{a.name}{a.player ? <span className="muted"> 👤 {a.player}</span> : null}</h3>
            <div className="muted small">
              {t('prof.home', { iata: a.home, city: airport(a.home)?.city ?? '' })} · {t('prof.founded', { year: a.foundedYear })}
              {alliance ? ' · ' + alliance : ''}
            </div>
          </div>
          {stars !== undefined && <Stars value={stars} />}
        </div>
        <div className="buttons">
          {!me && (
            <button className={watching ? '' : 'primary'} onClick={() => setSpectate(watching ? null : id)}>
              {watching ? t('prof.stopWatch') : '👁 ' + t('prof.watch')}
            </button>
          )}
          {!me && focusId && (
            <button onClick={() => setFocusAirline(focusAirline === focusId ? null : focusId)}>{t(focusAirline === focusId ? 'comp.hideOnMap' : 'comp.showOnMap')}</button>
          )}
        </div>
        {a.estimated && <p className="muted small">{t('prof.estimated')}</p>}
        {typeRows[0] && (
          <div className="livery-preview">
            <AircraftArt type={aircraft(typeRows[0][0])} livery={liveryOf(a.livery)} airline={a.name} width={420} />
          </div>
        )}
      </div>

      <div className="tiles">
        <div className="tile"><div className="tile-label">{t('prof.revenue')}</div><div className="tile-value">{money(a.monthRevenue)}</div></div>
        <div className={'tile' + (a.monthProfit < 0 ? ' bad' : '')}><div className="tile-label">{t('prof.profit')}</div><div className="tile-value">{money(a.monthProfit)}</div></div>
        <div className="tile"><div className="tile-label">{t('prof.fleet')}</div><div className="tile-value">{flying.length}</div></div>
        <div className="tile"><div className="tile-label">{t('prof.routes')}</div><div className="tile-value">{routes.length}</div></div>
        {lastMonth && <div className="tile"><div className="tile-label">{t('prof.pax')}</div><div className="tile-value">{Math.round(lastMonth.pax).toLocaleString()}</div></div>}
      </div>

      {hist.length >= 2 && (
        <div className="card">
          <h4>{t('prof.chart')}</h4>
          <BarChart labels={hist.map((h) => label(h.m))} format={(v) => money(v)} name={t('prof.profit')} color={dark ? '#0aac23' : '#008a17'} negColor={dark ? '#eb6263' : '#ec4647'} values={hist.map((h) => h.income - h.costs)} height={120} />
          <BarChart labels={hist.map((h) => label(h.m))} format={(v) => money(v)} name={t('prof.revenue')} color={dark ? '#338ced' : '#257de0'} values={hist.map((h) => h.income)} height={110} />
        </div>
      )}

      {!a.estimated && (
        <div className="card">
          <h4>{t('badge.title')}</h4>
          {badges.length === 0 ? <p className="muted small">{t('badge.none')}</p> : (
            <div className="badges">
              {badges.map((b) => <Badge key={b.id} id={b.id} level={b.level} max={b.max} step={b.step} />)}
            </div>
          )}
        </div>
      )}

      <div className="card">
        <h4>{t('prof.fleetTitle')}</h4>
        <table className="agenda">
          <tbody>
            {typeRows.map(([typeId, list]) => (
              <Fragment key={typeId}>
                <tr className="clickable" onClick={() => setOpenType(openType === typeId ? null : typeId)}>
                  <td><span className="plane-thumb"><AircraftArt type={aircraft(typeId)} livery={liveryOf(a.livery)} airline={a.name} width={64} /></span> <b>{aircraft(typeId).name}</b> <span className="muted small">{familyOfType(typeId)}</span></td>
                  <td className="num">{list.length}×</td>
                  <td className="muted small">{t('prof.avgAge', { n: (list.reduce((v, p) => v + ageOf(p.builtDay), 0) / list.length).toFixed(1) })}</td>
                </tr>
                {openType === typeId && (
                  <tr><td colSpan={3} className="small muted prof-planes">{list.map((p) => (
                    <span key={p.id} className="prof-plane">
                      <span className="plane-thumb"><AircraftArt type={aircraft(p.typeId)} livery={planeLivery(a, p)} airline={p.sub && a.subsidiary ? a.subsidiary.name : a.name} width={56} /></span>
                      {p.reg} ({ageOf(p.builtDay).toFixed(0)} {t('fleet.years')})
                    </span>
                  ))}</td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h4>{t('prof.routesTitle')}</h4>
        <div className="seg">
          {(['weekly', 'distance', 'name'] as const).map((k) => <button key={k} className={sortBy === k ? 'on' : ''} onClick={() => setSortBy(k)}>{t('prof.sort.' + k)}</button>)}
        </div>
        <table className="agenda">
          <thead><tr><th>{t('prof.route')}</th><th>{t('prof.perWeek')}</th><th>{t('prof.types')}</th><th>{t('prof.fare')}</th>{!a.estimated && <th>{t('prof.onTime')}</th>}</tr></thead>
          <tbody>
            {routes.map((r) => (
              <tr key={r.id}>
                <td><b>{r.from}–{r.to}</b> <span className="muted small">{r.distance.toLocaleString()} km</span></td>
                <td className="num">{weekly.get(r.id)}</td>
                <td className="small">{[...(typesOn.get(r.id) ?? [])].join(', ')}</td>
                <td className="num">{r.prices.Y ? money(r.prices.Y) : '—'}</td>
                {!a.estimated && <td className="num">{Math.round(r.stats.onTime * 100)}%</td>}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">{t('prof.secret')}</p>
      </div>

      <div className="card">
        <h4>{t('prof.basesTitle')}</h4>
        <ul className="plain">
          {a.bases.map((b) => (
            <li key={b.iata}>
              <b>{b.iata}</b> {airport(b.iata)?.city}
              <span className="muted small">
                {b.hub ? ' · ' + t('prof.hub') : ''}{b.mro ? ' · MRO' : ''}{b.kitchen ? ' · ' + t('prof.kitchen') : ''}{b.winter ? ' · ❄ ' + t('prof.winter') : ''}{b.extraRunways ? ' · ' + t('prof.runways', { n: b.extraRunways }) : ''}{(b.lounge ?? 0) > 0 ? ' · ' + t('prof.lounge') : ''}
              </span>
            </li>
          ))}
        </ul>
        {a.subsidiary && <p className="small">{t('prof.subsidiary', { name: a.subsidiary.name })}</p>}
        {a.cargoDivision && <p className="small">{t('prof.cargo', { name: a.cargoDivision })}</p>}
      </div>
    </div>
  )
}

const BADGE_ICON: Record<string, string> = { fleet: '✈️', dest: '🗺️', pax: '🧳', age: '🎂', continents: '🌍', onTimeYear: '⏱️', cargo: '📦', subsidiary: '🏢' }

export function Badge({ id, level, max, step }: { id: string; level: number; max: number; step?: number }) {
  const { t, lang } = useRunningGame()
  const tier = max > 1 ? ['brons', 'zilver', 'goud', 'platina', 'diamant'][Math.min(4, level - 1 + (5 - max))] : 'goud'
  const value = step === undefined ? '' : id === 'pax' ? t('badge.mln', { n: (step / 1e6).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB') }) : id === 'age' ? `${step} ${t('fleet.years')}` : String(step)
  return (
    <div className={'badge-card tier-' + tier} title={t('badge.' + id)}>
      <span className="badge-icon">{BADGE_ICON[id] ?? '🏅'}</span>
      <span className="badge-name">{t('badge.' + id)}</span>
      {value && <span className="badge-value">{value}</span>}
      {max > 1 && <span className="badge-level">{'●'.repeat(level)}{'○'.repeat(max - level)}</span>}
    </div>
  )
}

/** Your milestones: badges reached, and what comes next (Rankings tab). */
export function MilestonesCard() {
  const { s, t, lang } = useRunningGame()
  const badges = badgesOf(s)
  const next = TIERS.map((tier) => {
    const lvl = s.milestones?.[tier.id] ?? 0
    if (lvl >= tier.steps.length) return null
    const step = tier.steps[lvl]
    const now = tier.value(s)
    return { id: tier.id, step, now }
  }).filter((x): x is { id: string; step: number; now: number } => !!x)
  const fmt = (id: string, v: number) => (id === 'pax' ? t('badge.mln', { n: (v / 1e6).toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB', { maximumFractionDigits: v < 1e6 ? 2 : 1 }) }) : String(Math.floor(v)))
  return (
    <div className="card" data-help="milestones">
      <h4>{t('badge.list')}</h4>
      {badges.length > 0 && <div className="badges">{badges.map((b) => <Badge key={b.id} id={b.id} level={b.level} max={b.max} step={b.step} />)}</div>}
      <ul className="plain small">
        {next.map((n) => (
          <li key={n.id}>{t('badge.' + n.id)}: {fmt(n.id, n.now)} / {fmt(n.id, n.step)}</li>
        ))}
        {(['continents', 'onTimeYear', 'cargo', 'subsidiary'] as const).filter((id) => !s.milestones?.[id]).map((id) => <li key={id} className="muted">{t('badge.' + id)}: {t('badge.todo.' + id)}</li>)}
      </ul>
    </div>
  )
}
