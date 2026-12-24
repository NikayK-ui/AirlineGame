// ---------- sending only what changed ----------
// Online, the server used to send your whole game again after every day and every action. Now it compares the game it
// sent last with the game as it is now and sends the difference. The page applies that to its own copy and checks a
// checksum of the result; when that does not match it asks for the whole game again.

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

/** A change to one value: a new value, changed/removed keys of an object, or how to build a list from the old one. */
export type Change =
  | null | boolean | number | string // a new simple value
  | { v: Json } // replace by this list or object
  | { o: Record<string, Change>; x?: string[] } // object: changed or new keys, removed keys
  | { a: ListStep[] } // list: these pieces, in order

/** Copy a run from the old list [start, count], add new items, or take one old item and change it. */
export type ListStep = [number, number] | { n: Json[] } | { i: number; c: Change }

const isObj = (x: Json): x is { [k: string]: Json } => typeof x === 'object' && x !== null && !Array.isArray(x)
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)

function same(a: Json, b: Json): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false
    return true
  }
  if (Array.isArray(b)) return false
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length) return false
  for (const k of keys) if (!has(b, k) || !same(a[k], b[k])) return false
  return true
}

/** The items' ids when every item has its own, so planes and routes are recognised after one is added or sold. */
function idIndex(list: Json[]): Map<Json, number> | null {
  const m = new Map<Json, number>()
  for (let i = 0; i < list.length; i++) {
    const x = list[i]
    if (!isObj(x) || (typeof x.id !== 'string' && typeof x.id !== 'number') || m.has(x.id)) return null
    m.set(x.id, i)
  }
  return m
}

function listChange(a: Json[], b: Json[]): Change {
  const steps: ListStep[] = []
  const copy = (i: number) => {
    const last = steps[steps.length - 1]
    if (Array.isArray(last) && last[0] + last[1] === i) last[1]++
    else steps.push([i, 1])
  }
  const add = (x: Json) => {
    const last = steps[steps.length - 1]
    if (last && 'n' in last) last.n.push(x)
    else steps.push({ n: [x] })
  }
  const ids = idIndex(a)
  const byId = ids && idIndex(b) ? ids : null
  // Lists without ids (news, history): find where an equal item was, first the one right after the previous match.
  let byText: Map<string, number> | null = null
  let next = 0
  for (let j = 0; j < b.length; j++) {
    const x = b[j]
    let i: number | undefined
    if (byId) i = byId.get((x as { id: string }).id)
    else if (next < a.length && same(a[next], x)) i = next
    else {
      if (!byText) {
        byText = new Map()
        for (let k = a.length - 1; k >= 0; k--) byText.set(JSON.stringify(a[k]), k)
      }
      i = byText.get(JSON.stringify(x))
      if (i === undefined && a.length === b.length && typeof x === 'object' && x !== null) i = j
    }
    if (i === undefined) {
      add(x)
      continue
    }
    next = i + 1
    const c = diff(a[i], x)
    if (c === undefined) copy(i)
    else if (typeof c !== 'object' || c === null || 'v' in c) add(x)
    else steps.push({ i, c })
  }
  return { a: steps }
}

/** What changed from a to b, or undefined when nothing did. */
export function diff(a: Json, b: Json): Change | undefined {
  if (a === b) return undefined
  if (Array.isArray(a) && Array.isArray(b)) {
    if (same(a, b)) return undefined
    const c = listChange(a, b)
    return JSON.stringify(c).length < JSON.stringify(b).length ? c : { v: b }
  }
  if (isObj(a) && isObj(b)) {
    const o: Record<string, Change> = {}
    let n = 0
    for (const k of Object.keys(b)) {
      const c = has(a, k) ? diff(a[k], b[k]) : replaceBy(b[k])
      if (c !== undefined) {
        o[k] = c
        n++
      }
    }
    const x = Object.keys(a).filter((k) => !has(b, k))
    if (!n && !x.length) return undefined
    return x.length ? { o, x } : { o }
  }
  return replaceBy(b)
}

function replaceBy(x: Json): Change {
  return typeof x === 'object' && x !== null ? { v: x } : x
}

/** The new value. Leaves the old one alone, but shares its unchanged parts. Throws on a change that does not fit. */
export function applyChange(a: Json, c: Change): Json {
  if (typeof c !== 'object' || c === null) return c
  if ('v' in c) return c.v
  if ('o' in c) {
    if (!isObj(a)) throw new Error('sync: not an object')
    const out = { ...a }
    for (const k of c.x ?? []) delete out[k]
    for (const k of Object.keys(c.o)) out[k] = applyChange(a[k], c.o[k])
    return out
  }
  if (!Array.isArray(a)) throw new Error('sync: not a list')
  const out: Json[] = []
  for (const s of c.a) {
    if (Array.isArray(s)) {
      if (s[0] + s[1] > a.length) throw new Error('sync: outside the list')
      for (let i = s[0]; i < s[0] + s[1]; i++) out.push(a[i])
    } else if ('n' in s) for (const x of s.n) out.push(x)
    else out.push(applyChange(a[s.i], s.c))
  }
  return out
}

const f64 = new Float64Array(1)
const u32 = new Uint32Array(f64.buffer)

function mix(h: number, x: number): number {
  h = Math.imul(h ^ x, 0x9e3779b1)
  return h ^ (h >>> 15)
}

function textSum(s: string, h: number): number {
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return mix(h, s.length)
}

/** Checksum of a value. The order of an object's keys does not matter, the order of a list does. */
export function checksum(x: Json): number {
  if (typeof x === 'number') {
    f64[0] = x === 0 ? 0 : x // -0 becomes 0 in JSON
    return mix(mix(0x1234567, u32[0]), u32[1]) >>> 0
  }
  if (typeof x === 'string') return textSum(x, 0x811c9dc5) >>> 0
  if (x === null) return 11
  if (typeof x === 'boolean') return x ? 13 : 17
  if (Array.isArray(x)) {
    let h = mix(0x5bd1e995, x.length)
    for (const y of x) h = mix(h, checksum(y))
    return h >>> 0
  }
  let sum = 0
  for (const k of Object.keys(x)) sum = (sum + mix(textSum(k, 0x2f0b4c47), checksum(x[k]))) | 0
  return mix(0x3c6ef372, sum) >>> 0
}
