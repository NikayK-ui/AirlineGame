import { useMemo, useRef, useState } from 'react'
import { useRunningGame } from '../game'
import { LIBRARY_MAX, SPECIAL_AT, deleteDesign, paintSpecial, saveDesign, setLivery, setSubLivery, specialSlots } from '../engine/actions'
import { aircraft } from '../engine/data'
import { LOGO_MAX_CHARS } from '../engine/sim'
import { LIVERY_NEW_DAYS, LIVERY_NEW_EFFECT, LIVERY_TRUST_EFFECT, LIVERY_TRUST_YEARS, liveryChangeBoosts, liveryCost, liveryNewFactor, liveryTrust, repaintCost } from '../engine/marketing'
import type { Livery, LiveryDesign, LogoSymbol } from '../engine/types'
import { AircraftArt } from './AircraftArt'
import { LiveryEditor, painted, previewTypes } from './LiveryEditor'

export const DEFAULT_LIVERY: Livery = { body: '#ffffff', tail: '#d6336c', accent: '#d6336c', symbol: 'initial' }

export function liveryOf(l: Livery | undefined): Livery {
  return l ?? DEFAULT_LIVERY
}

/** Simple logo shapes in a 24 x 24 box. */
export const SYMBOL_PATHS: Record<Exclude<LogoSymbol, 'initial' | 'none'>, string> = {
  star: 'M12 2.5l2.9 6.4 7 .7-5.3 4.7 1.6 6.9L12 17.6l-6.2 3.6 1.6-6.9L2.1 9.6l7-.7z',
  bird: 'M2 13.5c3.6-.4 6.3-2.7 8.4-7 .8 3.2 2.8 5.4 6 6.1l5.6-2.4c-1.9 3.6-5.2 6-9.6 6.3-3 .2-5.8 1.3-8 3.4.3-2.4-.6-4.2-2.4-6.4z',
  wave: 'M2 12.5c3-4.2 6.2-4.2 9.2 0s6.4 4.2 9.8 0v4.8c-3.4 4.2-6.8 4.2-9.8 0s-6.2-4.2-9.2 0zM2 6.5c3-4.2 6.2-4.2 9.2 0s6.4 4.2 9.8 0v2.6c-3.4 4.2-6.8 4.2-9.8 0s-6.2-4.2-9.2 0z',
  tulip: 'M11 13h2v9h-2zM6 3.5l3 3.2L12 2l3 4.7 3-3.2V9a6 6 0 0 1-12 0z',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2c1.3 1.5 2.2 4.3 2.4 7H9.6c.2-2.7 1.1-5.5 2.4-7zM4.1 13h3.5c.1 2.3.6 4.4 1.4 6A8 8 0 0 1 4.1 13zm0-2A8 8 0 0 1 9 5c-.8 1.6-1.3 3.7-1.4 6zm5.5 2h4.8c-.2 2.7-1.1 5.5-2.4 7-1.3-1.5-2.2-4.3-2.4-7zm6.8 0h3.5a8 8 0 0 1-4.9 6c.8-1.6 1.3-3.7 1.4-6zm0-2c-.1-2.3-.6-4.4-1.4-6a8 8 0 0 1 4.9 6z',
  swoosh: 'M2.5 18.5C9 18.5 15.5 13.5 21.5 4.5c-1.2 8.8-7.6 15.5-19 15.8z',
  crown: 'M3 18h18v2.5H3zM3 7l4.5 4L12 4l4.5 7L21 7l-1.5 9.5h-15z',
}

/** The logo as SVG content in a 24 x 24 box, for use inside another SVG. */
export function LogoShape({ livery, name, color }: { livery: Livery; name: string; color: string }) {
  if (livery.logo) return <image href={livery.logo} x={0} y={0} width={24} height={24} preserveAspectRatio="xMidYMid meet" />
  if (livery.symbol === 'none') return null
  if (livery.symbol === 'initial')
    return (
      <text x={12} y={18.5} textAnchor="middle" fontSize={18} fontWeight={800} fontFamily="Inter, system-ui, sans-serif" fill={color}>
        {(name.trim()[0] ?? '?').toUpperCase()}
      </text>
    )
  return <path d={SYMBOL_PATHS[livery.symbol]} fill={color} />
}

/** A round badge with the logo, for the top bar and lists. */
export function LogoBadge({ livery, name, size = 22 }: { livery?: Livery; name: string; size?: number }) {
  const l = liveryOf(livery)
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" className="logo-badge" aria-hidden>
      <circle cx={14} cy={14} r={13} fill={l.tail} stroke="#fff" strokeWidth={1.5} />
      <g transform="translate(5 5) scale(0.75)">
        <LogoShape livery={l} name={name} color={pickContrast(l.tail, l.accent)} />
      </g>
    </svg>
  )
}

/** The accent colour on the tail, unless it would vanish against it: then white or near-black. */
export function pickContrast(bg: string, want: string): string {
  const lum = (h: string) => {
    const n = parseInt(h.slice(1), 16)
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  }
  if (Math.abs(lum(bg) - lum(want)) > 0.25) return want
  return lum(bg) > 0.6 ? '#212529' : '#ffffff'
}

/** The badge drawn on a canvas, for the map. Async because an uploaded logo has to load first. */
export async function logoImage(livery: Livery | undefined, name: string, px = 64): Promise<ImageData> {
  const l = liveryOf(livery)
  const c = document.createElement('canvas')
  c.width = c.height = px
  const g = c.getContext('2d')!
  const r = px / 2
  g.beginPath()
  g.arc(r, r, r - 3, 0, Math.PI * 2)
  g.fillStyle = l.tail
  g.fill()
  g.lineWidth = 3
  g.strokeStyle = '#ffffff'
  g.stroke()
  const box = px * 0.6
  const ox = (px - box) / 2
  const color = pickContrast(l.tail, l.accent)
  if (l.logo) {
    const img = new Image()
    img.src = l.logo
    await img.decode().catch(() => {})
    g.save()
    g.beginPath()
    g.arc(r, r, r - 5, 0, Math.PI * 2)
    g.clip()
    g.drawImage(img, ox, ox, box, box)
    g.restore()
  } else if (l.symbol === 'initial') {
    g.fillStyle = color
    g.font = `800 ${Math.round(px * 0.5)}px Inter, system-ui, sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText((name.trim()[0] ?? '?').toUpperCase(), r, r + px * 0.03)
  } else if (l.symbol !== 'none') {
    g.save()
    g.translate(ox, ox)
    g.scale(box / 24, box / 24)
    g.fillStyle = color
    g.fill(new Path2D(SYMBOL_PATHS[l.symbol]))
    g.restore()
  }
  return g.getImageData(0, 0, px, px)
}

/** Shrinks an uploaded picture to a small square PNG that fits in the save. */
async function shrinkLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    for (const px of [128, 96, 72, 56]) {
      const c = document.createElement('canvas')
      c.width = c.height = px
      const g = c.getContext('2d')!
      const k = Math.min(px / img.width, px / img.height)
      const w = img.width * k
      const h = img.height * k
      g.drawImage(img, (px - w) / 2, (px - h) / 2, w, h)
      const data = c.toDataURL('image/png')
      if (data.length <= LOGO_MAX_CHARS) return data
    }
    throw new Error('too big')
  } finally {
    URL.revokeObjectURL(url)
  }
}

const SYMBOLS: LogoSymbol[] = ['initial', 'star', 'bird', 'wave', 'tulip', 'globe', 'swoosh', 'crown', 'none']

/** The livery editor: colours, a logo symbol or your own picture, with a preview on one of your aircraft. */
export function LiveryCard() {
  const { s, t } = useRunningGame()
  const [target, setTarget] = useState<'main' | 'sub'>('main')
  const sub = s.subsidiary && s.day >= s.subsidiary.readyDay ? s.subsidiary : null
  return (
    <>
      {sub && (
        <div className="seg liv-target">
          <span className="muted small">{t('liv.designFor')}</span>
          <button className={target === 'main' ? 'on' : ''} onClick={() => setTarget('main')}>{s.settings.airlineName}</button>
          <button className={target === 'sub' ? 'on' : ''} onClick={() => setTarget('sub')}>{sub.name}</button>
        </div>
      )}
      <LiveryDesigner key={target} target={sub ? target : 'main'} />
      <SpecialLiveries />
    </>
  )
}

function LiveryDesigner({ target }: { target: 'main' | 'sub' }) {
  const { s, t, act, showToast, money } = useRunningGame()
  const isSub = target === 'sub' && !!s.subsidiary
  const saved = useMemo(() => painted(isSub ? subLivery(s.subsidiary!) : liveryOf(s.livery)), [s.livery, s.subsidiary, isSub])
  const [draft, setDraft] = useState<Livery>(saved)
  const [designId, setDesignId] = useState<string | null>(null)
  const [designName, setDesignName] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const name = isSub ? s.subsidiary!.name : s.settings.airlineName
  const types = useMemo(() => previewTypes(s.planes.filter((p) => !!p.sub === isSub)), [s.planes, isSub])
  const changed = JSON.stringify(draft) !== JSON.stringify(saved)
  const cost = liveryCost(s, isSub)
  // The logo goes on every design, also the own designs per type.
  const set = (p: Partial<Livery>) =>
    setDraft((d) => {
      const out = { ...d, ...p }
      if (d.perType) out.perType = Object.fromEntries(Object.entries(d.perType).map(([id, l]) => [id, { ...l, ...p }]))
      return out
    })
  const lib = s.liveryLibrary ?? []
  return (
    <div className="card livery">
      <div className="row spread">
        <h4>{isSub ? t('liv.titleSub', { name }) : t('liv.title')}</h4>
        <LogoBadge livery={draft} name={name} size={30} />
      </div>
      <p className="muted small">{t('liv.help')}</p>
      <LiveryEditor draft={draft} setDraft={setDraft} airline={name} types={types} t={t} showToast={showToast} />
      <div className="logo-picks">
        {SYMBOLS.map((sym) => (
          <button key={sym} className={'logo-pick' + (!draft.logo && draft.symbol === sym ? ' on' : '')} title={t('liv.sym.' + sym)} onClick={() => set({ symbol: sym, logo: undefined })}>
            <LogoBadge livery={{ ...draft, symbol: sym, logo: undefined }} name={name} size={30} />
          </button>
        ))}
        {draft.logo && (
          <button className="logo-pick on" title={t('liv.upload')}>
            <LogoBadge livery={draft} name={name} size={30} />
          </button>
        )}
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              set({ logo: await shrinkLogo(f) })
            } catch {
              showToast(t('err.logo'))
            }
          }}
        />
      </div>
      <div className="livery-upload">
        <button onClick={() => file.current?.click()}>📤 {draft.logo ? t('liv.uploadOther') : t('liv.upload')}</button>
        {draft.logo && <button onClick={() => set({ logo: undefined })}>{t('liv.removeLogo')}</button>}
        <p className="muted small">{t('liv.uploadHelp')}</p>
      </div>
      {!isSub && <div className="livery-effects">
        <div>
          <b>{t('liv.trustTitle')}</b>
          <span className="muted small">
            {t('liv.trustNow', { y: ((s.day - (s.liveryFrom ?? 0)) / 365).toFixed(1), p: (LIVERY_TRUST_EFFECT * 100 * liveryTrust(s)).toFixed(1), max: LIVERY_TRUST_EFFECT * 100, years: LIVERY_TRUST_YEARS })}
            {!s.loyalty && ' ' + t('liv.trustNoLoyalty')}
          </span>
        </div>
        <div>
          <b>{t('liv.newTitle')}</b>
          <span className="muted small">
            {liveryNewFactor(s) > 1
              ? t('liv.newNow', { p: ((liveryNewFactor(s) - 1) * 100).toFixed(1), d: Math.ceil(LIVERY_NEW_DAYS - (s.day - s.liveryNew!.start)) })
              : liveryChangeBoosts(s)
                ? t('liv.newCan', { p: LIVERY_NEW_EFFECT * 100, d: LIVERY_NEW_DAYS })
                : t('liv.newTooSoon')}
          </span>
        </div>
      </div>}
      {changed && <p className="small livery-warn">{t('liv.costNote', { p: money(cost), n: s.planes.filter((p) => !p.special && !!p.sub === isSub).length })}</p>}
      <div className="buttons">
        <button className="primary" disabled={!changed} onClick={() => act((g) => (isSub ? setSubLivery(g, draft) : setLivery(g, draft)))}>{changed ? t('liv.saveCost', { p: money(cost) }) : t('liv.save')}</button>
        <button disabled={!changed} onClick={() => setDraft(saved)}>{t('liv.undo')}</button>
      </div>

      <div className="liv-library">
        <h4>{t('liv.library', { n: lib.length, max: LIBRARY_MAX })}</h4>
        <p className="muted small">{t('liv.libraryHelp')}</p>
        <div className="row wrap">
          <input type="text" maxLength={30} placeholder={t('liv.designName')} value={designName} onChange={(e) => setDesignName(e.target.value)} />
          <button disabled={!designId && lib.length >= LIBRARY_MAX} onClick={() => act((g) => { const id = saveDesign(g, designName || name, draft, designId ?? undefined); setDesignId(id) })}>
            💾 {designId ? t('liv.updateDesign') : t('liv.saveDesign')}
          </button>
          {designId && <button className="link" onClick={() => { setDesignId(null); setDesignName('') }}>{t('liv.asNew')}</button>}
        </div>
        <div className="liv-lib-list">
          {lib.map((d) => (
            <div key={d.id} className={'liv-lib-item' + (d.id === designId ? ' on' : '')}>
              <AircraftArt type={types[0]} livery={d.livery} airline={name} width={130} />
              <b className="small">{d.name}</b>
              <div className="row">
                <button className="small" onClick={() => { setDraft(painted(d.livery)); setDesignId(d.id); setDesignName(d.name) }}>{t('liv.open')}</button>
                <button className="small link" onClick={() => act((g) => deleteDesign(g, d.id))}>{t('liv.delete')}</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Special liveries: a design from the library on one plane (a few, unlocked by fleet size). */
function SpecialLiveries() {
  const { s, t, act, money } = useRunningGame()
  const lib = s.liveryLibrary ?? []
  const slots = specialSlots(s)
  const used = s.planes.filter((p) => p.special)
  const free = s.planes.filter((p) => !p.special && p.status !== 'delivery')
  const [plane, setPlane] = useState('')
  const [design, setDesign] = useState('')
  const pl = s.planes.find((p) => p.id === plane)
  const next = SPECIAL_AT.find((x) => x > s.planes.length)
  return (
    <div className="card livery">
      <h4>{t('liv.special', { n: used.length, max: slots })}</h4>
      <p className="muted small">{t('liv.specialHelp', { a: SPECIAL_AT[0], b: SPECIAL_AT[1], c: SPECIAL_AT[2] })}</p>
      {used.map((p) => (
        <div key={p.id} className="row liv-special-row">
          <PlaneThumb typeId={p.typeId} sub={p.sub} special={p.special} width={90} />
          <span className="grow"><b>{p.reg}</b> {aircraft(p.typeId).name} · {lib.find((d) => d.id === p.special)?.name}</span>
          <button className="small" onClick={() => act((g) => paintSpecial(g, p.id, null))}>{t('liv.specialBack', { p: money(repaintCost(s, p.typeId)) })}</button>
        </div>
      ))}
      {slots === 0 && <p className="small">{t('liv.specialLocked', { n: SPECIAL_AT[0] })}</p>}
      {slots > 0 && used.length < slots && (
        lib.length === 0 ? <p className="small">{t('liv.specialNoDesign')}</p> : (
          <div className="row wrap">
            <select value={plane} onChange={(e) => setPlane(e.target.value)}>
              <option value="">{t('liv.pickPlane')}</option>
              {free.map((p) => <option key={p.id} value={p.id}>{p.reg} · {aircraft(p.typeId).name}</option>)}
            </select>
            <select value={design} onChange={(e) => setDesign(e.target.value)}>
              <option value="">{t('liv.pickDesign')}</option>
              {lib.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            {pl && design && <PlaneThumb typeId={pl.typeId} special={design} width={90} />}
            <button className="primary" disabled={!pl || !design} onClick={() => act((g) => paintSpecial(g, plane, design))}>
              {t('liv.specialPaint', { p: pl ? money(repaintCost(s, pl.typeId)) : '' })}
            </button>
          </div>
        )
      )}
      {slots > 0 && used.length >= slots && next && <p className="muted small">{t('liv.specialNext', { n: next })}</p>}
    </div>
  )
}

/** The subsidiary's livery: its own painted one, or white with its colour on the tail. */
export function subLivery(sub: { color: string; livery?: Livery }): Livery {
  return sub.livery ?? { body: '#ffffff', tail: sub.color, accent: sub.color, symbol: 'initial' }
}

/** The livery a plane flies in: a special one from the library, the subsidiary's, or the airline's own. */
export function planeLivery(
  s: { livery?: Livery; subsidiary?: { color: string; livery?: Livery } | null; liveryLibrary?: LiveryDesign[] },
  p: { sub?: boolean; special?: string },
): Livery {
  if (p.special) {
    const d = s.liveryLibrary?.find((x) => x.id === p.special)
    if (d) return d.livery
  }
  if (p.sub && s.subsidiary) return subLivery(s.subsidiary)
  return liveryOf(s.livery)
}

/** A small side view of a plane in its livery, for lists. */
export function PlaneThumb({ typeId, sub, special, width = 72 }: { typeId: string; sub?: boolean; special?: string; width?: number }) {
  const { s } = useRunningGame()
  const name = sub && s.subsidiary ? s.subsidiary.name : s.settings.airlineName
  return (
    <span className="plane-thumb" title={aircraft(typeId).name}>
      <AircraftArt type={aircraft(typeId)} livery={planeLivery(s, { sub, special })} airline={name} width={width} />
    </span>
  )
}
