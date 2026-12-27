import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DAY, openUntil, seoulMinuteOf } from '../src/core/hours.ts'
import { margins, type Options } from '../src/core/planner.ts'
import { duration, placeName, spaced, spoken } from '../src/i18n.ts'
import { lastMinute, legs } from '../src/itinerary.ts'
import type { Place } from '../src/protocol.ts'
import { SAMPLE_FROM, SAMPLE_TO } from '../src/samples.ts'
import { decodeSent, encodeSent, NAME_LENGTH, place, routeCheck, type Sent } from '../src/share.ts'
import { byName, graph, holidays, planner, shelters, stations } from './data.ts'

const from: [number, number] = [126.982125, 37.582397]
const to: [number, number] = [126.9884, 37.5711]
const trip = planner.trip(from, to)
const at = (day: string, clock: string, more: Partial<Options> = {}): Options => ({
  depart: seoulMinuteOf(day, clock), limit: 600, speed: 0.7, rest: 5, advisory: false, ...more,
})
const sent: Sent = {
  lang: 'ko', from: place('집', from), to: place('탑골공원', to), day: seoulMinuteOf('2026-12-29') / DAY, minute: 900,
  limit: 600, speed: 0.7, rest: 5, advisory: false, check: 'abc123',
}

test('a link comes back as it was sent', () => {
  for (const s of [sent, { ...sent, lang: 'en' as const, advisory: true, rest: 0, from: { ...sent.from, name: '' } }]) {
    const code = encodeSent(s)
    assert.match(code, /^[A-Za-z0-9_-]+$/) // nothing a messenger would cut or escape
    assert.deepEqual(decodeSent(code), s)
  }
  assert.ok(encodeSent({ ...sent, from: place('가'.repeat(99), from), to: place('나'.repeat(99), to) }).length < 600)
})

test('names lose hidden characters and stop at a readable length', () => {
  assert.equal(place('  할머니\u202e 댁\n', from).name, '할머니 댁')
  assert.equal(Array.from(place('🏠'.repeat(50), from).name).length, NAME_LENGTH)
})

test('every place the app offers arrives with its whole name', () => {
  const offered: Place[] = [
    SAMPLE_FROM, SAMPLE_TO, ...stations.map((s) => ({ ...s, group: 'station' as const })),
    ...shelters.filter((s) => s.gu === '종로구').map((s) => ({ ...s, group: s.kind === 'office' ? ('office' as const) : ('senior' as const) })),
  ]
  for (const p of offered)
    for (const lang of ['ko', 'en'] as const) {
      const name = placeName(p, lang)
      assert.equal(decodeSent(encodeSent({ ...sent, lang, from: place(name, from), to: place(name, to) }))!.to.name, name)
    }
})

test('a damaged or altered link is refused, never half read', () => {
  const code = encodeSent(sent)
  for (let n = 0; n < code.length; n++) assert.equal(decodeSent(code.slice(0, n)), null)
  const forge = (change: (list: unknown[]) => void) => {
    const list = JSON.parse(Buffer.from(code, 'base64url').toString()) as unknown[]
    change(list)
    return decodeSent(Buffer.from(JSON.stringify(list)).toString('base64url'))
  }
  assert.ok(forge(() => {}))
  for (const [i, v] of [[0, 2], [1, 'fr'], [2, 5], [3, 91], [4, null], [8, 1.5], [9, 1440], [11, 0], [12, -1], [13, 7], [14, null]] as const)
    assert.equal(forge((l) => { l[i] = v }), null, `field ${i}`)
  assert.equal(decodeSent('%%%'), null)
})

test('rounding the coordinates in the link never moves a place to another corner', () => {
  const near = (lon: number, lat: number) => graph.nearest([lon, lat], 300)?.node
  for (const s of shelters.filter((x) => x.gu === '종로구')) {
    const p = place(s.name, [s.lon, s.lat])
    assert.equal(near(p.lon, p.lat), near(s.lon, s.lat))
  }
})

test('the receiving phone finds the walk the sender saw', () => {
  const { warm } = trip.plan(at('2026-12-29', '15:00'))
  const got = decodeSent(encodeSent({ ...sent, check: routeCheck(warm!) }))!
  const again = planner
    .trip([got.from.lon, got.from.lat], [got.to.lon, got.to.lat])
    .plan({ depart: got.day * DAY + got.minute, limit: got.limit, speed: got.speed, rest: got.rest, advisory: got.advisory })
  assert.equal(routeCheck(again.warm!), got.check)
  assert.equal(again.warm!.arrive, warm!.arrive)
  // Other shelters, another fingerprint.
  assert.notEqual(routeCheck(trip.plan(at('2026-12-29', '15:40')).warm!), got.check)
})

test('the last minute to leave keeps every door open, one more shuts the named one', () => {
  let tried = 0
  for (let m = 6 * 60; m < 22 * 60; m += 10)
    for (const advisory of [false, true]) {
      const o = at('2026-12-29', '00:00', { advisory })
      o.depart += m
      const { warm, shortest } = trip.plan(o)
      const route = warm ?? shortest
      const room = margins(route)
      if (!room) continue
      tried++
      const opens = (shift: number, s = route.stops) =>
        s.every((x) => (openUntil(x.shelter, x.arrive + shift, holidays, advisory) ?? 0) >= x.leave + shift - 1e-9)
      assert.ok(room.late.minutes >= 0 && room.early.minutes >= 0)
      assert.ok(opens(Math.floor(room.late.minutes)))
      assert.ok(opens(-Math.floor(room.early.minutes)))
      assert.ok(!opens(Math.floor(room.late.minutes) + 1, [room.late.stop]))
      assert.ok(!opens(-Math.floor(room.early.minutes) - 1, [room.early.stop]))
      for (const s of route.stops)
        assert.equal(s.advisoryOnly, advisory && (openUntil(s.shelter, s.arrive, holidays, false) ?? 0) < s.leave)
    }
  assert.ok(tried > 60)
})

test('the times on the page add up', () => {
  for (let m = 6 * 60; m < 22 * 60; m += 7)
    for (const speed of [0.5, 0.7, 1.1]) {
      const o = at('2026-12-29', '00:00', { speed })
      o.depart += m
      const { warm, shortest } = trip.plan(o)
      const route = warm ?? shortest
      const list = legs(route, o.depart)
      assert.equal(list.length, route.stops.length + 1)
      const spent = list.reduce((sum, l) => sum + l.walk + l.rest, 0)
      assert.equal(o.depart + spent, Math.round(route.arrive))
      const last = lastMinute(route, o.depart)
      if (last !== null) assert.ok(last >= o.depart && last <= o.depart + 60)
    }
})

test('the district office at night depends on an advisory', () => {
  const office = byName('종로구청사')
  const night = seoulMinuteOf('2026-12-29', '23:00')
  assert.equal(openUntil(office, night, holidays, false), null)
  assert.ok(openUntil(office, night, holidays, true))
})

test('shelter names get spaces where people pause', () => {
  for (const name of ['하나은행 안국동지점', 'NH농협은행 종로1가지점', '인사동길 새마을금고 본점', '한국양봉농협 혜화역지점', '가회동 주민센터', '하나은행 SK센터지점', '청운문학도서관', '서울혜화동 우체국'])
    assert.equal(spaced(name.replaceAll(' ', '')), name)
})

test('times read the way people say them', () => {
  assert.deepEqual([59, 60, 107].map((m) => duration(m, 'ko')), ['59분', '1시간', '1시간 47분'])
  assert.deepEqual([61, 120].map((m) => duration(m, 'en')), ['1 hour 1 minute', '2 hours'])
  const say = (m: number, lang: 'ko' | 'en') => spoken(m, lang).replaceAll('\u00a0', ' ')
  assert.deepEqual([900, 914, 720, 750, 1440, 15, 540].map((m) => say(m, 'ko')),
    ['오후 3시', '오후 3시 14분', '낮 12시', '낮 12시 30분', '밤 12시', '밤 12시 15분', '오전 9시'])
  assert.deepEqual([900, 914, 720, 1440, 15].map((m) => say(m, 'en')), ['3:00 PM', '3:14 PM', 'noon', 'midnight', '12:15 AM'])
})
