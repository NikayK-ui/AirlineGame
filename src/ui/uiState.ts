import { createContext, useContext } from 'react'

export interface RangeCircle {
  iata: string
  km: number
  label: string
}

export interface UiState {
  range: RangeCircle | null
  setRange: (r: RangeCircle | null) => void
  openTemplate: (typeId: string, templateId?: string) => void
  focusAirline: string | null
  setFocusAirline: (id: string | null) => void
}

export const UiContext = createContext<UiState>({ range: null, setRange: () => {}, openTemplate: () => {}, focusAirline: null, setFocusAirline: () => {} })

export function useUi() {
  return useContext(UiContext)
}
