import type { PublicAirline } from './engine/profile'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DEFAULT_LANG, formatDate, formatMoney, translate, type Lang } from './i18n'
import { GameError, catchUp, migrate, newGame, simulateDay } from './engine/sim'
import { record } from './engine/actions'
import type { GameState, Settings } from './engine/types'
import { setLastWorld, wsUrl, type ChatMessage, type JoinRequest, type OnlineWorld } from './online'

const SAVE_KEY = 'airline-game-save'
const LANG_KEY = 'airline-game-lang'

export function loadSolo(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    return migrate(JSON.parse(raw))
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
  /** Set while playing in an online world. */
  online: OnlineWorld | null
  conn: 'off' | 'connecting' | 'open' | 'lost'
  enterWorld: (id: string) => void
  leaveWorld: () => void
  sendPause: (on: boolean) => void
  sendSpeed: (minutes: number) => void
  showToast: (msg: string) => void
  /** Chat of the online world, oldest first. */
  chat: ChatMessage[]
  sendChat: (text: string) => void
  /** Messages that arrived since the chat was last looked at. */
  unread: number
  markRead: () => void
  /** Which screen shows when no game is open: the start menu, the new solo game form, or the online lobby. */
  screen: 'home' | 'newSolo' | 'lobby'
  openLobby: () => void
  /** Back to the start menu, from a game or another screen. A solo game is saved first. */
  goHome: () => void
  /** Open the saved solo game, or the new game form when there is none. */
  playSolo: () => void
  newSolo: () => void
  /** Chosen look: light, dark, or follow the computer's setting. */
  theme: Theme
  setTheme: (t: Theme) => void
  /** True when the dark look is showing now. */
  dark: boolean
  /** Online: other players' airlines as anyone may see them, by user id (asked for with requestProfile). */
  profiles: Record<string, PublicAirline | null>
  requestProfile: (uid: string) => void
  /** Online, for the world's founder: people asking to join without a code. */
  joinRequests: JoinRequest[]
  setJoinRequests: (list: JoinRequest[]) => void
}

export type Theme = 'auto' | 'light' | 'dark'
const THEME_KEY = 'airline-game-theme'

const GameContext = createContext<Ctx | null>(null)

export function GameProvider({ children }: { children: ReactNode }) {
  // The page always opens on the start menu, so you pick which game to play.
  const [worldId, setWorldId] = useState('')
  const ref = useRef<GameState | null>(null)
  const [online, setOnline] = useState<OnlineWorld | null>(null)
  const [conn, setConn] = useState<'off' | 'connecting' | 'open' | 'lost'>('off')
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([])
  const seenRequests = useRef<Set<string> | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const nextMsg = useRef(1)
  const [screen, setScreen] = useState<'home' | 'newSolo' | 'lobby'>('home')
  const [chat, setChat] = useState<ChatMessage[]>([])
  const [profiles, setProfiles] = useState<Record<string, PublicAirline | null>>({})
  const [unread, setUnread] = useState(0)
  const [theme, setThemeState] = useState<Theme>(() => (localStorage.getItem(THEME_KEY) as Theme) || 'auto')
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!mq) return
    const on = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const dark = theme === 'dark' || (theme === 'auto' && systemDark)
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  const [tick, setTick] = useState(0)
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem(LANG_KEY) as Lang) || DEFAULT_LANG)
  const [toast, setToast] = useState<string | null>(null)
  const bump = useCallback(() => setTick((n) => n + 1), [])

  const save = useCallback(() => {
    // Online the server keeps the game; the page only keeps a solo game.
    if (ref.current && !worldId) localStorage.setItem(SAVE_KEY, JSON.stringify(ref.current))
  }, [worldId])

  // Real-time clock: simulate the days that passed (solo), or just redraw for the moving planes (online).
  useEffect(() => {
    const id = setInterval(() => {
      const s = ref.current
      if (!s) return
      if (!worldId) {
        const n = catchUp(s, Date.now())
        if (n > 0) save()
      }
      bump()
    }, 1000)
    return () => clearInterval(id)
  }, [bump, save, worldId])

  const t = useCallback((key: string, params?: Record<string, string | number>) => translate(lang, key, params), [lang])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => setToast((m) => (m === msg ? null : m)), 3500)
  }, [])

  // The live connection to an online world. It reconnects by itself when the line drops.
  useEffect(() => {
    if (!worldId) return
    let stop = false
    let retry = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let ping: ReturnType<typeof setInterval> | undefined
    let opened = false
    const connect = () => {
      setConn('connecting')
      const ws = new WebSocket(wsUrl(worldId))
      wsRef.current = ws
      ws.onopen = () => {
        retry = 0
        opened = true
        setConn('open')
        ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t: 'ping' })), 60_000)
      }
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data as string)
        if (m.t === 'state') {
          ref.current = migrate(m.s)
          setOnline(m.world)
          bump()
        } else if (m.t === 'profile') {
          setProfiles((p) => ({ ...p, [m.uid]: m.p }))
        } else if (m.t === 'chatlog') {
          setChat(m.msgs)
        } else if (m.t === 'chat') {
          setChat((c) => [...c.slice(-199), m.msg])
          setUnread((n) => n + 1)
        } else if (m.t === 'requests') {
          const list = m.list as JoinRequest[]
          // A toast for each new request; the first list after connecting only fills the badge.
          const seen = seenRequests.current
          if (seen) for (const r of list) if (!seen.has(r.uid + r.world)) showToast(translate(lang, 'mp.req.new', { user: r.user, airline: r.airline }))
          seenRequests.current = new Set(list.map((r) => r.uid + r.world))
          setJoinRequests(list)
        } else if (m.t === 'players') {
          setOnline((o) => (o ? { ...o, players: m.players } : o))
        } else if (m.t === 'ack' && m.err) {
          showToast(translate(lang, m.err.key, m.err.params))
        }
      }
      ws.onclose = () => {
        clearInterval(ping)
        if (wsRef.current === ws) wsRef.current = null
        if (stop) return
        // A refused connection (not in this world, server gone) closes before it ever opened: give up after a few tries.
        if (!opened && retry >= 3) {
          setWorldId('')
          setOnline(null)
          ref.current = null
          setScreen('home')
          showToast(translate(lang, 'mp.cantConnect'))
          bump()
          return
        }
        setConn('lost')
        retry++
        timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** Math.min(retry, 5)))
      }
    }
    connect()
    return () => {
      stop = true
      clearTimeout(timer)
      clearInterval(ping)
      wsRef.current?.close()
      wsRef.current = null
      setConn('off')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldId])

  const send = useCallback((msg: Record<string, unknown>) => {
    const ws = wsRef.current
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      showToast(translate(lang, 'mp.offline'))
      return false
    }
    ws.send(JSON.stringify({ ...msg, id: nextMsg.current++ }))
    return true
  }, [lang, showToast])

  const act = useCallback(
    (fn: (s: GameState) => void) => {
      const s = ref.current
      if (!s) return false
      try {
        if (worldId) {
          // Run it here at once so the screen responds, and send the same actions to the server, which has the final say.
          if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) throw new GameError('mp.offline')
          const calls = record(() => fn(s))
          if (calls.length) send({ t: 'act', calls })
        } else fn(s)
        save()
        bump()
        return true
      } catch (e) {
        if (e instanceof GameError) showToast(translate(lang, e.key, e.params))
        else showToast(String(e))
        return false
      }
    },
    [bump, lang, save, showToast, worldId, send],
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
        setScreen('newSolo')
        bump()
      },
      nextDay: () => {
        const s = ref.current
        if (!s || worldId) return
        simulateDay(s)
        s.lastTickAt = Date.now()
        save()
        bump()
      },
      toast,
      tick,
      online: worldId ? online : null,
      conn,
      enterWorld: (id) => {
        seenRequests.current = null
        setJoinRequests([])
        setChat([])
        setUnread(0)
        setScreen('home')
        setLastWorld(id)
        ref.current = null
        setOnline(null)
        setWorldId(id)
      },
      leaveWorld: () => {
        setChat([])
        setUnread(0)
        setWorldId('')
        setOnline(null)
        ref.current = null
        setScreen('lobby')
      },
      screen,
      goHome: () => {
        save()
        setChat([])
        setUnread(0)
        setWorldId('')
        setOnline(null)
        ref.current = null
        setScreen('home')
        bump()
      },
      playSolo: () => {
        ref.current = loadSolo()
        setScreen(ref.current ? 'home' : 'newSolo')
        bump()
      },
      newSolo: () => {
        ref.current = null
        setScreen('newSolo')
      },
      chat,
      unread,
      markRead: () => setUnread(0),
      sendChat: (text) => void send({ t: 'chat', text }),
      theme,
      dark,
      setTheme: (th) => {
        localStorage.setItem(THEME_KEY, th)
        setThemeState(th)
      },
      openLobby: () => {
        save()
        ref.current = null
        setScreen('lobby')
      },
      sendPause: (on) => void send({ t: 'pause', on }),
      sendSpeed: (minutes) => void send({ t: 'speed', minutes }),
      showToast,
      profiles,
      requestProfile: (uid) => {
        const ws = wsRef.current
        if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'profile', uid }))
      },
      joinRequests: worldId ? joinRequests : [],
      setJoinRequests,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, t, act, toast, tick, online, conn, worldId, send, screen, theme, dark, chat, unread, profiles, joinRequests],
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
