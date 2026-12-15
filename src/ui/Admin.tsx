import { useCallback, useEffect, useMemo, useState } from 'react'
import { useGame } from '../game'
import { AIRCRAFT } from '../engine/data'
import { formatDate, formatMoney } from '../i18n'
import { ApiFail, adminBan, adminOverview, adminWorld, type AdminPlayer, type AdminUser, type AdminWorld } from '../online'

// ---------- admin portal: only the site owner (the first account) sees it ----------

export function Admin({ onBack }: { onBack: () => void }) {
  const { t, lang, showToast } = useGame()
  const [data, setData] = useState<{ users: AdminUser[]; worlds: AdminWorld[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const fail = useCallback((e: unknown) => showToast(t(e instanceof ApiFail ? e.key : 'mp.serverError')), [showToast, t])

  const refresh = useCallback(async () => {
    try {
      setData(await adminOverview())
    } catch (e) {
      fail(e)
    }
  }, [fail])
  useEffect(() => {
    refresh()
  }, [refresh])

  const run = async (f: () => Promise<unknown>, done: string) => {
    setBusy(true)
    try {
      await f()
      showToast(done)
      await refresh()
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="newgame">
      <div className="card newgame-card online admin">
        <div className="row spread">
          <h1>🛠 {t('admin.title')}</h1>
          <button className="plain-btn" onClick={onBack}>← {t('admin.back')}</button>
        </div>
        <p className="muted small">{t('admin.intro')}</p>
        {!data && <p className="muted">{t('mp.loading')}</p>}
        {data && (
          <>
            <h2>{t('admin.worlds')}</h2>
            {data.worlds.length === 0 && <p className="muted">{t('admin.noWorlds')}</p>}
            {data.worlds.map((w) => (
              <WorldCard key={w.id} w={w} busy={busy} run={run} />
            ))}
            <h2>{t('admin.users')}</h2>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t('admin.user')}</th>
                  <th>{t('admin.since')}</th>
                  <th>{t('admin.inWorlds')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.users.map((u, i) => (
                  <tr key={u.uid} className={u.banned ? 'banned' : ''}>
                    <td>
                      <b>{u.name}</b> {i === 0 && <span className="pill">{t('admin.owner')}</span>} {u.banned && <span className="pill bad">{t('admin.banned')}</span>}
                    </td>
                    <td className="muted">{new Date(u.created).toLocaleDateString(lang === 'nl' ? 'nl-NL' : 'en-GB')}</td>
                    <td className="muted">{u.worlds || '–'}</td>
                    <td>
                      {i > 0 &&
                        (u.banned ? (
                          <button disabled={busy} onClick={() => run(() => adminBan(u.uid, false), t('admin.unbanned', { u: u.name }))}>{t('admin.unban')}</button>
                        ) : (
                          <Confirm label={t('admin.ban')} disabled={busy} onYes={() => run(() => adminBan(u.uid, true), t('admin.bannedDone', { u: u.name }))} />
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  )

}

function WorldCard({ w, busy, run }: { w: AdminWorld; busy: boolean; run: (f: () => Promise<unknown>, done: string) => void }) {
  const { t, lang } = useGame()
  return (
    <div className="card admin-world">
      <div className="row spread">
        <span>
          <b>{w.name}</b>{' '}
          <span className="muted small">
            {formatDate(lang, w.startYear, w.day)} · {t('mp.playersCount', { n: w.players.length, max: w.maxPlayers })} · {t('admin.worldAdmin')}: {w.adminName ?? '–'} · {t('admin.code')}: {w.invite}
          </span>{' '}
          {w.paused && <span className="pill">{t('admin.paused')}</span>}
        </span>
        <span className="row">
          <button disabled={busy} onClick={() => run(() => adminWorld(w.id, 'pause', { on: !w.paused }), t(w.paused ? 'admin.resumed' : 'admin.pausedDone'))}>{w.paused ? '▶ ' + t('admin.resume') : '⏸ ' + t('admin.pause')}</button>
          <Confirm label={'↺ ' + t('admin.reset')} disabled={busy} onYes={() => run(() => adminWorld(w.id, 'reset'), t('admin.resetDone', { w: w.name }))} />
          <Confirm label={'🗑 ' + t('admin.delete')} danger disabled={busy} onYes={() => run(() => adminWorld(w.id, 'delete'), t('admin.deleteDone', { w: w.name }))} />
        </span>
      </div>
      <table className="admin-table">
        <thead>
          <tr>
            <th>{t('admin.airline')}</th>
            <th>{t('admin.cash')}</th>
            <th>{t('admin.planes')}</th>
            <th>{t('admin.actions')}</th>
          </tr>
        </thead>
        <tbody>
          {w.players.map((p) => (
            <PlayerRow key={p.uid} w={w} p={p} busy={busy} run={run} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function PlayerRow({ w, p, busy, run }: { w: AdminWorld; p: AdminPlayer; busy: boolean; run: (f: () => Promise<unknown>, done: string) => void }) {
  const { t, lang } = useGame()
  const [open, setOpen] = useState<'' | 'money' | 'planes'>('')
  return (
    <>
      <tr>
        <td>
          <b>{p.airline}</b> <span className="muted small">{p.user} · {p.home}</span>
          {p.autopilot && <span className="pill">{t('admin.autopilot')}</span>}
          {p.bankrupt && <span className="pill bad">{t('admin.bankrupt')}</span>}
        </td>
        <td className={p.cash < 0 ? 'neg' : ''}>{formatMoney(lang, p.cash)}</td>
        <td>{p.planes}</td>
        <td>
          <div className="row wrap">
          <button className={open === 'money' ? 'on' : ''} onClick={() => setOpen(open === 'money' ? '' : 'money')}>💶 {t('admin.giveMoney')}</button>
          <button className={open === 'planes' ? 'on' : ''} onClick={() => setOpen(open === 'planes' ? '' : 'planes')}>✈ {t('admin.givePlanes')}</button>
          <Confirm label={t('admin.remove')} danger disabled={busy} onYes={() => run(() => adminWorld(w.id, 'remove', { uid: p.uid }), t('admin.removeDone', { a: p.airline }))} />
          </div>
        </td>
      </tr>
      {open === 'money' && (
        <tr className="admin-sub">
          <td colSpan={4}>
            <MoneyForm busy={busy} onGive={(amount) => run(() => adminWorld(w.id, 'money', { uid: p.uid, amount }), t('admin.moneyDone', { a: p.airline, m: formatMoney(lang, amount) }))} />
          </td>
        </tr>
      )}
      {open === 'planes' && (
        <tr className="admin-sub">
          <td colSpan={4}>
            <PlaneForm busy={busy} onGive={(typeId, count, name) => run(() => adminWorld(w.id, 'planes', { uid: p.uid, typeId, count }), t('admin.planesDone', { a: p.airline, n: count, type: name }))} />
          </td>
        </tr>
      )}
    </>
  )
}

function MoneyForm({ busy, onGive }: { busy: boolean; onGive: (amount: number) => void }) {
  const { t, lang } = useGame()
  const [m, setM] = useState('10')
  const amount = Number(m.replace(',', '.')) * 1e6
  return (
    <div className="row admin-form">
      {[1, 10, 100, 1000].map((x) => (
        <button key={x} disabled={busy} onClick={() => onGive(x * 1e6)}>+ {formatMoney(lang, x * 1e6)}</button>
      ))}
      <span className="muted">{t('admin.orAmount')}</span>
      <input value={m} onChange={(e) => setM(e.target.value)} style={{ width: 80 }} /> <span className="muted">{t('admin.million')}</span>
      <button className="primary" disabled={busy || !Number.isFinite(amount) || amount === 0} onClick={() => onGive(amount)}>{t('admin.give')}</button>
      <span className="muted small">{t('admin.negativeHint')}</span>
    </div>
  )
}

function PlaneForm({ busy, onGive }: { busy: boolean; onGive: (typeId: string, count: number, name: string) => void }) {
  const { t } = useGame()
  const [q, setQ] = useState('')
  const [typeId, setTypeId] = useState('')
  const [count, setCount] = useState(1)
  const list = useMemo(() => {
    const f = q.trim().toLowerCase()
    return [...AIRCRAFT].sort((a, b) => a.name.localeCompare(b.name)).filter((a) => !f || a.name.toLowerCase().includes(f))
  }, [q])
  const pick = list.find((a) => a.id === typeId) ?? list[0]
  return (
    <div className="row admin-form">
      <input placeholder={t('admin.searchType')} value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 150 }} />
      <select value={pick?.id ?? ''} onChange={(e) => setTypeId(e.target.value)}>
        {list.map((a) => (
          <option key={a.id} value={a.id}>{a.name}{a.freighter ? ' (' + t('admin.freighter') + ')' : ''}</option>
        ))}
      </select>
      <input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} style={{ width: 60 }} />
      <button className="primary" disabled={busy || !pick} onClick={() => pick && onGive(pick.id, count, pick.name)}>{t('admin.give')}</button>
      <span className="muted small">{t('admin.planesHint')}</span>
    </div>
  )
}

/** A button that asks "Zeker weten?" in place before it acts, without a browser popup. */
function Confirm({ label, onYes, disabled, danger }: { label: string; onYes: () => void; disabled?: boolean; danger?: boolean }) {
  const { t } = useGame()
  const [ask, setAsk] = useState(false)
  if (!ask) return <button className={danger ? 'danger' : ''} disabled={disabled} onClick={() => setAsk(true)}>{label}</button>
  return (
    <span className="row confirm">
      <span className="small">{t('admin.sure')}</span>
      <button className="danger" disabled={disabled} onClick={() => { setAsk(false); onYes() }}>{t('admin.yes')}</button>
      <button onClick={() => setAsk(false)}>{t('admin.no')}</button>
    </span>
  )
}
