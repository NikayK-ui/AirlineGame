import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DEFAULT_LANG, formatDate, formatMoney, translate, type Lang } from './i18n'
import { GameError, SAVE_VERSION, catchUp, newGame, simulateDay } from './engine/sim'
import type { GameState, Settings } from './engine/types'

const SAVE_KEY = 'airline-game-save'
const LANG_KEY = 'airline-game-lang'

function load(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as GameState
    return s.version === SAVE_VERSION ? s : null
  } catch {
    return null
  }
}

interface Ctx {
  s: GameState | null
  lang: Lang
  setLang: (l: Lang) => void
  t: (key: string, params?: Record<string, string | number>) => string
  money: (v: number) => string
  date: (day: number) => string
  /** Runs a game action, shows its error if it fails. Returns true on success. */
  act: (fn: (s: GameState) => void) => boolean
  start: (settings: Settings) => void
  reset: () => void
  nextDay: () => void
  toast: string | null
  tick: number
}

const GameContext = createContext<Ctx | null>(null)

export function GameProvider({ children }: { children: ReactNode }) {
  const ref = useRef<GameState | null>(load())
  const [tick, setTick] = useState(0)
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem(LANG_KEY) as Lang) || DEFAULT_LANG)
  const [toast, setToast] = useState<string | null>(null)
  const bump = useCallback(() => setTick((n) => n + 1), [])

  const save = useCallback(() => {
    if (ref.current) localStorage.setItem(SAVE_KEY, JSON.stringify(ref.current))
  }, [])

  // Real-time clock: simulate the days that passed.
  useEffect(() => {
    const id = setInterval(() => {
      const s = ref.current
      if (!s) return
      const n = catchUp(s, Date.now())
      if (n > 0) save()
      bump()
    }, 1000)
    return () => clearInterval(id)
  }, [bump, save])

  const t = useCallback((key: string, params?: Record<string, string | number>) => translate(lang, key, params), [lang])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => setToast((m) => (m === msg ? null : m)), 3500)
  }, [])

  const act = useCallback(
    (fn: (s: GameState) => void) => {
      const s = ref.current
      if (!s) return false
      try {
        fn(s)
        save()
        bump()
        return true
      } catch (e) {
        if (e instanceof GameError) showToast(translate(lang, e.key, e.params))
        else showToast(String(e))
        return false
      }
    },
    [bump, lang, save, showToast],
  )

  const value = useMemo<Ctx>(
    () => ({
      s: ref.current,
      lang,
      setLang: (l) => {
        localStorage.setItem(LANG_KEY, l)
        setLangState(l)
      },
      t,
      money: (v) => formatMoney(lang, v),
      date: (day) => formatDate(lang, ref.current?.settings.startYear ?? 2000, day),
      act,
      start: (settings) => {
        ref.current = newGame(settings)
        save()
        bump()
      },
      reset: () => {
        localStorage.removeItem(SAVE_KEY)
        ref.current = null
        bump()
      },
      nextDay: () => {
        const s = ref.current
        if (!s) return
        simulateDay(s)
        s.lastTickAt = Date.now()
        save()
        bump()
      },
      toast,
      tick,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, t, act, toast, tick],
  )

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>
}

export function useGame(): Ctx {
  const c = useContext(GameContext)
  if (!c) throw new Error('useGame outside provider')
  return c
}

/** Like useGame, but for screens that only render with a running game. */
export function useRunningGame() {
  const g = useGame()
  if (!g.s) throw new Error('no game')
  return { ...g, s: g.s }
}
