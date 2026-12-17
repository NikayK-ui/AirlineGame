import { useEffect, useMemo, useState } from 'react'
import { loadSolo, useGame } from '../game'
import { formatDate, formatMoney } from '../i18n'
import { VERSION } from '../version'
import { PatchNotes, hasUnseenUpdate, markVersionSeen } from './PatchNotes'
import { ApiFail, getLastWorld, getToken, logout, me, SERVER_URL, type Me, type WorldInfo } from '../online'

// ---------- the start menu: pick the solo game or one of your online worlds ----------

export function Start() {
  const { t, lang, setLang, playSolo, newSolo, enterWorld, openLobby, showToast } = useGame()
  const solo = useMemo(() => loadSolo(), [])
  const [user, setUser] = useState<Me | null>(null)
  const [loading, setLoading] = useState(!!getToken() && !!SERVER_URL)
  const [confirmNew, setConfirmNew] = useState(false)
  const last = getLastWorld()
  // After an update the patch notes open once by themselves.
  const [notes, setNotes] = useState(() => hasUnseenUpdate())
  useEffect(() => {
    if (localStorage.getItem('airline-game-seen-version') === null) markVersionSeen()
  }, [])

  useEffect(() => {
    if (!getToken() || !SERVER_URL) return
    me()
      .then(setUser)
      .catch(async (e) => {
        if (e instanceof ApiFail && e.key === 'mp.notLoggedIn') await logout().catch(() => {})
        else showToast(t(e instanceof ApiFail ? e.key : 'mp.serverError'))
      })
      .finally(() => setLoading(false))
  }, [showToast, t])

  return (
    <div className="newgame">
      <div className="card newgame-card start">
        <div className="row spread">
          <h1>✈ {t('app.title')}</h1>
          <select value={lang} onChange={(e) => setLang(e.target.value as 'nl' | 'en')}>
            <option value="nl">Nederlands</option>
            <option value="en">English</option>
          </select>
        </div>
        <h2>{t('start.title')}</h2>

        <section className="start-box">
          <h3>👤 {t('start.solo')}</h3>
          {solo ? (
            <div className="row spread world-row">
              <span>
                <b>{solo.settings.airlineName}</b>{' '}
                <span className="muted small">
                  {solo.settings.homeIata} · {formatDate(lang, solo.settings.startYear, solo.day)} · {formatMoney(lang, solo.cash)}
                </span>
              </span>
              <button className="primary" onClick={playSolo}>{t('start.continue')}</button>
            </div>
          ) : (
            <p className="muted small">{t('start.noSolo')}</p>
          )}
          {!solo ? (
            <button onClick={newSolo}>＋ {t('start.newSolo')}</button>
          ) : confirmNew ? (
            <div className="alert warn">
              <p>{t('start.replaceWarn')}</p>
              <div className="row">
                <button className="danger" onClick={newSolo}>{t('start.replaceYes')}</button>
                <button onClick={() => setConfirmNew(false)}>{t('start.cancel')}</button>
              </div>
            </div>
          ) : (
            <button onClick={() => setConfirmNew(true)}>＋ {t('start.newSolo')}</button>
          )}
        </section>

        <section className="start-box">
          <h3>🌐 {t('start.online')}</h3>
          {!SERVER_URL ? (
            <p className="muted small">{t('mp.noServer')}</p>
          ) : loading ? (
            <p className="muted small">{t('mp.loading')}</p>
          ) : user ? (
            <>
              <p className="muted small">{t('mp.loggedInAs', { u: user.user })}</p>
              {user.worlds.length === 0 && <p className="muted small">{t('mp.noWorlds')}</p>}
              {user.worlds.map((w) => (
                <div key={w.id} className="row spread world-row">
                  <span>
                    <b>{w.name}</b>{' '}
                    <WorldMine w={w} />
                    <span className="muted small">
                      {t('mp.playersCount', { n: w.players, max: w.maxPlayers })}
                      {w.admin === user.uid ? ' · ' + t('mp.youAdmin') : ''}
                      {w.id === last ? ' · ' + t('start.lastPlayed') : ''}
                    </span>
                  </span>
                  <button className="primary" onClick={() => enterWorld(w.id)}>{t('mp.enter')}</button>
                </div>
              ))}
              {!!user.requests?.length && (
                <button className="primary" onClick={openLobby}>🔔 {t('mp.req.title', { n: user.requests.length })}</button>
              )}
              <button onClick={openLobby}>{t('start.joinOrCreate')}</button>
              {user.siteAdmin && (
                <button onClick={() => { sessionStorage.setItem('airline-game-open-admin', '1'); openLobby() }}>🛠 {t('admin.open')}</button>
              )}
            </>
          ) : (
            <>
              <p className="muted small">{t('mp.playOnlineHelp')}</p>
              <button onClick={openLobby}>{t('start.login')}</button>
            </>
          )}
        </section>
        <p className="muted small version-line">
          {t('patch.version', { v: VERSION })} ·{' '}
          <button className="link-btn" onClick={() => setNotes(true)}>{t('patch.whatsNew')}</button>
        </p>
      </div>
      {notes && (
        <PatchNotes
          lang={lang}
          t={t}
          onClose={() => {
            setNotes(false)
            markVersionSeen()
          }}
        />
      )}
    </div>
  )
}

/** Your airline, the game date and your cash in an online world, shown in the world lists. */
export function WorldMine({ w }: { w: WorldInfo }) {
  const { lang } = useGame()
  if (!w.mine) return null
  return (
    <span className="world-mine">
      <span>✈ {w.mine.airline}</span> · <span>📅 {formatDate(lang, w.mine.startYear, w.mine.day)}</span> ·{' '}
      <span className={w.mine.cash < 0 ? 'bad' : ''}>💶 {formatMoney(lang, w.mine.cash)}</span>
    </span>
  )
}
