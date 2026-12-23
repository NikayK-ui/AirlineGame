// Whether airport cards show their plan right away. A setting of this device, like the theme: phones may want it off.
import { useSyncExternalStore } from 'react'

const KEY = 'airline-game-airport-map'
const listeners = new Set<() => void>()

const read = () => localStorage.getItem(KEY) !== 'off'

export function useAirportMapSetting(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f) }, read)
  return [on, (v) => {
    localStorage.setItem(KEY, v ? 'on' : 'off')
    listeners.forEach((f) => f())
  }]
}
