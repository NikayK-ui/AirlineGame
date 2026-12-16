import { useMemo, useState } from 'react'
import { useGame } from '../game'
import { airport } from '../engine/data'
import { pocketMoney, startCash, starterType } from '../engine/economy'
import { realNameClash } from '../engine/realAirlines'
import { AirportSearch } from './AirportSearch'
import type { Settings, TrafficRights } from '../engine/types'

interface Props {
  /** Back to the start menu. Only on the solo screen. */
  onBack?: () => void
  /** Set when this form makes a new online world instead of a solo game. */
  world?: { onSubmit: (settings: Settings, worldName: string, maxPlayers: number) => void; onBack: () => void; busy?: boolean }
}

export function NewGame({ onBack, world }: Props) {
  const { t, start, lang, setLang } = useGame()
  const [name, setName] = useState('')
  const [worldName, setWorldName] = useState('')
  const [maxPlayers, setMaxPlayers] = useState(8)
  const [home, setHome] = useState('AMS')
  const [startYear, setStartYear] = useState(1970)
  const [endYear, setEndYear] = useState(2030)
  const [difficulty, setDifficulty] = useState(5)
  const [minutes, setMinutes] = useState(15)
  const [rights, setRights] = useState<TrafficRights>('realistic')
  const [openSkies, setOpenSkies] = useState(true)
  const [historic, setHistoric] = useState(true)
  const [realAI, setRealAI] = useState(true)
  const [baseRival, setBaseRival] = useState(true)
  const ap = airport(home)
  const realClash = realNameClash(name, realAI)
  const money = (v: number) => '€' + (v / 1e6).toFixed(v < 2e6 ? 2 : 1) + (lang === 'nl' ? ' mln' : 'M')
  const pocket = useMemo(() => pocketMoney(difficulty, startYear, home), [difficulty, startYear, home])
  const cash = useMemo(() => startCash(startYear, difficulty, home), [difficulty, startYear, home])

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
        <h2>{t(world ? 'mp.newWorld' : 'new.title')}</h2>
        {world && (
          <div className="grid2">
            <label>
              {t('mp.worldName')}
              <input value={worldName} maxLength={40} onChange={(e) => setWorldName(e.target.value)} placeholder={t('mp.worldNamePh')} />
            </label>
            <label>
              {t('mp.maxPlayers')}
              <input type="number" min={2} max={20} value={maxPlayers} onChange={(e) => setMaxPlayers(Number(e.target.value))} />
            </label>
          </div>
        )}
        <label>
          {t('new.name')}
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Dutch Sky" />
        </label>
        {realClash && <div className="alert bad small">{t('err.realName', { name: realClash })}</div>}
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
        <label className="check">
          <input type="checkbox" checked={baseRival} onChange={(e) => setBaseRival(e.target.checked)} /> {t('new.baseRival')}
        </label>
        <p className="muted small">{t('new.baseRivalHelp')}</p>
        <p>
          {t('new.cash')}: <b>{money(cash)}</b>
          <br />
          <span className="muted small">{t('new.cashHelp', { type: starterType(startYear).name, pocket: money(pocket) })}</span>
        </p>
        {(() => {
          const settings: Settings = { airlineName: name.trim(), homeIata: home, startYear, endYear, difficulty, minutesPerDay: minutes, trafficRights: rights, openSkies, historicEvents: historic, realAirlines: realAI, baseRival }
          const bad = !name.trim() || !!realClash || startYear < 1937 || startYear > 2025 || endYear <= startYear
          if (!world)
            return (
              <div className="row">
                {onBack && <button onClick={onBack}>← {t('start.home')}</button>}
                <button className="primary big grow" disabled={bad} onClick={() => start(settings)}>{t('new.start')}</button>
              </div>
            )
          return (
            <div className="row">
              <button onClick={world.onBack}>← {t('mp.back')}</button>
              <button className="primary big grow" disabled={bad || !worldName.trim() || world.busy} onClick={() => world.onSubmit(settings, worldName.trim(), Math.max(2, Math.min(20, maxPlayers)))}>
                {t('mp.createWorld')}
              </button>
            </div>
          )
        })()}
      </div>
    </div>
  )
}
