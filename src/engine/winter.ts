import { AIRPORT_PAX } from './airportTraffic'
import { airport } from './data'
import { money2020, yearOf } from './economy'
import type { Base, GameState, LedgerDay } from './types'
import { snowAtAirport } from './winds'

// ---------- snow at airports and your own winter service ----------
// Snow that falls on an airport delays and cancels flights. At a base you can buy a winter service (de-icing pads,
// snow ploughs and sweepers): your flights there suffer far less, and other airlines pay you to de-ice their planes and
// keep the runways open, but only on days that it snows.

/** Share of flights cancelled and extra delay chance at full, all-day snow. */
export const SNOW_CANCEL = 0.45
export const SNOW_DELAY = 0.5
/** What is left of the snow trouble with your own winter service. */
export const WINTER_LEFT = 0.3
export const WINTER_DAYS = 180

/** Prices in USD of 2020 (converted like everything else). */
const WINTER_PRICE = { L: 25e6, M: 6e6 }
const WINTER_YEARLY = { L: 1.5e6, M: 0.5e6 }
/** What other airlines pay per departure on a snow day (de-icing and runway clearing), USD 2020. */
const DEICE_FEE = 2500
/** Share of the other airlines that use your service (the rest have their own handler). */
const WINTER_SHARE = 0.35

export const winterCost = (s: GameState, iata: string) => money2020(s, WINTER_PRICE[airport(iata).size])
export const winterYearly = (s: GameState, iata: string) => money2020(s, WINTER_YEARLY[airport(iata).size])

/** Whether a winter service runs at this airport: your own, or in a multiplayer world another player's. */
export const winterAt = (s: GameState, iata: string) => !!s.bases.find((b) => b.iata === iata)?.winter || !!s.sharedWorks?.[iata]?.winter

/** Snow trouble at an airport today, after your winter service (0..1). */
export function snowTrouble(s: GameState, iata: string): number {
  const snow = snowAtAirport(s, iata)
  if (snow <= 0) return 0
  return snow * (winterAt(s, iata) ? WINTER_LEFT : 1)
}

/** Departures per day of other airlines at an airport: its real traffic (scaled to the game year), else its size. */
export function otherDepartures(s: GameState, iata: string): number {
  const a = airport(iata)
  const pax = AIRPORT_PAX[iata] ?? (a.size === 'L' ? 15 : 3)
  // world air traffic grew about 5.5% a year; 1995 was about 30% of 2019
  const year = yearOf(s)
  const growth = Math.min(1.15, Math.max(0.06, Math.exp((year - 2019) * 0.055)))
  const perFlight = pax >= 30 ? 140 : 110
  let deps = (pax * 1e6 * growth) / 2 / 365 / perFlight
  for (const a2 of s.ai) if (!a2.human) for (const r of a2.routes) if (a2.hub === iata || r.to === iata) deps += r.weekly / 7
  return deps
}

/** Departures per day of the other players at an airport (multiplayer). */
export function playerDepartures(s: GameState, iata: string): number {
  return (s.otherSlots?.[iata] ?? 0) / 7
}

/** Your own departures per day at an airport. */
export function ownDepartures(s: GameState, iata: string): number {
  let n = 0
  const routes = new Map(s.routes.map((r) => [r.id, r]))
  for (const p of s.planes) {
    for (const a of p.schedule) {
      const r = routes.get(a.routeId)
      if (r && (r.from === iata || r.to === iata)) n += a.weekly / 7
    }
  }
  return n
}

const snowPay = (snow: number) => (snow <= 0.05 ? 0 : Math.min(1, snow * 1.5))

/** What the winter service earns today from other airlines (only when it snows). Computer airlines partly have their
 *  own handler; other players at the airport all use your service. */
export function winterIncome(s: GameState, iata: string): number {
  const k = snowPay(snowAtAirport(s, iata))
  if (!k) return 0
  return k * (WINTER_SHARE * otherDepartures(s, iata) + playerDepartures(s, iata)) * money2020(s, DEICE_FEE)
}

/** What you pay today for another player's winter service at an airport (multiplayer, only when it snows). */
export function winterFee(s: GameState, iata: string): number {
  if (!s.sharedWorks?.[iata]?.winter || s.bases.some((b) => b.iata === iata && b.winter)) return 0
  const k = snowPay(snowAtAirport(s, iata))
  return k ? k * ownDepartures(s, iata) * money2020(s, DEICE_FEE) : 0
}

/** Runway charge per departure at an airport where another player built an extra runway (USD 2020, per runway). */
const RUNWAY_FEE = 150

/** What you pay today for runways other players built (multiplayer). */
export function runwayFee(s: GameState, iata: string): number {
  const n = s.sharedWorks?.[iata]?.extraRunways ?? 0
  return n ? n * ownDepartures(s, iata) * money2020(s, RUNWAY_FEE) : 0
}

/** What your extra runways earn today from the other players' flights (multiplayer). */
export function runwayIncome(s: GameState, iata: string): number {
  const n = s.bases.find((b) => b.iata === iata)?.extraRunways ?? 0
  return n ? n * playerDepartures(s, iata) * money2020(s, RUNWAY_FEE) : 0
}

/** Daily costs and income of the winter services at your bases. */
export function winterDay(s: GameState, L: LedgerDay) {
  let cost = 0
  let income = 0
  for (const b of s.bases as Base[]) {
    if (!b.winter) continue
    cost += winterYearly(s, b.iata) / 365
    const inc = winterIncome(s, b.iata)
    income += inc
    b.winterEarned = (b.winterEarned ?? 0) + inc
  }
  // Multiplayer: pay for and earn from runways and winter services that belong to one player but serve everyone.
  if (s.sharedWorks) {
    for (const b of s.bases) income += runwayIncome(s, b.iata)
    const airports = new Set(s.routes.flatMap((r) => [r.from, r.to]))
    for (const iata of airports) {
      if (!s.sharedWorks[iata]) continue
      cost += winterFee(s, iata) + runwayFee(s, iata)
    }
  }
  if (cost) L.facilities = (L.facilities ?? 0) + cost
  if (income) L.facilityIncome = (L.facilityIncome ?? 0) + income
  return income
}
