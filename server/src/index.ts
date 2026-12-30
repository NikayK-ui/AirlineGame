// Airline Game server: a Cloudflare Worker with two kinds of Durable Objects.
// - Accounts (one): users, sessions and the list of worlds with their invite codes.
// - WorldRoom (one per world): the world itself, its clock (an alarm per game day) and the live connections.
import { DurableObject } from 'cloudflare:workers'
import * as M from '../../src/engine/multi'
import * as A from '../../src/engine/admin'
import { GameError } from '../../src/engine/sim'
import { checksum, diff, type Json } from '../../src/engine/sync'
import { realNameClash } from '../../src/engine/realAirlines'
import type { Settings } from '../../src/engine/types'

interface Env {
  ACCOUNTS: DurableObjectNamespace<Accounts>
  WORLDS: DurableObjectNamespace<WorldRoom>
  ALLOWED_ORIGINS: string
  ADMIN_NAMES?: string // extra site admins by account name, comma separated
}

// ---------- helpers ----------

function cors(env: Env, req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? ''
  const allowed = env.ALLOWED_ORIGINS.split(',').map((x) => x.trim())
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    Vary: 'Origin',
  }
}

function json(env: Env, req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors(env, req) } })
}

function randomToken(bytes = 24): string {
  const a = new Uint8Array(bytes)
  crypto.getRandomValues(a)
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function inviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const a = new Uint8Array(8)
  crypto.getRandomValues(a)
  return [...a].map((b) => chars[b % chars.length]).join('')
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100_000 }, key, 256)
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

class ApiError extends Error {
  constructor(public key: string, public status = 400) {
    super(key)
  }
}

// ---------- accounts ----------

export interface WorldInfo {
  id: string
  name: string
  admin: string
  invite: string
  players: number
  maxPlayers: number
  /** This player's own airline in the world, for the start menu. */
  mine?: { airline: string; startYear: number; day: number; cash: number } | null
}

interface ChatMessage {
  id: string
  user: string
  airline: string
  text: string
  at: number
}
const CHAT_MAX = 500
const REQUEST_MSG_MAX = 300

interface JoinRequest {
  uid: string
  user: string
  world: string
  worldName: string
  airline: string
  home: string
  message: string
  created: number
}

export class Accounts extends DurableObject<Env> {
  sql: SqlStorage
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.sql.exec(`CREATE TABLE IF NOT EXISTS users (uid TEXT PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, salt TEXT, hash TEXT, created INTEGER)`)
    this.sql.exec(`CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, uid TEXT, created INTEGER)`)
    this.sql.exec(`CREATE TABLE IF NOT EXISTS worlds (id TEXT PRIMARY KEY, name TEXT, admin TEXT, invite TEXT UNIQUE, max_players INTEGER, created INTEGER)`)
    this.sql.exec(`CREATE TABLE IF NOT EXISTS members (uid TEXT, world TEXT, PRIMARY KEY (uid, world))`)
    this.sql.exec(`CREATE TABLE IF NOT EXISTS bans (uid TEXT PRIMARY KEY, at INTEGER)`)
    this.sql.exec(`CREATE TABLE IF NOT EXISTS requests (uid TEXT, world TEXT, airline TEXT, home TEXT, message TEXT, created INTEGER, status TEXT, PRIMARY KEY (uid, world))`)
  }

  /** Site admins see the admin portal: the accounts in ADMIN_NAMES (wrangler.jsonc), or else the very first account. */
  isSiteAdmin(uid: string): boolean {
    // With ADMIN_NAMES set only those accounts are admins; without it the very first account is.
    const names = (this.env.ADMIN_NAMES ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)
    if (!names.length) {
      const r = this.sql.exec(`SELECT uid FROM users ORDER BY created ASC LIMIT 1`).toArray()[0] as { uid: string } | undefined
      return !!r && r.uid === uid
    }
    const u = this.sql.exec(`SELECT name FROM users WHERE uid = ?`, uid).toArray()[0] as { name: string } | undefined
    return !!u && names.includes(u.name.toLowerCase())
  }

  private isBanned(uid: string): boolean {
    return this.sql.exec(`SELECT 1 FROM bans WHERE uid = ?`, uid).toArray().length > 0
  }

  adminUsers() {
    const rows = this.sql.exec(
      `SELECT u.uid AS uid, u.name AS name, u.created AS created, (SELECT COUNT(*) FROM bans b WHERE b.uid = u.uid) AS banned,
        (SELECT group_concat(w.name, ', ') FROM members m JOIN worlds w ON w.id = m.world WHERE m.uid = u.uid) AS worlds
       FROM users u ORDER BY u.created ASC`).toArray() as unknown as { uid: string; name: string; created: number; banned: number; worlds: string | null }[]
    return rows.map((r) => ({ ...r, banned: r.banned > 0, worlds: r.worlds ?? '' }))
  }

  adminWorlds() {
    return this.sql.exec(
      `SELECT w.id AS id, w.name AS name, w.invite AS invite, w.max_players AS maxPlayers, w.created AS created, u.name AS adminName
       FROM worlds w LEFT JOIN users u ON u.uid = w.admin ORDER BY w.created DESC`).toArray() as unknown as { id: string; name: string; invite: string; maxPlayers: number; created: number; adminName: string | null }[]
  }

  /** A banned account cannot log in, and its open sessions end at once. */
  setBan(uid: string, on: boolean) {
    if (this.isSiteAdmin(uid)) throw new ApiError('admin.notSelf') // admins cannot ban each other or themselves
    if (on) {
      this.sql.exec(`INSERT OR IGNORE INTO bans VALUES (?, ?)`, uid, Date.now())
      this.sql.exec(`DELETE FROM sessions WHERE uid = ?`, uid)
    } else this.sql.exec(`DELETE FROM bans WHERE uid = ?`, uid)
  }

  removeMember(uid: string, world: string) {
    this.sql.exec(`DELETE FROM members WHERE uid = ? AND world = ?`, uid, world)
  }

  deleteWorld(id: string) {
    this.sql.exec(`DELETE FROM members WHERE world = ?`, id)
    this.sql.exec(`DELETE FROM requests WHERE world = ?`, id)
    this.sql.exec(`DELETE FROM worlds WHERE id = ?`, id)
  }

  worldExists(id: string): boolean {
    return this.sql.exec(`SELECT 1 FROM worlds WHERE id = ?`, id).toArray().length > 0
  }

  private worldByInvite(code: string) {
    return this.sql.exec(`SELECT id, max_players FROM worlds WHERE invite = ?`, code.trim().toUpperCase()).toArray()[0] as { id: string; max_players: number } | undefined
  }

  /** Anyone may make an account. A code is optional; a wrong code is refused so typos show. */
  async register(name: string, password: string, invite: string): Promise<{ token: string; uid: string }> {
    name = name.trim()
    if (!/^[\p{L}\p{N}_.-]{3,24}$/u.test(name)) throw new ApiError('mp.badName')
    if (password.length < 6) throw new ApiError('mp.shortPassword')
    const users = (this.sql.exec(`SELECT COUNT(*) AS n FROM users`).one() as { n: number }).n
    if (users > 0 && (invite ?? '').trim() && !this.worldByInvite(invite ?? '')) throw new ApiError('mp.badInvite')
    if (this.sql.exec(`SELECT uid FROM users WHERE name = ?`, name).toArray().length) throw new ApiError('mp.nameTaken')
    const uid = 'u' + randomToken(8)
    const salt = randomToken(16)
    this.sql.exec(`INSERT INTO users VALUES (?, ?, ?, ?, ?)`, uid, name, salt, await hashPassword(password, salt), Date.now())
    return this.newSession(uid)
  }

  async login(name: string, password: string): Promise<{ token: string; uid: string }> {
    const u = this.sql.exec(`SELECT uid, salt, hash FROM users WHERE name = ?`, name.trim()).toArray()[0] as { uid: string; salt: string; hash: string } | undefined
    if (!u || (await hashPassword(password, u.salt)) !== u.hash) throw new ApiError('mp.badLogin', 401)
    if (this.isBanned(u.uid)) throw new ApiError('mp.banned', 403)
    return this.newSession(u.uid)
  }

  private newSession(uid: string) {
    const token = randomToken()
    this.sql.exec(`INSERT INTO sessions VALUES (?, ?, ?)`, token, uid, Date.now())
    return { token, uid }
  }

  /** The user behind a session token, or null. */
  whoami(token: string): { uid: string; name: string } | null {
    const r = this.sql.exec(`SELECT u.uid AS uid, u.name AS name FROM sessions s JOIN users u ON u.uid = s.uid WHERE s.token = ? AND u.uid NOT IN (SELECT uid FROM bans)`, token).toArray()[0]
    return (r as { uid: string; name: string } | undefined) ?? null
  }

  logout(token: string) {
    this.sql.exec(`DELETE FROM sessions WHERE token = ?`, token)
  }

  worldsOf(uid: string): WorldInfo[] {
    const rows = this.sql.exec(
      `SELECT w.id AS id, w.name AS name, w.admin AS admin, w.invite AS invite, w.max_players AS maxPlayers,
        (SELECT COUNT(*) FROM members m2 WHERE m2.world = w.id) AS players
       FROM worlds w JOIN members m ON m.world = w.id WHERE m.uid = ? ORDER BY w.created DESC`, uid).toArray()
    return rows as unknown as WorldInfo[]
  }

  /** Every world, for the open list: founder, players, and whether you are in it or asked to join. */
  allWorlds(uid: string) {
    return this.sql.exec(
      `SELECT w.id AS id, w.name AS name, u.name AS founder, w.max_players AS maxPlayers,
        (SELECT COUNT(*) FROM members m WHERE m.world = w.id) AS players,
        (SELECT COUNT(*) FROM members m WHERE m.world = w.id AND m.uid = ?) AS member,
        (SELECT r.status FROM requests r WHERE r.world = w.id AND r.uid = ?) AS request
       FROM worlds w LEFT JOIN users u ON u.uid = w.admin ORDER BY w.created DESC`, uid, uid).toArray().map((r) => ({ ...r, member: (r.member as number) > 0 }))
  }

  worldAdmin(id: string): string | null {
    const r = this.sql.exec(`SELECT admin FROM worlds WHERE id = ?`, id).toArray()[0] as { admin: string } | undefined
    return r?.admin ?? null
  }

  /** A request to join a world without its code. A new request replaces an old (refused) one. */
  addRequest(uid: string, world: string, airline: string, home: string, message: string) {
    if (!this.worldExists(world)) throw new ApiError('mp.noWorld', 404)
    if (this.isMember(uid, world)) throw new ApiError('mp.alreadyIn')
    this.sql.exec(`INSERT OR REPLACE INTO requests VALUES (?, ?, ?, ?, ?, ?, 'pending')`, uid, world, airline, home, message, Date.now())
  }

  cancelRequest(uid: string, world: string) {
    this.sql.exec(`DELETE FROM requests WHERE uid = ? AND world = ? AND status = 'pending'`, uid, world)
  }

  /** Open requests for the worlds this user founded (or for one world). */
  pendingFor(admin: string, world?: string): JoinRequest[] {
    return this.sql.exec(
      `SELECT r.uid AS uid, u.name AS user, r.world AS world, w.name AS worldName, r.airline AS airline, r.home AS home, r.message AS message, r.created AS created
       FROM requests r JOIN worlds w ON w.id = r.world JOIN users u ON u.uid = r.uid
       WHERE r.status = 'pending' AND w.admin = ? AND (? = '' OR r.world = ?) ORDER BY r.created ASC`, admin, world ?? '', world ?? '').toArray() as unknown as JoinRequest[]
  }

  /** The founder's answer: the request (to join the player on yes), marked accepted or refused. */
  decide(admin: string, world: string, uid: string, accept: boolean): JoinRequest {
    if (this.worldAdmin(world) !== admin) throw new ApiError('mp.adminOnly', 403)
    const r = this.pendingFor(admin, world).find((x) => x.uid === uid)
    if (!r) throw new ApiError('mp.noRequest', 404)
    this.sql.exec(`UPDATE requests SET status = ? WHERE uid = ? AND world = ?`, accept ? 'accepted' : 'refused', uid, world)
    return r
  }

  /** Sets a request back to pending (when joining failed after a yes). */
  reopenRequest(uid: string, world: string) {
    this.sql.exec(`UPDATE requests SET status = 'pending' WHERE uid = ? AND world = ?`, uid, world)
  }

  addWorld(id: string, name: string, admin: string, maxPlayers: number): string {
    const invite = inviteCode()
    this.sql.exec(`INSERT INTO worlds VALUES (?, ?, ?, ?, ?, ?)`, id, name, admin, invite, maxPlayers, Date.now())
    return invite
  }

  worldIdByInvite(code: string): string | null {
    return this.worldByInvite(code)?.id ?? null
  }

  addMember(uid: string, world: string) {
    this.sql.exec(`INSERT OR IGNORE INTO members VALUES (?, ?)`, uid, world)
  }

  isMember(uid: string, world: string): boolean {
    return this.sql.exec(`SELECT 1 FROM members WHERE uid = ? AND world = ?`, uid, world).toArray().length > 0
  }
}

// ---------- worlds ----------

const BACKUP_EVERY_MS = 24 * 3600 * 1000

/** What a live connection remembers, also while the world sleeps: whether the page can handle changes only (pages from
 *  before that always get the whole game), and the checksum of the game it has. */
interface Conn {
  sync: boolean
  sum?: number
}

/** Each connected player's game as it was before a change, as JSON text. */
type Before = Map<string, string>

/** A player's game without the clock: that is sent apart, because it moves without anything else changing. */
function withoutClock(text: string): { view: { [k: string]: Json }; at: number } {
  const { lastTickAt, ...view } = JSON.parse(text) as { [k: string]: Json }
  return { view, at: lastTickAt as number }
}

export class WorldRoom extends DurableObject<Env> {
  world: M.World | null = null

  private async load(): Promise<M.World | null> {
    if (this.world) return this.world
    const meta = await this.ctx.storage.get<Omit<M.World, 'host' | 'players'>>('meta')
    if (!meta) return null
    const host = await this.ctx.storage.get<M.World['host']>('host')
    const uids = (await this.ctx.storage.get<string[]>('uids')) ?? []
    const players: M.World['players'] = {}
    for (const uid of uids) {
      const p = await this.ctx.storage.get<M.PlayerSlot>('p:' + uid)
      if (p) players[uid] = p
    }
    this.world = { ...meta, host: host!, players }
    return this.world
  }

  private async save(changedPlayers?: string[]) {
    const w = this.world
    if (!w) return
    const { host, players, ...meta } = w
    const puts: Record<string, unknown> = { meta, host, uids: Object.keys(players) }
    for (const uid of changedPlayers ?? Object.keys(players)) puts['p:' + uid] = players[uid]
    await this.ctx.storage.put(puts)
    const last = (await this.ctx.storage.get<number>('lastBackup')) ?? 0
    if (Date.now() - last > BACKUP_EVERY_MS) {
      const day = new Date().toISOString().slice(0, 10)
      await this.ctx.storage.put({ ['backup:' + day]: JSON.stringify(w), lastBackup: Date.now() })
      const keys = [...(await this.ctx.storage.list({ prefix: 'backup:' })).keys()].sort()
      for (const k of keys.slice(0, Math.max(0, keys.length - 3))) await this.ctx.storage.delete(k)
    }
  }

  private async schedule() {
    const w = this.world
    if (!w) return
    await this.ctx.storage.setAlarm(w.host.paused ? Date.now() + 3600_000 : Math.max(Date.now() + 1000, M.nextTickAt(w)))
  }

  async init(id: string, name: string, settings: Settings, admin: { uid: string; user: string }, invite: string, maxPlayers: number) {
    if (await this.load()) throw new ApiError('mp.exists')
    this.world = M.createWorld(id, name, settings, admin, invite, maxPlayers)
    await this.save()
    await this.schedule()
  }

  async join(uid: string, user: string, airlineName: string, homeIata: string) {
    const w = await this.load()
    if (!w) throw new ApiError('mp.noWorld', 404)
    await this.tick(w)
    const before = this.before(w)
    try {
      M.joinWorld(w, uid, user, airlineName, homeIata)
    } catch (e) {
      if (e instanceof GameError) throw new ApiError(e.key)
      throw e
    }
    await this.save()
    this.broadcast(before)
  }

  /** Would this player be let in now (room, base, airline name)? Checked before a request goes to the founder. */
  async checkJoin(uid: string, homeIata: string, airlineName: string) {
    const w = await this.load()
    if (!w) throw new ApiError('mp.noWorld', 404)
    const problem = M.joinProblem(w, uid, homeIata, airlineName)
    if (problem) throw new ApiError(problem)
  }

  /** Tells the founder, if they are in the game, about open join requests. */
  async pushRequests(admin: string, list: JoinRequest[]) {
    const msg = JSON.stringify({ t: 'requests', list })
    for (const ws of this.ctx.getWebSockets(admin)) {
      try {
        ws.send(msg)
      } catch {
        /* closed */
      }
    }
  }

  async summary(): Promise<{ players: { user: string; airline: string; planes: number; autopilot: boolean }[]; paused: boolean; day: number } | null> {
    const w = await this.load()
    if (!w) return null
    return {
      players: Object.values(w.players).map((p) => ({ user: p.user, airline: p.state.settings.airlineName, planes: p.state.planes.length, autopilot: !!p.autopilot })),
      paused: w.host.paused,
      day: w.host.day,
    }
  }

  /** Who already sits at an airport (computer airlines with their hub there, players with their home there), for the join screen. */
  async baseInfo(iata: string): Promise<{ baseRival: boolean; here: { name: string; human: boolean }[] }> {
    const w = await this.load()
    if (!w) throw new ApiError('mp.noWorld', 404)
    const here = [
      ...w.host.ai.filter((a) => a.hub === iata && !a.human).map((a) => ({ name: a.name, human: false })),
      ...Object.values(w.players).filter((p) => p.state.settings.homeIata === iata).map((p) => ({ name: p.state.settings.airlineName, human: true })),
    ]
    return { baseRival: w.host.settings.baseRival !== false, here }
  }

  /** One player's airline name, game date and cash, for the world list in the start menu. */
  async mine(uid: string): Promise<{ airline: string; startYear: number; day: number; cash: number } | null> {
    const w = await this.load()
    const p = w?.players[uid]
    if (!w || !p) return null
    return { airline: p.state.settings.airlineName, startYear: w.host.settings.startYear, day: w.host.day, cash: p.state.cash }
  }

  async exportWorld(uid: string): Promise<string> {
    const w = await this.load()
    if (!w || w.admin !== uid) throw new ApiError('mp.adminOnly', 403)
    return JSON.stringify(w)
  }

  async adminInfo() {
    const w = await this.load()
    if (!w) return null
    await this.tick(w)
    return { day: w.host.day, startYear: w.host.settings.startYear, paused: w.host.paused, minutesPerDay: w.host.settings.minutesPerDay, players: A.adminPlayers(w) }
  }

  /** Tools for the site owner. Kicks a removed player's open connections. */
  async admin(kind: string, args: { uid?: string; amount?: number; typeId?: string; count?: number; base?: string; on?: boolean }) {
    const w = await this.load()
    if (!w) throw new ApiError('mp.noWorld', 404)
    await this.tick(w)
    const before = this.before(w)
    try {
      if (kind === 'money') A.adminGiveMoney(w, args.uid ?? '', Number(args.amount))
      else if (kind === 'planes') A.adminGivePlanes(w, args.uid ?? '', String(args.typeId ?? ''), Number(args.count ?? 1), args.base)
      else if (kind === 'reset') A.adminResetWorld(w)
      else if (kind === 'pause') A.adminSetPaused(w, !!args.on)
      else if (kind === 'remove') A.adminRemovePlayer(w, args.uid ?? '')
      else throw new ApiError('mp.notFound', 404)
    } catch (e) {
      if (e instanceof GameError) throw new ApiError(e.key)
      throw e
    }
    if (kind === 'reset') {
      this.chatLog = []
      await this.ctx.storage.put('chat', [])
    }
    if (kind === 'remove' || kind === 'reset') await this.ctx.storage.delete([...(await this.ctx.storage.list({ prefix: 'p:' })).keys()])
    await this.save()
    await this.schedule()
    if (kind === 'remove') for (const ws of this.ctx.getWebSockets(args.uid ?? '')) ws.close(4003, 'removed')
    this.broadcast(before)
    this.sendPlayers()
  }

  /** Removes the world for good, with its backups. */
  async destroy() {
    for (const ws of this.ctx.getWebSockets()) ws.close(4004, 'deleted')
    await this.ctx.storage.deleteAlarm()
    await this.ctx.storage.deleteAll()
    this.world = null
  }

  async alarm() {
    const w = await this.load()
    if (!w) return
    await this.tick(w)
    await this.schedule()
  }

  /** Simulates the days that are due and tells everyone. Returns how many days passed. */
  private async tick(w: M.World): Promise<number> {
    const before = M.dayDue(w) ? this.before(w) : undefined
    const n = M.tickWorld(w)
    if (n > 0) {
      await this.save()
      this.broadcast(before)
    }
    return n
  }

  /** The games of the connected players as they are now. Take this before a change, to send only the difference after it. */
  private before(w: M.World): Before {
    const out: Before = new Map()
    for (const ws of this.ctx.getWebSockets()) {
      const [uid] = this.ctx.getTags(ws)
      if (w.players[uid] && !out.has(uid) && this.conn(ws).sync) out.set(uid, M.playerViewText(w, uid))
    }
    return out
  }

  private conn(ws: WebSocket): Conn {
    return (ws.deserializeAttachment() as Conn | null) ?? { sync: false }
  }

  /** Sends every connected player (or only one) what changed in their own view of the world. */
  private broadcast(before?: Before, only?: string) {
    const w = this.world
    if (!w) return
    const byPlayer = new Map<string, WebSocket[]>()
    for (const ws of this.ctx.getWebSockets()) {
      const [uid] = this.ctx.getTags(ws)
      if ((only && uid !== only) || !w.players[uid]) continue
      byPlayer.set(uid, [...(byPlayer.get(uid) ?? []), ws])
    }
    for (const [uid, sockets] of byPlayer) {
      const text = M.playerViewText(w, uid)
      if (!sockets.some((ws) => this.conn(ws).sync)) {
        for (const ws of sockets) this.sendWhole(ws, w, uid, text)
        continue
      }
      const { view, at } = withoutClock(text)
      const sum = checksum(view)
      const old = before?.has(uid) ? withoutClock(before.get(uid)!).view : undefined
      const oldSum = old && checksum(old)
      let patch: string | undefined
      for (const ws of sockets) {
        const c = this.conn(ws)
        // The whole game when this page has something else than we think: an older version, or a change it never got.
        if (!c.sync || c.sum === undefined || (c.sum !== sum && c.sum !== oldSum)) {
          this.sendWhole(ws, w, uid, text, sum)
          continue
        }
        const world = this.worldInfo(w, uid)
        const msg = c.sum === sum ? JSON.stringify({ t: 'patch', sum, at, world }) : (patch ??= JSON.stringify({ t: 'patch', c: diff(old!, view), sum, at, world }))
        if (msg.length > text.length) this.sendWhole(ws, w, uid, text, sum)
        else if (this.send(ws, msg)) ws.serializeAttachment({ sync: true, sum } satisfies Conn)
      }
    }
  }

  /** The whole game: when a page connects, for older pages, and when a page turns out to be out of step. */
  private sendWhole(ws: WebSocket, w: M.World, uid: string, text = M.playerViewText(w, uid), sum?: number) {
    const c = this.conn(ws)
    if (c.sync) sum ??= checksum(withoutClock(text).view)
    // The game is already JSON text, so it goes in as it is.
    if (this.send(ws, `{"t":"state","sum":${sum ?? 0},"world":${JSON.stringify(this.worldInfo(w, uid))},"s":${text}}`) && c.sync) ws.serializeAttachment({ sync: true, sum } satisfies Conn)
  }

  private send(ws: WebSocket, msg: string): boolean {
    try {
      ws.send(msg)
      return true
    } catch {
      return false // closed
    }
  }

  private worldInfo(w: M.World, uid: string) {
    return { id: w.id, name: w.name, admin: w.admin === uid, invite: w.admin === uid ? w.invite : undefined, players: this.playerList(w),
    }
  }

  private playerList(w: M.World, leaving?: WebSocket) {
    return Object.values(w.players).map((p) => ({
      uid: p.uid,
      user: p.user,
      airline: p.state.settings.airlineName,
      home: p.state.settings.homeIata,
      online: this.ctx.getWebSockets(p.uid).some((x) => x !== leaving),
      autopilot: !!p.autopilot,
      bankrupt: p.state.financeState === 'bankrupt',
    }))
  }

  private chatLog: ChatMessage[] | null = null
  private lastChat = new Map<string, number>()

  private async loadChat(): Promise<ChatMessage[]> {
    if (!this.chatLog) this.chatLog = (await this.ctx.storage.get<ChatMessage[]>('chat')) ?? []
    return this.chatLog
  }

  private chatRead: Record<string, number> | null = null

  /** Until when each player has read the chat (ms), so messages sent while they were away show up as unread. */
  private async loadChatRead(): Promise<Record<string, number>> {
    if (!this.chatRead) this.chatRead = (await this.ctx.storage.get<Record<string, number>>('chatRead')) ?? {}
    return this.chatRead
  }

  /** The player has seen the chat up to this message. Their other open pages hear it too. */
  private async markChatRead(uid: string, at: number) {
    const last = (await this.loadChat()).at(-1)?.at ?? 0
    const read = await this.loadChatRead()
    const upTo = Math.min(at, last)
    if (!(upTo > (read[uid] ?? 0))) return
    read[uid] = upTo
    await this.ctx.storage.put('chatRead', read)
    for (const ws of this.ctx.getWebSockets(uid)) this.send(ws, JSON.stringify({ t: 'chatread', at: upTo }))
  }

  /** A chat line from a player: kept (the last 200) and sent to everyone in the world. */
  private async chat(ws: WebSocket, uid: string, w: M.World, raw: string) {
    const text = raw.replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX)
    if (!text) return
    const now = Date.now()
    if (now - (this.lastChat.get(uid) ?? 0) < 1000) {
      ws.send(JSON.stringify({ t: 'ack', err: { key: 'mp.chatTooFast' } }))
      return
    }
    this.lastChat.set(uid, now)
    const p = w.players[uid]
    const line: ChatMessage = { id: now.toString(36) + uid.slice(-3), user: p.user, airline: p.state.settings.airlineName, text, at: now }
    const log = await this.loadChat()
    log.push(line)
    if (log.length > 200) log.splice(0, log.length - 200)
    await this.ctx.storage.put('chat', log)
    const out = JSON.stringify({ t: 'chat', msg: line })
    for (const x of this.ctx.getWebSockets()) {
      try {
        x.send(out)
      } catch {
        /* closed */
      }
    }
  }

  /** Tells everyone who is online now (cheap: no game state). */
  private sendPlayers(leaving?: WebSocket) {
    const w = this.world
    if (!w) return
    const msg = JSON.stringify({ t: 'players', players: this.playerList(w, leaving) })
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === leaving) continue
      try {
        ws.send(msg)
      } catch {
        /* closed */
      }
    }
  }

  async fetch(req: Request): Promise<Response> {
    const uid = req.headers.get('X-Uid')
    if (!uid || req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 400 })
    const w = await this.load()
    if (!w || !w.players[uid]) return new Response('not in world', { status: 403 })
    const pair = new WebSocketPair()
    this.ctx.acceptWebSocket(pair[1], [uid])
    pair[1].serializeAttachment({ sync: new URL(req.url).searchParams.get('sync') === '1' } satisfies Conn)
    const read = await this.loadChatRead()
    if (read[uid] === undefined) {
      // Never opened the chat since this is kept: everything since the last visit is new.
      read[uid] = w.players[uid].lastSeen
      await this.ctx.storage.put('chatRead', read)
    }
    w.players[uid].lastSeen = Date.now()
    // A due day already sends this page everything; otherwise it gets the game here.
    if (!(await this.tick(w))) this.sendWhole(pair[1], w, uid)
    pair[1].send(JSON.stringify({ t: 'chatlog', msgs: (await this.loadChat()).slice(-100), read: read[uid] }))
    if (w.admin === uid) {
      const accounts = this.env.ACCOUNTS.get(this.env.ACCOUNTS.idFromName('accounts'))
      const list = await accounts.pendingFor(uid, w.id).catch(() => [])
      pair[1].send(JSON.stringify({ t: 'requests', list }))
    }
    this.sendPlayers()
    return new Response(null, { status: 101, webSocket: pair[0] })
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const [uid] = this.ctx.getTags(ws)
    const w = await this.load()
    if (!w || !w.players[uid]) return
    let msg: { t: string; id?: number; calls?: { name: string; args: unknown[] }[]; on?: boolean; minutes?: number; sum?: number }
    try {
      msg = JSON.parse(typeof message === 'string' ? message : new TextDecoder().decode(message))
    } catch {
      return
    }
    w.players[uid].lastSeen = Date.now()
    if (msg.t === 'chat') {
      await this.chat(ws, uid, w, String((msg as { text?: unknown }).text ?? ''))
      return
    }
    if (msg.t === 'chatread') {
      await this.markChatRead(uid, Number((msg as { at?: unknown }).at))
      return
    }
    if (msg.t === 'profile') {
      // Another player's airline for their profile page: only what anyone may see (no cash, no load per route).
      const who = String((msg as { uid?: unknown }).uid ?? '')
      const p = M.playerProfile(w, who)
      ws.send(JSON.stringify({ t: 'profile', uid: who, p }))
      return
    }
    const ticked = await this.tick(w)
    if (msg.t === 'sync') {
      // The page noticed that its game no longer matches.
      this.sendWhole(ws, w, uid)
      return
    }
    if (msg.t === 'ping' && this.conn(ws).sync) {
      // Nothing to send but the clock. Now and then the page adds its checksum, to be sure both have the same game.
      await this.save([uid]) // lastSeen
      if (ticked > 0) await this.schedule()
      else if (msg.sum !== undefined && msg.sum !== checksum(withoutClock(M.playerViewText(w, uid)).view)) this.sendWhole(ws, w, uid)
      else this.send(ws, JSON.stringify({ t: 'at', at: w.host.lastTickAt }))
      return
    }
    const before = this.before(w)
    let err: { key: string; params?: Record<string, string | number> } | null = null
    try {
      if (msg.t === 'act') {
        for (const c of msg.calls ?? []) M.applyAction(w, uid, c.name, c.args)
      } else if (msg.t === 'pause') {
        M.setPaused(w, uid, !!msg.on)
      } else if (msg.t === 'speed') {
        if (uid !== w.admin) throw new GameError('mp.adminOnly')
        w.host.settings.minutesPerDay = Math.max(5, Math.min(30, Math.round(msg.minutes ?? 15)))
      } else if (msg.t === 'ping') {
        // only keeps lastSeen fresh
      }
    } catch (e) {
      if (e instanceof GameError) err = { key: e.key, params: e.params }
      else err = { key: 'mp.serverError', params: { msg: String(e) } }
    }
    if (msg.id !== undefined) ws.send(JSON.stringify({ t: 'ack', id: msg.id, err }))
    const everyone = msg.t === 'pause' || msg.t === 'speed' || (msg.t === 'act' && !err)
    await this.save(everyone ? undefined : [uid])
    if (msg.t === 'pause' || msg.t === 'speed' || ticked > 0) await this.schedule()
    // Your own actions change what others see (competition, slots, used market), so everyone gets a fresh view.
    // After a refused action you get your real game back.
    if (everyone) this.broadcast(before)
    else this.broadcast(before, uid)
  }

  async webSocketClose(ws: WebSocket, code: number) {
    await this.load()
    this.sendPlayers(ws)
    try {
      ws.close(code, 'bye')
    } catch {
      /* already closed */
    }
  }
}

// ---------- the HTTP API ----------

async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T
  } catch {
    throw new ApiError('mp.badRequest')
  }
}

function newWorldId(): string {
  return 'w' + randomToken(6)
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(env, req) })
    const url = new URL(req.url)
    const accounts = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('accounts'))
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '') || url.searchParams.get('token') || ''
    try {
      const path = url.pathname
      if (path === '/api/health') return json(env, req, { ok: true })
      if (path === '/api/register' && req.method === 'POST') {
        const b = await body<{ name: string; password: string; invite?: string }>(req)
        return json(env, req, await accounts.register(b.name ?? '', b.password ?? '', b.invite ?? ''))
      }
      if (path === '/api/login' && req.method === 'POST') {
        const b = await body<{ name: string; password: string }>(req)
        return json(env, req, await accounts.login(b.name ?? '', b.password ?? ''))
      }
      const me = token ? await accounts.whoami(token) : null
      if (!me) throw new ApiError('mp.notLoggedIn', 401)
      if (path === '/api/logout' && req.method === 'POST') {
        await accounts.logout(token)
        return json(env, req, { ok: true })
      }
      if (path === '/api/me') {
        const list = await accounts.worldsOf(me.uid)
        const worlds = await Promise.all(list.map(async (w) => ({ ...w, mine: await env.WORLDS.get(env.WORLDS.idFromName(w.id)).mine(me.uid).catch(() => null) })))
        return json(env, req, { user: me.name, uid: me.uid, worlds, siteAdmin: await accounts.isSiteAdmin(me.uid), requests: await accounts.pendingFor(me.uid) })
      }
      if (path === '/api/worlds/all') return json(env, req, { worlds: await accounts.allWorlds(me.uid) })
      if (path === '/api/request' && req.method === 'POST') {
        const b = await body<{ world: string; airlineName: string; homeIata: string; message?: string }>(req)
        const id = String(b.world ?? '')
        const admin = await accounts.worldAdmin(id)
        if (!admin) throw new ApiError('mp.noWorld', 404)
        const airline = String(b.airlineName ?? '').trim().slice(0, 40)
        if (!airline) throw new ApiError('mp.badRequest')
        const room = env.WORLDS.get(env.WORLDS.idFromName(id))
        await room.checkJoin(me.uid, String(b.homeIata ?? ''), airline)
        await accounts.addRequest(me.uid, id, airline, String(b.homeIata), String(b.message ?? '').replace(/\s+/g, ' ').trim().slice(0, REQUEST_MSG_MAX))
        await room.pushRequests(admin, await accounts.pendingFor(admin, id))
        return json(env, req, { ok: true })
      }
      if (path === '/api/request/cancel' && req.method === 'POST') {
        const b = await body<{ world: string }>(req)
        const id = String(b.world ?? '')
        await accounts.cancelRequest(me.uid, id)
        const admin = await accounts.worldAdmin(id)
        if (admin) await env.WORLDS.get(env.WORLDS.idFromName(id)).pushRequests(admin, await accounts.pendingFor(admin, id))
        return json(env, req, { ok: true })
      }
      if (path === '/api/requests/decide' && req.method === 'POST') {
        const b = await body<{ world: string; uid: string; accept: boolean }>(req)
        const id = String(b.world ?? '')
        const r = await accounts.decide(me.uid, id, String(b.uid ?? ''), !!b.accept)
        const room = env.WORLDS.get(env.WORLDS.idFromName(id))
        if (b.accept) {
          try {
            await room.join(r.uid, r.user, r.airline, r.home)
          } catch (e) {
            await accounts.reopenRequest(r.uid, id)
            throw e
          }
          await accounts.addMember(r.uid, id)
        }
        await room.pushRequests(me.uid, await accounts.pendingFor(me.uid, id))
        return json(env, req, { ok: true, requests: await accounts.pendingFor(me.uid) })
      }
      if (path.startsWith('/api/admin/')) {
        if (!(await accounts.isSiteAdmin(me.uid))) throw new ApiError('mp.adminOnly', 403)
        if (path === '/api/admin/overview') {
          const worlds = await accounts.adminWorlds()
          const info = await Promise.all(worlds.map((w) => env.WORLDS.get(env.WORLDS.idFromName(w.id)).adminInfo()))
          return json(env, req, { users: await accounts.adminUsers(), worlds: worlds.map((w, i) => ({ ...w, ...(info[i] ?? { day: 0, paused: false, minutesPerDay: 0, players: [], startYear: 2000 }) })) })
        }
        if (path === '/api/admin/ban' && req.method === 'POST') {
          const b = await body<{ uid: string; on: boolean }>(req)
          await accounts.setBan(String(b.uid ?? ''), !!b.on)
          return json(env, req, { ok: true })
        }
        const am = path.match(/^\/api\/admin\/worlds\/(w[0-9a-f]+)\/(money|planes|reset|pause|remove|delete)$/)
        if (am && req.method === 'POST') {
          const [, id, kind] = am
          if (!(await accounts.worldExists(id))) throw new ApiError('mp.noWorld', 404)
          const room = env.WORLDS.get(env.WORLDS.idFromName(id))
          const b = await body<{ uid?: string; amount?: number; typeId?: string; count?: number; base?: string; on?: boolean }>(req)
          if (kind === 'delete') {
            await room.destroy()
            await accounts.deleteWorld(id)
          } else {
            await room.admin(kind, b)
            if (kind === 'remove') await accounts.removeMember(String(b.uid ?? ''), id)
          }
          return json(env, req, { ok: true })
        }
        throw new ApiError('mp.notFound', 404)
      }
      if (path === '/api/worlds' && req.method === 'POST') {
        const b = await body<{ name: string; settings: Settings; airlineName: string; homeIata: string; maxPlayers?: number }>(req)
        if (realNameClash(b.airlineName ?? me.name, b.settings?.realAirlines)) throw new ApiError('mp.realName')
        const id = newWorldId()
        const max = Math.max(2, Math.min(20, Math.round(b.maxPlayers ?? 8)))
        const name = (b.name ?? '').trim().slice(0, 40) || 'Wereld'
        const invite = await accounts.addWorld(id, name, me.uid, max)
        const room = env.WORLDS.get(env.WORLDS.idFromName(id))
        await room.init(id, name, { ...b.settings, homeIata: b.homeIata }, { uid: me.uid, user: me.name }, invite, max)
        await room.join(me.uid, me.name, b.airlineName ?? me.name, b.homeIata)
        await accounts.addMember(me.uid, id)
        return json(env, req, { id, invite })
      }
      if (path === '/api/base-info' && req.method === 'POST') {
        const b = await body<{ invite?: string; world?: string; homeIata: string }>(req)
        const id = b.world ? ((await accounts.worldExists(b.world)) ? b.world : null) : await accounts.worldIdByInvite(b.invite ?? '')
        if (!id) throw new ApiError('mp.badInvite', 404)
        const room = env.WORLDS.get(env.WORLDS.idFromName(id))
        return json(env, req, await room.baseInfo(String(b.homeIata ?? '')))
      }
      if (path === '/api/join' && req.method === 'POST') {
        const b = await body<{ invite: string; airlineName: string; homeIata: string }>(req)
        const id = await accounts.worldIdByInvite(b.invite ?? '')
        if (!id) throw new ApiError('mp.badInvite', 404)
        const room = env.WORLDS.get(env.WORLDS.idFromName(id))
        await room.join(me.uid, me.name, b.airlineName ?? me.name, b.homeIata)
        await accounts.addMember(me.uid, id)
        return json(env, req, { id })
      }
      const m = path.match(/^\/api\/worlds\/(w[0-9a-f]+)\/(ws|summary|export)$/)
      if (m) {
        const [, id, what] = m
        if (!(await accounts.isMember(me.uid, id))) throw new ApiError('mp.notInWorld', 403)
        const room = env.WORLDS.get(env.WORLDS.idFromName(id))
        if (what === 'ws') {
          const headers = new Headers(req.headers)
          headers.set('X-Uid', me.uid)
          return room.fetch(new Request(req.url, { headers }))
        }
        if (what === 'summary') return json(env, req, await room.summary())
        return new Response(await room.exportWorld(me.uid), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="${id}.json"`, ...cors(env, req) } })
      }
      throw new ApiError('mp.notFound', 404)
    } catch (e) {
      // Errors thrown inside a Durable Object arrive here as plain errors with the same message.
      const key = e instanceof ApiError ? e.key : e instanceof Error && /^mp\.|^err\.|^admin\./.test(e.message) ? e.message : 'mp.serverError'
      const status = e instanceof ApiError ? e.status : key === 'mp.serverError' ? 500 : 400
      if (key === 'mp.serverError') console.error(e)
      return json(env, req, { error: key }, status)
    }
  },
}
