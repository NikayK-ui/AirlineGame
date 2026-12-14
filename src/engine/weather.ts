import { AIRPORTS } from './data'
import type { ActiveEvent, Airport, GameState, WeatherKind } from './types'

/** Weather regions: where and in which months each kind of storm happens, like in the real world. */
interface Zone {
  kind: WeatherKind
  lat: [number, number]
  lon: [number, number]
  months: number[] // 12 weights, January first: 0 = never, 1 = peak of the season
  perYear: number // how many hit an airport in this zone in a typical year
  radius: number
  days: [number, number]
}

const ZONES: Zone[] = [
  // Atlantic hurricanes: Caribbean, Gulf of Mexico, Florida. June to November, peak August to October.
  { kind: 'hurricane', lat: [12, 35], lon: [-98, -60], months: [0, 0, 0, 0, 0, 0.2, 0.4, 1, 1, 0.7, 0.2, 0], perYear: 6, radius: 450, days: [2, 5] },
  // East Pacific hurricanes: Mexico's west coast.
  { kind: 'hurricane', lat: [14, 25], lon: [-112, -95], months: [0, 0, 0, 0, 0.1, 0.4, 0.7, 1, 1, 0.6, 0.1, 0], perYear: 2, radius: 400, days: [2, 4] },
  // Typhoons: Philippines, Taiwan, south China, Japan. May to November, peak July to October.
  { kind: 'typhoon', lat: [10, 36], lon: [105, 145], months: [0.05, 0, 0, 0.05, 0.2, 0.4, 0.9, 1, 1, 0.8, 0.4, 0.1], perYear: 8, radius: 450, days: [2, 4] },
  // Bay of Bengal and Arabian Sea cyclones: before and after the monsoon.
  { kind: 'cyclone', lat: [8, 24], lon: [66, 95], months: [0, 0, 0, 0.3, 1, 0.5, 0, 0, 0, 0.6, 1, 0.4], perYear: 2.5, radius: 400, days: [2, 4] },
  // South Indian Ocean and Australia cyclones: December to April.
  { kind: 'cyclone', lat: [-26, -10], lon: [40, 155], months: [1, 1, 0.9, 0.5, 0.1, 0, 0, 0, 0, 0, 0.2, 0.6], perYear: 3, radius: 400, days: [2, 4] },
  // Sandstorms: Sahara, Arabia, Gulf, Iraq, Iran. Spring and early summer.
  { kind: 'sandstorm', lat: [12, 36], lon: [-15, 62], months: [0.2, 0.4, 0.8, 1, 1, 0.9, 0.6, 0.3, 0.2, 0.1, 0.1, 0.1], perYear: 6, radius: 350, days: [1, 3] },
  // Sandstorms in north China and Mongolia, blowing into Beijing in spring.
  { kind: 'sandstorm', lat: [35, 48], lon: [95, 122], months: [0, 0.3, 1, 1, 0.6, 0.1, 0, 0, 0, 0, 0, 0], perYear: 2, radius: 400, days: [1, 2] },
  // Snowstorms: North America, Europe, north Asia in winter.
  { kind: 'snow', lat: [37, 65], lon: [-125, -55], months: [1, 1, 0.6, 0.15, 0, 0, 0, 0, 0, 0, 0.3, 0.8], perYear: 6, radius: 450, days: [1, 3] },
  { kind: 'snow', lat: [42, 65], lon: [-10, 45], months: [1, 1, 0.5, 0.1, 0, 0, 0, 0, 0, 0, 0.3, 0.8], perYear: 5, radius: 400, days: [1, 2] },
  { kind: 'snow', lat: [35, 60], lon: [100, 145], months: [1, 1, 0.5, 0.1, 0, 0, 0, 0, 0, 0, 0.2, 0.8], perYear: 3, radius: 400, days: [1, 2] },
  // Autumn and winter gales over north-west Europe.
  { kind: 'storm', lat: [43, 62], lon: [-12, 20], months: [1, 1, 0.7, 0.3, 0.1, 0, 0, 0.1, 0.3, 0.7, 1, 1], perYear: 5, radius: 500, days: [1, 2] },
  // Summer thunderstorms in the US Midwest and East.
  { kind: 'storm', lat: [28, 45], lon: [-100, -72], months: [0, 0, 0.2, 0.5, 0.9, 1, 1, 0.9, 0.4, 0.1, 0, 0], perYear: 5, radius: 400, days: [1, 2] },
  // Thick fog: Po valley, Delhi and the north Indian plains in winter.
  { kind: 'fog', lat: [24, 32], lon: [72, 88], months: [1, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0.3, 1], perYear: 3, radius: 300, days: [1, 3] },
]

/** How much of the flying a weather event stops, and how much it adds to the delay chance. */
export const WEATHER_IMPACT: Record<WeatherKind, { cancel: number; delay: number }> = {
  hurricane: { cancel: 0.65, delay: 0.5 },
  typhoon: { cancel: 0.6, delay: 0.5 },
  cyclone: { cancel: 0.6, delay: 0.5 },
  sandstorm: { cancel: 0.35, delay: 0.4 },
  snow: { cancel: 0.4, delay: 0.45 },
  storm: { cancel: 0.3, delay: 0.4 },
  fog: { cancel: 0.25, delay: 0.45 },
}

export function weatherOf(e: ActiveEvent): WeatherKind {
  return e.weather ?? 'storm'
}

export function monthOf(day: number): number {
  return Math.min(11, Math.floor((day % 365) / 30.42))
}

const inZone = (a: Airport, z: Zone) => a.lat >= z.lat[0] && a.lat <= z.lat[1] && a.lon >= z.lon[0] && a.lon <= z.lon[1]
const zoneAirports = new Map<Zone, Airport[]>()
function airportsOf(z: Zone): Airport[] {
  let list = zoneAirports.get(z)
  if (!list) {
    list = AIRPORTS.filter((a) => inZone(a, z))
    zoneAirports.set(z, list)
  }
  return list
}

/** Rolls today's weather. Returns new storms. */
export function rollWeather(s: GameState, rnd: () => number, newId: () => string): ActiveEvent[] {
  const month = monthOf(s.day)
  const out: ActiveEvent[] = []
  for (const z of ZONES) {
    const w = z.months[month]
    if (!w) continue
    // perYear spread over the season's weight
    const seasonDays = (z.months.reduce((v, x) => v + x, 0) / 12) * 365
    if (rnd() > z.perYear / seasonDays * w) continue
    const list = airportsOf(z)
    if (!list.length) continue
    const big = list.filter((a) => a.size === 'L')
    const pool = big.length && rnd() < 0.7 ? big : list
    const c = pool[Math.floor(rnd() * pool.length)]
    if (s.events.some((e) => e.region && Math.abs(e.region.lat - c.lat) < 5 && Math.abs(e.region.lon - c.lon) < 5)) continue
    const days = z.days[0] + Math.floor(rnd() * (z.days[1] - z.days[0] + 1))
    out.push({
      id: newId(), kind: 'storm', weather: z.kind, startDay: s.day, endDay: s.day + days, factor: 1,
      region: { lat: c.lat, lon: c.lon, radius: z.radius, name: c.city },
    })
  }
  return out
}
