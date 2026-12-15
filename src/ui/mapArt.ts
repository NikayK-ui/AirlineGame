import type { WeatherKind } from '../engine/types'

/** Weather symbols for the map, drawn on a canvas (64 px, shown at 32 px). */
export const WEATHER_COLOR: Record<WeatherKind, string> = {
  storm: '#5f3dc4', hurricane: '#c92a2a', typhoon: '#c92a2a', cyclone: '#c92a2a', sandstorm: '#b07d2b', snow: '#1971c2', fog: '#495057',
  wind: '#0c8599', thunder: '#5f3dc4', monsoon: '#1864ab', ice: '#4dabf7', heat: '#e8590c', smoke: '#868e96', volcano: '#a61e4d',
}

function cloud(g: CanvasRenderingContext2D, y = 0) {
  g.beginPath()
  g.arc(-9, y - 4, 10, Math.PI * 0.5, Math.PI * 1.5)
  g.arc(2, y - 10, 12, Math.PI * 1.1, Math.PI * 1.9)
  g.arc(13, y - 2, 9, Math.PI * 1.5, Math.PI * 0.5)
  g.closePath()
  g.fill()
}

function gusts(g: CanvasRenderingContext2D, rows: [number, number][]) {
  for (const [y, w] of rows) {
    g.beginPath()
    g.moveTo(-w / 2, y)
    g.lineTo(w / 2 - 6, y)
    g.arc(w / 2 - 6, y - 5, 5, Math.PI / 2, -Math.PI * 0.6, true)
    g.stroke()
  }
}

export function weatherIcon(kind: WeatherKind): ImageData {
  const size = 64
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const col = WEATHER_COLOR[kind]
  g.translate(32, 32)
  // white disc behind, so the symbol reads on land and sea
  g.fillStyle = 'rgba(255,255,255,0.85)'
  g.beginPath(); g.arc(0, 0, 29, 0, Math.PI * 2); g.fill()
  g.strokeStyle = col
  g.fillStyle = col
  g.lineCap = 'round'
  g.lineJoin = 'round'
  if (kind === 'hurricane' || kind === 'typhoon' || kind === 'cyclone') {
    // the classic two-armed spiral with an eye
    g.lineWidth = 6
    for (const r of [0, Math.PI]) {
      g.save(); g.rotate(r)
      g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(14, -12, 18, -24); g.stroke()
      g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(-16, -6, -8, 4); g.stroke()
      g.restore()
    }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 6, 0, Math.PI * 2); g.fill()
    g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 8, 0, Math.PI * 2); g.stroke()
  } else if (kind === 'snow') {
    g.lineWidth = 4
    for (let i = 0; i < 6; i++) {
      g.save(); g.rotate((i * Math.PI) / 3)
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -22); g.stroke()
      g.beginPath(); g.moveTo(-7, -17); g.lineTo(0, -12); g.lineTo(7, -17); g.stroke()
      g.restore()
    }
  } else if (kind === 'sandstorm') {
    g.lineWidth = 5
    for (const [y, w] of [[-12, 34], [0, 40], [12, 30]] as const) {
      g.beginPath()
      g.moveTo(-w / 2, y)
      g.bezierCurveTo(-w / 6, y - 7, w / 6, y + 7, w / 2, y)
      g.stroke()
    }
    for (const [x, y] of [[18, -20], [22, 8], [-20, 20], [10, 22]]) { g.beginPath(); g.arc(x, y, 2.5, 0, Math.PI * 2); g.fill() }
  } else if (kind === 'fog') {
    g.lineWidth = 5
    for (const [y, w] of [[-14, 30], [-4, 40], [6, 36], [16, 26]] as const) { g.beginPath(); g.moveTo(-w / 2, y); g.lineTo(w / 2, y); g.stroke() }
  } else if (kind === 'thunder') {
    cloud(g)
    g.fillStyle = '#f59f00'
    g.beginPath(); g.moveTo(2, 2); g.lineTo(-6, 16); g.lineTo(0, 16); g.lineTo(-4, 27); g.lineTo(9, 10); g.lineTo(3, 10); g.lineTo(7, 2); g.closePath(); g.fill()
  } else if (kind === 'storm') {
    cloud(g, -4)
    g.lineWidth = 4
    gusts(g, [[10, 36], [20, 26]])
  } else if (kind === 'wind') {
    g.lineWidth = 5
    gusts(g, [[-12, 36], [0, 44], [12, 30]])
  } else if (kind === 'monsoon') {
    cloud(g, -4)
    g.lineWidth = 4
    for (const x of [-12, -2, 8, 18]) { g.beginPath(); g.moveTo(x, 6); g.lineTo(x - 5, 22); g.stroke() }
  } else if (kind === 'ice') {
    g.lineWidth = 5
    g.beginPath(); g.moveTo(-22, -16); g.lineTo(22, -16); g.stroke()
    for (const [x, len] of [[-16, 26], [-5, 36], [6, 22], [16, 32]]) {
      g.beginPath(); g.moveTo(x - 4, -14); g.lineTo(x, -14 + len); g.lineTo(x + 4, -14); g.closePath(); g.fill()
    }
  } else if (kind === 'heat') {
    g.beginPath(); g.arc(0, 0, 10, 0, Math.PI * 2); g.fill()
    g.lineWidth = 4
    for (let i = 0; i < 8; i++) {
      g.save(); g.rotate((i * Math.PI) / 4)
      g.beginPath(); g.moveTo(0, -15); g.lineTo(0, -23); g.stroke()
      g.restore()
    }
  } else if (kind === 'smoke') {
    g.lineWidth = 6
    for (const x of [-10, 2, 14]) {
      g.beginPath(); g.moveTo(x, 22)
      g.bezierCurveTo(x - 10, 10, x + 8, 0, x - 2, -20)
      g.stroke()
    }
  } else if (kind === 'volcano') {
    g.beginPath(); g.moveTo(-24, 22); g.lineTo(-6, -6); g.lineTo(6, -6); g.lineTo(24, 22); g.closePath(); g.fill()
    g.fillStyle = '#868e96'
    for (const [x, y, r] of [[-2, -14, 6], [6, -20, 7], [-8, -22, 5], [14, -26, 6]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill() }
  }
  return g.getImageData(0, 0, size, size)
}

/** Where the sun stands: the longitude where it is noon and its declination (degrees). */
export function sunPos(frac: number, dayOfYear: number): { sunLon: number; decl: number } {
  let decl = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10))
  if (Math.abs(decl) < 0.3) decl = decl < 0 ? -0.3 : 0.3
  return { sunLon: 180 - frac * 360, decl }
}

/** Height of the sun above the horizon in degrees at a place. */
export function sunAltitude(lon: number, lat: number, sunLon: number, decl: number): number {
  const rad = Math.PI / 180
  const H = (lon - sunLon) * rad
  return Math.asin(Math.sin(lat * rad) * Math.sin(decl * rad) + Math.cos(lat * rad) * Math.cos(decl * rad) * Math.cos(H)) / rad
}

/** Altitudes of the sun where night bands start: many thin layers from just above the horizon to deep night, so the
 *  twilight is a smooth gradient instead of steps. */
export const NIGHT_STEPS = Array.from({ length: 34 }, (_, i) => 2 - i * 0.6)

/** Night on the map: one polygon per band where the sun is below that altitude. Stacked with a low opacity each,
 *  the dark deepens gradually. `frac` is the time of the game day (0 = midnight UTC), `dayOfYear` sets the season. */
export function nightGeo(frac: number, dayOfYear: number) {
  const rad = Math.PI / 180
  const { sunLon, decl } = sunPos(frac, dayOfYear)
  const d = decl * rad
  const features: GeoJSON.Feature[] = []
  for (const alt of NIGHT_STEPS) {
    const C = Math.sin(alt * rad)
    const pts: [number, number][] = []
    for (let lon = -180; lon <= 180; lon += 2) {
      const H = (lon - sunLon) * rad
      const A = Math.sin(d)
      const B = Math.cos(d) * Math.cos(H)
      const R = Math.hypot(A, B)
      const psi = Math.atan2(B, A)
      const asn = Math.asin(Math.max(-1, Math.min(1, C / R)))
      let phi = asn - psi
      if (phi < -Math.PI / 2 || phi > Math.PI / 2) phi = Math.PI - asn - psi
      while (phi > Math.PI) phi -= 2 * Math.PI
      while (phi < -Math.PI) phi += 2 * Math.PI
      pts.push([lon, Math.max(-85, Math.min(85, phi / rad))])
    }
    const pole = decl > 0 ? -85 : 85
    const ring = [...pts, [180, pole], [-180, pole], pts[0]] as [number, number][]
    features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} })
  }
  return { type: 'FeatureCollection' as const, features }
}

// ---------- city and airport lights at night ----------

interface LightSource {
  lon: number
  lat: number
  glow: number // 0 = a small sparkle of the city, above 0 = the airport's glow (grows with its traffic)
  b: number // own brightness 0..1
  iata?: string
}

let lightCache: LightSource[] | null = null

function hash2(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x27d4eb2f, 0xc2b2ae35)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  return (h >>> 0) / 4294967296
}

/** Every airport gets a glow and its city a scatter of small lights; busier airports have bigger, brighter cities. */
export function lightSources(airports: { iata: string; lon: number; lat: number; size: string }[], pax: Record<string, number>): LightSource[] {
  if (lightCache) return lightCache
  const out: LightSource[] = []
  airports.forEach((a, i) => {
    const w = pax[a.iata] ?? (a.size === 'L' ? 8 : 1.5)
    const root = Math.sqrt(w)
    out.push({ lon: a.lon, lat: a.lat, glow: root, b: Math.min(1, 0.45 + root / 12), iata: a.iata })
    const n = root < 2 ? Math.round(root) : Math.min(44, Math.round(root * 3.8))
    const spread = 0.12 + 0.07 * root
    const k = 1 / Math.max(0.3, Math.cos((a.lat * Math.PI) / 180))
    // A city is a bright core with a few roads running out of it, lit by towns along the way.
    const arms = 2 + Math.floor(hash2(i, 999) * 3)
    const armAng = Array.from({ length: arms }, (_, q) => hash2(i, 1000 + q) * Math.PI * 2)
    for (let j = 0; j < n; j++) {
      const onArm = hash2(i, j * 5 + 4) < 0.55
      let ang: number
      let r: number
      if (onArm) {
        ang = armAng[j % arms] + (hash2(i, j * 5 + 1) - 0.5) * 0.35
        r = spread * (0.3 + 1.1 * hash2(i, j * 5 + 2))
      } else {
        ang = hash2(i, j * 5 + 1) * Math.PI * 2
        r = spread * 0.45 * Math.pow(hash2(i, j * 5 + 2), 1.3)
      }
      const fade = 1 - (r / (spread * 1.4)) * 0.6
      out.push({ lon: a.lon + Math.cos(ang) * r * k, lat: a.lat + Math.sin(ang) * r, glow: 0, b: (0.35 + 0.65 * hash2(i, j * 5 + 3)) * fade })
    }
  })
  lightCache = out
  return out
}

/** The lights that are on now: only where the sun is below the horizon, fading in through twilight. */
export function lightsGeo(sources: LightSource[], frac: number, dayOfYear: number, bases: Set<string>) {
  const { sunLon, decl } = sunPos(frac, dayOfYear)
  const features: GeoJSON.Feature[] = []
  for (const l of sources) {
    const alt = sunAltitude(l.lon, l.lat, sunLon, decl)
    if (alt > -1) continue
    const dark = Math.min(1, (-1 - alt) / 9) // lights switch on during dusk
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [l.lon, l.lat] },
      properties: { g: l.glow, b: l.b * dark, base: l.iata && bases.has(l.iata) ? 1 : 0 },
    })
  }
  return { type: 'FeatureCollection' as const, features }
}

/** A small lightning bolt for thunderstorms on the map: white-yellow with a soft glow. */
export function boltIcon(): ImageData {
  const size = 48
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.shadowColor = 'rgba(255,255,255,0.9)'
  g.shadowBlur = 8
  g.fillStyle = '#ffffff'
  g.strokeStyle = '#1b1f3b'
  g.lineWidth = 3
  g.beginPath()
  g.moveTo(27, 4); g.lineTo(13, 26); g.lineTo(23, 26); g.lineTo(18, 44); g.lineTo(35, 19); g.lineTo(25, 19); g.lineTo(31, 4)
  g.closePath(); g.fill(); g.stroke()
  return g.getImageData(0, 0, size, size)
}
