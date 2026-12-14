// Quick balance check: run with `npx tsx scripts/balance.ts`
import { newGame, buyNew, openRoute, assign, simulateDay, maxExtraWeekly, companyValue, ledgerCosts, ledgerIncome } from '../src/engine/sim'
import { yearOf } from '../src/engine/economy'
import { AIRCRAFT } from '../src/engine/data'

function run(startYear: number, typeName: string, dests: string[], difficulty = 5, product = false) {
  const s = newGame({ airlineName: 'Test', homeIata: 'AMS', startYear, endYear: startYear + 30, difficulty, minutesPerDay: 15, trafficRights: 'realistic', openSkies: true, historicEvents: false })
  const t = AIRCRAFT.find((a) => a.name === typeName)!
  const start = s.cash
  buyNew(s, t.id, 'AMS')
  const p = s.planes[s.planes.length - 1]
  if (product) {
    p.config.dutyFree = true
    p.config.product.Y = { ...p.config.product.Y, catering: 'drinks', cateringFree: true }
  }
  for (let i = 0; i < 40; i++) simulateDay(s)
  for (const d of dests) {
    const r = openRoute(s, 'AMS', d)
    const n = Math.floor(maxExtraWeekly(s, p, r) / dests.length) || maxExtraWeekly(s, p, r)
    try { assign(s, p.id, r.id, n) } catch (e) { console.log('assign fail', (e as Error).message) }
  }
  for (let i = 0; i < 365; i++) simulateDay(s)
  const last = s.ledger.slice(-30)
  const sum = (k: keyof typeof last[0]) => last.reduce((v, l) => v + (l[k] as number), 0)
  const rev = last.reduce((v, l) => v + ledgerIncome(l), 0), cost = last.reduce((v, l) => v + ledgerCosts(l), 0)
  console.log(`${startYear} ${typeName} d${difficulty}: start ${(start/1e6).toFixed(1)}M, year ${yearOf(s)}, cash ${(s.cash/1e6).toFixed(1)}M, month rev ${(rev/1e6).toFixed(2)}M cost ${(cost/1e6).toFixed(2)}M, pax/day ${(sum('pax')/30).toFixed(0)}, rep ${s.reputation.toFixed(0)}, value ${(companyValue(s)/1e6).toFixed(1)}M, state ${s.financeState}`)
  for (const r of s.routes) console.log('   ', r.from, r.to, r.distance, 'km pax', r.stats.pax.toFixed(0), '/', r.stats.seats.toFixed(0), 'rev', r.stats.revenue.toFixed(0), 'cost', r.stats.cost.toFixed(0))
}
run(1950, 'Douglas DC-6', ['LHR', 'CDG'])
run(1970, 'Boeing 737-200', ['LHR', 'CDG', 'FRA'])
run(1970, 'Boeing 737-200', ['LHR', 'CDG', 'FRA'], 10)
run(1995, 'Fokker F 100', ['GRQ'])
run(2020, 'Embraer E190-E2', ['LHR', 'BCN'], 0)
run(2020, 'Embraer E190-E2', ['LHR', 'BCN'], 10)
run(2020, 'Embraer E190-E2', ['LHR', 'BCN'], 10, true)
run(2020, 'Embraer E190-E2', ['LHR', 'MAD'], 5)
