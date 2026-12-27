/** Turns a route into the times printed on the page a parent reads. */
import { margins, type Route, type Stop } from './core/planner.ts'

/** A door that closes within this many minutes of leaving it is worth a sentence. */
export const TIGHT = 60

/** The last whole minute to leave with every door still open, or null when no door comes close to closing. */
export function lastMinute(route: Route, depart: number): number | null {
  const room = margins(route)
  return room && room.late.minutes <= TIGHT ? depart + Math.floor(room.late.minutes) : null
}

export type Leg = { walk: number; arrive: number; stop: Stop | null; rest: number; leave: number }

/** Whole minutes that add up: each walk is the gap between two times the page shows. */
export function legs(route: Route, depart: number): Leg[] {
  const list: Leg[] = []
  route.stretches.forEach((_, i) => {
    const stop = route.stops[i] ?? null
    const before = list[i - 1]?.leave ?? Math.round(depart)
    const arrive = Math.round(stop ? stop.arrive : route.arrive)
    const rest = stop ? Math.round(stop.leave - stop.arrive) : 0
    list.push({ walk: Math.max(1, arrive - before), arrive, stop, rest, leave: arrive + rest })
  })
  return list
}
