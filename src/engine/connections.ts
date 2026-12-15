import { airport } from './data'
import { EUR_PER_USD, money2020 } from './economy'
import { inEuAviation } from './rules'
import type { Base, GameState } from './types'

// ---------- transfer passengers at a hub ----------
// The minimum connection time is chosen per hub. A short one sells more connections (passengers like a quick change)
// but a smaller delay of the first flight already breaks the connection.

export type ConnectTime = 45 | 60 | 90
export const CONNECT_TIMES: ConnectTime[] = [45, 60, 90]
export const DEFAULT_CONNECT: ConnectTime = 60
/** Transfer demand for each connection time. */
export const CONNECT_DEMAND: Record<ConnectTime, number> = { 45: 1.15, 60: 1, 90: 0.85 }
/** A quick connection is worth more to travellers: the through fare they accept. */
export const CONNECT_FARE: Record<ConnectTime, number> = { 45: 1.06, 60: 1, 90: 0.93 }
/** Share of late first flights that are late enough to miss the connection. */
export const CONNECT_MISS: Record<ConnectTime, number> = { 45: 0.22, 60: 0.1, 90: 0.04 }

export function connectTimeOf(b: Base | undefined): ConnectTime {
  return b?.connectTime ?? DEFAULT_CONNECT
}

/** The EU rule on passenger rights (EC 261/2004) applies from 17 February 2005 to flights that leave from the EU. */
export const EU261_FROM = 2005 + 47 / 365
/** Bad weather is an "extraordinary circumstance": then no compensation is due. Roughly this share of delays is the
 *  airline's own fault. */
export const EU261_OWN_FAULT = 0.6

/** Euros as written in the rule (the game's money is euros at today's value). */
function eur(s: GameState, v: number): number {
  return money2020(s, v / EUR_PER_USD)
}

export function eu261Amount(s: GameState, tripKm: number): number {
  return eur(s, tripKm <= 1500 ? 250 : tripKm <= 3500 ? 400 : 600)
}

export interface MissedResult {
  sameDay: number // rebooked on a later flight of yours the same day
  hotel: number // missed the last flight of the day: a hotel night, flies the next day
  other: number // you fly the onward route only a few times a week: rebooked on another airline
  eu: number // passengers who get EU compensation
  vouchers: number
  hotels: number
  rebooking: number // tickets on other airlines
  euComp: number
}

export function emptyMissed(): MissedResult {
  return { sameDay: 0, hotel: 0, other: 0, eu: 0, vouchers: 0, hotels: 0, rebooking: 0, euComp: 0 }
}

/** What happens to passengers who missed their connection at a hub, and what it costs.
 *  dailyOnward: your departures per day on the onward flight; onwardFare: a walk-up economy fare on another airline. */
export function missedConnections(s: GameState, missed: number, dailyOnward: number, onwardFare: number, tripKm: number, fromCountry: string, hubCountry: string, year: number): MissedResult {
  const r = emptyMissed()
  if (missed <= 0) return r
  if (dailyOnward >= 1) {
    // With n flights a day a missed flight is the last one of the day about 1 time in n.
    r.hotel = missed / dailyOnward
    r.sameDay = missed - r.hotel
  } else {
    // Not even daily: waiting days is not acceptable, so part goes on another airline.
    r.hotel = missed * dailyOnward
    r.other = missed - r.hotel
  }
  r.vouchers = r.sameDay * money2020(s, 15)
  r.hotels = r.hotel * money2020(s, 130)
  r.rebooking = r.other * onwardFare * 1.3
  if (year >= EU261_FROM && (inEuAviation(fromCountry, year) || inEuAviation(hubCountry, year))) {
    // More than 3 hours late at the final destination. Flights are spread over about 16 hours a day.
    const gap = dailyOnward > 0 ? 16 / Math.max(1, dailyOnward) : 99
    const late = r.sameDay * Math.max(0, 1 - 3 / gap) + r.hotel + r.other * 0.7
    r.eu = late * EU261_OWN_FAULT
    r.euComp = r.eu * eu261Amount(s, tripKm)
  }
  return r
}

export function missedCost(m: MissedResult): number {
  return m.vouchers + m.hotels + m.rebooking + m.euComp
}

export function addMissed(a: MissedResult, b: MissedResult): MissedResult {
  return {
    sameDay: a.sameDay + b.sameDay, hotel: a.hotel + b.hotel, other: a.other + b.other, eu: a.eu + b.eu,
    vouchers: a.vouchers + b.vouchers, hotels: a.hotels + b.hotels, rebooking: a.rebooking + b.rebooking, euComp: a.euComp + b.euComp,
  }
}

export function setConnectTime(s: GameState, iata: string, minutes: number) {
  const b = s.bases.find((x) => x.iata === iata)
  if (!b || !CONNECT_TIMES.includes(minutes as ConnectTime)) return
  b.connectTime = minutes as ConnectTime
}

export function countryOf(iata: string): string {
  return airport(iata).country
}
