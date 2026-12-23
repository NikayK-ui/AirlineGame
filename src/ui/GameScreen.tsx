import { useAirportMapSetting } from './airportMapSetting'
import { SubsidiaryTab } from './Subsidiary'
import { LogoBadge } from './Livery'
import { Dashboard } from './Dashboard'
import { PatchNotes } from './PatchNotes'
import { VERSION } from '../version'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRunningGame, type Theme } from '../game'
import { setRegPrefix } from '../engine/actions'
import { MapView } from './MapView'
import { Airports, Finance, Fleet, Maintenance, Market, News, Overview, Routes } from './Panels'
import { Templates } from './Templates'
import { Agents } from './Agents'
import { Marketing } from './Marketing'
import { Cargo } from './Cargo'
import { Competition } from './Competition'
import { Rankings } from './Rankings'
import { UiContext, type RangeCircle } from './uiState'
import { Stars } from './Stars'
import { Chat } from './Chat'
import { HelpBar, HelpLayer, HelpList, Tour, restartTour } from './Guide'
import { Profile, airlineLabel, useProfile } from './Profile'
import { spectateState } from '../engine/profile'
import { RequestList } from './JoinRequests'
import { RegSeries } from './RegSeries'

type Tab = 'profile' | 'chat' | 'overview' | 'dashboard' | 'fleet' | 'templates' | 'routes' | 'market' | 'marketing' | 'cargo' | 'subsidiary' | 'maintenance' | 'airports' | 'competition' | 'rankings' | 'agents' | 'news' | 'finance'
const TABS: Tab[] = ['overview', 'dashboard', 'fleet', 'templates', 'routes', 'market', 'marketing', 'cargo', 'subsidiary', 'maintenance', 'airports', 'competition', 'rankings', 'agents', 'news', 'finance']
type Layout = 'map' | 'split' | 'panel'

export function GameScreen() {
  const { s, t, money, date, act, nextDay, tick, lang, setLang, reset, online, conn, sendPause, sendSpeed, goHome, theme, setTheme, unread, joinRequests, setJoinRequests } = useRunningGame()
  const [tab, setTab] = useState<Tab>('overview')
  const [airportSel, setAirportSel] = useState<string | null>(null)
  const [routeSel, setRouteSel] = useState<string | null>(null)
  const [planeSel, setPlaneSel] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  const [notes, setNotes] = useState(false)
  const [range, setRange] = useState<RangeCircle | null>(null)
  const [layout, setLayout] = useState<Layout>(() => (localStorage.getItem('airline-game-layout') as Layout) || 'split')
  const [prefix, setPrefix] = useState(s.regPrefix)
  const [focusAirline, setFocusAirline] = useState<string | null>(null)
  const [tplFocus, setTplFocus] = useState<{ typeId?: string; templateId?: string }>({})
  const [profileKey, setProfileKey] = useState<string | null>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  // A newly opened profile starts at the top, not where the previous tab was scrolled.
  useEffect(() => { if (profileKey) bodyRef.current?.scrollTo(0, 0) }, [profileKey])
  const [helpOn, setHelpOn] = useState(false)
  const [helpList, setHelpList] = useState(false)
  const offHelp = useCallback(() => setHelpOn(false), [])
  const [spectate, setSpectate] = useState<string | null>(null)
  const watched = useProfile(spectate)
  const mapState = useMemo(() => (spectate && watched ? spectateState(s, watched) : s), [s, spectate, watched, tick])
  const ui = useMemo(
    () => ({
      range,
      setRange,
      focusAirline,
      setFocusAirline,
      spectate,
      setSpectate,
      openProfile: (key: string) => {
        setProfileKey(key)
        setTab('profile')
      },
      openTemplate: (typeId: string, templateId?: string) => {
        setTplFocus({ typeId, templateId })
        setTab('templates')
      },
    }),
    [range, focusAirline, spectate],
  )
  const [airportMap, setAirportMap] = useAirportMapSetting()
  const changeLayout = (l: Layout) => {
    localStorage.setItem('airline-game-layout', l)
    setLayout(l)
  }

  return (
    <UiContext.Provider value={ui}>
    <div className={'game layout-' + layout}>
      <header className="top">
        <div className="brand"><LogoBadge livery={s.livery} name={s.settings.airlineName} /> {s.settings.airlineName}</div>
        <div className="stat" data-help="top.time">{date(s.day)}</div>
        <div className={'stat' + (s.cash < 0 ? ' bad' : '')} data-help="top.cash">{t('top.cash')}: {money(s.cash)}</div>
        <div className="stat" data-help="top.rep">{t('top.rep')}: {Math.round(s.reputation)}</div>
        <div className="stat" data-help="top.stars"><Stars value={s.stars} title={t('top.stars')} /></div>
        <div className="spacer" />
        {online && conn !== 'open' && <div className="stat bad">⚠ {t('mp.reconnecting')}</div>}
        {online && <div className="stat" title={online.players.map((p) => p.airline + (p.online ? ' ●' : '')).join('\n')}>🌐 {online.name} · {online.players.filter((p) => p.online).length}/{online.players.length}</div>}
        {!online && <button onClick={() => act((g) => { g.paused = !g.paused; g.lastTickAt = Date.now() })}>{s.paused ? '▶ ' + t('top.play') : '⏸ ' + t('top.pause')}</button>}
        {online?.admin && <button onClick={() => sendPause(!s.paused)}>{s.paused ? '▶ ' + t('top.play') : '⏸ ' + t('top.pause')}</button>}
        {online && !online.admin && s.paused && <div className="stat bad">⏸ {t('mp.pausedByAdmin')}</div>}
        {!online && <button onClick={nextDay} title="Test">{t('top.nextDay')}</button>}
        <div className="seg dark">
          {(['map', 'split', 'panel'] as Layout[]).map((l) => (
            <button key={l} className={layout === l ? 'on' : ''} onClick={() => changeLayout(l)} title={t('layout.' + l)}>
              {l === 'map' ? '◧' : l === 'split' ? '◫' : '◨'}
            </button>
          ))}
        </div>
        <button data-help="top.help" className={helpOn ? 'on' : ''} title={t('help.button')} onClick={() => setHelpOn(!helpOn)}>?</button>
        <button onClick={() => setMenu(!menu)}>☰ {t('top.menu')}{joinRequests.length > 0 && <span className="badge">{joinRequests.length}</span>}</button>
        {menu && (
          <div className="menu card">
            <label>
              {t('menu.lang')}
              <select value={lang} onChange={(e) => setLang(e.target.value as 'nl' | 'en')}>
                <option value="nl">Nederlands</option>
                <option value="en">English</option>
              </select>
            </label>
            <button className="link-btn" onClick={() => { restartTour(); setMenu(false) }}>🧭 {t('tour.restart')}</button>
            <button className="link-btn" onClick={() => { setHelpList(true); setMenu(false) }}>❓ {t('help.openList')}</button>
            <button className="link-btn version-line" onClick={() => { setNotes(true); setMenu(false) }}>
              {t('patch.version', { v: VERSION })} · {t('patch.whatsNew')}
            </button>
            <label>
              {t('menu.theme')}
              <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
                <option value="auto">{t('menu.theme.auto')}</option>
                <option value="light">{t('menu.theme.light')}</option>
                <option value="dark">{t('menu.theme.dark')}</option>
              </select>
            </label>
            <label>
              <span><input type="checkbox" checked={airportMap} onChange={(e) => setAirportMap(e.target.checked)} /> {t('menu.airportMap')}</span>
              <span className="muted small">{t('menu.airportMap.help')}</span>
            </label>
            <label>
              {t('menu.speed')}: <b>{s.settings.minutesPerDay}</b>
              <input type="range" min={5} max={30} value={s.settings.minutesPerDay} disabled={!!online && !online.admin} onChange={(e) => { const v = Number(e.target.value); if (online) sendSpeed(v); else act((g) => { g.settings.minutesPerDay = v }) }} />
              {online && !online.admin && <span className="muted small">{t('mp.adminOnly')}</span>}
            </label>
            <label>
              {t('menu.regPrefix')}
              <span className="row">
                <input value={prefix} maxLength={3} onChange={(e) => setPrefix(e.target.value.toUpperCase())} className="grow" />
                <button className="plain-btn" onClick={() => act((g) => setRegPrefix(g, prefix))}>{t('menu.savePrefix')}</button>
              </span>
            </label>
            <RegSeries />
            {online ? (
              <>
                <div className="mp-box">
                  <b>🌐 {online.name}</b>
                  {online.invite && (
                    <div>
                      {t('mp.inviteCode')}: <code className="invite">{online.invite}</code>
                      <div className="muted small">{t('mp.inviteShare')}</div>
                    </div>
                  )}
                  {online.admin && <RequestList list={joinRequests} onChange={setJoinRequests} />}
                  <ul className="mp-players">
                    {online.players.map((p) => (
                      <li key={p.user}>
                        <span className={p.online ? 'dot on' : 'dot'} /> {p.airline} <span className="muted small">({p.user}, {p.home}){p.autopilot ? ' · ' + t('mp.autopilot') : ''}{p.bankrupt ? ' · ' + t('mp.bankrupt') : ''}</span>
                        {p.uid && p.uid !== s.playerId && <button className="link small" onClick={() => { setMenu(false); setProfileKey('u:' + p.uid); setTab('profile') }}>{t('mp.viewProfile')}</button>}
                      </li>
                    ))}
                  </ul>
                </div>
                <button className="ok" onClick={goHome}>🏠 {t('start.home')}</button>
              </>
            ) : (
              <>
                <button className="ok" onClick={goHome}>🏠 {t('start.home')}</button>
                <button className="danger" onClick={() => { if ((prompt(t('menu.confirm')) ?? '').trim().toUpperCase() === (lang === 'nl' ? 'JA' : 'YES')) reset() }}>
                  {t('menu.newGame')}
                </button>
              </>
            )}
          </div>
        )}
      </header>
      <main className="body">
        <MapView
          s={mapState}
          viewKey={spectate ?? 'me'}
          banner={spectate && watched ? (
            <div className="spectate-bar">
              <span>👁 {t('prof.watching', { name: airlineLabel(watched) })}</span>
              <button onClick={() => { setProfileKey(spectate); setTab('profile') }}>{t('prof.open')}</button>
              <button className="primary" onClick={() => setSpectate(null)}>{t('prof.backToMine')}</button>
            </div>
          ) : null}
          tick={tick}
          selectedRoute={spectate ? null : routeSel}
          range={range}
          focusAirline={focusAirline}
          onFocusAirline={setFocusAirline}
          onAirport={(iata) => { if (spectate) return; setAirportSel(iata); setTab('airports') }}
          onRoute={(id) => { if (spectate) return; setRouteSel(id); setTab('routes') }}
          onEmpty={() => setRouteSel(null)}
        />
        <aside className="panel">
          <nav className="tabs">
            {[...(profileKey ? (['profile'] as Tab[]) : []), ...(online ? (['chat', ...TABS] as Tab[]) : TABS)].map((k) => (
              <button key={k} data-tab={k} data-help={'tab.' + k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); if (k === 'templates') setTplFocus({}); if (k !== 'fleet' && k !== 'routes' && k !== 'market') setRange(null) }}>{t('tab.' + k)}{k === 'chat' && unread > 0 && tab !== 'chat' ? <span className="badge">{unread}</span> : null}</button>
            ))}
          </nav>
          <div className="panel-body" ref={bodyRef}>
            {tab === 'profile' && profileKey && <Profile id={profileKey} onClose={() => { setProfileKey(null); setTab('competition') }} />}
            {tab === 'chat' && online && <Chat />}
            {tab === 'overview' && <Overview />}
            {tab === 'dashboard' && <Dashboard />}
            {tab === 'fleet' && <Fleet focus={planeSel} onFocus={setPlaneSel} />}
            {tab === 'routes' && <Routes focus={routeSel} onFocus={setRouteSel} />}
            {tab === 'templates' && <Templates focusType={tplFocus.typeId} focusTemplate={tplFocus.templateId} />}
            {tab === 'market' && <Market />}
            {tab === 'marketing' && <Marketing />}
            {tab === 'cargo' && <Cargo />}
            {tab === 'subsidiary' && <SubsidiaryTab />}
            {tab === 'maintenance' && <Maintenance />}
            {tab === 'airports' && <Airports selected={airportSel} onSelect={setAirportSel} />}
            {tab === 'competition' && <Competition />}
            {tab === 'rankings' && <Rankings />}
            {tab === 'agents' && <Agents />}
            {tab === 'news' && <News />}
            {tab === 'finance' && <Finance />}
          </div>
        </aside>
      </main>
      {notes && <PatchNotes lang={lang} t={t} onClose={() => setNotes(false)} />}
      <Tour setTab={(k) => setTab(k as Tab)} />
      <HelpLayer on={helpOn} onOff={offHelp} />
      {helpOn && <HelpBar onList={() => setHelpList(true)} onOff={offHelp} />}
      {helpList && <HelpList onClose={() => setHelpList(false)} />}
    </div>
    </UiContext.Provider>
  )
}
