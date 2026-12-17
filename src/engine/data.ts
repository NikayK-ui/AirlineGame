import aircraftRaw from '../data/aircraft.json'
import airportsRaw from '../data/airports.json'
import runwayLengths from '../data/runwayLengths.json'
import type { AircraftType, Airport, AirportSize } from './types'

export const AIRCRAFT: AircraftType[] = aircraftRaw as AircraftType[]
export const AIRCRAFT_BY_ID = new Map(AIRCRAFT.map((a) => [a.id, a]))

type AirportRow = [string, string, string, string, string, number, number, AirportSize]

export const AIRPORTS: Airport[] = (airportsRaw as AirportRow[]).map(
  ([iata, name, city, country, continent, lat, lon, size]) => ({ iata, name, city, country, continent, lat, lon, size, runway: (runwayLengths as Record<string, number>)[iata] }),
)
export const AIRPORT_BY_IATA = new Map(AIRPORTS.map((a) => [a.iata, a]))

export function aircraft(id: string): AircraftType {
  const t = AIRCRAFT_BY_ID.get(id)
  if (!t) throw new Error('Unknown aircraft ' + id)
  return t
}

export function airport(iata: string): Airport {
  const a = AIRPORT_BY_IATA.get(iata)
  if (!a) throw new Error('Unknown airport ' + iata)
  return a
}

/** Last year a type can be bought new. Types still in production stay available. */
export function availableNew(t: AircraftType, year: number): boolean {
  return year >= t.from && (t.until === null || year <= t.until)
}
