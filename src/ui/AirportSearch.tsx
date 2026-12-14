import { useMemo, useState } from 'react'
import { AIRPORTS } from '../engine/data'
import type { Airport } from '../engine/types'

interface Props {
  placeholder: string
  onPick: (a: Airport) => void
  filter?: (a: Airport) => boolean
}

export function AirportSearch({ placeholder, onPick, filter }: Props) {
  const [q, setQ] = useState('')
  const results = useMemo(() => {
    const term = q.trim().toLowerCase()
    if (term.length < 2) return []
    const list = AIRPORTS.filter(
      (a) => (!filter || filter(a)) && (a.iata.toLowerCase() === term || a.city.toLowerCase().includes(term) || a.name.toLowerCase().includes(term) || a.iata.toLowerCase().startsWith(term)),
    )
    list.sort((a, b) => Number(b.iata.toLowerCase() === term) - Number(a.iata.toLowerCase() === term) || (a.size === b.size ? 0 : a.size === 'L' ? -1 : 1))
    return list.slice(0, 8)
  }, [q, filter])
  return (
    <div className="search">
      <input value={q} placeholder={placeholder} onChange={(e) => setQ(e.target.value)} />
      {results.length > 0 && (
        <ul className="search-results">
          {results.map((a) => (
            <li key={a.iata}>
              <button
                type="button"
                onClick={() => {
                  onPick(a)
                  setQ('')
                }}
              >
                <b>{a.iata}</b> {a.city} · {a.name} <span className="muted">({a.country})</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
