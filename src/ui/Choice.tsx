import type { ReactNode } from 'react'

/** A blank in the sentence, filled from a list. */
export function Choice({ label, value, onChange, children }: {
  label: string
  value: number
  onChange: (v: number) => void
  children: ReactNode
}) {
  return (
    <select className="blank" aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {children}
    </select>
  )
}
