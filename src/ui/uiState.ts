import { createContext, useContext } from 'react'

export interface RangeCircle {
  iata: string
  km: number
  label: string
}

/** A place in the game to jump to. */
export interface GoTo {
  tab: 'finance' | 'airports' | 'routes' | 'competition'
  airport?: string
  route?: string
  /** Part of the tab to scroll to (the element with id "section-..."). */
  section?: string
}

export interface UiState {
  goTo: (to: GoTo) => void
  range: RangeCircle | null
  setRange: (r: RangeCircle | null) => void
  openTemplate: (typeId: string, templateId?: string) => void
  focusAirline: string | null
  setFocusAirline: (id: string | null) => void
  /** Open the profile of an airline: 'me', 'u:<uid>' for another player, or a computer airline id. */
  openProfile: (key: string) => void
  /** Profile key of the airline whose map you are watching along with, or null for your own map. */
  spectate: string | null
  setSpectate: (key: string | null) => void
}

export const UiContext = createContext<UiState>({ goTo: () => {}, range: null, setRange: () => {}, openTemplate: () => {}, focusAirline: null, setFocusAirline: () => {}, openProfile: () => {}, spectate: null, setSpectate: () => {} })

export function useUi() {
  return useContext(UiContext)
}
