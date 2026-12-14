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
}

export const UiContext = createContext<UiState>({ range: null, setRange: () => {}, openTemplate: () => {} })

export function useUi() {
  return useContext(UiContext)
}
