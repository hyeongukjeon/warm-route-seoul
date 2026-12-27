import { DAY, dayString, weekday } from './core/hours.ts'

/** Known before the data arrives, so the first picture does not land on a holiday. */
const HOLIDAYS = ['2026-12-25', '2027-01-01', '2027-02-08', '2027-02-09', '2027-03-01']

export const asDate = (day: number) => new Date(day * 86_400_000)

/** The next ordinary weekday on which `minute` is still ahead: banks close on the others. */
export function firstWeekday(now: number, minute: number): number {
  let day = Math.floor(now / DAY)
  if (now % DAY > minute) day++
  while (weekday(day) > 5 || HOLIDAYS.includes(dayString(day))) day++
  return day
}
