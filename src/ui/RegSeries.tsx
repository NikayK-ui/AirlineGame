import { useMemo, useState } from 'react'
import { useRunningGame } from '../game'
import { setRegSeries } from '../engine/actions'
import { regSeriesExample } from '../engine/sim'
import { familyOf, familyOfType } from '../engine/families'
import { AIRCRAFT } from '../engine/data'

/** Menu block: an own registration series per fleet family (e.g. 737s N-AAA..., 747s N-BAA...). */
export function RegSeries() {
  const { s, t, act } = useRunningGame()
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [renumber, setRenumber] = useState(false)
  const [extra, setExtra] = useState<string[]>([])
  const series = s.regSeries ?? {}
  const inFleet = useMemo(() => [...new Set(s.planes.map((p) => familyOfType(p.typeId)))], [s.planes])
  const shown = [...new Set([...inFleet, ...Object.keys(series), ...extra])].sort()
  const all = useMemo(() => [...new Set(AIRCRAFT.map(familyOf))].sort(), [])

  return (
    <div className="reg-series">
      <div>{t('reg.series')}</div>
      <div className="muted small">{t('reg.seriesHelp')}</div>
      {shown.map((fam) => {
        const cur = series[fam]?.start.replace(/A+$/, '') ?? ''
        const val = draft[fam] ?? cur
        const count = s.planes.filter((p) => familyOfType(p.typeId) === fam).length
        return (
          <div key={fam} className="rs-row">
            <div className="small">{fam} <span className="muted">· {t('reg.planes', { n: count })}</span></div>
            <div className="rs-line">
              <input value={val} maxLength={3} placeholder={t('reg.shared')}
                onChange={(e) => setDraft({ ...draft, [fam]: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') })} />
              <span className="muted small rs-ex">{val ? t('reg.from', { reg: regSeriesExample(s, val) }) : t('reg.sharedEx')}</span>
              <button className="plain-btn" disabled={val === cur && !(renumber && count)}
                onClick={() => { if (act((g) => setRegSeries(g, fam, val, renumber))) { const d = { ...draft }; delete d[fam]; setDraft(d) } }}>
                {t('menu.savePrefix')}
              </button>
            </div>
          </div>
        )
      })}
      <label className="small rs-check">
        <input type="checkbox" checked={renumber} onChange={(e) => setRenumber(e.target.checked)} /> {t('reg.renumber')}
      </label>
      <select value="" onChange={(e) => e.target.value && setExtra([...extra, e.target.value])}>
        <option value="">{t('reg.addFamily')}</option>
        {all.filter((f) => !shown.includes(f)).map((f) => <option key={f} value={f}>{f}</option>)}
      </select>
    </div>
  )
}
