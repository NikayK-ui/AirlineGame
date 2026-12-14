import { useMemo, useState } from 'react'
import { useRunningGame } from '../game'
import { setRegPrefix } from '../engine/sim'
import { MapView } from './MapView'
import { Airports, Finance, Fleet, Maintenance, Market, News, Overview, Routes } from './Panels'
import { Templates } from './Templates'
import { Agents } from './Agents'
import { Marketing } from './Marketing'
import { Cargo } from './Cargo'
import { Competition } from './Competition'
import { Rankings } from './Rankings'
import { UiContext, type RangeCircle } from './uiState'

type Tab = 'overview' | 'fleet' | 'templates' | 'routes' | 'market' | 'marketing' | 'cargo' | 'maintenance' | 'airports' | 'competition' | 'rankings' | 'agents' | 'news' | 'finance'
const TABS: Tab[] = ['overview', 'fleet', 'templates', 'routes', 'market', 'marketing', 'cargo', 'maintenance', 'airports', 'competition', 'rankings', 'agents', 'news', 'finance']
type Layout = 'map' | 'split' | 'panel'

export function GameScreen() {
  const { s, t, money, date, act, nextDay, tick, lang, setLang, reset } = useRunningGame()
  const [tab, setTab] = useState<Tab>('overview')
  const [airportSel, setAirportSel] = useState<string | null>(null)
  const [routeSel, setRouteSel] = useState<string | null>(null)
  const [planeSel, setPlaneSel] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  const [range, setRange] = useState<RangeCircle | null>(null)
  const [layout, setLayout] = useState<Layout>(() => (localStorage.getItem('airline-game-layout') as Layout) || 'split')
  const [prefix, setPrefix] = useState(s.regPrefix)
  const [focusAirline, setFocusAirline] = useState<string | null>(null)
  const [tplFocus, setTplFocus] = useState<{ typeId?: string; templateId?: string }>({})
  const ui = useMemo(
    () => ({
      range,
      setRange,
      focusAirline,
      setFocusAirline,
      openTemplate: (typeId: string, templateId?: string) => {
        setTplFocus({ typeId, templateId })
        setTab('templates')
      },
    }),
    [range, focusAirline],
  )
  const changeLayout = (l: Layout) => {
    localStorage.setItem('airline-game-layout', l)
    setLayout(l)
  }

  return (
    <UiContext.Provider value={ui}>
    <div className={'game layout-' + layout}>
      <header className="top">
        <div className="brand">✈ {s.settings.airlineName}</div>
        <div className="stat">{date(s.day)}</div>
        <div className={'stat' + (s.cash < 0 ? ' bad' : '')}>{t('top.cash')}: {money(s.cash)}</div>
        <div className="stat">{t('top.rep')}: {Math.round(s.reputation)}</div>
        <div className="spacer" />
        <button onClick={() => act((g) => { g.paused = !g.paused; g.lastTickAt = Date.now() })}>{s.paused ? '▶ ' + t('top.play') : '⏸ ' + t('top.pause')}</button>
        <button onClick={nextDay} title="Test">{t('top.nextDay')}</button>
        <div className="seg dark">
          {(['map', 'split', 'panel'] as Layout[]).map((l) => (
            <button key={l} className={layout === l ? 'on' : ''} onClick={() => changeLayout(l)} title={t('layout.' + l)}>
              {l === 'map' ? '◧' : l === 'split' ? '◫' : '◨'}
            </button>
          ))}
        </div>
        <button onClick={() => setMenu(!menu)}>☰ {t('top.menu')}</button>
        {menu && (
          <div className="menu card">
            <label>
              {t('menu.lang')}
              <select value={lang} onChange={(e) => setLang(e.target.value as 'nl' | 'en')}>
                <option value="nl">Nederlands</option>
                <option value="en">English</option>
              </select>
            </label>
            <label>
              {t('menu.speed')}: <b>{s.settings.minutesPerDay}</b>
              <input type="range" min={5} max={30} value={s.settings.minutesPerDay} onChange={(e) => act((g) => { g.settings.minutesPerDay = Number(e.target.value) })} />
            </label>
            <label>
              {t('menu.regPrefix')}
              <span className="row">
                <input value={prefix} maxLength={3} onChange={(e) => setPrefix(e.target.value.toUpperCase())} className="grow" />
                <button className="plain-btn" onClick={() => act((g) => setRegPrefix(g, prefix))}>{t('menu.savePrefix')}</button>
              </span>
            </label>
            <button className="danger" onClick={() => { if ((prompt(t('menu.confirm')) ?? '').trim().toUpperCase() === (lang === 'nl' ? 'JA' : 'YES')) reset() }}>
              {t('menu.newGame')}
            </button>
          </div>
        )}
      </header>
      <main className="body">
        <MapView
          s={s}
          tick={tick}
          selectedRoute={routeSel}
          range={range}
          focusAirline={focusAirline}
          onFocusAirline={setFocusAirline}
          onAirport={(iata) => { setAirportSel(iata); setTab('airports') }}
          onRoute={(id) => { setRouteSel(id); setTab('routes') }}
        />
        <aside className="panel">
          <nav className="tabs">
            {TABS.map((k) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); if (k === 'templates') setTplFocus({}); if (k !== 'fleet' && k !== 'routes' && k !== 'market') setRange(null) }}>{t('tab.' + k)}</button>
            ))}
          </nav>
          <div className="panel-body">
            {tab === 'overview' && <Overview />}
            {tab === 'fleet' && <Fleet focus={planeSel} onFocus={setPlaneSel} />}
            {tab === 'routes' && <Routes focus={routeSel} onFocus={setRouteSel} />}
            {tab === 'templates' && <Templates focusType={tplFocus.typeId} focusTemplate={tplFocus.templateId} />}
            {tab === 'market' && <Market />}
            {tab === 'marketing' && <Marketing />}
            {tab === 'cargo' && <Cargo />}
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
    </div>
    </UiContext.Provider>
  )
}
