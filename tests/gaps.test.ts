import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DAY, openUntil, seoulMinuteOf } from '../src/core/hours.ts'
import { gaps, holidays, shelters } from './data.ts'

const { file } = gaps
const usable = new Set(shelters.filter((s) => s.use === 'ok').map((s) => s.id))
const street = (keep: (c: number) => boolean) => file.street.reduce((a, m, c) => a + (keep(c) ? m : 0), 0)

/** The slow way round: ask every shelter near every square. */
function slowly(t: number, advisory: boolean): boolean[] {
  const open = new Set(shelters.filter((s) => usable.has(s.id) && openUntil(s, t, holidays, advisory) !== null).map((s) => s.id))
  let k = 0
  return file.count.map((n) => file.near.slice(k, (k += n)).some((i) => open.has(file.shelters[i])))
}

test('the file covers all of Seoul and fits the shelter list', () => {
  assert.equal(file.gus.length, 25)
  assert.equal(file.cells.length, file.count.length)
  assert.equal(file.near.length, file.count.reduce((a, b) => a + b, 0))
  assert.equal(file.home.length, file.shelters.length)
  assert.ok(gaps.shelters.every(Boolean), 'a shelter in gaps.json is missing from shelters.json: run build_gaps.py again')
  assert.ok(gaps.shelters.every((s) => s.use !== 'restricted'))
})

test('lit squares are those with an open shelter in reach', () => {
  for (const [day, clock, advisory] of [['2026-12-29', '15:00', false], ['2027-01-09', '14:00', true], ['2027-02-07', '03:00', true]] as const) {
    const t = seoulMinuteOf(day, clock)
    const lit = gaps.lit(gaps.open(t, holidays, advisory))
    assert.deepEqual([...lit].map(Boolean), slowly(t, advisory))
  }
})

test('the curve of a day agrees with the map at every step', () => {
  for (const [day, advisory, gu] of [['2026-12-29', false, null], ['2027-01-09', true, 5], ['2027-02-07', true, null]] as const) {
    const midnight = seoulMinuteOf(day)
    const curve = gaps.day(midnight, 10, holidays, advisory, gu)
    assert.equal(curve.length, DAY / 10)
    const all = street((c) => gu === null || gaps.gu[c] === gu)
    curve.forEach((share, i) => {
      const lit = gaps.lit(gaps.open(midnight + i * 10, holidays, advisory))
      const near = street((c) => lit[c] === 1 && (gu === null || gaps.gu[c] === gu))
      assert.ok(Math.abs(share - near / all) < 1e-9, `${day} slot ${i}`)
    })
  }
})

test('districts add up to the city, and neighborhoods to their district', () => {
  const lit = gaps.lit(gaps.open(seoulMinuteOf('2026-12-29', '15:00'), holidays, false))
  const gus = gaps.byGu(lit)
  assert.equal(gus.reduce((a, g) => a + g.street, 0), gaps.total)
  assert.equal(gus.reduce((a, g) => a + g.without, 0), street((c) => !lit[c]))
  for (const g of gus) assert.equal(gaps.byDong(lit, g.index).reduce((a, d) => a + d.without, 0), g.without)
})

test('an offer really shrinks the gap by what it says, and no closed public place does better', () => {
  const open = gaps.open(seoulMinuteOf('2026-12-29', '19:00'), holidays, false)
  const lit = gaps.lit(open)
  const before = street((c) => !lit[c])
  const offers = gaps.offers(open, lit, null, 5000)
  assert.ok(offers.length > 100)
  for (const { shelter, metres } of offers.slice(0, 3)) {
    const more = open.slice()
    more[gaps.shelters.indexOf(shelter)] = 1
    const after = gaps.lit(more)
    assert.equal(before - street((c) => !after[c]), metres)
    assert.ok(['office', 'culture'].includes(shelter.kind) && shelter.use === 'ok')
  }
  assert.ok(offers.every((o, i) => !i || o.metres <= offers[i - 1].metres))
})

test('the same doors come out of an answer from the database', () => {
  const t = seoulMinuteOf('2027-01-09', '14:00')
  const answer = Object.fromEntries(shelters.flatMap((s) => {
    const until = openUntil(s, t, holidays, true)
    return until === null ? [] : [[s.id, until]]
  }))
  assert.deepEqual(gaps.openFrom(answer), gaps.open(t, holidays, true))
})

test('a tap finds its square, and a mountain top has none', () => {
  const hall = gaps.square(126.9784, 37.5665) // Seoul city hall
  assert.ok(hall !== null)
  assert.equal(file.gus[gaps.gu[hall]][0], '중구')
  assert.ok(gaps.around(hall).length > 0)
  assert.equal(gaps.square(126.9779, 37.6586), null) // Baegundae
  assert.equal(gaps.square(129.07, 35.18), null) // Busan
})
