import type { AircraftType } from '../engine/types'

/**
 * The variant in the name (A310-300, 777-200, DC-8-61, F 100, Superjet 100), so sister types get their own photo.
 * Names without a number (Concorde, Viscount) use the model name.
 */
export function variant(t: AircraftType): string {
  let rest = t.name.replace(/\s*\(.*\)\s*/g, ' ').trim()
  for (const w of t.maker.split(/[\s/]+/)) if (rest.toLowerCase().startsWith(w.toLowerCase() + ' ')) rest = rest.slice(w.length + 1)
  rest = rest.replace(/^Systems\s+/i, '').replace(/^BAe-/i, '').replace(/\s+(STD|LR|STD \/ LR|Freighter)$/i, '')
  const words = rest.split(/\s+/)
  const i = words.findIndex((w) => /\d/.test(w))
  if (i < 0) return rest
  // "F 100", "Superjet 100": a bare number needs the word before it.
  const from = /^\d+$/.test(words[i]) && i > 0 ? i - 1 : i
  // Words after it only when they are part of the variant ("F-28 Mk1000"), not a nickname ("L-049 Constellation").
  let to = i + 1
  while (to < words.length && (/\d/.test(words[to]) || /^(MAX|JET|NEO)$/i.test(words[to]))) to++
  return words.slice(from, to).join(' ').replace(/^EMB\s+/i, '')
}

/** Matches the variant in a file name, but not a longer variant: "777-200" is not "777-200ER", "A300-600" is not "A300-600R". */
export function variantRegex(v: string): RegExp {
  const body = v
    .split(/[\s-]+/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[\\s_-]?')
  return new RegExp('(^|[^0-9])' + body + '(?![0-9A-Za-z])', 'i')
}
