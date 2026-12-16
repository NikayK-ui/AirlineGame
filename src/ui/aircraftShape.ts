// Which kind of aircraft a type is, for the drawings (side view, airport plan, 3D).
import type { AircraftType } from '../engine/types'
import { sizeOf } from '../engine/cargo'

export type Layout = 'prop' | 'rear' | 'wide' | 'jumbo' | 'superjumbo' | 'tri' | 'super' | 'narrow' | 'highwing'

export const has = (t: AircraftType, ...names: string[]) => names.some((n) => t.name.includes(n))

export function layout(t: AircraftType): Layout {
  if (t.speed > 1500) return 'super'
  if (has(t, 'A380')) return 'superjumbo'
  if (has(t, '747')) return 'jumbo'
  if (has(t, 'DC-10', 'MD-11', 'L-1011')) return 'tri'
  if (has(t, 'BAe-146', 'Avro RJ')) return 'highwing'
  if (has(t, 'DC-9', 'MD-8', 'MD-90', '717', '727', 'BAC 1-11', 'F-28', 'F 100', 'F 70', 'CRJ', 'ERJ-1', 'Caravelle', 'Tu-134', 'Tu-154', 'Il-62', 'VC10', 'Yak-4', 'Trident', '328 JET', 'ARJ21'))
    return 'rear'
  if (t.speed < 700) return 'prop'
  if (sizeOf(t) >= 240 && !has(t, '757')) return 'wide'
  return 'narrow'
}

export function engines(t: AircraftType, l: Layout): number {
  if (l === 'jumbo' || l === 'superjumbo' || l === 'highwing') return 4
  if (has(t, '707', '720', 'DC-8', 'A340', 'Il-86', 'Il-96', 'Convair 880', 'Convair 990', 'Comet', 'Il-62', 'VC10')) return 4
  if (l === 'prop') {
    const twin = has(t, 'ATR', 'Q1', 'Q2', 'Q3', 'Q4', 'Saab', 'ATP', 'An-24', 'Y-7', 'MA60', 'F-27', 'F-50', 'Fokker 50', 'Convair', 'Martin', 'DC-3', 'Il-12', 'Il-14', 'Viking', 'Beech', 'Metro', 'J-3', 'J-4', 'Shorts', 'EMB-120', 'Dornier', 'Twin Otter', 'HS 748', 'YS-11', 'Ambassador')
    return twin ? 2 : 4
  }
  if (has(t, '727', 'Tu-154', 'Yak-40', 'Yak-42', 'Trident')) return 3
  return 2
}

