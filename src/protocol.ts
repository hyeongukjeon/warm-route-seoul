import type { Options, Plan, Slot } from './core/planner.ts'

export type Place = {
  name: string
  en?: string
  lat: number
  lon: number
  group: 'station' | 'office' | 'senior' | 'point' | 'sample'
}
export type DaySlot = Slot & { minute: number }
export type Ask = Omit<Options, 'depart'> & {
  id: number
  from: [number, number]
  to: [number, number]
  /** Seoul minutes at 00:00 of the chosen day */
  midnight: number
  minute: number
}
export type Ready = { type: 'ready'; places: Place[]; holidays: string[]; received: string; walkReceived: string }
export type Reply =
  | Ready
  | { type: 'plan'; id: number; plan: Plan; slots: DaySlot[] }
  | { type: 'refused'; id: number; reason: 'far' | 'same' | 'error' }
  | { type: 'broken'; reason: string }
