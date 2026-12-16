import { useGame } from '../game'
import { airport } from '../engine/data'
import { inRegion } from '../engine/economy'
import { WEATHER_IMPACT, weatherOf } from '../engine/weather'
import type { ActiveEvent, GameState } from '../engine/types'

/** Events whose circle covers this airport now. Every airport inside the circle is hit, not only the one in the middle. */
export function eventsAt(s: GameState, iata: string): ActiveEvent[] {
  const a = airport(iata)
  return s.events.filter((e) => e.region && e.endDay > s.day && inRegion(a, e.region))
}

/** What each event at an airport does and until when it lasts (the last day it is still on). */
export function EventNote({ s, iata }: { s: GameState; iata: string }) {
  const { t, date } = useGame()
  const evs = eventsAt(s, iata)
  if (!evs.length) return null
  return (
    <div className="alert warn small event-note">
      {evs.map((e) => {
        const kind = e.kind === 'storm' ? weatherOf(e) : e.organizer ? 'event' : e.kind
        let effect = ''
        if (e.kind === 'boom') effect = t('evnote.boom', { pct: Math.round((e.factor - 1) * 100) }) + (e.organizer ? ' ' + t('evnote.organizer', { name: e.organizer }) : '')
        else if (e.kind === 'recession') effect = t('evnote.recession', { pct: Math.round((1 - e.factor) * 100) })
        else if (e.kind === 'closure') effect = t('evnote.closure')
        else if (e.kind === 'storm') {
          const w = WEATHER_IMPACT[weatherOf(e)]
          effect = t('evnote.weather', { cancel: Math.round(w.cancel * 100), delay: Math.round(w.delay * 100) })
        }
        return (
          <div key={e.id}>
            <b>{t('map.ev.' + kind)}</b> {t('evnote.until', { date: date(e.endDay - 1) })}. {effect}{' '}
            <span className="muted">{t('evnote.area', { km: Math.round(e.region!.radius), city: e.region!.name })}</span>
          </div>
        )
      })}
    </div>
  )
}
