import { legroomLevel } from '../engine/actions'
import { useEffect, useMemo, useState } from 'react'
import { useRunningGame } from '../game'
import { AIRCRAFT, aircraft, availableNew } from '../engine/data'
import {
  CATERING_OPTIONS, IFE_FROM, IFE_OPTIONS, PRICE_LEVELS, SALE_ITEMS, SHOP_ITEMS, TOBACCO_UNTIL, WIFI_FROM, cabinSpace, classService, defaultConfig,
  ifeInstallCost, menuSales, shopItemAllowed, wifiInstallCost, yearOf,
} from '../engine/economy'
import { applyTemplate, applyTemplateToPlanes, cloneConfig, configCost, deleteTemplate, minTurnaround, saveTemplate } from '../engine/actions'
import { standardTurnaround } from '../engine/economy'
import { CLASSES, type AircraftType, type ClassKey, type ClassProduct, type Config, type Plane, type PriceLevel, type SaleItem } from '../engine/types'
import { useUi } from './uiState'

const pct = (v: number) => Math.round(v * 100) + '%'

// ---------------- Config editor (cabin + product per class) ----------------

export function ConfigFields({ type, c, onChange }: { type: AircraftType; c: Config; onChange: (c: Config) => void }) {
  const { s, t, money } = useRunningGame()
  const [hours, setHours] = useState(2)
  const used = cabinSpace(c.cabin)
  const year = yearOf(s)
  const seats = c.cabin.Y + c.cabin.W + c.cabin.J + c.cabin.F
  const classes = CLASSES.filter((k) => c.cabin[k] > 0)
  const setP = (k: ClassKey, patch: Partial<ClassProduct>) => onChange({ ...c, product: { ...c.product, [k]: { ...c.product[k], ...patch } } })
  const setMenu = (k: ClassKey, item: SaleItem, level: PriceLevel | undefined) => {
    const menu = { ...c.product[k].menu }
    if (level) menu[item] = level
    else delete menu[item]
    setP(k, { menu })
  }
  const FreePaid = ({ k, field, disabled }: { k: ClassKey; field: 'ifeFree' | 'wifiFree'; disabled?: boolean }) => (
    <select disabled={disabled} value={c.product[k][field] ? 'free' : 'paid'} onChange={(e) => setP(k, { [field]: e.target.value === 'free' })}>
      <option value="free">{t('cfg.free')}</option>
      <option value="paid">{t('cfg.paid')}</option>
    </select>
  )
  return (
    <div>
      <h4>{t('fleet.cabin')}</h4>
      <div className="grid4">
        {CLASSES.map((k) => (
          <label key={k}>
            {t('cls.' + k)}
            <input type="number" min={0} value={c.cabin[k]} onChange={(e) => onChange({ ...c, cabin: { ...c.cabin, [k]: Math.max(0, Number(e.target.value)) } })} />
          </label>
        ))}
      </div>
      <div className="bar"><div style={{ width: pct(Math.min(1, used / type.seats)), background: used > type.seats ? '#e03131' : undefined }} /></div>
      <p className={'small ' + (used > type.seats ? 'bad' : 'muted')}>{t('fleet.cabinSpace', { used: used.toFixed(0), max: type.seats })} · {t('cfg.spaceHelp')}</p>
      {used <= type.seats && type.seats > 0 && (() => {
        const lvl = legroomLevel(Math.max(0, 1 - used / type.seats))
        return <p data-help="legroom" className={'small ' + (lvl < 0 ? 'bad' : lvl > 0 ? 'good' : 'muted')}>💺 {t('cfg.legroom' + (lvl < 0 ? 'Tight' : lvl > 0 ? 'Roomy' : 'Normal'))}</p>
      })()}

      <h4>{t('cfg.equipment')}</h4>
      <div className="grid2">
        <label>
          {t('cfg.ife')}
          <select value={c.ife} onChange={(e) => onChange({ ...c, ife: e.target.value as Config['ife'] })}>
            {IFE_OPTIONS.map((o) => (
              <option key={o} value={o} disabled={year < IFE_FROM[o]}>
                {t('ife.' + o)}{year < IFE_FROM[o] ? ` (${IFE_FROM[o]})` : o !== 'none' ? ` · ${money(ifeInstallCost(s, o, seats))}` : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="inline">
          <input type="checkbox" disabled={year < WIFI_FROM} checked={c.wifi} onChange={(e) => onChange({ ...c, wifi: e.target.checked })} />
          {t('cfg.wifi')}{year < WIFI_FROM ? ` (${WIFI_FROM})` : ` · ${money(wifiInstallCost(s))}`}
        </label>
      </div>
      <label className="inline">
        <input type="checkbox" checked={c.dutyFree} onChange={(e) => onChange({ ...c, dutyFree: e.target.checked })} /> {t('cfg.dutyFree')}
      </label>
      <p className="muted small">{t('cfg.dutyFreeHelp')}</p>
      {c.dutyFree && (
        <div className="row wrap small">
          {SHOP_ITEMS.map((item) => {
            const allowed = shopItemAllowed(item, year)
            return (
              <label key={item} className="inline">
                <input type="checkbox" disabled={!allowed} checked={allowed && c.shop?.[item] !== false} onChange={(e) => onChange({ ...c, shop: { ...c.shop, [item]: e.target.checked } })} />
                {t('shop.' + item)}{item === 'tobacco' && !allowed ? ` (${t('shop.until', { y: TOBACCO_UNTIL })})` : ''}
              </label>
            )
          })}
        </div>
      )}

      <h4>{t('cfg.perClass')}</h4>
      {classes.length === 0 ? (
        <p className="muted small">{t('cfg.noSeats')}</p>
      ) : (
        <div className="table-scroll">
          <table className="product">
            <thead>
              <tr>
                <th />
                {classes.map((k) => <th key={k}>{t('cls.' + k)}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{t('cfg.catering')}</td>
                {classes.map((k) => (
                  <td key={k}>
                    <select value={c.product[k].catering} onChange={(e) => setP(k, { catering: e.target.value as ClassProduct['catering'] })}>
                      {CATERING_OPTIONS.map((o) => { const locked = (o === 'chef' || o === 'multiCourse') && !s.bases.some((b) => b.kitchen); return <option key={o} value={o} disabled={locked && c.product[k].catering !== o}>{t('cat.' + o)}{locked ? ' (' + t('fac.needKitchenShort') + ')' : ''}</option> })}
                    </select>
                  </td>
                ))}
              </tr>
              <tr>
                <td>{t('cfg.ife')}</td>
                {classes.map((k) => <td key={k}><FreePaid k={k} field="ifeFree" disabled={c.ife === 'none'} /></td>)}
              </tr>
              <tr>
                <td>{t('cfg.wifi')}</td>
                {classes.map((k) => <td key={k}><FreePaid k={k} field="wifiFree" disabled={!c.wifi} /></td>)}
              </tr>
              <tr>
                <td>{t('cfg.newspapers')}</td>
                {classes.map((k) => (
                  <td key={k}><input type="checkbox" checked={c.product[k].newspapers} onChange={(e) => setP(k, { newspapers: e.target.checked })} /></td>
                ))}
              </tr>
              <tr>
                <td>{t('cfg.amenityKit')}</td>
                {classes.map((k) => (
                  <td key={k}><input type="checkbox" checked={c.product[k].amenityKit} onChange={(e) => setP(k, { amenityKit: e.target.checked })} /></td>
                ))}
              </tr>
              <tr>
                <td colSpan={classes.length + 1}><b className="small">{t('menu.title')}</b> <span className="muted small">{t('menu.help')}</span></td>
              </tr>
              {SALE_ITEMS.map((item) => (
                <tr key={item}>
                  <td>{t('sale.' + item)}</td>
                  {classes.map((k) => (
                    <td key={k}>
                      <select value={c.product[k].menu?.[item] ?? ''} onChange={(e) => setMenu(k, item, (e.target.value || undefined) as PriceLevel | undefined)}>
                        <option value="">{t('price.none')}</option>
                        {PRICE_LEVELS.map((l) => <option key={l} value={l}>{t('price.' + l)}</option>)}
                      </select>
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="preview">
                <td>
                  <label className="inline small">
                    {t('tpl.preview')}
                    <select value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                      {[1, 2, 4, 8, 12].map((h) => <option key={h} value={h}>{t('tpl.hours', { h })}</option>)}
                    </select>
                  </label>
                </td>
                {classes.map((k) => {
                  const v = classService(s, c, k, hours)
                  return (
                    <td key={k} className="small">
                      <b className={v.score < 0 ? 'bad' : ''}>{t('cfg.score', { score: Math.round(v.score * 100) })}</b>
                      <br />
                      <span className="muted">{t('cfg.costPerPax', { cost: money(v.cost) })}</span>
                      {v.revenue > 0 && (
                        <>
                          <br />
                          <span className="good">{t('cfg.revPerPax', { rev: money(v.revenue) })}</span>
                        </>
                      )}
                      {menuSales(s, c.product[k], k, hours).map((m) => (
                        <div key={m.item} className="muted">{t('sale.' + m.item)}: {money(m.revenue - m.cost)}</div>
                      ))}
                    </td>
                  )
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">{t('cfg.paidHelp')}</p>
    </div>
  )
}

// ---------------- Short summary of a configuration ----------------

export function ConfigSummary({ c }: { c: Config }) {
  const { t } = useRunningGame()
  const parts = CLASSES.filter((k) => c.cabin[k] > 0).map((k) => `${k}${c.cabin[k]}`)
  const extras = [c.ife !== 'none' ? t('ife.' + c.ife) : null, c.wifi ? t('cfg.wifi') : null, c.dutyFree ? 'Tax free' : null].filter(Boolean)
  return (
    <span className="small">
      <b>{parts.join(' · ') || '-'}</b>
      {extras.length > 0 && <span className="muted"> · {extras.join(' · ')}</span>}
    </span>
  )
}

// ---------------- Fleet: pick a template for one plane ----------------

export function PlaneProduct({ p }: { p: Plane }) {
  const { s, t, money, act } = useRunningGame()
  const { openTemplate } = useUi()
  const templates = s.templates.filter((x) => x.typeId === p.typeId)
  const [tpl, setTpl] = useState('')
  const chosen = templates.find((x) => x.id === tpl)
  const cost = chosen ? configCost(s, p.config, chosen) : 0
  return (
    <div className="card inset">
      <h4>{t('cfg.product')}</h4>
      <p>
        <ConfigSummary c={p.config} /> <span className="chip">{p.config.templateName ?? t('tpl.custom')}</span>
      </p>
      <div className="row wrap">
        <select value={tpl} onChange={(e) => setTpl(e.target.value)} className="grow">
          <option value="">{templates.length ? t('cfg.noTemplate') : t('tpl.none')}</option>
          {templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <button className="primary" disabled={!chosen} onClick={() => act((g) => applyTemplate(g, p.id, tpl))}>
          {t('cfg.apply')}{cost > 0 ? ' (' + money(cost) + ')' : ''}
        </button>
      </div>
      <div className="buttons">
        <button className="link" onClick={() => openTemplate(p.typeId, templates.find((x) => x.name === p.config.templateName)?.id)}>{t('tpl.edit')}</button>
        <button
          className="link"
          onClick={() => {
            let id = ''
            if (act((g) => { id = saveTemplate(g, p.reg + ' ' + aircraft(p.typeId).name, p.typeId, p.config) })) openTemplate(p.typeId, id)
          }}
        >
          {t('tpl.fromPlane')}
        </button>
      </div>
    </div>
  )
}

// ---------------- Templates tab ----------------

export function Templates({ focusType, focusTemplate }: { focusType?: string; focusTemplate?: string }) {
  const { s, t } = useRunningGame()
  const year = yearOf(s)
  const owned = new Set(s.planes.map((p) => p.typeId))
  const types = useMemo(
    () => AIRCRAFT.filter((a) => !a.freighter && (owned.has(a.id) || availableNew(a, year))).sort((a, b) => Number(owned.has(b.id)) - Number(owned.has(a.id)) || a.name.localeCompare(b.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [year, s.planes.length],
  )
  const [selected, setSelected] = useState<string | null>(focusTemplate ?? null)
  const [newType, setNewType] = useState(focusType ?? types[0]?.id ?? '')
  useEffect(() => {
    if (focusTemplate) setSelected(focusTemplate)
    else if (focusType) {
      setNewType(focusType)
      setSelected('new')
    }
  }, [focusType, focusTemplate])

  const byType = new Map<string, typeof s.templates>()
  for (const x of s.templates) byType.set(x.typeId, [...(byType.get(x.typeId) ?? []), x])
  const current = s.templates.find((x) => x.id === selected)

  return (
    <div>
      <p className="muted small">{t('tpl.intro')}</p>
      {s.templates.length === 0 && <p className="muted">{t('tpl.none')}</p>}
      {[...byType].map(([typeId, list]) => (
        <div key={typeId}>
          <h4>{aircraft(typeId).name}</h4>
          <div className="list">
            {list.map((x) => {
              const n = s.planes.filter((p) => p.typeId === typeId && p.config.templateName === x.name).length
              return (
                <button key={x.id} className={'card-head tpl' + (selected === x.id ? ' on' : '')} onClick={() => setSelected(selected === x.id ? null : x.id)}>
                  <span><b>{x.name}</b> <ConfigSummary c={x} /></span>
                  <span className="muted small">{t('tpl.uses', { n })}</span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
      {current && <TemplateEditor key={current.id} typeId={current.typeId} templateId={current.id} onDone={setSelected} />}
      <div className="card">
        <h4>{t('tpl.new')}</h4>
        <div className="row wrap">
          <label className="inline grow">
            {t('tpl.type')}
            <select value={newType} onChange={(e) => { setNewType(e.target.value); setSelected('new') }} className="grow">
              {types.map((a) => <option key={a.id} value={a.id}>{a.name}{owned.has(a.id) ? ' ✓' : ''}</option>)}
            </select>
          </label>
          {selected !== 'new' && <button className="primary" onClick={() => setSelected('new')}>{t('tpl.new')}</button>}
        </div>
        {selected === 'new' && newType && <TemplateEditor key={'new-' + newType} typeId={newType} onDone={setSelected} />}
      </div>
    </div>
  )
}

function TemplateEditor({ typeId, templateId, onDone }: { typeId: string; templateId?: string; onDone: (id: string | null) => void }) {
  const { s, t, act } = useRunningGame()
  const type = aircraft(typeId)
  const existing = s.templates.find((x) => x.id === templateId)
  const [c, setC] = useState<Config>(() => (existing ? cloneConfig(existing) : defaultConfig(type)))
  const [name, setName] = useState(existing?.name ?? '')
  const [turn, setTurn] = useState(existing?.turnaround ?? standardTurnaround(type))
  const planes = s.planes.filter((p) => p.typeId === typeId)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const toggle = (id: string) => {
    const n = new Set(picked)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    setPicked(n)
  }
  const save = () => {
    let id = ''
    const ok = act((g) => { id = saveTemplate(g, name || type.name, typeId, c, templateId, turn) })
    if (ok) onDone(id)
    return ok ? id : null
  }
  const applyTo = (ids: string[]) => {
    const id = save()
    if (!id || ids.length === 0) return
    act((g) => { applyTemplateToPlanes(g, id, ids) })
    setPicked(new Set())
  }
  return (
    <div className="card inset">
      <label>
        {t('tpl.name')}
        <input value={name} placeholder={t('cfg.templateName')} onChange={(e) => setName(e.target.value)} />
      </label>
      <p className="muted small">{type.name} · {type.seats} {t('market.seats')}</p>
      <ConfigFields type={type} c={c} onChange={setC} />
      <h4>{t('fleet.turnaround')}</h4>
      <div className="row wrap">
        <input type="range" min={minTurnaround(type)} max={180} step={5} value={turn} onChange={(e) => setTurn(Number(e.target.value))} />
        <b>{turn} min</b>
        <span className="muted small">{t('fleet.turnaroundHelp', { std: standardTurnaround(type), min: minTurnaround(type) })}</span>
      </div>
      <p className="muted small">{t('tpl.turnHelp')}</p>
      <div className="buttons">
        <button className="primary" onClick={save}>{t('tpl.save')}</button>
        {existing && (
          <>
            <button onClick={() => { let id = ''; if (act((g) => { id = saveTemplate(g, existing.name + ' (2)', typeId, c, undefined, turn) })) onDone(id) }}>{t('tpl.copy')}</button>
            <button className="danger" onClick={() => { if (act((g) => deleteTemplate(g, existing.id))) onDone(null) }}>{t('tpl.delete')}</button>
          </>
        )}
      </div>
      <h4>{t('tpl.applyTo')}</h4>
      {planes.length === 0 ? (
        <p className="muted small">{t('tpl.noPlanes')}</p>
      ) : (
        <>
          <div className="row wrap">
            {planes.map((p) => (
              <label key={p.id} className="chip inline">
                <input type="checkbox" checked={picked.has(p.id)} onChange={() => toggle(p.id)} /> {p.reg}
                {p.config.templateName && <span className="muted small"> ({p.config.templateName})</span>}
              </label>
            ))}
          </div>
          <div className="buttons">
            <button disabled={picked.size === 0} onClick={() => applyTo([...picked])}>{t('tpl.applySelected', { n: picked.size })}</button>
            <button onClick={() => applyTo(planes.map((p) => p.id))}>{t('tpl.applyAll', { n: planes.length })}</button>
          </div>
        </>
      )}
    </div>
  )
}
