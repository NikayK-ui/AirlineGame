import type { AITier } from './types'

/** Real airlines for worlds with "real airline names" switched on. Years are when they started and stopped flying
 *  (approximate). The game only uses their name, home airport and rough size; everything else is simulated. */
export interface RealAirline {
  name: string
  hub: string
  from: number
  until?: number // last year it flew
  tier: AITier
  lowCost?: boolean
  color: string
}

const R = (name: string, hub: string, from: number, until: number | undefined, tier: AITier, color: string, lowCost = false): RealAirline =>
  ({ name, hub, from, until, tier, lowCost, color })

export const REAL_AIRLINES: RealAirline[] = [
  // Netherlands
  R('KLM', 'AMS', 1920, undefined, 'major', '#00a1de'),
  R('Martinair', 'AMS', 1958, 2011, 'mid', '#e03131'),
  R('Transavia', 'AMS', 1966, undefined, 'mid', '#2b8a3e', true),
  R('TUI fly Nederland', 'AMS', 2005, undefined, 'small', '#1c7ed6'),
  R('Corendon Dutch Airlines', 'AMS', 2011, undefined, 'small', '#c92a2a', true),
  // United Kingdom and Ireland
  R('BOAC', 'LHR', 1946, 1974, 'major', '#1864ab'),
  R('BEA', 'LHR', 1946, 1974, 'major', '#c92a2a'),
  R('British Airways', 'LHR', 1974, undefined, 'major', '#1c3f94'),
  R('British Caledonian', 'LGW', 1970, 1988, 'mid', '#364fc7'),
  R('Laker Airways', 'LGW', 1966, 1982, 'small', '#e8590c', true),
  R('British Midland', 'EMA', 1964, 2012, 'mid', '#5f3dc4'),
  R('Virgin Atlantic', 'LHR', 1984, undefined, 'mid', '#c2255c'),
  R('easyJet', 'LTN', 1995, undefined, 'mid', '#f76707', true),
  R('Monarch', 'LTN', 1968, 2017, 'small', '#f59f00'),
  R('Aer Lingus', 'DUB', 1936, undefined, 'mid', '#2f9e44'),
  R('Ryanair', 'DUB', 1985, undefined, 'major', '#1d3b8f', true),
  // Germany, Austria, Switzerland
  R('Lufthansa', 'FRA', 1955, undefined, 'major', '#f59f00'),
  R('Condor', 'FRA', 1955, undefined, 'mid', '#fab005'),
  R('LTU', 'DUS', 1955, 2011, 'mid', '#e03131'),
  R('Hapag-Lloyd Flug', 'HAJ', 1972, 2007, 'small', '#1971c2'),
  R('Air Berlin', 'BER', 1979, 2017, 'mid', '#d6336c'),
  R('Germanwings', 'CGN', 2002, 2020, 'small', '#ae3ec9', true),
  R('Eurowings', 'DUS', 1993, undefined, 'mid', '#9c36b5', true),
  R('Austrian Airlines', 'VIE', 1957, undefined, 'mid', '#e03131'),
  R('Swissair', 'ZRH', 1931, 2002, 'major', '#c92a2a'),
  R('Swiss', 'ZRH', 2002, undefined, 'major', '#e03131'),
  // France, Belgium, Luxembourg
  R('Air France', 'CDG', 1933, undefined, 'major', '#1c3f94'),
  R('UTA', 'CDG', 1963, 1992, 'mid', '#1971c2'),
  R('Air Inter', 'ORY', 1954, 1997, 'mid', '#c92a2a'),
  R('Corsair', 'ORY', 1981, undefined, 'small', '#364fc7'),
  R('Transavia France', 'ORY', 2007, undefined, 'small', '#2b8a3e', true),
  R('Sabena', 'BRU', 1923, 2001, 'major', '#1864ab'),
  R('Brussels Airlines', 'BRU', 2002, undefined, 'mid', '#c92a2a'),
  R('Luxair', 'LUX', 1962, undefined, 'small', '#1c7ed6'),
  // Nordics
  R('SAS', 'CPH', 1946, undefined, 'major', '#1c3f94'),
  R('Norwegian', 'OSL', 1993, undefined, 'mid', '#d6336c', true),
  R('Finnair', 'HEL', 1923, undefined, 'mid', '#1864ab'),
  R('Icelandair', 'KEF', 1937, undefined, 'small', '#1c7ed6'),
  // Southern Europe
  R('Iberia', 'MAD', 1927, undefined, 'major', '#c92a2a'),
  R('Air Europa', 'PMI', 1986, undefined, 'mid', '#1971c2'),
  R('Spanair', 'BCN', 1986, 2012, 'small', '#c92a2a'),
  R('Vueling', 'BCN', 2004, undefined, 'mid', '#fab005', true),
  R('TAP Air Portugal', 'LIS', 1945, undefined, 'mid', '#2f9e44'),
  R('Alitalia', 'FCO', 1946, 2021, 'major', '#2b8a3e'),
  R('ITA Airways', 'FCO', 2021, undefined, 'mid', '#1c3f94'),
  R('Olympic Airways', 'ATH', 1957, 2009, 'mid', '#1971c2'),
  R('Aegean Airlines', 'ATH', 1999, undefined, 'mid', '#1864ab'),
  // Central and eastern Europe, Russia, Turkey
  R('LOT Polish Airlines', 'WAW', 1929, undefined, 'mid', '#1c3f94'),
  R('Czech Airlines', 'PRG', 1923, undefined, 'small', '#c92a2a'),
  R('Malév', 'BUD', 1946, 2012, 'small', '#1971c2'),
  R('Wizz Air', 'BUD', 2003, undefined, 'mid', '#c2255c', true),
  R('Aeroflot', 'SVO', 1932, undefined, 'major', '#1c3f94'),
  R('S7 Airlines', 'DME', 1992, undefined, 'mid', '#82c91e'),
  R('Turkish Airlines', 'IST', 1933, undefined, 'major', '#c92a2a'),
  R('Pegasus Airlines', 'SAW', 1990, undefined, 'mid', '#fab005', true),
  // United States and Canada
  R('Pan Am', 'JFK', 1927, 1991, 'major', '#1c7ed6'),
  R('TWA', 'JFK', 1930, 2001, 'major', '#c92a2a'),
  R('American Airlines', 'DFW', 1930, undefined, 'major', '#868e96'),
  R('Delta Air Lines', 'ATL', 1929, undefined, 'major', '#1c3f94'),
  R('United Airlines', 'ORD', 1931, undefined, 'major', '#1864ab'),
  R('Eastern Air Lines', 'MIA', 1926, 1991, 'major', '#1971c2'),
  R('Northwest Airlines', 'MSP', 1926, 2010, 'mid', '#c92a2a'),
  R('Continental Airlines', 'IAH', 1934, 2012, 'mid', '#1864ab'),
  R('Braniff', 'DAL', 1928, 1982, 'mid', '#e8590c'),
  R('Western Airlines', 'LAX', 1926, 1987, 'mid', '#c92a2a'),
  R('US Airways', 'CLT', 1979, 2015, 'mid', '#364fc7'),
  R('Southwest Airlines', 'DAL', 1971, undefined, 'major', '#fab005', true),
  R('Alaska Airlines', 'SEA', 1932, undefined, 'mid', '#0b7285'),
  R('Hawaiian Airlines', 'HNL', 1929, undefined, 'small', '#ae3ec9'),
  R('JetBlue', 'JFK', 2000, undefined, 'mid', '#1c3f94', true),
  R('Spirit Airlines', 'FLL', 1992, undefined, 'small', '#fcc419', true),
  R('Frontier Airlines', 'DEN', 1994, undefined, 'small', '#2b8a3e', true),
  R('Air Canada', 'YYZ', 1937, undefined, 'major', '#c92a2a'),
  R('Canadian Airlines', 'YVR', 1987, 2001, 'mid', '#1c3f94'),
  R('WestJet', 'YYC', 1996, undefined, 'mid', '#0b7285', true),
  // Latin America
  R('Aeroméxico', 'MEX', 1934, undefined, 'major', '#1c3f94'),
  R('Mexicana', 'MEX', 1921, 2010, 'mid', '#2b8a3e'),
  R('Volaris', 'GDL', 2006, undefined, 'small', '#ae3ec9', true),
  R('Varig', 'GRU', 1927, 2006, 'major', '#1864ab'),
  R('TAM / LATAM Brasil', 'GRU', 1976, undefined, 'mid', '#c92a2a'),
  R('GOL', 'GRU', 2001, undefined, 'mid', '#f76707', true),
  R('Azul', 'VCP', 2008, undefined, 'small', '#1c7ed6'),
  R('Aerolíneas Argentinas', 'EZE', 1950, undefined, 'mid', '#1c7ed6'),
  R('LAN / LATAM', 'SCL', 1929, undefined, 'major', '#5f3dc4'),
  R('Avianca', 'BOG', 1919, undefined, 'mid', '#c92a2a'),
  // Middle East
  R('Emirates', 'DXB', 1985, undefined, 'major', '#c92a2a'),
  R('flydubai', 'DXB', 2009, undefined, 'small', '#e8590c', true),
  R('Qatar Airways', 'DOH', 1993, undefined, 'major', '#862e9c'),
  R('Etihad Airways', 'AUH', 2003, undefined, 'mid', '#b07d2b'),
  R('Gulf Air', 'BAH', 1950, undefined, 'mid', '#b07d2b'),
  R('Saudia', 'JED', 1945, undefined, 'mid', '#2b8a3e'),
  R('El Al', 'TLV', 1948, undefined, 'mid', '#1c3f94'),
  R('Royal Jordanian', 'AMM', 1963, undefined, 'small', '#b07d2b'),
  // Africa
  R('EgyptAir', 'CAI', 1932, undefined, 'mid', '#1c3f94'),
  R('Ethiopian Airlines', 'ADD', 1945, undefined, 'mid', '#2b8a3e'),
  R('South African Airways', 'JNB', 1934, undefined, 'mid', '#1864ab'),
  R('Kenya Airways', 'NBO', 1977, undefined, 'small', '#c92a2a'),
  R('Royal Air Maroc', 'CMN', 1957, undefined, 'mid', '#c92a2a'),
  R('Nigeria Airways', 'LOS', 1958, 2003, 'small', '#2b8a3e'),
  // Asia
  R('Singapore Airlines', 'SIN', 1972, undefined, 'major', '#f59f00'),
  R('Scoot', 'SIN', 2012, undefined, 'small', '#fcc419', true),
  R('Cathay Pacific', 'HKG', 1946, undefined, 'major', '#0b7285'),
  R('Japan Airlines', 'NRT', 1951, undefined, 'major', '#c92a2a'),
  R('All Nippon Airways', 'HND', 1952, undefined, 'major', '#1c3f94'),
  R('Korean Air', 'ICN', 1969, undefined, 'major', '#4dabf7'),
  R('Asiana Airlines', 'ICN', 1988, undefined, 'mid', '#868e96'),
  R('Thai Airways', 'BKK', 1960, undefined, 'major', '#862e9c'),
  R('Malaysia Airlines', 'KUL', 1972, undefined, 'mid', '#1c3f94'),
  R('AirAsia', 'KUL', 2001, undefined, 'mid', '#c92a2a', true),
  R('Garuda Indonesia', 'CGK', 1949, undefined, 'mid', '#1864ab'),
  R('Philippine Airlines', 'MNL', 1941, undefined, 'mid', '#1c3f94'),
  R('Cebu Pacific', 'MNL', 1996, undefined, 'small', '#fab005', true),
  R('Vietnam Airlines', 'SGN', 1956, undefined, 'mid', '#0b7285'),
  R('Air India', 'DEL', 1932, undefined, 'major', '#c92a2a'),
  R('Indian Airlines', 'DEL', 1953, 2011, 'mid', '#e8590c'),
  R('Jet Airways', 'BOM', 1993, 2019, 'mid', '#fab005'),
  R('IndiGo', 'DEL', 2006, undefined, 'mid', '#1c3f94', true),
  R('PIA', 'KHI', 1955, undefined, 'mid', '#2b8a3e'),
  R('CAAC', 'PEK', 1949, 1988, 'major', '#c92a2a'),
  R('Air China', 'PEK', 1988, undefined, 'major', '#c92a2a'),
  R('China Eastern', 'PVG', 1988, undefined, 'major', '#1c3f94'),
  R('China Southern', 'CAN', 1988, undefined, 'major', '#1971c2'),
  R('Hainan Airlines', 'HAK', 1993, undefined, 'mid', '#e03131'),
  R('Spring Airlines', 'SHA', 2005, undefined, 'small', '#2b8a3e', true),
  R('China Airlines', 'TPE', 1959, undefined, 'mid', '#c2255c'),
  R('EVA Air', 'TPE', 1989, undefined, 'mid', '#2b8a3e'),
  // Oceania
  R('Qantas', 'SYD', 1920, undefined, 'major', '#e03131'),
  R('Ansett', 'MEL', 1936, 2001, 'mid', '#1c3f94'),
  R('Virgin Australia', 'BNE', 2000, undefined, 'mid', '#c92a2a', true),
  R('Jetstar', 'MEL', 2004, undefined, 'small', '#f76707', true),
  R('Air New Zealand', 'AKL', 1940, undefined, 'mid', '#212529'),
]

export function realActive(r: RealAirline, year: number): boolean {
  return r.from <= year && (r.until === undefined || r.until >= year)
}

/** When one of these stops, the next one takes over its network (a merger or a new name). */
export const SUCCESSOR: Record<string, string> = {
  BOAC: 'British Airways',
  BEA: 'British Airways',
  Swissair: 'Swiss',
  Sabena: 'Brussels Airlines',
  Alitalia: 'ITA Airways',
  CAAC: 'Air China',
  'British Midland': 'British Airways',
}

/** Other names players might type for the same real airlines (full names, old names, short forms). */
const REAL_ALIASES = [
  'KLM Royal Dutch Airlines', 'Koninklijke Luchtvaart Maatschappij', 'Pan American', 'Pan American World Airways', 'Trans World Airlines',
  'British Overseas Airways Corporation', 'British European Airways', 'bmi', 'Deutsche Lufthansa', 'Swiss International Air Lines',
  'Scandinavian Airlines', 'Scandinavian Airlines System', 'Norwegian Air Shuttle', 'TAP Portugal', 'TAP', 'Olympic Air', 'LOT', 'CSA',
  'Malev Hungarian Airlines', 'Aeroflot Russian Airlines', 'Siberia Airlines', 'THY', 'Aeromexico', 'Aerolineas Argentinas', 'TAM', 'LATAM',
  'LATAM Airlines', 'LATAM Brasil', 'LAN', 'LAN Chile', 'Emirates Airline', 'Saudi Arabian Airlines', 'Saudia Airlines', 'Egypt Air', 'Misrair',
  'Pakistan International Airlines', 'ANA', 'JAL', 'Japan Air Lines', 'Korean Air Lines', 'Qantas Airways', 'Garuda', 'Air Asia', 'Thai',
  'Cathay', 'Singapore Airlines', 'TWA', 'US Air', 'USAir', 'Northwest Orient', 'Ansett Australia', 'Virgin Blue', 'Wizzair', 'Vueling Airlines',
  'Brussels Airlines', 'Sabena Belgian World Airlines', 'Alitalia Linee Aeree Italiane', 'ITA', 'Air India Express', 'Indigo Airlines',
  'China Eastern Airlines', 'China Southern Airlines', 'Hainan', 'EVA Airways', 'Air Berlin', 'Transavia Airlines',
]

/** Words that do not make a name different: "Lufthansa Airlines" is still Lufthansa. */
const FILLER = /\b(airlines?|airways|air ?lines|aviation|aerolineas|lineas aereas|company|corporation|corp|ltd|inc|nv|bv|sa|ag|plc|the)\b/g

/** Compares names regardless of case, accents, spaces, punctuation and words like "Airlines". */
export function nameKey(name: string): string {
  const s = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ')
  const core = s.replace(FILLER, ' ').replace(/\s+/g, '')
  return core || s.replace(/\s+/g, '')
}

let realKeys: Map<string, string> | null = null
function realNameKeys(): Map<string, string> {
  if (realKeys) return realKeys
  realKeys = new Map()
  const add = (n: string, real: string) => { const k = nameKey(n); if (k && !realKeys!.has(k)) realKeys!.set(k, real) }
  for (const r of REAL_AIRLINES) {
    add(r.name, r.name)
    for (const part of r.name.split('/')) add(part, r.name)
  }
  for (const a of REAL_ALIASES) add(a, a)
  return realKeys
}

/** In a world with real airlines, every real airline of every era is in the game at some point (Pan Am stops in 1991,
 *  easyJet only starts in 1995), so players may never pick one of those names. Returns the real airline it matches. */
export function realNameClash(name: string, realAirlines: boolean | undefined): string | null {
  if (!realAirlines || !name.trim()) return null
  return realNameKeys().get(nameKey(name)) ?? null
}
