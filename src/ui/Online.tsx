import { useCallback, useEffect, useState } from 'react'
import { useGame } from '../game'
import { airport } from '../engine/data'
import { ApiFail, baseInfo, createWorld, getToken, joinWorld, login, logout, me, register, type Me } from '../online'
import { AirportSearch } from './AirportSearch'
import { NewGame } from './NewGame'
import { Admin } from './Admin'
import { WorldMine } from './Start'
import { OpenWorlds, RequestList } from './JoinRequests'

// ---------- the online part before you are in a world: log in, your worlds, join with a code, make a world ----------

export function Online({ onBack }: { onBack: () => void }) {
  const { t, enterWorld, showToast } = useGame()
  const [user, setUser] = useState<Me | null>(null)
  const [loading, setLoading] = useState(!!getToken())
  const [view, setView] = useState<'lobby' | 'create' | 'admin'>(() => {
    const admin = sessionStorage.getItem('airline-game-open-admin') === '1'
    sessionStorage.removeItem('airline-game-open-admin')
    return admin ? 'admin' : 'lobby'
  })
  const [busy, setBusy] = useState(false)
  const fail = useCallback((e: unknown) => showToast(t(e instanceof ApiFail ? e.key : 'mp.serverError')), [showToast, t])

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null)
      setLoading(false)
      return
    }
    try {
      setUser(await me())
    } catch (e) {
      if (e instanceof ApiFail && e.key === 'mp.notLoggedIn') {
        await logout().catch(() => {})
        setUser(null)
      } else fail(e)
    } finally {
      setLoading(false)
    }
  }, [fail])

  useEffect(() => {
    refresh()
  }, [refresh])

  if (loading) return <Shell title={t('mp.title')}><p className="muted">{t('mp.loading')}</p></Shell>
  if (!user) return <Login onDone={refresh} onBack={onBack} />

  if (view === 'admin' && user.siteAdmin) return <Admin onBack={() => { setView('lobby'); refresh() }} />

  if (view === 'create')
    return (
      <NewGame
        world={{
          busy,
          onBack: () => setView('lobby'),
          onSubmit: async (settings, worldName, maxPlayers) => {
            setBusy(true)
            try {
              const r = await createWorld(worldName, settings, maxPlayers)
              enterWorld(r.id)
            } catch (e) {
              fail(e)
            } finally {
              setBusy(false)
            }
          },
        }}
      />
    )

  return (
    <Shell title={t('mp.title')}>
      <div className="row spread">
        <span>{t('mp.loggedInAs', { u: user.user })}</span>
        <button className="plain-btn" onClick={async () => { await logout().catch(() => {}); setUser(null) }}>{t('mp.logout')}</button>
      </div>
      <h3>{t('mp.yourWorlds')}</h3>
      {user.worlds.length === 0 && <p className="muted">{t('mp.noWorlds')}</p>}
      {user.worlds.map((w) => (
        <div key={w.id} className="row spread world-row">
          <span>
            <b>{w.name}</b> <WorldMine w={w} /><span className="muted small">{t('mp.playersCount', { n: w.players, max: w.maxPlayers })}{w.admin === user.uid ? ' · ' + t('mp.youAdmin') : ''}</span>
          </span>
          <button className="primary" onClick={() => enterWorld(w.id)}>{t('mp.enter')}</button>
        </div>
      ))}
      <RequestList list={user.requests ?? []} showWorld onChange={(requests) => { setUser({ ...user, requests }); refresh() }} />
      <OpenWorlds />
      <Join onJoined={(id) => enterWorld(id)} fail={fail} />
      <button className="big" onClick={() => setView('create')}>＋ {t('mp.newWorld')}</button>
      {user.siteAdmin && <button className="big" onClick={() => setView('admin')}>🛠 {t('admin.open')}</button>}
      <button className="plain-btn" onClick={onBack}>← {t('start.home')}</button>
    </Shell>
  )
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  const { t, lang, setLang } = useGame()
  return (
    <div className="newgame">
      <div className="card newgame-card online">
        <div className="row spread">
          <h1>✈ {t('app.title')}</h1>
          <select value={lang} onChange={(e) => setLang(e.target.value as 'nl' | 'en')}>
            <option value="nl">Nederlands</option>
            <option value="en">English</option>
          </select>
        </div>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  )
}

function Login({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const { t, showToast } = useGame()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [invite, setInvite] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    try {
      if (mode === 'login') await login(name, password)
      else await register(name, password, invite)
      onDone()
    } catch (e) {
      showToast(t(e instanceof ApiFail ? e.key : 'mp.serverError'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shell title={t('mp.title')}>
      <div className="seg">
        <button className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>{t('mp.login')}</button>
        <button className={mode === 'register' ? 'on' : ''} onClick={() => setMode('register')}>{t('mp.register')}</button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); submit() }}>
        <label>
          {t('mp.user')}
          <input value={name} autoComplete="username" maxLength={24} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          {t('mp.password')}
          <input type="password" value={password} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {mode === 'register' && (
          <label>
            {t('mp.inviteCode')}
            <input value={invite} maxLength={12} onChange={(e) => setInvite(e.target.value.toUpperCase())} />
            <span className="muted small">{t('mp.inviteHelp')}</span>
          </label>
        )}
        <button className="primary big" type="submit" disabled={busy || !name.trim() || !password}>{t(mode === 'login' ? 'mp.login' : 'mp.register')}</button>
      </form>
      <button className="plain-btn" onClick={onBack}>← {t('start.home')}</button>
    </Shell>
  )
}

function Join({ onJoined, fail }: { onJoined: (id: string) => void; fail: (e: unknown) => void }) {
  const { t } = useGame()
  const [code, setCode] = useState('')
  const [airline, setAirline] = useState('')
  const [home, setHome] = useState('')
  const [busy, setBusy] = useState(false)
  const ap = home ? airport(home) : null
  const [info, setInfo] = useState<{ home: string; baseRival: boolean; here: { name: string; human: boolean }[] } | null>(null)
  useEffect(() => {
    if (!home || code.trim().length < 4) return
    let live = true
    baseInfo(code, home).then((r) => live && setInfo({ home, ...r })).catch(() => live && setInfo(null))
    return () => {
      live = false
    }
  }, [code, home])
  return (
    <details className="join">
      <summary>{t('mp.joinTitle')}</summary>
      <label>
        {t('mp.inviteCode')}
        <input value={code} maxLength={12} onChange={(e) => setCode(e.target.value.toUpperCase())} />
      </label>
      <label>
        {t('new.name')}
        <input value={airline} maxLength={40} onChange={(e) => setAirline(e.target.value)} />
      </label>
      <label>
        {t('new.home')}
        <AirportSearch placeholder={ap ? `${ap.iata} · ${ap.city}` : t('mp.pickHome')} onPick={(a) => setHome(a.iata)} />
      </label>
      {ap && <p className="muted small"><b>{ap.iata}</b> {ap.name}, {ap.city}</p>}
      {info && info.home === home && (
        <p className={'small alert ' + (info.here.length ? 'warn' : 'info')}>
          {info.here.length
            ? t('mp.baseTaken', { iata: home, names: info.here.map((x) => (x.human ? '👤 ' : '') + x.name).join(', ') })
            : t(info.baseRival ? 'mp.baseRivalComes' : 'mp.baseFree', { iata: home })}
        </p>
      )}
      <button
        className="primary"
        disabled={busy || !code.trim() || !airline.trim() || !home}
        onClick={async () => {
          setBusy(true)
          try {
            onJoined((await joinWorld(code, airline.trim(), home)).id)
          } catch (e) {
            fail(e)
          } finally {
            setBusy(false)
          }
        }}
      >
        {t('mp.join')}
      </button>
    </details>
  )
}
