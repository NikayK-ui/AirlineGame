import { useEffect, useState, type ReactNode } from 'react'
import { useGame } from '../game'

/** A button for steps that cannot be undone: it only works on the second click within four seconds. */
export function ConfirmButton({ onConfirm, className, disabled, children }: { onConfirm: () => void; className?: string; disabled?: boolean; children: ReactNode }) {
  const { t } = useGame()
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const id = window.setTimeout(() => setArmed(false), 4000)
    return () => window.clearTimeout(id)
  }, [armed])
  return (
    <button
      className={(className ?? '') + (armed ? ' armed' : '')}
      disabled={disabled}
      onClick={() => {
        setArmed(!armed)
        if (armed) onConfirm()
      }}
    >
      {armed ? t('sure.again') : children}
    </button>
  )
}
