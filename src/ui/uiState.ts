import { createContext, useContext } from 'react'

export interface RangeCircle {
  iata: string
  km: number
  label: string
}

export interface UiState {
  range: RangeCircle | null
  setRange: (r: RangeCircle | null) => void
}

export const UiContext = createContext<UiState>({ range: null, setRange: () => {} })

export function useUi() {
  return useContext(UiContext)
}
