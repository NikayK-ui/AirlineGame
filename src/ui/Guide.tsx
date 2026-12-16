import { useEffect, useMemo, useRef, useState } from 'react'
import { useRunningGame } from '../game'
import type { GameState } from '../engine/types'

// ---------- the guided tour for new players, and the help button ----------
// The tour walks a new player through the game by doing it: buy a plane, open a route, schedule the plane, set a
// price, let a day pass, read the numbers; then a short look at the other tabs. Each step points at a button or tab.
// It can be skipped step by step or stopped at once ("I know this already") and started again from the menu.
// The help button (?) in the top bar turns on help mode: everything with an explanation gets a small question mark,
// and a click shows what it means and how it works. There is also a help list with a search box.

const TOUR_KEY = 'airline-game-tour'

export interface TourStep {
  id: string
  /** Tab to open for this step. */
  tab?: string
  /** CSS selector of the element to point at. */
  target?: string
  /** The step is done when this is true (learning by doing); without it the player presses Next. */
  done?: (s: GameState, start: StepStart) => boolean
}

interface StepStart {
  day: number
}

export const TOUR: TourStep[] = [
  { id: 'welcome' },
  { id: 'buy', tab: 'market', target: '[data-tab="market"]', done: (s) => s.planes.length > 0 },
  { id: 'route', tab: 'routes', target: '[data-tab="routes"]', done: (s) => s.routes.length > 0 },
  { id: 'assign', tab: 'fleet', target: '[data-tab="fleet"]', done: (s) => s.planes.some((p) => p.schedule.length > 0) },
  { id: 'price', tab: 'routes', target: '[data-tab="routes"]' },
  { id: 'time', target: '[data-help="top.time"]', done: (s, st) => s.day > st.day },
  { id: 'numbers', tab: 'overview', target: '[data-tab="overview"]' },
  { id: 'dashboard', tab: 'dashboard', target: '[data-tab="dashboard"]' },
  { id: 'maintenance', tab: 'maintenance', target: '[data-tab="maintenance"]' },
  { id: 'agents', tab: 'agents', target: '[data-tab="agents"]' },
  { id: 'marketing', tab: 'marketing', target: '[data-tab="marketing"]' },
  { id: 'finance', tab: 'finance', target: '[data-tab="finance"]' },
  { id: 'competition', tab: 'competition', target: '[data-tab="competition"]' },
  { id: 'help', target: '[data-help="top.help"]' },
  { id: 'end' },
]

interface TourSave {
  step: number
  off: boolean
}

function loadTour(): TourSave | null {
  try {
    return JSON.parse(localStorage.getItem(TOUR_KEY) ?? 'null') as TourSave | null
  } catch {
    return null
  }
}

function saveTour(t: TourSave) {
  localStorage.setItem(TOUR_KEY, JSON.stringify(t))
}

/** Starts the tour again (menu). */
export function restartTour() {
  saveTour({ step: 0, off: false })
  window.dispatchEvent(new Event('airline-tour'))
}

/** The tour box at the bottom of the screen. Starts by itself in a new game (no planes yet) until finished or stopped. */
export function Tour({ setTab }: { setTab: (tab: string) => void }) {
  const { s, t } = useRunningGame()
  const [state, setState] = useState<TourSave>(() => loadTour() ?? { step: 0, off: s.planes.length > 0 })
  const start = useRef<StepStart>({ day: s.day })
  useEffect(() => {
    const on = () => setState(loadTour() ?? { step: 0, off: false })
    window.addEventListener('airline-tour', on)
    return () => window.removeEventListener('airline-tour', on)
  }, [])
  const step = TOUR[state.step]
  const go = (n: number) => {
    const next = { step: n, off: n >= TOUR.length }
    saveTour(next)
    setState(next)
    start.current = { day: s.day }
    const st = TOUR[n]
    if (st?.tab) setTab(st.tab)
  }
  // Open the tab of the step when it starts.
  useEffect(() => {
    if (!state.off && step?.tab) setTab(step.tab)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.step, state.off])
  // Point at the target.
  useEffect(() => {
    if (state.off || !step?.target) return
    const el = document.querySelector(step.target)
    el?.classList.add('tour-glow')
    return () => el?.classList.remove('tour-glow')
  })
  // Steps that are done by doing move on by themselves.
  const finished = !state.off && !!step?.done && step.done(s, start.current)
  useEffect(() => {
    if (finished) {
      const id = window.setTimeout(() => go(state.step + 1), 900)
      return () => window.clearTimeout(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished])
  if (state.off || !step) return null
  const last = state.step === TOUR.length - 1
  return (
    <div className="tour">
      <div className="tour-head">
        <b>{t('tour.' + step.id + '.title', { name: s.settings.airlineName })}</b>
        <span className="muted small">{state.step + 1}/{TOUR.length}</span>
      </div>
      <p>{t('tour.' + step.id + '.text', { name: s.settings.airlineName })}</p>
      {finished && <p className="good small">✓ {t('tour.well')}</p>}
      <div className="buttons">
        {!step.done || finished ? (
          <button className="primary" onClick={() => go(state.step + 1)}>{last ? t('tour.finish') : t('tour.next')}</button>
        ) : (
          <button onClick={() => go(state.step + 1)}>{t('tour.skip')}</button>
        )}
        {state.step > 0 && !last && <button onClick={() => go(state.step - 1)}>{t('tour.prev')}</button>}
        {!last && <button className="link" onClick={() => go(TOUR.length)}>{t('tour.stop')}</button>}
      </div>
    </div>
  )
}

// ----- help -----

/** All help subjects, grouped by where they are in the game. Text keys: help.<id>.title and help.<id>.text. */
export const HELP_GROUPS: { group: string; ids: string[] }[] = [
  { group: 'top', ids: ['top.time', 'top.cash', 'top.rep', 'top.stars', 'top.help'] },
  { group: 'tabs', ids: ['tab.overview', 'tab.dashboard', 'tab.fleet', 'tab.templates', 'tab.routes', 'tab.market', 'tab.marketing', 'tab.cargo', 'tab.subsidiary', 'tab.maintenance', 'tab.airports', 'tab.competition', 'tab.rankings', 'tab.agents', 'tab.news', 'tab.finance', 'tab.chat'] },
  { group: 'play', ids: ['families', 'staff', 'cleaning', 'legroom', 'reserves', 'slots', 'demand', 'fuel', 'reviews', 'milestones', 'profile', 'weather', 'leases'] },
  { group: 'map', ids: ['map.legend'] },
]

/** The help popover for one subject. */
function HelpPop({ id, x, y, onClose }: { id: string; x: number; y: number; onClose: () => void }) {
  const { t } = useRunningGame()
  const left = Math.max(8, Math.min(window.innerWidth - 328, x - 150))
  const top = y + 16 + 220 > window.innerHeight ? Math.max(8, y - 230) : y + 16
  return (
    <div className="help-pop" style={{ left, top }} onClick={(e) => e.stopPropagation()}>
      <div className="row spread"><b>{t('help.' + id + '.title')}</b><button className="link" onClick={onClose}>✕</button></div>
      <p className="small">{t('help.' + id + '.text')}</p>
    </div>
  )
}

/** Help mode: clicks on anything with data-help show its explanation instead of doing their normal thing. */
export function HelpLayer({ on, onOff }: { on: boolean; onOff: () => void }) {
  const [pop, setPop] = useState<{ id: string; x: number; y: number } | null>(null)
  useEffect(() => {
    document.body.classList.toggle('help-mode', on)
    if (!on) setPop(null)
    if (!on) return
    const click = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest('[data-help]') as HTMLElement | null
      if (!el) return
      const id = el.dataset.help!
      if (id === 'top.help') return // the help button itself turns help off
      e.preventDefault()
      e.stopPropagation()
      setPop({ id, x: e.clientX, y: e.clientY })
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onOff()
    document.addEventListener('click', click, true)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('click', click, true)
      document.removeEventListener('keydown', key)
    }
  }, [on, onOff])
  if (!on) return null
  return <>{pop && <HelpPop id={pop.id} x={pop.x} y={pop.y} onClose={() => setPop(null)} />}</>
}

/** The help list with a search box (from the help bar). */
export function HelpList({ onClose }: { onClose: () => void }) {
  const { t } = useRunningGame()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return HELP_GROUPS.map((g) => ({
      ...g,
      ids: g.ids.filter((id) => !needle || (t('help.' + id + '.title') + ' ' + t('help.' + id + '.text')).toLowerCase().includes(needle)),
    })).filter((g) => g.ids.length)
  }, [q, t])
  return (
    <div className="patch-overlay" onClick={onClose}>
      <div className="card patch-notes help-list" onClick={(e) => e.stopPropagation()}>
        <div className="row spread"><h3 style={{ margin: 0 }}>{t('help.listTitle')}</h3><button className="link" onClick={onClose}>✕</button></div>
        <input autoFocus placeholder={t('help.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        {groups.map((g) => (
          <div key={g.group}>
            <h4>{t('help.group.' + g.group)}</h4>
            {g.ids.map((id) => (
              <div key={id} className="help-item">
                <button className="link" onClick={() => setOpen(open === id ? null : id)}>{open === id || q ? '▾' : '▸'} {t('help.' + id + '.title')}</button>
                {(open === id || q) && <p className="small">{t('help.' + id + '.text')}</p>}
              </div>
            ))}
          </div>
        ))}
        {!groups.length && <p className="muted">{t('help.nothing')}</p>}
      </div>
    </div>
  )
}

/** The bar shown while help mode is on. */
export function HelpBar({ onList, onOff }: { onList: () => void; onOff: () => void }) {
  const { t } = useRunningGame()
  return (
    <div className="help-bar">
      <span>❓ {t('help.modeOn')}</span>
      <button onClick={onList}>{t('help.openList')}</button>
      <button className="primary" onClick={onOff}>{t('help.modeOff')}</button>
    </div>
  )
}
