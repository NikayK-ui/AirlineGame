import type { Settings } from './engine/types'

// ---------- talking to the multiplayer server ----------
// The server address is baked into the page when it is built (VITE_SERVER_URL). Without it the online button
// says the server is not online yet.

export const SERVER_URL: string = (import.meta.env.VITE_SERVER_URL as string | undefined)?.replace(/\/$/, '') ?? ''
const TOKEN_KEY = 'airline-game-token'
const WORLD_KEY = 'airline-game-world'

export class ApiFail extends Error {
  key: string
  constructor(key: string) {
    super(key)
    this.key = key
  }
}

export interface WorldInfo {
  id: string
  name: string
  admin: string
  invite: string
  players: number
  maxPlayers: number
  /** Your own airline in this world (name, game date, cash). */
  mine?: { airline: string; startYear: number; day: number; cash: number } | null
}

export interface Me {
  user: string
  uid: string
  worlds: WorldInfo[]
  siteAdmin?: boolean
  /** Open join requests for the worlds you founded. */
  requests?: JoinRequest[]
}

/** Someone asking to join a world without its code, waiting for the founder's yes or no. */
export interface JoinRequest {
  uid: string
  user: string
  world: string
  worldName: string
  airline: string
  home: string
  message: string
  created: number
}

/** A world in the open list: every world on the server, with a lock unless you are in it. */
export interface OpenWorld {
  id: string
  name: string
  founder: string | null
  players: number
  maxPlayers: number
  member: boolean
  request: 'pending' | 'accepted' | 'refused' | null
}

/** What the server tells each player about the world, next to their own game state. */
export interface OnlineWorld {
  id: string
  name: string
  admin: boolean
  invite?: string
  players: { uid?: string; user: string; airline: string; home: string; online: boolean; autopilot?: boolean; bankrupt?: boolean }[]
}

export const getToken = () => localStorage.getItem(TOKEN_KEY) ?? ''
export const setToken = (t: string) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY))
export const getLastWorld = () => localStorage.getItem(WORLD_KEY) ?? ''
export const setLastWorld = (id: string) => (id ? localStorage.setItem(WORLD_KEY, id) : localStorage.removeItem(WORLD_KEY))

async function call<T>(path: string, body?: unknown): Promise<T> {
  if (!SERVER_URL) throw new ApiFail('mp.noServer')
  let r: Response
  try {
    r = await fetch(SERVER_URL + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(getToken() ? { Authorization: 'Bearer ' + getToken() } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiFail('mp.offline')
  }
  const data = (await r.json().catch(() => ({ error: 'mp.serverError' }))) as T & { error?: string }
  if (data.error) throw new ApiFail(data.error)
  return data
}

export async function register(name: string, password: string, invite: string) {
  const r = await call<{ token: string }>('/api/register', { name, password, invite })
  setToken(r.token)
}

export async function login(name: string, password: string) {
  const r = await call<{ token: string }>('/api/login', { name, password })
  setToken(r.token)
}

export async function logout() {
  try {
    await call('/api/logout', {})
  } finally {
    setToken('')
    setLastWorld('')
  }
}

export const me = () => call<Me>('/api/me')

export const createWorld = (name: string, settings: Settings, maxPlayers: number) =>
  call<{ id: string; invite: string }>('/api/worlds', { name, settings, airlineName: settings.airlineName, homeIata: settings.homeIata, maxPlayers })

export const joinWorld = (invite: string, airlineName: string, homeIata: string) =>
  call<{ id: string }>('/api/join', { invite: invite.trim().toUpperCase(), airlineName, homeIata })

export const baseInfo = (invite: string, homeIata: string) =>
  call<{ baseRival: boolean; here: { name: string; human: boolean }[] }>('/api/base-info', { invite: invite.trim().toUpperCase(), homeIata })

export const baseInfoOf = (world: string, homeIata: string) =>
  call<{ baseRival: boolean; here: { name: string; human: boolean }[] }>('/api/base-info', { world, homeIata })

export const allWorlds = () => call<{ worlds: OpenWorld[] }>('/api/worlds/all')

export const requestJoin = (world: string, airlineName: string, homeIata: string, message: string) =>
  call<{ ok: true }>('/api/request', { world, airlineName, homeIata, message })

export const cancelRequest = (world: string) => call<{ ok: true }>('/api/request/cancel', { world })

export const decideRequest = (world: string, uid: string, accept: boolean) =>
  call<{ ok: true; requests: JoinRequest[] }>('/api/requests/decide', { world, uid, accept })

export function wsUrl(worldId: string): string {
  return SERVER_URL.replace(/^http/, 'ws') + `/api/worlds/${worldId}/ws?sync=1&token=${encodeURIComponent(getToken())}`
}

export interface ChatMessage {
  id: string
  user: string
  airline: string
  text: string
  at: number
}

// ---------- the admin portal (site owner only) ----------

export interface AdminUser {
  uid: string
  name: string
  created: number
  banned: boolean
  worlds: string
}

export interface AdminPlayer {
  uid: string
  user: string
  airline: string
  home: string
  cash: number
  planes: number
  bankrupt: boolean
  autopilot: boolean
}

export interface AdminWorld {
  id: string
  name: string
  invite: string
  maxPlayers: number
  created: number
  adminName: string | null
  day: number
  startYear: number
  paused: boolean
  minutesPerDay: number
  players: AdminPlayer[]
}

export const adminOverview = () => call<{ users: AdminUser[]; worlds: AdminWorld[] }>('/api/admin/overview')
export const adminBan = (uid: string, on: boolean) => call('/api/admin/ban', { uid, on })
export const adminWorld = (id: string, kind: 'money' | 'planes' | 'reset' | 'pause' | 'remove' | 'delete', args: Record<string, unknown> = {}) =>
  call(`/api/admin/worlds/${id}/${kind}`, args)
