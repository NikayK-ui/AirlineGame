import type { PublicAirline } from './engine/profile'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DEFAULT_LANG, formatDate, formatMoney, translate, type Lang } from './i18n'
import { awayReport, type AwayReport } from './engine/away'
import { GameError, MAX_CATCH_UP, catchUp, daysBehind, migrate, newGame, simulateDay } from './engine/sim'
import { record } from './engine/actions'
import { openDealsForMe } from './engine/deals'
import { rivalName } from './engine/ai'
import { applyChange, checksum, type Json } from './engine/sync'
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
  /** Messages from others since the chat was last looked at, also those sent while you were away. */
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

/** Making up for the days you were away, and the report afterwards. Kept apart from the game itself, so that the
 *  progress bar can move without redrawing the whole game. */
interface Away {
  /** Set while the missed days are being simulated. first: the game was only just opened. */
  progress: { done: number; total: number; first: boolean } | null
  report: AwayReport | null
  closeReport: () => void
}

const AwayContext = createContext<Away>({ progress: null, report: null, closeReport: () => {} })

/** From this many missed days on, they are simulated in small steps with a progress bar. */
const STEPS_FROM = 2
/** From this many missed days on, you get a report. */
const REPORT_FROM = 5
/** How long one step may take (ms), so the page keeps responding. */
const STEP_MS = 40
/** Online: how often the page tells it is still there, and on which of those it also checks that its game is the same as the server's. */
const PING_MS = 60_000
const CHECK_EVERY = 10
/** Online: the last game day you saw, per world and airline. */
const seenDayKey = (world: string, player: string) => 'airline-game-seen-day-' + world + '-' + player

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
  /** Until when you have read the chat (ms); the server keeps it, so it is the same on every device. */
  const [chatRead, setChatRead] = useState(0)
  const unread = useMemo(() => chat.filter((m) => m.at > chatRead).length, [chat, chatRead])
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

  const [progress, setProgress] = useState<Away['progress']>(null)
  const [report, setReport] = useState<AwayReport | null>(null)
  const stepping = useRef(false)

  /** Solo: simulates the missed days bit by bit. Returns false when there are too few to bother. */
  const catchUpInSteps = useCallback((first: boolean): boolean => {
    const s = ref.current
    if (!s) return false
    const total = daysBehind(s, Date.now())
    if (total < STEPS_FROM) return false
    const ms = s.settings.minutesPerDay * 60_000
    let done = 0
    stepping.current = true
    setProgress({ done, total, first })
    const step = () => {
      const t0 = performance.now()
      try {
        while (done < total && performance.now() - t0 < STEP_MS) {
          simulateDay(s)
          s.lastTickAt += ms
          done++
        }
      } catch (e) {
        // Never leave the player behind a progress bar: carry on from the days that did work.
        console.error(e)
        s.lastTickAt = Date.now()
        done = total
      }
      if (done < total) {
        setProgress({ done, total, first })
        setTimeout(step, 0)
        return
      }
      if (total >= MAX_CATCH_UP) s.lastTickAt = Date.now()
      stepping.current = false
      save()
      setProgress(null)
      if (total >= REPORT_FROM) setReport(awayReport(s, total))
      bump()
    }
    setTimeout(step, 0)
    return true
  }, [bump, save])

  // Real-time clock: simulate the days that passed (solo), or just redraw for the moving planes (online).
  useEffect(() => {
    const id = setInterval(() => {
      const s = ref.current
      if (!s || stepping.current) return
      if (!worldId) {
        if (catchUpInSteps(false)) return
        const n = catchUp(s, Date.now())
        if (n > 0) save()
      }
      bump()
    }, 1000)
    return () => clearInterval(id)
  }, [bump, save, worldId, catchUpInSteps])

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
    // The game exactly as the server last sent it, without the clock. Your own clicks change ref.current, never this.
    let base: Json = null
    let seenDeals: Set<string> | null = null
    let sum = 0
    const show = (at: number, world: OnlineWorld) => {
      const g = migrate({ ...(structuredClone(base) as unknown as GameState), lastTickAt: at })
      ref.current = g
      if (g) {
        // A toast for each new proposal from another player; the first time they are only on the to-do list.
        const open = openDealsForMe(g)
        const seen = seenDeals
        if (seen) for (const d of open) if (!seen.has(d.id)) showToast(translate(lang, 'deal.new', { name: rivalName(g.ai.find((x) => x.human === d.from) ?? { name: '?' }) }))
        seenDeals = new Set(open.map((d) => d.id))
      }
      setOnline(world)
      if (g) {
        const key = seenDayKey(worldId, g.playerId ?? '')
        const missed = g.day - Number(localStorage.getItem(key) ?? g.day)
        if (missed >= REPORT_FROM) setReport(awayReport(g, missed))
        localStorage.setItem(key, String(g.day))
      }
      bump()
    }
    const connect = () => {
      setConn('connecting')
      const ws = new WebSocket(wsUrl(worldId))
      wsRef.current = ws
      ws.onopen = () => {
        retry = 0
        opened = true
        setConn('open')
        let pings = 0
        ping = setInterval(() => {
          if (ws.readyState !== WebSocket.OPEN) return
          const check = ++pings % CHECK_EVERY === 0 && base !== null
          ws.send(JSON.stringify(check ? { t: 'ping', sum } : { t: 'ping' }))
        }, PING_MS)
      }
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data as string)
        if (m.t === 'state') {
          const { lastTickAt, ...rest } = m.s
          base = rest
          sum = m.sum
          show(lastTickAt, m.world)
        } else if (m.t === 'patch') {
          // Only what changed. If the result is not what the server has, ask for the whole game.
          try {
            const next = m.c === undefined ? base : applyChange(base, m.c)
            if (checksum(next) !== m.sum) throw new Error('sync: checksum')
            base = next
            sum = m.sum
          } catch (err) {
            console.warn(err)
            ws.send(JSON.stringify({ t: 'sync' }))
            return
          }
          show(m.at, m.world)
        } else if (m.t === 'at') {
          if (ref.current) ref.current.lastTickAt = m.at
        } else if (m.t === 'profile') {
          setProfiles((p) => ({ ...p, [m.uid]: m.p }))
        } else if (m.t === 'chatlog') {
          setChat(m.msgs)
          setChatRead((r) => Math.max(r, m.read ?? Date.now()))
        } else if (m.t === 'chat') {
          setChat((c) => [...c.slice(-199), m.msg])
        } else if (m.t === 'chatread') {
          setChatRead((r) => Math.max(r, m.at))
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
      if (!s || stepping.current) return false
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
        if (!s || worldId || stepping.current) return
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
        setReport(null)
        seenRequests.current = null
        setJoinRequests([])
        setChat([])
        setChatRead(0)
        setScreen('home')
        setLastWorld(id)
        ref.current = null
        setOnline(null)
        setWorldId(id)
      },
      leaveWorld: () => {
        setChat([])
        setChatRead(0)
        setWorldId('')
        setOnline(null)
        ref.current = null
        setScreen('lobby')
      },
      screen,
      goHome: () => {
        save()
        setChat([])
        setChatRead(0)
        setWorldId('')
        setOnline(null)
        ref.current = null
        setScreen('home')
        bump()
      },
      playSolo: () => {
        ref.current = loadSolo()
        setScreen(ref.current ? 'home' : 'newSolo')
        setReport(null)
        catchUpInSteps(true)
        bump()
      },
      newSolo: () => {
        ref.current = null
        setScreen('newSolo')
      },
      chat,
      unread,
      markRead: () => {
        const last = chat.at(-1)?.at ?? 0
        if (last <= chatRead) return
        setChatRead(last)
        const ws = wsRef.current
        if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'chatread', at: last }))
      },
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
    [lang, t, act, toast, tick, online, conn, worldId, send, screen, theme, dark, chat, chatRead, unread, profiles, joinRequests, catchUpInSteps],
  )

  const away = useMemo<Away>(() => ({ progress, report, closeReport: () => setReport(null) }), [progress, report])

  return (
    <GameContext.Provider value={value}>
      <AwayContext.Provider value={away}>{children}</AwayContext.Provider>
    </GameContext.Provider>
  )
}

export function useAway(): Away {
  return useContext(AwayContext)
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
