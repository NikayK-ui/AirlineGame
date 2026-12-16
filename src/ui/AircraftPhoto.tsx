import { useEffect, useRef, useState } from 'react'
import type { AircraftType } from '../engine/types'
import { useRunningGame } from '../game'
import { AircraftArt } from './AircraftArt'
import { variant, variantRegex } from './photoSearch'

/**
 * Real photo of an aircraft type, loaded in the player's browser from Wikipedia/Wikimedia Commons.
 * Only files hosted on Commons (freely licensed) are used, always with the author and licence shown.
 * Falls back to the drawn side view when nothing suitable is found or the network is unavailable.
 */

interface Photo {
  url: string
  page: string // Commons file page
  author: string
  license: string
}

const CACHE_KEY = 'airline-game-photos-v3'
const cache: Record<string, Photo | null> = (() => {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}')
  } catch {
    return {}
  }
})()
const pending = new Map<string, Promise<Photo | null>>()

function saveCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch {
    // storage full: photos are simply fetched again next time
  }
}

/** Wikipedia names for types whose game name finds the wrong article (it then shows a logo or a drawing). */
const SEARCH: [RegExp, string][] = [
  [/BAe-146/i, 'British Aerospace 146'],
  [/J-31/i, 'British Aerospace Jetstream 31'],
  [/J-41/i, 'British Aerospace Jetstream 41'],
  [/BAE Systems ATP/i, 'British Aerospace ATP'],
]

/** Hand-picked Commons photos for types where the search finds a poor one (e.g. only the nose). */
const PINNED: Record<string, string> = {
  'Boeing 727-200': 'Boeing 727-200 Advanced Champion LAX.jpg',
}

async function lookupPinned(file: string): Promise<Photo | null> {
  const info = await fetchJson(
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&titles=${encodeURIComponent('File:' + file)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640`,
  )
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const page: any = Object.values(info?.query?.pages ?? {})[0]
  const ii = page?.imageinfo?.[0]
  return ii && page.missing === undefined ? toPhoto(ii) : null
}

/** Search terms per type; most names work as they are. */
function searchTerm(t: AircraftType): string {
  for (const [re, term] of SEARCH) if (re.test(t.name)) return term
  const name = t.name.replace(/\s*\(.*\)\s*/g, ' ').trim()
  return name.toLowerCase().includes(t.maker.toLowerCase()) ? name : t.maker + ' ' + name
}

function stripHtml(html: string): string {
  const d = document.createElement('div')
  d.innerHTML = html
  return (d.textContent ?? '').replace(/\s+/g, ' ').trim()
}

// A few requests at a time, so a long market list does not flood Wikipedia.
let running = 0
const queue: (() => void)[] = []
async function limited<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= 3) await new Promise<void>((r) => queue.push(r))
  running++
  try {
    return await fn()
  } finally {
    running--
    queue.shift()?.()
  }
}

async function fetchJson(url: string) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(String(r.status))
  return r.json()
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toPhoto(ii: any): Photo {
  const meta = ii.extmetadata ?? {}
  return {
    url: ii.thumburl ?? ii.url,
    page: ii.descriptionurl,
    author: stripHtml(meta.Artist?.value ?? '') || 'Wikimedia Commons',
    license: meta.LicenseShortName?.value ?? '',
  }
}

const NOT_A_PLANE_PHOTO = /cockpit|cabin|interior|seat|galley|\bmodel|\btoy|diagram|drawing|logo|3-view|wreck|crash|\bengine/i

// Photos already given to a type: sister types must not share one.
const claimed = new Set<string>()
for (const p of Object.values(cache)) if (p) claimed.add(p.url)

/** Photos on Commons whose file name has the exact variant, e.g. "KLM Airbus A310-300 PH-AGA.jpg". */
async function lookupVariant(t: AircraftType): Promise<Photo | null> {
  const v = variant(t)
  const re = variantRegex(v)
  const q = encodeURIComponent(`${searchTerm(t)} intitle:"${v}" filetype:bitmap`)
  const res = await fetchJson(
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=20&gsrsearch=${q}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640`,
  )
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pages: any[] = Object.values(res?.query?.pages ?? {}).sort((a: any, b: any) => a.index - b.index)
  for (const p of pages) {
    const title = String(p.title ?? '').replace(/^File:/, '')
    if (!/\.jpe?g$/i.test(title) || NOT_A_PLANE_PHOTO.test(title) || !re.test(title.replace(/_/g, ' '))) continue
    const ii = p.imageinfo?.[0]
    if (!ii) continue
    const photo = toPhoto(ii)
    if (claimed.has(photo.url)) continue
    return photo
  }
  return null
}

async function lookup(t: AircraftType): Promise<Photo | null> {
  const pin = PINNED[t.name]
  if (pin) {
    const photo = await lookupPinned(pin).catch(() => null)
    if (photo) {
      claimed.add(photo.url)
      return photo
    }
  }
  const exact = await lookupVariant(t).catch(() => null)
  if (exact) {
    claimed.add(exact.url)
    return exact
  }
  const q = encodeURIComponent(searchTerm(t))
  const wiki = await fetchJson(
    `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=0&gsrlimit=3&gsrsearch=${q}&prop=pageimages&piprop=name`,
  )
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pages: any[] = Object.values(wiki?.query?.pages ?? {}).sort((a: any, b: any) => a.index - b.index)
  for (const p of pages) {
    // Only real photos: drawings, logos and diagrams are usually SVG, PNG or GIF.
    if (!p.pageimage || !/\.jpe?g$/i.test(p.pageimage)) continue
    const file = encodeURIComponent('File:' + p.pageimage)
    const info = await fetchJson(
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&titles=${file}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640`,
    )
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const page: any = Object.values(info?.query?.pages ?? {})[0]
    const ii = page?.imageinfo?.[0]
    if (!ii || page.missing !== undefined) continue // not on Commons, so not freely licensed
    const photo = toPhoto(ii)
    if (claimed.has(photo.url)) continue // a sister type has it: the drawing is better than a wrong photo
    claimed.add(photo.url)
    return photo
  }
  return null
}

function getPhoto(t: AircraftType): Promise<Photo | null> {
  const pin = PINNED[t.name]
  const cached = cache[t.id]
  // A photo saved before the type got a pinned one is looked up again.
  const stale = pin && !(cached && cached.url.includes(encodeURIComponent(pin.replace(/ /g, '_')).replace(/%2F/g, '/')))
  if (t.id in cache && !stale) return Promise.resolve(cached)
  let p = pending.get(t.id)
  if (!p) {
    p = limited(() => lookup(t))
      .then((photo) => {
        cache[t.id] = photo
        saveCache()
        return photo
      })
      .catch(() => null) // offline or blocked: try again next session
    pending.set(t.id, p)
  }
  return p
}

export function AircraftPhoto({ type, width = 220 }: { type: AircraftType; width?: number }) {
  const { t } = useRunningGame()
  const [photo, setPhoto] = useState<Photo | null | undefined>(cache[type.id])
  const [broken, setBroken] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setPhoto(cache[type.id])
    setBroken(false)
    if (type.id in cache) return
    const el = ref.current
    if (!el) return
    let alive = true
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      io.disconnect()
      getPhoto(type).then((p) => alive && setPhoto(p))
    })
    io.observe(el)
    return () => {
      alive = false
      io.disconnect()
    }
  }, [type])

  if (photo && !broken) {
    return (
      <figure className="photo" style={{ width }}>
        <img src={photo.url} alt={type.name} loading="lazy" onError={() => setBroken(true)} />
        <figcaption>
          <a href={photo.page} target="_blank" rel="noreferrer">
            {t('market.photoBy', { who: photo.author })}
            {photo.license ? ' · ' + photo.license : ''}
          </a>
        </figcaption>
      </figure>
    )
  }
  return (
    <div ref={ref} style={{ width }}>
      <AircraftArt type={type} width={width} />
    </div>
  )
}
