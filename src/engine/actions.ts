import * as C from './connections'
import * as S from './sim'
import * as FU from './fuel'
import * as F from './facilities'
import * as FL from './fleet'
import * as SU from './subsidiary'
import * as ST from './staff'
import * as CF from './comfort'
import * as RS from './reserves'
import * as DE from './deals'
import type { GameState } from './types'

// ---------- player actions ----------
// Every change a player makes goes through one of these functions. In multiplayer the page runs the action at once
// (so the screen responds without waiting) and records its name and arguments; the server then runs the same action
// on the real world. The UI imports these from here instead of from sim.

type Action = (s: GameState, ...args: never[]) => unknown

const LIST = {
  applyTemplate: S.applyTemplate, applyTemplateToPlanes: S.applyTemplateToPlanes, assign: S.assign, buyFuelContract: S.buyFuelContract,
  buyNew: S.buyNew, buyUsed: S.buyUsed, closeRoute: S.closeRoute, convertPlane: S.convertPlane, deleteTemplate: S.deleteTemplate,
  endCodeshare: S.endCodeshare, expelFromAlliance: S.expelFromAlliance, fireAgent: S.fireAgent, foundAlliance: S.foundAlliance,
  hireAgent: S.hireAgent, inviteToAlliance: S.inviteToAlliance, joinAlliance: S.joinAlliance, launchLoyalty: S.launchLoyalty,
  leaseNew: S.leaseNew, leaveAlliance: S.leaveAlliance, openBase: S.openBase, openCargoDivision: S.openCargoDivision, openRoute: S.openRoute,
  renameAlliance: S.renameAlliance, repayLoan: S.repayLoan, saveTemplate: S.saveTemplate, sellPlane: S.sellPlane,
  setAllianceFee: S.setAllianceFee, setAllianceRule: S.setAllianceRule, setCargoPrice: S.setCargoPrice, setConfig: S.setConfig,
  setMaintThreshold: S.setMaintThreshold, setFuelRule: FU.setFuelRule, setLivery: S.setLivery, saveDesign: S.saveDesign, deleteDesign: S.deleteDesign, paintSpecial: S.paintSpecial, setSubLivery: S.setSubLivery, setConnectTime: C.setConnectTime, setManualPrice: S.setManualPrice, setMarketingBudget: S.setMarketingBudget, setPrices: S.setPrices, resetPrices: S.resetPrices, setReg: S.setReg, setRegPrefix: S.setRegPrefix, setRegSeries: S.setRegSeries, setReserve: S.setReserve,
  setTurnaround: S.setTurnaround, signCodeshare: S.signCodeshare, startCampaign: S.startCampaign, startCheck: S.startCheck,
  startStudy: S.startStudy, startUpgrade: S.startUpgrade, startFacility: F.startFacility, startRetrofit: F.startRetrofit,
  foundSubsidiary: SU.foundSubsidiary, editSubsidiary: SU.editSubsidiary, moveToBrand: SU.moveToBrand, subOrder: SU.subOrder,
  signCleaning: CF.signCleaning, endCleaning: CF.endCleaning,
  setSalary: ST.setSalary, setReserveCrew: ST.setReserveCrew, giveBonus: ST.giveBonus,
  buyReserveAdvice: RS.buyReserveAdvice,
  acceptDeal: DE.acceptDeal, endDeal: DE.endDeal,
  buyOutLease: FL.buyOutLease, extendLease: FL.extendLease, setLeaseAutoExtend: FL.setLeaseAutoExtend, replacePlanes: FL.replacePlanes, cancelReplace: FL.cancelReplace,
}

export const ACTIONS: Record<string, Action> = LIST as unknown as Record<string, Action>

export interface RecordedAction {
  name: string
  args: unknown[]
}

let recorder: RecordedAction[] | null = null
let depth = 0

/** Runs fn and returns the actions it called (only the outermost ones). */
export function record(fn: () => void): RecordedAction[] {
  const prev = recorder
  recorder = []
  try {
    fn()
    return recorder
  } finally {
    recorder = prev
  }
}

function wrap<F extends (s: GameState, ...args: never[]) => unknown>(name: string, f: F): F {
  return ((s: GameState, ...args: never[]) => {
    if (recorder && depth === 0) recorder.push({ name, args: JSON.parse(JSON.stringify(args)) })
    depth++
    try {
      return f(s, ...args)
    } finally {
      depth--
    }
  }) as F
}

export * from './sim'
export { FACILITIES, RETROFITS, RETROFIT_MIN_PLANES, facilityBuilding, facilityProblem, hasAnyKitchen, hasFacility, retrofitCost, retrofitProblem, retrofitProgram } from './facilities'
export type { FacilityKind, RetrofitKind } from './facilities'
export const startFacility = wrap('startFacility', F.startFacility)
export const startRetrofit = wrap('startRetrofit', F.startRetrofit)
export { EXTEND_YEARS, LEASE_YEARS, buyoutPrice, extendMonthly, leasesEnding, marketValue } from './fleet'
export const buyOutLease = wrap('buyOutLease', FL.buyOutLease)
export const extendLease = wrap('extendLease', FL.extendLease)
export const foundSubsidiary = wrap('foundSubsidiary', SU.foundSubsidiary)
export const editSubsidiary = wrap('editSubsidiary', SU.editSubsidiary)
export const moveToBrand = wrap('moveToBrand', SU.moveToBrand)
export const subOrder = wrap('subOrder', SU.subOrder)
export { SUB_COST, SUB_DAYS, SUB_MIN_PLANES, SUB_MIN_YEARS, SUB_COST_FACTOR, REGIONAL_KM, brandCounts, brandRevenue12, moveGroup, subFoundProblem, subReady, subTooBig } from './subsidiary'
export const setLeaseAutoExtend = wrap('setLeaseAutoExtend', FL.setLeaseAutoExtend)
export const replacePlanes = wrap('replacePlanes', FL.replacePlanes)
export const cancelReplace = wrap('cancelReplace', FL.cancelReplace)
export { BONUS_COOLDOWN, RESERVE_DEFAULT, RESERVE_MAX, SALARY_FACTOR, STRIKE_WARN_BELOW, bonusCost, bonusProblem, crewShortage, satisfactionParts, shortageAt, staffView } from './staff'
export type { SalaryLevel } from './staff'
export { acceptProblem, openDealsForMe, otherParty } from './deals'
export const acceptDeal = wrap('acceptDeal', DE.acceptDeal)
export const endDeal = wrap('endDeal', DE.endDeal)
export { ADVISER_COST } from './reserves'
export const buyReserveAdvice = wrap('buyReserveAdvice', RS.buyReserveAdvice)
export const setSalary = wrap('setSalary', ST.setSalary)
export { CLEAN_LEVELS, CLEAN_SCORE, RENEW_DAYS, TERM_FACTOR, cleaningAt, cleaningExitCost, cleaningMonthly, cleanLevelAt, legroomLevel, spareSpace } from './comfort'
export const signCleaning = wrap('signCleaning', CF.signCleaning)
export const endCleaning = wrap('endCleaning', CF.endCleaning)
export const setReserveCrew = wrap('setReserveCrew', ST.setReserveCrew)
export const giveBonus = wrap('giveBonus', ST.giveBonus)
export const applyTemplate = wrap('applyTemplate', S.applyTemplate)
export const applyTemplateToPlanes = wrap('applyTemplateToPlanes', S.applyTemplateToPlanes)
export const assign = wrap('assign', S.assign)
export const buyFuelContract = wrap('buyFuelContract', S.buyFuelContract)
export const buyNew = wrap('buyNew', S.buyNew)
export const buyUsed = wrap('buyUsed', S.buyUsed)
export const closeRoute = wrap('closeRoute', S.closeRoute)
export const convertPlane = wrap('convertPlane', S.convertPlane)
export const deleteTemplate = wrap('deleteTemplate', S.deleteTemplate)
export const endCodeshare = wrap('endCodeshare', S.endCodeshare)
export const expelFromAlliance = wrap('expelFromAlliance', S.expelFromAlliance)
export const fireAgent = wrap('fireAgent', S.fireAgent)
export const foundAlliance = wrap('foundAlliance', S.foundAlliance)
export const hireAgent = wrap('hireAgent', S.hireAgent)
export const inviteToAlliance = wrap('inviteToAlliance', S.inviteToAlliance)
export const joinAlliance = wrap('joinAlliance', S.joinAlliance)
export const launchLoyalty = wrap('launchLoyalty', S.launchLoyalty)
export const leaseNew = wrap('leaseNew', S.leaseNew)
export const leaveAlliance = wrap('leaveAlliance', S.leaveAlliance)
export const openBase = wrap('openBase', S.openBase)
export const openCargoDivision = wrap('openCargoDivision', S.openCargoDivision)
export const openRoute = wrap('openRoute', S.openRoute)
export const renameAlliance = wrap('renameAlliance', S.renameAlliance)
export const repayLoan = wrap('repayLoan', S.repayLoan)
export const saveTemplate = wrap('saveTemplate', S.saveTemplate)
export const sellPlane = wrap('sellPlane', S.sellPlane)
export const setAllianceFee = wrap('setAllianceFee', S.setAllianceFee)
export const setAllianceRule = wrap('setAllianceRule', S.setAllianceRule)
export const setCargoPrice = wrap('setCargoPrice', S.setCargoPrice)
export const setConfig = wrap('setConfig', S.setConfig)
export const setFuelRule = wrap('setFuelRule', FU.setFuelRule)
export const setMaintThreshold = wrap('setMaintThreshold', S.setMaintThreshold)
export const setLivery = wrap('setLivery', S.setLivery)
export const saveDesign = wrap('saveDesign', S.saveDesign)
export const deleteDesign = wrap('deleteDesign', S.deleteDesign)
export const paintSpecial = wrap('paintSpecial', S.paintSpecial)
export const setSubLivery = wrap('setSubLivery', S.setSubLivery)
export const setConnectTime = wrap('setConnectTime', C.setConnectTime)
export const setManualPrice = wrap('setManualPrice', S.setManualPrice)
export const setMarketingBudget = wrap('setMarketingBudget', S.setMarketingBudget)
export const setPrices = wrap('setPrices', S.setPrices)
export const resetPrices = wrap('resetPrices', S.resetPrices)
export const setReg = wrap('setReg', S.setReg)
export const setRegPrefix = wrap('setRegPrefix', S.setRegPrefix)
export const setRegSeries = wrap('setRegSeries', S.setRegSeries)
export const setReserve = wrap('setReserve', S.setReserve)
export const setTurnaround = wrap('setTurnaround', S.setTurnaround)
export const signCodeshare = wrap('signCodeshare', S.signCodeshare)
export const startCampaign = wrap('startCampaign', S.startCampaign)
export const startCheck = wrap('startCheck', S.startCheck)
export const startStudy = wrap('startStudy', S.startStudy)
export const startUpgrade = wrap('startUpgrade', S.startUpgrade)
