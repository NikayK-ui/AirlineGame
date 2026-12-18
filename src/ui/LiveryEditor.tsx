import { useEffect, useMemo, useRef, useState } from 'react'
import { aircraft, AIRCRAFT } from '../engine/data'
import { BRUSH_MAX_CHARS, ENGINE_BRUSH_MAX_CHARS, MAX_LAYERS, PER_TYPE_MAX, baseOf, TEMPLATES, TEXT_MAX, classicLayers, template } from '../engine/livery'
import type { AircraftType, Livery, LiveryFont, LiveryLayer, LiveryShape, LogoPlace } from '../engine/types'
import { AircraftArt, engineBox, geometry, type Geometry } from './AircraftArt'

type Tool = 'move' | 'brush' | 'erase' | 'fill'
type Zone = 'body' | 'belly' | 'tail' | 'engine'

/** Brush canvas size: the fuselage box, stretched to every type. */
const BW = 1000
const BH = 100
/** Engine paint canvas: one nacelle, stretched over every engine. */
const EW = 200
const EH = 90
type Box = { x: number; y: number; w: number; h: number }

/** The engine under a point, if any (a little margin makes the small nacelles easier to hit). */
function engineAt(g: Geometry, x: number, y: number): Box | null {
  for (const e of g.engs) {
    const b = engineBox(g, e)
    if (x >= b.x - 1 && x <= b.x + b.w + 1 && y >= b.y - 1 && y <= b.y + b.h + 1) return b
  }
  return null
}

const FONTS: LiveryFont[] = ['sans', 'serif', 'script', 'mono', 'display']

/** Older liveries (three colours) open in the editor as the same look built from layers. */
export function painted(l: Livery): Livery {
  if (l.layers) return l
  return { ...l, belly: l.body, layers: classicLayers(l) }
}

function findType(part: string): AircraftType {
  return AIRCRAFT.find((x) => x.name.includes(part)) ?? AIRCRAFT[0]
}

/** Which part of the plane a point is on, for the paint bucket. */
function zoneAt(g: Geometry, x: number, y: number): Zone | null {
  for (const e of g.engs) if (x >= e.x - 8 && x <= e.x - 7 + e.w + 1 && Math.abs(y - e.y) <= e.hh / 2 + 1) return 'engine'
  if (y < g.top - 0.5 && x >= g.x1 - 31 && x <= g.x1) return 'tail'
  if (g.l === 'jumbo' && y < g.top && y >= g.humpTop - 0.5 && x >= g.x0 && x <= g.humpEnd + 8) return 'body'
  if (y >= g.top - 0.5 && y <= g.bot + 0.5 && x >= g.x0 && x <= g.x1) return y > g.top + g.h * 0.62 ? 'belly' : 'body'
  return null
}

/**
 * Sets or clears the brush paint and keeps its layer in the list: new paint starts at the bottom, under the stripes,
 * so they stay visible (move it up to paint over them). Older designs that already had paint keep it on top.
 */
function withBrush(d: Livery, data: string | undefined): Livery {
  const out = { ...d }
  const ls = (d.layers ?? []).filter((x) => x.kind !== 'brush')
  const at = (d.layers ?? []).findIndex((x) => x.kind === 'brush')
  if (!data) {
    delete out.brush
    out.layers = ls
    return out
  }
  out.brush = data
  if (at >= 0) return out
  out.layers = d.brush ? [...ls, { kind: 'brush', on: true }] : [{ kind: 'brush', on: true }, ...ls]
  return out
}

/** Moves a layer by a step in drawing units. */
function moved(layer: LiveryLayer, g: Geometry, dx: number, dy: number): LiveryLayer {
  const cl = (v: number, lo = -0.1, hi = 1.1) => Math.max(lo, Math.min(hi, v))
  const fx = dx / g.len
  const fy = dy / g.h
  switch (layer.kind) {
    case 'brush':
      return layer
    case 'stripe':
      return { ...layer, x0: cl(layer.x0 + fx), x1: cl(layer.x1 + fx), y: cl(layer.y + fy, -0.5, 1.2) }
    case 'logo':
      if (layer.place === 'tail') return { ...layer, x: cl(layer.x + dx / (g.tailUp * 0.8)), y: cl(layer.y + dy / (g.tailUp * 0.8), -0.5, 1.2) }
      if (layer.place === 'engine') return layer
      return { ...layer, x: cl(layer.x + fx), y: cl(layer.y + fy, -0.5, 1.2) }
    default:
      return { ...layer, x: cl(layer.x + fx), y: cl(layer.y + fy, -0.5, 1.2) }
  }
}

function Slider({ label, value, min, max, step = 0.01, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="liv-slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

/** Paint-style livery editor: colours per part, layers (stripes, shapes, text, logos) and a free brush. */
export function LiveryEditor({ draft: full, setDraft: setFull, airline, types: baseTypes, t, showToast }: {
  draft: Livery
  setDraft: (f: (d: Livery) => Livery) => void
  airline: string
  /** Types to show the preview on; the first is the big drawing. */
  types: AircraftType[]
  t: (key: string, params?: Record<string, string | number>) => string
  showToast: (msg: string) => void
}) {
  const [tool, setTool] = useState<Tool>('move')
  const [paint, setPaint] = useState('#1c7ed6')
  const [size, setSize] = useState(3)
  const [sel, setSel] = useState<number | null>(null)
  const [big, setBig] = useState(0)
  const [extra, setExtra] = useState<string[]>([])
  // Preview types, plus the types that have an own design and the ones picked from the list.
  const types = useMemo(() => {
    const out = [...baseTypes]
    for (const id of [...Object.keys(full.perType ?? {}), ...extra]) if (!out.some((x) => x.id === id) && AIRCRAFT.some((a) => a.id === id)) out.push(aircraft(id))
    return out
  }, [baseTypes, full.perType, extra])
  const main = types[big] ?? types[0]
  const g = useMemo(() => geometry(main), [main])
  // The part being edited: the big type's own design if it has one, else the airline-wide design.
  const own = !!full.perType?.[main.id]
  const draft: Livery = own ? full.perType![main.id] : baseOf(full)
  const setDraft = (f: (d: Livery) => Livery) =>
    setFull((d) => {
      const mine = d.perType?.[main.id]
      if (mine) return { ...d, perType: { ...d.perType, [main.id]: baseOf(f(mine)) } }
      const next = baseOf(f(baseOf(d)))
      return d.perType ? { ...next, perType: d.perType } : next
    })
  const toggleOwn = (on: boolean) => {
    if (on && Object.keys(full.perType ?? {}).length >= PER_TYPE_MAX) return showToast(t('liv.perTypeMax', { n: PER_TYPE_MAX }))
    setSel(null)
    setFull((d) => {
      const rest = { ...(d.perType ?? {}) }
      if (on) rest[main.id] = baseOf(d)
      else delete rest[main.id]
      const out = baseOf(d)
      return Object.keys(rest).length ? { ...out, perType: rest } : out
    })
  }
  const layers = draft.layers ?? []
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const loadedBrush = useRef<string | undefined>(undefined)
  const engCanvas = useRef<HTMLCanvasElement | null>(null)
  const loadedEngine = useRef<string | undefined>(undefined)
  /** What the current stroke paints: the fuselage, or the engine box it started on. */
  const target = useRef<Box | 'body'>('body')

  useEffect(() => {
    if (loadedEngine.current === draft.engineBrush && engCanvas.current) return
    const c = engCanvas.current ?? document.createElement('canvas')
    c.width = EW
    c.height = EH
    engCanvas.current = c
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, EW, EH)
    loadedEngine.current = draft.engineBrush
    if (draft.engineBrush) {
      const img = new Image()
      img.onload = () => ctx.drawImage(img, 0, 0, EW, EH)
      img.src = draft.engineBrush
    }
  }, [draft.engineBrush])

  // The brush canvas follows the saved brush picture (also after undo or a template).
  useEffect(() => {
    if (loadedBrush.current === draft.brush && canvas.current) return
    const c = canvas.current ?? document.createElement('canvas')
    c.width = BW
    c.height = BH
    canvas.current = c
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, BW, BH)
    loadedBrush.current = draft.brush
    if (draft.brush) {
      const img = new Image()
      img.onload = () => ctx.drawImage(img, 0, 0, BW, BH)
      img.src = draft.brush
    }
  }, [draft.brush])

  const setLayers = (f: (ls: LiveryLayer[]) => LiveryLayer[]) => setDraft((d) => ({ ...d, layers: f(d.layers ?? []) }))
  const update = (i: number, p: Partial<LiveryLayer>) => setLayers((ls) => ls.map((x, k) => (k === i ? ({ ...x, ...p } as LiveryLayer) : x)))
  const add = (layer: LiveryLayer) => {
    if (layers.length >= MAX_LAYERS) return showToast(t('liv.tooMany', { n: MAX_LAYERS }))
    setLayers((ls) => [...ls, layer])
    setSel(layers.length)
    setTool('move')
  }
  const remove = (i: number) => {
    setLayers((ls) => ls.filter((_, k) => k !== i))
    setSel(null)
  }
  const swap = (i: number, j: number) => {
    if (j < 0 || j >= layers.length) return
    setLayers((ls) => {
      const out = [...ls]
      ;[out[i], out[j]] = [out[j], out[i]]
      return out
    })
    setSel(j)
  }

  const dab = (x: number, y: number, last: { x: number; y: number } | null) => {
    const tg = target.current
    const box = tg === 'body' ? { x: g.x0, y: g.top, w: g.len, h: g.h } : tg
    const [W, H] = tg === 'body' ? [BW, BH] : [EW, EH]
    const ctx = (tg === 'body' ? canvas.current : engCanvas.current)?.getContext('2d')
    if (!ctx) return
    const cx = ((x - box.x) / box.w) * W
    const cy = ((y - box.y) / box.h) * H
    // On the small engines the brush is scaled down so a stroke keeps its size on screen.
    const k = tg === 'body' ? 1 : 0.5
    const sx = (W / box.w) * k
    const sy = (H / box.h) * k
    ctx.save()
    ctx.globalCompositeOperation = tool === 'erase' ? 'destination-out' : 'source-over'
    ctx.fillStyle = paint
    // Fill in between pointer events so a fast stroke stays one line.
    const from = last ? { x: ((last.x - box.x) / box.w) * W, y: ((last.y - box.y) / box.h) * H } : { x: cx, y: cy }
    const dist = Math.hypot((cx - from.x) / sx, (cy - from.y) / sy)
    const n = Math.max(1, Math.ceil(dist / (size * 0.25)))
    for (let k = 1; k <= n; k++) {
      const px = from.x + ((cx - from.x) * k) / n
      const py = from.y + ((cy - from.y) * k) / n
      ctx.beginPath()
      ctx.ellipse(px, py, (size / 2) * sx, (size / 2) * sy, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
  const [, redraw] = useState(0)
  const brushPreview = useRef<string | undefined>(undefined)
  const commitEngine = () => {
    const c = engCanvas.current
    if (!c) return
    const px = c.getContext('2d')!.getImageData(0, 0, EW, EH).data
    let any = false
    for (let i = 3; i < px.length; i += 4 * 3) if (px[i]) { any = true; break }
    const data = any ? c.toDataURL('image/png') : undefined
    if (data && data.length > ENGINE_BRUSH_MAX_CHARS) {
      showToast(t('liv.brushFull'))
      loadedEngine.current = '__reload__'
      setDraft((d) => ({ ...d }))
      return
    }
    loadedEngine.current = data
    enginePreview.current = undefined
    setDraft((d) => {
      const out = { ...d }
      if (data) out.engineBrush = data
      else delete out.engineBrush
      return out
    })
  }
  const enginePreview = useRef<string | undefined>(undefined)
  const commitBrush = () => {
    const c = canvas.current
    if (!c) return
    const ctx = c.getContext('2d')!
    const px = ctx.getImageData(0, 0, BW, BH).data
    let any = false
    for (let i = 3; i < px.length; i += 4 * 7) if (px[i]) { any = true; break }
    const data = any ? c.toDataURL('image/png') : undefined
    if (data && data.length > BRUSH_MAX_CHARS) {
      showToast(t('liv.brushFull'))
      // Put back what was saved before this stroke.
      loadedBrush.current = '__reload__'
      setDraft((d) => ({ ...d }))
      return
    }
    loadedBrush.current = data
    brushPreview.current = undefined
    const hadLayer = layers.some((x) => x.kind === 'brush')
    if (data && !hadLayer && !draft.brush) setSel((v) => (v === null ? null : v + 1))
    setDraft((d) => withBrush(d, data))
  }

  const onPointer = (kind: 'down' | 'move' | 'up', x: number, y: number) => {
    if (tool === 'fill') {
      if (kind !== 'down') return
      const z = zoneAt(g, x, y)
      if (!z) return
      setDraft((d) => (z === 'tail' ? { ...d, tail: paint } : { ...d, [z]: paint }))
      return
    }
    if (tool === 'brush' || tool === 'erase') {
      if (kind === 'down') {
        target.current = engineAt(g, x, y) ?? 'body'
        dab(x, y, null)
        drag.current = { x, y }
      } else if (kind === 'move' && drag.current) {
        dab(x, y, drag.current)
        drag.current = { x, y }
      } else if (kind === 'up' && drag.current) {
        drag.current = null
        if (target.current === 'body') commitBrush()
        else commitEngine()
        return
      }
      // Live preview of the stroke while drawing.
      if (target.current === 'body') brushPreview.current = canvas.current?.toDataURL('image/png')
      else enginePreview.current = engCanvas.current?.toDataURL('image/png')
      redraw((n) => n + 1)
      return
    }
    // move: drag the selected layer
    if (kind === 'down') drag.current = { x, y }
    else if (kind === 'move' && drag.current && sel !== null && layers[sel]) {
      const dx = x - drag.current.x
      const dy = y - drag.current.y
      drag.current = { x, y }
      setLayers((ls) => ls.map((l, k) => (k === sel ? moved(l, g, dx, dy) : l)))
    } else if (kind === 'up') drag.current = null
  }

  const shown: Livery = !drag.current ? draft
    : brushPreview.current ? { ...draft, brush: brushPreview.current }
    : enginePreview.current ? { ...draft, engineBrush: enginePreview.current }
    : draft
  const cur = sel !== null ? layers[sel] : undefined
  const label = (l: LiveryLayer) => {
    if (l.kind === 'brush') return '🖌 ' + t('liv.brushLayer')
    if (l.kind === 'text') return '“' + (l.text || '…') + '”'
    if (l.kind === 'logo') return t('liv.add.logo') + ' · ' + t('liv.place.' + l.place)
    if (l.kind === 'shape') return t('liv.shape.' + l.shape)
    return t('liv.add.stripe')
  }

  return (
    <div className="liv-editor">
      <div className="liv-templates">
        <span className="muted small">{t('liv.templates')}</span>
        {TEMPLATES.map((id) => (
          <button key={id} className="liv-tpl" title={t('liv.tpl.' + id)} onClick={() => { setDraft((d) => template(id, d, airline)); setSel(null) }}>
            <AircraftArt type={findType('737-800')} livery={template(id, draft, airline)} airline={airline} width={110} />
            <span className="small">{t('liv.tpl.' + id)}</span>
          </button>
        ))}
      </div>

      <div className="liv-tools">
        {(['move', 'brush', 'erase', 'fill'] as Tool[]).map((k) => (
          <button key={k} className={tool === k ? 'on' : ''} onClick={() => setTool(k)}>{t('liv.tool.' + k)}</button>
        ))}
        <label className="inline"><input type="color" value={paint} onChange={(e) => setPaint(e.target.value)} />{t('liv.paint')}</label>
        {(tool === 'brush' || tool === 'erase') && <Slider label={t('liv.brushSize')} value={size} min={0.6} max={10} step={0.2} onChange={setSize} />}
        {draft.brush && <button onClick={() => { loadedBrush.current = '__reload__'; setSel(null); setDraft((d) => withBrush(d, undefined)) }}>{t('liv.clearBrush')}</button>}
        {draft.engineBrush && <button onClick={() => { loadedEngine.current = '__reload__'; setDraft((d) => { const o = { ...d }; delete o.engineBrush; return o }) }}>{t('liv.clearEngine')}</button>}
      </div>
      <p className="muted small">{t('liv.toolHelp.' + tool)}</p>

      <label className="liv-own">
        <input type="checkbox" checked={own} onChange={(e) => toggleOwn(e.target.checked)} /> {t('liv.perType', { type: main.name })}
        <span className="muted small">{t('liv.perTypeHelp')}</span>
      </label>
      <div className="livery-preview liv-canvas">
        <AircraftArt type={main} livery={shown} airline={airline} width={760} onPointer={onPointer} selected={tool === 'move' ? (sel ?? undefined) : undefined} />
      </div>

      <div className="liv-previews">
        {types.map((ty, i) => (
          <button key={ty.id} className={'liv-prev' + (i === big ? ' on' : '')} onClick={() => { setBig(i); setSel(null) }} title={ty.name}>
            <AircraftArt type={ty} livery={full} airline={airline} width={150} />
            <span className="small">{ty.name}{full.perType?.[ty.id] ? ' · ' + t('liv.ownDesign') : ''}</span>
          </button>
        ))}
      </div>

      <select className="liv-more" value="" onChange={(e) => { const id = e.target.value; if (!id) return; const i = types.findIndex((x) => x.id === id); if (i < 0) { setExtra((x) => [...x, id]); setBig(types.length) } else setBig(i); setSel(null) }}>
        <option value="">{t('liv.otherType')}</option>
        {[...AIRCRAFT].sort((a, b) => a.name.localeCompare(b.name)).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>

      <div className="row wrap livery-colors">
        {(['body', 'belly', 'tail', 'accent', 'engine'] as const).map((k) => (
          <label key={k} className="inline">
            <input type="color" value={draft[k] ?? (k === 'engine' ? '#495057' : draft.body)} onChange={(e) => { const v = e.target.value; setDraft((d) => ({ ...d, [k]: v })) }} />
            {t('liv.' + k)}
          </label>
        ))}
      </div>

      <div className="liv-layers">
        <div className="row wrap">
          <b>{t('liv.layers')}</b>
          <button onClick={() => add({ kind: 'stripe', on: true, color: draft.accent, y: 0.6, th: 0.12, curve: 0, x0: 0.05, x1: 0.9 })}>+ {t('liv.add.stripe')}</button>
          {(['rect', 'circle', 'triangle'] as LiveryShape[]).map((sh) => (
            <button key={sh} onClick={() => add({ kind: 'shape', on: true, shape: sh, color: draft.tail, x: 0.5, y: 0.5, w: 1.2, h: 0.6, rot: 0 })}>+ {t('liv.shape.' + sh)}</button>
          ))}
          <button onClick={() => add({ kind: 'text', on: true, text: airline.slice(0, TEXT_MAX), font: 'sans', color: draft.accent, x: 0.4, y: 0.45, size: 0.26 })}>+ {t('liv.add.text')}</button>
          {(['body', 'tail', 'engine'] as LogoPlace[]).map((pl) => (
            <button key={pl} onClick={() => add({ kind: 'logo', on: true, place: pl, x: pl === 'body' ? 0.2 : 0.5, y: pl === 'body' ? 0.35 : 0.5, size: pl === 'body' ? 0.55 : 1, rot: 0 })}>+ {t('liv.add.logo')} ({t('liv.place.' + pl)})</button>
          ))}
        </div>
        {layers.length === 0 && <p className="muted small">{t('liv.noLayers')}</p>}
        <ul className="liv-layer-list">
          {layers.map((l, i) => (
            <li key={i} className={sel === i ? 'on' : ''} onClick={() => { setSel(i); setTool('move') }}>
              <input type="checkbox" checked={l.on} title={t('liv.visible')} onClick={(e) => e.stopPropagation()} onChange={(e) => update(i, { on: e.target.checked })} />
              {'color' in l && <span className="liv-swatch" style={{ background: l.color }} />}
              <span className="liv-layer-name">{label(l)}</span>
              <button className="link small" title={t('liv.up')} onClick={(e) => { e.stopPropagation(); swap(i, i + 1) }}>▲</button>
              <button className="link small" title={t('liv.down')} onClick={(e) => { e.stopPropagation(); swap(i, i - 1) }}>▼</button>
              <button className="link small" title={t('liv.delete')} onClick={(e) => { e.stopPropagation(); remove(i) }}>✕</button>
            </li>
          )).reverse()}
        </ul>
        {cur && sel !== null && (
          <div className="liv-props">
            {'color' in cur && <label className="inline"><input type="color" value={cur.color} onChange={(e) => update(sel, { color: e.target.value })} />{t('liv.color')}</label>}
            {cur.kind === 'stripe' && (
              <>
                <Slider label={t('liv.p.y')} value={cur.y} min={-0.5} max={1.2} onChange={(v) => update(sel, { y: v })} />
                <Slider label={t('liv.p.th')} value={cur.th} min={0.01} max={1.5} onChange={(v) => update(sel, { th: v })} />
                <Slider label={t('liv.p.curve')} value={cur.curve} min={-1} max={1} onChange={(v) => update(sel, { curve: v })} />
                <Slider label={t('liv.p.x0')} value={cur.x0} min={-0.1} max={1.1} onChange={(v) => update(sel, { x0: v })} />
                <Slider label={t('liv.p.x1')} value={cur.x1} min={-0.1} max={1.1} onChange={(v) => update(sel, { x1: v })} />
              </>
            )}
            {cur.kind === 'shape' && (
              <>
                <Slider label={t('liv.p.w')} value={cur.w} min={0.05} max={8} onChange={(v) => update(sel, { w: v })} />
                <Slider label={t('liv.p.h')} value={cur.h} min={0.05} max={3} onChange={(v) => update(sel, { h: v })} />
                <Slider label={t('liv.p.rot')} value={cur.rot} min={-180} max={180} step={1} onChange={(v) => update(sel, { rot: v })} />
              </>
            )}
            {cur.kind === 'text' && (
              <>
                <input type="text" maxLength={TEXT_MAX} value={cur.text} onChange={(e) => update(sel, { text: e.target.value })} />
                <select value={cur.font} onChange={(e) => update(sel, { font: e.target.value as LiveryFont })}>
                  {FONTS.map((f) => <option key={f} value={f}>{t('liv.font.' + f)}</option>)}
                </select>
                <Slider label={t('liv.p.size')} value={cur.size} min={0.1} max={1.5} onChange={(v) => update(sel, { size: v })} />
              </>
            )}
            {cur.kind === 'logo' && cur.place !== 'engine' && (
              <>
                <Slider label={t('liv.p.size')} value={cur.size} min={0.1} max={3} onChange={(v) => update(sel, { size: v })} />
                <Slider label={t('liv.p.rot')} value={cur.rot} min={-180} max={180} step={1} onChange={(v) => update(sel, { rot: v })} />
              </>
            )}
            {cur.kind === 'logo' && cur.place === 'engine' && <Slider label={t('liv.p.size')} value={cur.size} min={0.3} max={1.2} onChange={(v) => update(sel, { size: v })} />}
            <span className="muted small">{t('liv.dragHelp')}</span>
          </div>
        )}
      </div>
    </div>
  )
}

/** The types the editor previews on: the one you fly most, plus a turboprop, a twin, a 747 and an A380 for contrast. */
export function previewTypes(planes: { typeId: string }[]): AircraftType[] {
  const count = new Map<string, number>()
  for (const p of planes) count.set(p.typeId, (count.get(p.typeId) ?? 0) + 1)
  const top = [...count].sort((a, b) => b[1] - a[1])[0]
  const first = top ? aircraft(top[0]) : findType('737-800')
  const out = [first]
  for (const part of ['ATR 72', '737-800', '777-300', '747-400', 'A380']) {
    const ty = findType(part)
    if (!out.some((x) => x.id === ty.id) && out.length < 6) out.push(ty)
  }
  return out
}
