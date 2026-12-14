import { useState } from 'react'
import { useRunningGame } from '../game'
import { MapView } from './MapView'
import { Airports, Finance, Fleet, Market, News, Overview, Routes } from './Panels'

type Tab = 'overview' | 'fleet' | 'routes' | 'market' | 'airports' | 'news' | 'finance'
const TABS: Tab[] = ['overview', 'fleet', 'routes', 'market', 'airports', 'news', 'finance']

export function GameScreen() {
  const { s, t, money, date, act, nextDay, tick, lang, setLang, reset } = useRunningGame()
  const [tab, setTab] = useState<Tab>('overview')
  const [airportSel, setAirportSel] = useState<string | null>(null)
  const [routeSel, setRouteSel] = useState<string | null>(null)
  const [planeSel, setPlaneSel] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)

  return (
    <div className="game">
      <header className="top">
        <div className="brand">✈ {s.settings.airlineName}</div>
        <div className="stat">{date(s.day)}</div>
        <div className={'stat' + (s.cash < 0 ? ' bad' : '')}>{t('top.cash')}: {money(s.cash)}</div>
        <div className="stat">{t('top.rep')}: {Math.round(s.reputation)}</div>
        <div className="spacer" />
        <button onClick={() => act((g) => { g.paused = !g.paused; g.lastTickAt = Date.now() })}>{s.paused ? '▶ ' + t('top.play') : '⏸ ' + t('top.pause')}</button>
        <button onClick={nextDay} title="Test">{t('top.nextDay')}</button>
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
          onAirport={(iata) => { setAirportSel(iata); setTab('airports') }}
          onRoute={(id) => { setRouteSel(id); setTab('routes') }}
        />
        <aside className="panel">
          <nav className="tabs">
            {TABS.map((k) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t('tab.' + k)}</button>
            ))}
          </nav>
          <div className="panel-body">
            {tab === 'overview' && <Overview />}
            {tab === 'fleet' && <Fleet focus={planeSel} onFocus={setPlaneSel} />}
            {tab === 'routes' && <Routes focus={routeSel} onFocus={setRouteSel} />}
            {tab === 'market' && <Market />}
            {tab === 'airports' && <Airports selected={airportSel} onSelect={setAirportSel} />}
            {tab === 'news' && <News />}
            {tab === 'finance' && <Finance />}
          </div>
        </aside>
      </main>
    </div>
  )
}
