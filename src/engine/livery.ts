import type { Livery, LiveryLayer } from './types'

// ---------- painted liveries: checks and templates ----------

export const LOGO_MAX_CHARS = 60_000
export const BRUSH_MAX_CHARS = 150_000
export const ENGINE_BRUSH_MAX_CHARS = 40_000
/** Own designs per aircraft type: at most this many, and the whole livery at most this big (it travels with the save). */
export const PER_TYPE_MAX = 8
export const LIVERY_MAX_CHARS = 250_000
export const MAX_LAYERS = 40
export const TEXT_MAX = 24
const COLOR = /^#[0-9a-f]{6}$/i
const SYMBOLS = ['initial', 'star', 'bird', 'wave', 'tulip', 'globe', 'swoosh', 'crown', 'none']
const FONTS = ['sans', 'serif', 'script', 'mono', 'display']
const SHAPES = ['rect', 'circle', 'triangle']
const PLACES = ['body', 'tail', 'engine']
const PNG = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/

const num = (v: unknown, lo: number, hi: number, d = 0) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d
  return Math.round(Math.max(lo, Math.min(hi, n)) * 1000) / 1000
}
const col = (v: unknown) => {
  if (typeof v !== 'string' || !COLOR.test(v)) throw new Error('color')
  return v.toLowerCase()
}

function layer(l: LiveryLayer): LiveryLayer {
  const on = l.on !== false
  switch (l.kind) {
    case 'stripe':
      return { kind: 'stripe', on, color: col(l.color), y: num(l.y, -0.5, 1.2), th: num(l.th, 0.01, 1.5, 0.1), curve: num(l.curve, -1, 1), x0: num(l.x0, -0.1, 1.1), x1: num(l.x1, -0.1, 1.1, 1) }
    case 'shape':
      if (!SHAPES.includes(l.shape)) throw new Error('shape')
      return { kind: 'shape', on, shape: l.shape, color: col(l.color), x: num(l.x, -0.1, 1.1), y: num(l.y, -0.5, 1.2), w: num(l.w, 0.05, 8, 1), h: num(l.h, 0.05, 3, 1), rot: num(l.rot, -180, 180) }
    case 'text': {
      if (!FONTS.includes(l.font)) throw new Error('font')
      const text = String(l.text ?? '').replace(/[\u0000-\u001f<>]/g, '').slice(0, TEXT_MAX)
      return { kind: 'text', on, text, font: l.font, color: col(l.color), x: num(l.x, -0.1, 1.1), y: num(l.y, -0.5, 1.2), size: num(l.size, 0.1, 1.5, 0.4) }
    }
    case 'logo':
      if (!PLACES.includes(l.place)) throw new Error('place')
      return { kind: 'logo', on, place: l.place, x: num(l.x, -0.1, 1.1, 0.5), y: num(l.y, -0.5, 1.2, 0.5), size: num(l.size, 0.1, 3, 0.8), rot: num(l.rot, -180, 180) }
    case 'brush':
      return { kind: 'brush', on }
    default:
      throw new Error('kind')
  }
}

/** A livery from the page, checked and cleaned. Throws on anything that is not allowed. */
export function cleanLivery(l: Livery): Livery {
  if (!SYMBOLS.includes(l.symbol)) throw new Error('symbol')
  if (l.logo !== undefined && (!PNG.test(l.logo) || l.logo.length > LOGO_MAX_CHARS)) throw new Error('logo')
  if (l.brush !== undefined && (!PNG.test(l.brush) || l.brush.length > BRUSH_MAX_CHARS)) throw new Error('brush')
  if (l.engineBrush !== undefined && (!PNG.test(l.engineBrush) || l.engineBrush.length > ENGINE_BRUSH_MAX_CHARS)) throw new Error('brush')
  if (l.layers !== undefined && (!Array.isArray(l.layers) || l.layers.length > MAX_LAYERS)) throw new Error('layers')
  const out: Livery = { body: col(l.body), tail: col(l.tail), accent: col(l.accent), symbol: l.symbol }
  if (l.logo) out.logo = l.logo
  if (l.belly) out.belly = col(l.belly)
  if (l.engine) out.engine = col(l.engine)
  if (l.layers) out.layers = l.layers.map(layer).filter((x, i, all) => x.kind !== 'brush' || all.findIndex((y) => y.kind === 'brush') === i)
  if (l.brush) out.brush = l.brush
  if (l.engineBrush) out.engineBrush = l.engineBrush
  if (l.perType && Object.keys(l.perType).length) {
    const ids = Object.keys(l.perType)
    if (ids.length > PER_TYPE_MAX || ids.some((id) => !/^[a-z0-9-]{1,60}$/.test(id))) throw new Error('perType')
    out.perType = {}
    for (const id of ids) {
      const { perType: _nested, ...own } = l.perType[id]
      out.perType[id] = cleanLivery(own)
    }
  }
  if (JSON.stringify(out).length > LIVERY_MAX_CHARS) throw new Error('size')
  return out
}

/** The design a type flies in: its own design if it has one, else the airline's. */
export function forType(l: Livery, typeId: string): Livery {
  return l.perType?.[typeId] ?? l
}

/** The airline-wide design without the per-type ones. */
export function baseOf(l: Livery): Livery {
  const { perType: _p, ...base } = l
  return base
}

/** The classic look as layers: a cheatline in the accent colour and the logo on the tail. */
export function classicLayers(l: Livery): LiveryLayer[] {
  return [
    { kind: 'stripe', on: true, color: l.accent, y: 0.64, th: 0.15, curve: 0, x0: 0.07, x1: 0.85 },
    { kind: 'logo', on: true, place: 'tail', x: 0.5, y: 0.5, size: 1, rot: 0 },
  ]
}

export type TemplateId = 'classic' | 'full' | 'tail' | 'retro' | 'swoosh' | 'empty'
export const TEMPLATES: TemplateId[] = ['classic', 'full', 'tail', 'retro', 'swoosh', 'empty']

/** Starting points for the editor, in the livery's current colours. */
export function template(id: TemplateId, l: Livery, name: string): Livery {
  const base: Livery = { body: l.body, tail: l.tail, accent: l.accent, symbol: l.symbol, ...(l.logo ? { logo: l.logo } : {}) }
  const title = name.slice(0, TEXT_MAX)
  const tailLogo: LiveryLayer = { kind: 'logo', on: true, place: 'tail', x: 0.5, y: 0.5, size: 1, rot: 0 }
  const nameText: LiveryLayer = { kind: 'text', on: true, text: title, font: 'sans', color: l.accent, x: 0.36, y: 0.45, size: 0.26 }
  switch (id) {
    case 'classic':
      return { ...base, body: '#ffffff', belly: '#ffffff', layers: [...classicLayers(l), nameText] }
    case 'full':
      return { ...base, body: l.tail, belly: l.tail, engine: l.accent, layers: [tailLogo, { ...nameText, color: '#ffffff' }] }
    case 'tail':
      return { ...base, body: '#ffffff', belly: '#dee2e6', layers: [tailLogo, { kind: 'stripe', on: true, color: l.tail, y: 0.05, th: 0.25, curve: 0.3, x0: 0.7, x1: 1.05 }, nameText] }
    case 'retro':
      return {
        ...base, body: '#f8f9fa', belly: '#adb5bd',
        layers: [
          { kind: 'stripe', on: true, color: l.tail, y: 0.55, th: 0.12, curve: 0, x0: 0, x1: 0.88 },
          { kind: 'stripe', on: true, color: l.accent, y: 0.69, th: 0.08, curve: 0, x0: 0, x1: 0.86 },
          tailLogo, { ...nameText, font: 'serif', color: l.tail },
        ],
      }
    case 'swoosh':
      return {
        ...base, body: '#ffffff', belly: l.tail,
        layers: [
          { kind: 'stripe', on: true, color: l.tail, y: 0.8, th: 0.35, curve: 0.5, x0: 0.25, x1: 1.02 },
          { kind: 'stripe', on: true, color: l.accent, y: 0.6, th: 0.07, curve: 0.5, x0: 0.3, x1: 1.02 },
          tailLogo, { kind: 'logo', on: true, place: 'engine', x: 0.5, y: 0.5, size: 0.8, rot: 0 }, nameText,
        ],
      }
    case 'empty':
      return { ...base, layers: [] }
  }
}
