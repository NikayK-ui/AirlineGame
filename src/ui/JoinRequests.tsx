import { useCallback, useEffect, useState } from 'react'
import { useGame } from '../game'
import { airport } from '../engine/data'
import { allWorlds, ApiFail, baseInfoOf, cancelRequest, decideRequest, requestJoin, type JoinRequest, type OpenWorld } from '../online'
import { AirportSearch } from './AirportSearch'

// ---------- joining a world without a code: the open list with locks, and the founder's yes or no ----------

export const REQUEST_MSG_MAX = 300

/** Open requests to join the founder's worlds, each with its note and a yes/no. */
export function RequestList({ list, onChange, showWorld }: { list: JoinRequest[]; onChange: (list: JoinRequest[]) => void; showWorld?: boolean }) {
  const { t, showToast } = useGame()
  const [busy, setBusy] = useState('')
  if (!list.length) return null
  const decide = async (r: JoinRequest, accept: boolean) => {
    setBusy(r.uid + r.world)
    try {
      const res = await decideRequest(r.world, r.uid, accept)
      showToast(t(accept ? 'mp.req.accepted' : 'mp.req.refused', { user: r.user }))
      onChange(showWorld ? res.requests : res.requests.filter((x) => x.world === r.world))
    } catch (e) {
      showToast(t(e instanceof ApiFail ? e.key : 'mp.serverError'))
    } finally {
      setBusy('')
    }
  }
  return (
    <div className="join-requests">
      <h4>🔔 {t('mp.req.title', { n: list.length })}</h4>
      {list.map((r) => {
        const ap = airport(r.home)
        return (
          <div key={r.uid + r.world} className="join-request">
            <div>
              <b>👤 {r.user}</b> <span className="muted small">{t('mp.req.wants', { airline: r.airline, base: ap ? `${ap.iata} · ${ap.city}` : r.home })}</span>
              {showWorld && <div className="muted small">🌐 {r.worldName}</div>}
            </div>
            {r.message ? <p className="req-msg">“{r.message}”</p> : <p className="muted small">{t('mp.req.noMessage')}</p>}
            <div className="row">
              <button className="primary" disabled={!!busy} onClick={() => decide(r, true)}>✓ {t('mp.req.accept')}</button>
              <button className="danger" disabled={!!busy} onClick={() => decide(r, false)}>✕ {t('mp.req.refuse')}</button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Every world on the server. Worlds you are not in carry a lock; you ask the founder to let you in. */
export function OpenWorlds() {
  const { t } = useGame()
  const [list, setList] = useState<OpenWorld[] | null>(null)
  const [open, setOpen] = useState('')
  const load = useCallback(() => {
    allWorlds().then((r) => setList(r.worlds)).catch(() => setList([]))
  }, [])
  useEffect(load, [load])
  const others = (list ?? []).filter((w) => !w.member)
  return (
    <section className="open-worlds">
      <h3>{t('mp.req.allWorlds')}</h3>
      <p className="muted small">{t('mp.req.allHelp')}</p>
      {list === null && <p className="muted small">{t('mp.loading')}</p>}
      {list && others.length === 0 && <p className="muted small">{t('mp.req.none')}</p>}
      {others.map((w) => {
        const full = w.players >= w.maxPlayers
        return (
          <div key={w.id} className="open-world">
            <div className="row spread world-row">
              <span>
                🔒 <b>{w.name}</b>{' '}
                <span className="muted small">
                  {t('mp.req.founder', { u: w.founder ?? '–' })} · {t('mp.playersCount', { n: w.players, max: w.maxPlayers })}
                </span>
              </span>
              {w.request === 'pending' ? (
                <span className="row">
                  <span className="small pill">⏳ {t('mp.req.waiting')}</span>
                  <button className="plain-btn" onClick={async () => { await cancelRequest(w.id).catch(() => {}); load() }}>{t('mp.req.cancel')}</button>
                </span>
              ) : full ? (
                <span className="small pill">{t('mp.req.full')}</span>
              ) : (
                <span className="row">
                  {w.request === 'refused' && <span className="small pill bad">✕ {t('mp.req.wasRefused')}</span>}
                  <button onClick={() => setOpen(open === w.id ? '' : w.id)}>🔑 {t(w.request === 'refused' ? 'mp.req.askAgain' : 'mp.req.ask')}</button>
                </span>
              )}
            </div>
            {open === w.id && w.request !== 'pending' && !full && <AskForm world={w} onSent={() => { setOpen(''); load() }} />}
          </div>
        )
      })}
    </section>
  )
}

function AskForm({ world, onSent }: { world: OpenWorld; onSent: () => void }) {
  const { t, showToast } = useGame()
  const [airline, setAirline] = useState('')
  const [home, setHome] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const ap = home ? airport(home) : null
  const [info, setInfo] = useState<{ home: string; baseRival: boolean; here: { name: string; human: boolean }[] } | null>(null)
  useEffect(() => {
    if (!home) return
    let live = true
    baseInfoOf(world.id, home).then((r) => live && setInfo({ home, ...r })).catch(() => live && setInfo(null))
    return () => {
      live = false
    }
  }, [world.id, home])
  return (
    <div className="ask-form">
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
      <label>
        {t('mp.req.message', { u: world.founder ?? '–' })}
        <textarea value={message} rows={3} maxLength={REQUEST_MSG_MAX} placeholder={t('mp.req.messagePh')} onChange={(e) => setMessage(e.target.value)} />
        <span className="muted small">{message.length}/{REQUEST_MSG_MAX}</span>
      </label>
      <button
        className="primary"
        disabled={busy || !airline.trim() || !home}
        onClick={async () => {
          setBusy(true)
          try {
            await requestJoin(world.id, airline.trim(), home, message.trim())
            showToast(t('mp.req.sent', { u: world.founder ?? '–' }))
            onSent()
          } catch (e) {
            showToast(t(e instanceof ApiFail ? e.key : 'mp.serverError'))
          } finally {
            setBusy(false)
          }
        }}
      >
        {t('mp.req.send')}
      </button>
    </div>
  )
}
