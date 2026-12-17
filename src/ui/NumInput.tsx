import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react'

// ---------- a number field you can empty while typing ----------
// A plain controlled number input snaps back to its value as soon as you clear it ("1" can't be replaced by "3").
// This one keeps what you type and only passes a number on once it is valid; leaving the field fixes the rest.

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'min' | 'max'> & {
  value: number
  onChange: (n: number) => void
  min?: number
  max?: number
  /** Round to whole numbers (default true). */
  int?: boolean
}

export function NumInput({ value, onChange, min, max, int = true, onBlur, onFocus, ...rest }: Props) {
  const [text, setText] = useState(String(value))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(String(value))
  }, [value])
  const parse = (t: string) => {
    if (t.trim() === '') return null
    const n = Number(t.replace(',', '.'))
    if (!Number.isFinite(n)) return null
    return int ? Math.round(n) : n
  }
  const inRange = (n: number) => (min === undefined || n >= min) && (max === undefined || n <= max)
  return (
    <input
      {...rest}
      type="number"
      inputMode={int ? 'numeric' : 'decimal'}
      min={min}
      max={max}
      value={text}
      onFocus={(e) => {
        focused.current = true
        onFocus?.(e)
      }}
      onChange={(e) => {
        setText(e.target.value)
        const n = parse(e.target.value)
        if (n !== null && inRange(n) && n !== value) onChange(n)
      }}
      onBlur={(e) => {
        focused.current = false
        let n = parse(text)
        if (n === null) n = value
        if (min !== undefined) n = Math.max(min, n)
        if (max !== undefined) n = Math.min(max, n)
        if (n !== value) onChange(n)
        setText(String(n))
        onBlur?.(e)
      }}
    />
  )
}
