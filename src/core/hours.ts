/**
 * When is a shelter open? This is the browser copy of the database function
 * public.open_shelters (migrations/*_shelters.sql). Both must give the same
 * answer: tests/hours.test.ts and scripts/check_db_parity.ts hold them together.
 *
 * Time is counted in minutes of Seoul local time since 1970-01-01 00:00. Seoul has
 * no daylight saving time, so the shift from UTC is always nine hours.
 */

/** One opening period. d: ISO weekdays, o/c: minutes from midnight (c may pass 1440). */
export type Period = {
  d: number[]
  o: number
  c: number
  /** Only while a cold-wave advisory is in force. */
  a?: 1
  /** Applies on public holidays, and only then. */
  h?: 1
}

export type Shelter = {
  id: number
  name: string
  kind: string
  gu: string
  addr: string
  lat: number
  lon: number
  hours: Period[]
  use: 'ok' | 'check' | 'restricted'
  /** Closed on the nth weekday of the month: [weekday, n]. */
  nth?: [number, number][]
  remark?: string
  fix?: string
}

export const DAY = 1440

export function seoulMinute(date: Date): number {
  return date.getTime() / 60000 + 540
}

/** "2026-12-29", "15:20" -> Seoul minutes */
export function seoulMinuteOf(day: string, clock = '00:00'): number {
  const [h, m] = clock.split(':').map(Number)
  return Date.parse(`${day}T00:00:00Z`) / 60000 + h * 60 + m
}

export function dayString(dayNumber: number): string {
  return new Date(dayNumber * 86400000).toISOString().slice(0, 10)
}

/** 1 = Monday … 7 = Sunday. 1970-01-01 was a Thursday. */
export function weekday(dayNumber: number): number {
  return ((((dayNumber + 3) % 7) + 7) % 7) + 1
}

function periodsOn(s: Shelter, dayNumber: number, holidays: Set<string>, advisory: boolean): Period[] {
  const holiday = holidays.has(dayString(dayNumber))
  const wd = weekday(dayNumber)
  if (!holiday && s.nth) {
    const nth = Math.ceil(Number(dayString(dayNumber).slice(8)) / 7)
    if (s.nth.some(([d, n]) => d === wd && n === nth)) return []
  }
  return s.hours.filter((p) => (holiday ? p.h === 1 : !p.h && p.d.includes(wd)) && (!p.a || advisory))
}

/** Opening periods that touch the days from `first` to `last`, merged and in order. */
export function openSpans(
  s: Shelter,
  first: number,
  last: number,
  holidays: Set<string>,
  advisory: boolean,
): [number, number][] {
  const spans: [number, number][] = []
  for (let day = first - 1; day <= last; day++) {
    for (const p of periodsOn(s, day, holidays, advisory)) spans.push([day * DAY + p.o, day * DAY + p.c])
  }
  spans.sort((x, y) => x[0] - y[0])
  const merged: [number, number][] = []
  for (const [from, to] of spans) {
    const top = merged[merged.length - 1]
    if (top && from <= top[1]) top[1] = Math.max(top[1], to)
    else merged.push([from, to])
  }
  return merged
}

/** The opening period that contains `t`, or null when the shelter is closed then. */
export function spanAt(s: Shelter, t: number, holidays: Set<string>, advisory: boolean): [number, number] | null {
  const day = Math.floor(t / DAY)
  return openSpans(s, day, day + 1, holidays, advisory).find(([from, to]) => from <= t && t < to) ?? null
}

/** The minute the shelter next opens after `t`, looking a week ahead. */
export function nextOpening(s: Shelter, t: number, holidays: Set<string>, advisory: boolean): number | null {
  const day = Math.floor(t / DAY)
  return openSpans(s, day, day + 7, holidays, advisory).find(([from]) => from > t)?.[0] ?? null
}

/** The minute the shelter closes if it is open at `t`, otherwise null. */
export function openUntil(s: Shelter, t: number, holidays: Set<string>, advisory: boolean): number | null {
  return spanAt(s, t, holidays, advisory)?.[1] ?? null
}
