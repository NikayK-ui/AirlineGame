import { AIRPORTS } from './data'
import { isLand, nearSea } from './landmask'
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

/** Overall weather frequency: raise it for a wilder world. */
const WEATHER_RATE = 1.5

const Y = (v = 1) => [v, v, v, v, v, v, v, v, v, v, v, v] // all year
// zone(kind, [latMin, latMax], [lonMin, lonMax], monthly weights from January, per year, radius km, [min, max] days)
const z = (kind: WeatherKind, lat: [number, number], lon: [number, number], months: number[], perYear: number, radius: number, days: [number, number]): Zone =>
  ({ kind, lat, lon, months, perYear, radius, days })

const ZONES: Zone[] = [
  // ---- tropical storms ----
  z('hurricane', [12, 35], [-98, -60], [0, 0, 0, 0, 0, 0.2, 0.4, 1, 1, 0.7, 0.2, 0], 6, 450, [2, 5]), // Caribbean, Gulf, Florida
  z('hurricane', [32, 42], [-80, -69], [0, 0, 0, 0, 0, 0, 0.2, 0.7, 1, 0.5, 0, 0], 1, 450, [1, 3]), // US east coast, New York
  z('hurricane', [14, 25], [-112, -95], [0, 0, 0, 0, 0.1, 0.4, 0.7, 1, 1, 0.6, 0.1, 0], 2, 400, [2, 4]), // Mexico Pacific coast
  z('typhoon', [10, 36], [105, 145], [0.05, 0, 0, 0.05, 0.2, 0.4, 0.9, 1, 1, 0.8, 0.4, 0.1], 8, 450, [2, 4]), // Philippines, Taiwan, China, Japan
  z('typhoon', [33, 39], [125, 131], [0, 0, 0, 0, 0, 0.2, 0.7, 1, 0.8, 0.2, 0, 0], 1, 400, [1, 3]), // Korea
  z('cyclone', [8, 24], [66, 95], [0, 0, 0, 0.3, 1, 0.5, 0, 0, 0, 0.6, 1, 0.4], 2.5, 400, [2, 4]), // Bay of Bengal, Arabian Sea
  z('cyclone', [-26, -10], [40, 155], [1, 1, 0.9, 0.5, 0.1, 0, 0, 0, 0, 0, 0.2, 0.6], 3, 400, [2, 4]), // Madagascar, Mauritius, north Australia
  z('cyclone', [-22, -12], [165, 180], [1, 1, 1, 0.5, 0, 0, 0, 0, 0, 0, 0.3, 0.7], 1, 400, [2, 3]), // Fiji, New Caledonia

  // ---- gales and strong local winds ----
  z('storm', [43, 62], [-12, 20], [1, 1, 0.7, 0.3, 0.1, 0, 0, 0.1, 0.3, 0.7, 1, 1], 6, 500, [1, 2]), // North Sea and Atlantic gales
  z('storm', [40, 50], [-70, -52], [1, 1, 0.8, 0.4, 0, 0, 0, 0, 0.3, 0.7, 0.9, 1], 2, 450, [1, 2]), // nor'easters: Boston, Halifax
  z('storm', [-48, -33], [140, 178], [0.4, 0.4, 0.5, 0.7, 0.9, 1, 1, 1, 0.8, 0.6, 0.5, 0.4], 2, 450, [1, 2]), // Tasmania, New Zealand
  z('wind', [35.5, 38], [-7, -3], [0.5, 0.5, 0.6, 0.7, 0.8, 1, 1, 1, 0.8, 0.6, 0.5, 0.5], 4, 200, [1, 3]), // Levante and Poniente: Malaga, Gibraltar, Seville
  z('wind', [42.5, 45.5], [3, 8], [1, 1, 1, 0.8, 0.5, 0.3, 0.3, 0.3, 0.4, 0.6, 0.8, 1], 4, 200, [1, 3]), // Mistral: Marseille, Nice, Montpellier
  z('wind', [42, 46], [13, 18], [1, 1, 0.8, 0.5, 0.2, 0.1, 0.1, 0.1, 0.3, 0.6, 0.9, 1], 3, 200, [1, 2]), // Bora: Trieste, Zagreb, Split
  z('wind', [46, 48.5], [7, 13], [0.6, 0.6, 1, 1, 0.6, 0.2, 0.1, 0.1, 0.5, 1, 1, 0.7], 2, 200, [1, 2]), // Föhn: Zurich, Munich, Innsbruck
  z('wind', [32.5, 35], [-119.5, -116], [1, 1, 0.5, 0.2, 0, 0, 0, 0, 0.3, 1, 1, 1], 2, 200, [1, 3]), // Santa Ana winds, Los Angeles
  z('wind', [-42, -39.5], [173, 177], Y(), 3, 150, [1, 2]), // Wellington
  z('wind', [-55, -38], [-75, -62], [1, 1, 0.8, 0.6, 0.5, 0.5, 0.5, 0.6, 0.8, 1, 1, 1], 2, 300, [1, 3]), // Patagonia
  z('wind', [35, 42], [22, 30], [0.3, 0.3, 0.2, 0.2, 0.3, 0.6, 1, 1, 0.6, 0.3, 0.3, 0.3], 2, 250, [1, 3]), // Meltemi: Aegean islands, Athens
  z('wind', [62, 67], [-25, -13], Y(), 2, 250, [1, 2]), // Iceland
  z('wind', [-35, -33], [17, 20], [1, 1, 0.8, 0.4, 0.2, 0.2, 0.2, 0.2, 0.4, 0.7, 1, 1], 2, 150, [1, 2]), // Cape Doctor: Cape Town

  // ---- thunderstorms and heavy rain ----
  z('thunder', [28, 45], [-100, -72], [0, 0, 0.2, 0.5, 0.9, 1, 1, 0.9, 0.4, 0.1, 0, 0], 6, 350, [1, 1]), // US Midwest and East
  z('thunder', [25, 31.5], [-98, -79], [0.1, 0.1, 0.2, 0.4, 0.7, 1, 1, 1, 0.8, 0.3, 0.1, 0.1], 5, 250, [1, 1]), // Florida and Texas afternoon storms
  z('thunder', [44, 53], [-2, 22], [0, 0, 0, 0.2, 0.6, 1, 1, 0.9, 0.3, 0, 0, 0], 4, 300, [1, 1]), // central Europe in summer
  z('thunder', [-9, 8], [95, 125], Y(), 5, 250, [1, 1]), // Singapore, Kuala Lumpur, Jakarta
  z('thunder', [-28, -15], [-55, -40], [1, 1, 0.9, 0.5, 0.2, 0.1, 0.1, 0.2, 0.4, 0.7, 0.9, 1], 3, 300, [1, 1]), // Sao Paulo, Rio
  z('thunder', [-5, 12], [-20, 40], [0.3, 0.3, 0.5, 0.8, 1, 1, 1, 1, 1, 0.8, 0.5, 0.3], 3, 300, [1, 1]), // west and central Africa
  z('thunder', [-28, -12], [130, 154], [1, 1, 0.8, 0.3, 0, 0, 0, 0, 0.1, 0.4, 0.8, 1], 2, 300, [1, 1]), // north and east Australia
  z('monsoon', [8, 30], [68, 92], [0, 0, 0, 0, 0.2, 0.8, 1, 1, 0.7, 0.2, 0, 0], 5, 350, [2, 4]), // India: Mumbai, Delhi, Kolkata
  z('monsoon', [8, 22], [95, 110], [0, 0, 0, 0, 0.3, 0.7, 0.9, 1, 1, 0.7, 0.2, 0], 4, 350, [2, 4]), // Bangkok, Hanoi, Saigon
  z('monsoon', [5, 19], [119, 126], [0, 0, 0, 0, 0.2, 0.6, 1, 1, 0.8, 0.4, 0, 0], 2, 300, [2, 3]), // Manila
  z('monsoon', [26, 37], [110, 141], [0, 0, 0, 0, 0.3, 1, 1, 0.3, 0, 0, 0, 0], 3, 400, [2, 4]), // plum rain: Shanghai, Tokyo
  z('monsoon', [4, 14], [-17, 10], [0, 0, 0, 0, 0.3, 0.8, 1, 1, 0.8, 0.3, 0, 0], 2, 350, [2, 3]), // Lagos, Accra, Dakar

  // ---- winter ----
  z('ice', [33, 42], [-98, -75], [1, 1, 0.4, 0, 0, 0, 0, 0, 0, 0, 0.2, 0.8], 3, 350, [1, 2]), // Dallas, Atlanta, Charlotte, Washington
  z('ice', [43, 50], [-82, -63], [1, 1, 0.6, 0.2, 0, 0, 0, 0, 0, 0, 0.3, 0.8], 2, 300, [1, 2]), // Toronto, Montreal
  z('ice', [47, 60], [14, 45], [1, 1, 0.6, 0.1, 0, 0, 0, 0, 0, 0.1, 0.6, 1], 2, 350, [1, 2]), // Warsaw, Kyiv, Moscow

  // ---- fog ----
  z('fog', [48, 56], [-6, 12], [1, 0.8, 0.5, 0.2, 0, 0, 0, 0, 0.3, 0.8, 1, 1], 6, 200, [1, 2]), // Amsterdam, London, Brussels, Paris, Frankfurt
  z('fog', [44, 46], [7.5, 13], [1, 0.7, 0.2, 0, 0, 0, 0, 0, 0, 0.4, 1, 1], 3, 200, [1, 3]), // Po valley: Milan, Venice, Bologna
  z('fog', [24, 32], [72, 88], [1, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0.3, 1], 3, 300, [1, 3]), // Delhi, Lucknow
  z('fog', [22, 25.5], [88, 92], [1, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0.3, 1], 1, 200, [1, 2]), // Dhaka, Kolkata
  z('fog', [36, 41], [112, 122], [1, 0.6, 0.2, 0, 0, 0, 0, 0, 0, 0.3, 0.8, 1], 2, 300, [1, 2]), // Beijing, Tianjin
  z('fog', [28, 32], [103, 108], [1, 0.8, 0.3, 0, 0, 0, 0, 0, 0, 0.4, 0.9, 1], 1, 200, [1, 2]), // Chongqing, Chengdu
  z('fog', [37, 38.5], [-123, -121.5], [0.2, 0.2, 0.2, 0.3, 0.6, 1, 1, 1, 0.8, 0.4, 0.2, 0.2], 3, 120, [1, 2]), // San Francisco
  z('fog', [-13, -11], [-78, -76], [0, 0, 0, 0.3, 0.8, 1, 1, 1, 0.8, 0.3, 0, 0], 1, 120, [1, 2]), // Lima
  z('fog', [46, 49], [-60, -52], [0.3, 0.3, 0.4, 0.6, 0.9, 1, 1, 0.8, 0.5, 0.3, 0.3, 0.3], 1, 200, [1, 2]), // Newfoundland

  // ---- heat, dust, smoke, ash ----
  z('sandstorm', [12, 36], [-15, 62], [0.2, 0.4, 0.8, 1, 1, 0.9, 0.6, 0.3, 0.2, 0.1, 0.1, 0.1], 6, 350, [1, 3]), // Sahara, Arabia, Gulf, Iraq, Iran
  z('sandstorm', [35, 48], [95, 122], [0, 0.3, 1, 1, 0.6, 0.1, 0, 0, 0, 0, 0, 0], 2, 400, [1, 2]), // Gobi dust into Beijing
  z('sandstorm', [25, 33], [-115, -105], [0, 0, 0.2, 0.3, 0.4, 0.7, 1, 1, 0.5, 0, 0, 0], 1, 250, [1, 1]), // haboobs: Phoenix
  z('heat', [30, 37], [-116, -110], [0, 0, 0, 0, 0.3, 1, 1, 0.8, 0.2, 0, 0, 0], 2, 250, [2, 4]), // Phoenix, Las Vegas
  z('heat', [22, 30], [46, 57], [0, 0, 0, 0, 0.4, 1, 1, 1, 0.5, 0, 0, 0], 2, 300, [2, 4]), // Dubai, Doha, Kuwait, Riyadh
  z('heat', [20, 30], [70, 85], [0, 0, 0, 0.5, 1, 0.8, 0, 0, 0, 0, 0, 0], 2, 350, [2, 4]), // India before the monsoon
  z('heat', [36, 44], [-9, 24], [0, 0, 0, 0, 0, 0.5, 1, 1, 0.2, 0, 0, 0], 1.5, 400, [2, 4]), // Spain, Italy, Greece heatwaves
  z('smoke', [33, 42], [-124, -116], [0, 0, 0, 0, 0, 0.2, 0.6, 1, 1, 0.6, 0.2, 0], 1.5, 350, [2, 5]), // California wildfires
  z('smoke', [49, 60], [-125, -110], [0, 0, 0, 0, 0.2, 0.6, 1, 1, 0.4, 0, 0, 0], 1, 400, [2, 4]), // western Canada wildfires
  z('smoke', [-39, -28], [140, 154], [1, 1, 0.4, 0, 0, 0, 0, 0, 0, 0.2, 0.6, 1], 1, 350, [2, 4]), // Australian bushfires
  z('smoke', [-6, 6], [95, 118], [0, 0, 0, 0, 0, 0.1, 0.4, 1, 1, 0.8, 0.1, 0], 1, 450, [3, 6]), // haze: Singapore, Kuala Lumpur
  z('volcano', [63, 66.5], [-24, -13], Y(), 0.25, 900, [2, 5]), // Iceland: ash over the North Atlantic
  z('volcano', [36.5, 41], [13.5, 16], Y(), 0.4, 250, [1, 3]), // Etna, Vesuvius: Catania, Naples
  z('volcano', [-9, -6], [106, 116], Y(), 0.6, 250, [1, 4]), // Java, Bali
  z('volcano', [31, 36], [129, 132], Y(), 0.4, 200, [1, 3]), // Kagoshima, Kyushu
  z('volcano', [12, 16], [-92, -86], Y(), 0.3, 250, [1, 3]), // Guatemala, El Salvador, Nicaragua
  z('volcano', [-3, 3], [-80, -76], Y(), 0.2, 250, [1, 3]), // Quito
  z('volcano', [55, 62], [-160, -148], Y(), 0.25, 400, [2, 4]), // Anchorage
  z('volcano', [-42, -37], [-74, -70], Y(), 0.15, 300, [2, 4]), // Chile, Argentina
]

/** How much of the flying a weather event stops, and how much it adds to the delay chance. */
export const WEATHER_IMPACT: Record<WeatherKind, { cancel: number; delay: number }> = {
  hurricane: { cancel: 0.65, delay: 0.5 },
  typhoon: { cancel: 0.6, delay: 0.5 },
  cyclone: { cancel: 0.6, delay: 0.5 },
  sandstorm: { cancel: 0.35, delay: 0.4 },
  snow: { cancel: 0.4, delay: 0.45 },
  ice: { cancel: 0.45, delay: 0.45 },
  storm: { cancel: 0.3, delay: 0.4 },
  wind: { cancel: 0.15, delay: 0.3 },
  thunder: { cancel: 0.12, delay: 0.35 },
  monsoon: { cancel: 0.2, delay: 0.4 },
  fog: { cancel: 0.2, delay: 0.45 },
  heat: { cancel: 0.01, delay: 0.12 }, // thin hot air: longer take-off runs and weight limits, rarely a cancellation
  smoke: { cancel: 0.15, delay: 0.3 },
  volcano: { cancel: 0.85, delay: 0.3 },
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

const coastal = new Map<Zone, Airport[]>()
function coastalOf(z: Zone): Airport[] {
  let list = coastal.get(z)
  if (!list) {
    list = airportsOf(z).filter((a) => nearSea(a.lat, a.lon, 1))
    coastal.set(z, list)
  }
  return list
}

/** Tropical storms that reach this latitude lose their warm core and go on as an ordinary autumn-type storm. */
export const TROPICAL_MAX_LAT = 41
/** Days over land after which a tropical storm has rained itself out. */
export const LAND_DAYS_MAX = 2

/** Rolls today's weather. Returns new storms. */
export function rollWeather(s: GameState, rnd: () => number, newId: () => string): ActiveEvent[] {
  const month = monthOf(s.day)
  const out: ActiveEvent[] = []
  for (const z of ZONES) {
    const w = z.months[month]
    if (!w) continue
    // perYear spread over the season's weight
    const seasonDays = (z.months.reduce((v, x) => v + x, 0) / 12) * 365
    if (rnd() > (WEATHER_RATE * z.perYear) / seasonDays * w) continue
    // Tropical storms grow over warm sea: they make landfall at a coastal airport, never deep inland.
    const list = TRAVELS.has(z.kind) ? coastalOf(z) : airportsOf(z)
    if (!list.length) continue
    const big = list.filter((a) => a.size === 'L')
    const pool = big.length && rnd() < 0.7 ? big : list
    const c = pool[Math.floor(rnd() * pool.length)]
    if (s.events.some((e) => e.region && Math.abs(e.region.lat - c.lat) < 5 && Math.abs(e.region.lon - c.lon) < 5)) continue
    const days = z.days[0] + Math.floor(rnd() * (z.days[1] - z.days[0] + 1))
    const e: ActiveEvent = {
      id: newId(), kind: 'storm', weather: z.kind, startDay: s.day, endDay: s.day + days, factor: 1,
      region: { lat: c.lat, lon: c.lon, radius: z.radius, name: c.city },
    }
    if (TRAVELS.has(z.kind)) {
      // Tropical storms travel west with the trade winds at roughly 300 km a day, drifting poleward.
      const north = c.lat >= 0
      e.drift = { lat: (north ? 1 : -1) * (0.6 + rnd() * 0.6), lon: -(1.8 + rnd() * 1.4) }
    }
    out.push(e)
  }
  return out
}

const TRAVELS = new Set<WeatherKind>(['hurricane', 'typhoon', 'cyclone'])

/**
 * Moves travelling storms one day along their track. Beyond about 25 degrees from the equator they meet the westerlies
 * and recurve east, speeding up; the affected airports follow the storm.
 */
export function moveStorms(s: GameState) {
  for (const e of s.events) {
    if (!e.drift || !e.region) continue
    const r = e.region
    if (Math.abs(r.lat) > 25 && e.drift.lon < 0) e.drift = { lat: e.drift.lat * 1.3, lon: 2 + Math.abs(e.drift.lon) * 0.5 }
    r.lat = Math.max(-60, Math.min(60, r.lat + e.drift.lat))
    r.lon = ((r.lon + e.drift.lon + 540) % 360) - 180
    if (!TRAVELS.has(weatherOf(e))) continue
    // Over cold water far from the tropics it becomes an ordinary storm that blows itself out in a day or two.
    if (Math.abs(r.lat) >= TROPICAL_MAX_LAT) {
      e.weather = 'storm'
      e.endDay = Math.min(e.endDay, s.day + 2)
      continue
    }
    // Over land it loses its fuel (warm sea): it shrinks and dies out.
    if (isLand(r.lat, r.lon)) {
      e.landDays = (e.landDays ?? 0) + 1
      r.radius = Math.round(r.radius * 0.75)
      if (e.landDays >= LAND_DAYS_MAX) e.endDay = Math.min(e.endDay, s.day + 1)
    }
  }
}
