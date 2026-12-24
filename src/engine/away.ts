import { ledgerCosts, ledgerIncome } from './sim'
import type { GameState, NewsItem } from './types'

// ---------- what happened while the player was away ----------

export interface AwayReport {
  days: number
  /** Sum of the results of those days. */
  result: number
  pax: number
  /** New planes that arrived. */
  delivered: number
  /** The news that matters most, newest first. */
  news: NewsItem[]
  /** Important news items that did not fit in the list. */
  more: number
}

const MAX_NEWS = 6

/** Own news worth reading again after an absence. Daily things such as a single breakdown are left out. */
const IMPORTANT = new Set([
  'news.emergencyLoan', 'news.administration', 'news.recovered', 'news.bankrupt', 'staff.strikeNews', 'clean.strikeNews',
  'lease.newsWarn', 'lease.newsReturned', 'news.upgradeDone', 'fac.done.mro', 'fac.done.training', 'fac.done.kitchen',
  'news.aiAttack', 'news.aiExit', 'news.memberExpelled',
])

/** Report over the last `days` simulated days. */
export function awayReport(s: GameState, days: number): AwayReport {
  const since = s.day - days
  const ledger = s.ledger.slice(-days)
  const fresh = s.news.filter((n) => n.day > since && n.scope === 'own')
  // A warning for a date that is already behind us is no use any more.
  const past = (n: NewsItem) => n.key === 'lease.newsWarn' && n.day + Number(n.params?.days ?? 0) <= s.day
  const important = fresh.filter((n) => IMPORTANT.has(n.key) && !past(n))
  return {
    days,
    result: ledger.reduce((v, L) => v + ledgerIncome(L) - ledgerCosts(L), 0),
    pax: ledger.reduce((v, L) => v + L.pax, 0),
    delivered: fresh.filter((n) => n.key === 'news.delivered').length,
    news: important.slice(0, MAX_NEWS),
    more: Math.max(0, important.length - MAX_NEWS),
  }
}
