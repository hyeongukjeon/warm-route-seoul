import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openUntil, seoulMinuteOf } from '../src/core/hours.ts'
import { MAX_DETOUR, PlaceError, type Options } from '../src/core/planner.ts'
import { holidays, planner } from './data.ts'

const trip = planner.trip([126.982125, 37.582397], [126.9884, 37.5711])
const at = (day: string, clock: string, advisory = false, more: Partial<Options> = {}): Options => ({
  depart: seoulMinuteOf(day, clock), limit: 0, speed: 0.7, rest: 0, advisory, ...more,
})
const near = (got: number, want: number) => assert.ok(Math.abs(got / want - 1) < 0.05, `${got} is not within 5% of ${want}`)

/** Worked out separately with another program on the 2026-12-26 files. */
const table: [string, string, boolean, number | null, number?][] = [
  ['2026-12-29', '15:20', false, 599, 1853],
  ['2026-12-29', '15:20', true, 599, 1853],
  ['2026-12-29', '15:30', false, 748, 1707],
  ['2026-12-29', '15:40', false, 1066, 1603],
  ['2026-12-29', '20:40', true, 1066, 1603],
  ['2026-12-29', '20:40', false, null],
  ['2027-01-09', '09:00', true, null],
  ['2027-01-09', '09:50', true, 1066, 1603],
  ['2027-01-09', '09:50', false, null],
]
for (const [day, clock, advisory, longest, total] of table) {
  test(`reference route ${day} ${clock}${advisory ? ' with advisory' : ''}`, () => {
    const slot = trip.slot(at(day, clock, advisory))
    if (longest === null) return assert.equal(slot.longest, null)
    near(slot.longest!, longest)
    near(slot.total!, total!)
  })
}

test('the shortest walk is 1,560 m with 1,226 m outside at 15:20', () => {
  const { shortest } = trip.plan(at('2026-12-29', '15:20'))
  near(shortest.total, 1560)
  near(shortest.longest, 1226)
})

test('09:40 on a Saturday does not wander until a door opens', () => {
  // The reference search found 1,945 m here by walking in circles until 10:00.
  assert.equal(trip.slot(at('2027-01-09', '09:40', true)).longest, null)
})

test('every stop is open on arrival, long enough to rest, and the limits hold', () => {
  for (let m = 0; m < 1440; m += 20)
    for (const rest of [0, 5, 10])
      for (const limit of [400, 600, 800]) {
        const o = at('2026-12-29', '00:00', true, { rest, limit })
        o.depart += m
        const { shortest, warm, warmLimit } = trip.plan(o)
        if (!warm) continue
        assert.ok(warm.longest <= warmLimit! + 1e-6 && warm.longest < shortest.longest)
        assert.ok(warm.total <= shortest.total * MAX_DETOUR + 1e-6)
        let clock = o.depart
        warm.stretches.forEach((s, i) => {
          clock += s.metres / o.speed / 60
          const stop = warm.stops[i]
          if (!stop) return
          assert.ok(Math.abs(stop.arrive - clock) < 1e-6)
          const closes = openUntil(stop.shelter, stop.arrive, holidays, true)
          assert.ok(closes !== null && stop.leave <= closes)
          clock = stop.leave
        })
        assert.ok(Math.abs(warm.arrive - clock) < 1e-6)
        const walked = warm.stretches.reduce((sum, s) => sum + s.metres, 0)
        assert.ok(Math.abs(walked - warm.total) < 0.01)
      }
})

test('steps join up into one line', () => {
  const { warm } = trip.plan(at('2026-12-29', '15:20'))
  const line = warm!.stretches.flatMap((s) => s.steps)
  for (let i = 1; i < line.length; i++) assert.equal(line[i].from, line[i - 1].to)
})

test('a place outside the covered area is refused', () => {
  assert.throws(() => planner.trip([126.95, 37.4], [126.9884, 37.5711]), PlaceError)
})
