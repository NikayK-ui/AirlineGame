import { useState } from 'react'
import { useGame } from '../game'
import { airport } from '../engine/data'
import { startCash } from '../engine/economy'
import { AirportSearch } from './AirportSearch'
import type { TrafficRights } from '../engine/types'

export function NewGame() {
  const { t, start, lang, setLang } = useGame()
  const [name, setName] = useState('')
  const [home, setHome] = useState('AMS')
  const [startYear, setStartYear] = useState(1970)
  const [endYear, setEndYear] = useState(2030)
  const [difficulty, setDifficulty] = useState(5)
  const [minutes, setMinutes] = useState(15)
  const [rights, setRights] = useState<TrafficRights>('realistic')
  const [openSkies, setOpenSkies] = useState(true)
  const [historic, setHistoric] = useState(true)
  const [realAI, setRealAI] = useState(true)
  const ap = airport(home)
  const money = (v: number) => '€' + (v / 1e6).toFixed(1) + (lang === 'nl' ? ' mln' : 'M')

  return (
    <div className="newgame">
      <div className="card newgame-card">
        <div className="row spread">
          <h1>✈ {t('app.title')}</h1>
          <select value={lang} onChange={(e) => setLang(e.target.value as 'nl' | 'en')}>
            <option value="nl">Nederlands</option>
            <option value="en">English</option>
          </select>
        </div>
        <h2>{t('new.title')}</h2>
        <label>
          {t('new.name')}
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Dutch Sky" />
        </label>
        <label>
          {t('new.home')}
          <AirportSearch placeholder={`${ap.iata} · ${ap.city}`} onPick={(a) => setHome(a.iata)} />
        </label>
        <p className="muted">
          <b>{ap.iata}</b> {ap.name}, {ap.city}
        </p>
        <div className="grid2">
          <label>
            {t('new.startYear')}
            <input type="number" min={1937} max={2025} value={startYear} onChange={(e) => setStartYear(Number(e.target.value))} />
          </label>
          <label>
            {t('new.endYear')}
            <input type="number" min={startYear + 1} max={2100} value={endYear} onChange={(e) => setEndYear(Number(e.target.value))} />
          </label>
        </div>
        <label>
          {t('new.difficulty')}: <b>{difficulty}</b>
          <input type="range" min={0} max={10} value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))} />
          <span className="muted small">{t('new.difficultyHelp')}</span>
        </label>
        <label>
          {t('new.speed')}: <b>{minutes}</b>
          <input type="range" min={5} max={30} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
        </label>
        <h3>{t('new.world')}</h3>
        <label>
          {t('new.rights')}
          <select value={rights} onChange={(e) => setRights(e.target.value as TrafficRights)}>
            {(['realistic', 'loose', 'off'] as TrafficRights[]).map((r) => <option key={r} value={r}>{t('new.rights.' + r)}</option>)}
          </select>
          <span className="muted small">{t('new.rightsHelp.' + rights)}</span>
        </label>
        <label className="inline">
          <input type="checkbox" checked={openSkies} onChange={(e) => setOpenSkies(e.target.checked)} /> {t('new.openSkies')}
        </label>
        <p className="muted small">{t('new.openSkiesHelp')}</p>
        <label className="inline">
          <input type="checkbox" checked={historic} onChange={(e) => setHistoric(e.target.checked)} /> {t('new.historic')}
        </label>
        <p className="muted small">{t('new.historicHelp')}</p>
        <label className="check">
          <input type="checkbox" checked={realAI} onChange={(e) => setRealAI(e.target.checked)} /> {t('new.realAI')}
        </label>
        <p className="muted small">{t('new.realAIHelp')}</p>
        <p>
          {t('new.cash')}: <b>{money(startCash(startYear, difficulty))}</b>
        </p>
        <button
          className="primary big"
          disabled={!name.trim() || startYear < 1937 || startYear > 2025 || endYear <= startYear}
          onClick={() => start({ airlineName: name.trim(), homeIata: home, startYear, endYear, difficulty, minutesPerDay: minutes, trafficRights: rights, openSkies, historicEvents: historic, realAirlines: realAI })}
        >
          {t('new.start')}
        </button>
      </div>
    </div>
  )
}
