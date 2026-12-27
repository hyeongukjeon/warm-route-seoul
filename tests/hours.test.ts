import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openUntil, seoulMinuteOf, weekday, type Shelter } from '../src/core/hours.ts'
import { byName, holidays, shelters } from './data.ts'

/** Expected values were worked out by hand from the remarks, not from the code. */
const cases: [string, string, string, 'advisory' | 'normal', string | null, string][] = [
  ['하나은행안국동지점', '2026-12-29', '15:59', 'normal', '16:00', 'bank, last minute'],
  ['하나은행안국동지점', '2026-12-29', '16:00', 'normal', null, 'bank, closing time counts as closed'],
  ['하나은행안국동지점', '2027-01-09', '11:00', 'advisory', null, 'bank on a Saturday'],
  ['하나은행안국동지점', '2027-01-01', '11:00', 'normal', null, "New Year's Day is a Friday"],
  ['가회동주민센터', '2026-12-29', '17:59', 'normal', '18:00', 'no advisory: base hours only'],
  ['가회동주민센터', '2026-12-29', '17:59', 'advisory', '21:00', 'extended hours join on'],
  ['가회동주민센터', '2026-12-29', '18:00', 'normal', null, 'extended hours need an advisory'],
  ['가회동주민센터', '2027-01-09', '10:00', 'normal', null, 'Saturday without an advisory'],
  ['가회동주민센터', '2027-01-09', '10:00', 'advisory', '18:00', 'Saturday with an advisory'],
  ['가회동주민센터', '2027-01-01', '09:30', 'advisory', null, 'holiday hours start at 10:00'],
  ['가회동주민센터', '2027-02-08', '10:00', 'advisory', '18:00', 'Seollal with an advisory'],
  ['가회동주민센터', '2027-02-08', '10:00', 'normal', null, 'Seollal without one'],
  ['청운문학도서관', '2026-12-28', '11:00', 'normal', null, 'library closed on Mondays'],
  ['청운문학도서관', '2027-01-10', '11:00', 'normal', '19:00', 'Sunday hours without any condition'],
  ['통인어린이작은도서관', '2027-01-04', '11:00', 'normal', '19:00', 'first Monday'],
  ['통인어린이작은도서관', '2027-01-11', '11:00', 'normal', null, 'second Monday'],
  ['통인어린이작은도서관', '2027-01-25', '11:00', 'normal', null, 'fourth Monday'],
  ['종로구청사', '2027-01-09', '11:00', 'normal', '18:00', 'district notice: open on days off'],
  ['종로구청사', '2027-02-08', '11:00', 'normal', '18:00', 'district notice: open on holidays'],
  ['종로구청사', '2027-01-09', '19:00', 'normal', null, 'evening without an advisory'],
  // the remarks read for the gap map
  ['신사동주민센터(2층공유마루)', '2026-12-29', '19:00', 'normal', null, 'no remark: evening hours of an office need an advisory'],
  ['신사동주민센터(2층공유마루)', '2026-12-29', '19:00', 'advisory', '22:00', 'the same office during an advisory'],
  ['장충단교회', '2026-12-29', '21:59', 'normal', '22:00', 'an extension from 22:00 to 22:00 is none, not a whole night'],
  ['장충단교회', '2026-12-29', '22:00', 'normal', null, 'the same church a minute later'],
  ['서울강일동우체국', '2026-12-29', '11:59', 'normal', '12:00', 'closes for lunch'],
  ['서울강일동우체국', '2026-12-29', '12:30', 'normal', null, 'lunch break'],
  ['서울강일동우체국', '2026-12-29', '13:00', 'normal', '18:00', 'after lunch'],
  ['관악구청응급대피소', '2026-12-29', '11:00', 'normal', null, 'emergency shelter: not without an advisory, whatever the timetable says'],
  ['양천구청(응급대피소겸용)', '2027-02-07', '11:00', 'normal', '18:00', 'open on holidays without an advisory'],
  ['양천구청(응급대피소겸용)', '2027-02-07', '19:00', 'normal', null, 'Seollal evening without an advisory'],
  ['아리랑시네센터', '2027-01-11', '10:00', 'normal', null, 'closed on the second Monday'],
  ['아리랑시네센터', '2027-01-04', '10:00', 'normal', '22:00', 'open on the first Monday'],
  ['아리랑시네센터', '2027-02-08', '10:00', 'normal', '18:00', 'open on a holiday, even on a second Monday'],
  ['성북구보건소', '2027-01-10', '10:00', 'normal', '18:00', 'open on Sundays'],
]

for (const [name, day, clock, mode, closes, why] of cases) {
  test(`${name} ${day} ${clock} ${mode}: ${why}`, () => {
    const got = openUntil(byName(name), seoulMinuteOf(day, clock), holidays, mode === 'advisory')
    assert.equal(got, closes && seoulMinuteOf(day, closes))
  })
}

test('the district office stays open through the night during an advisory', () => {
  const at = seoulMinuteOf('2027-01-10', '03:00')
  assert.ok(openUntil(byName('종로구청사'), at, holidays, true)! >= at + 24 * 60)
})

test('every remark in the city file has been read, and four places stay out', () => {
  const out = shelters.filter((s) => s.use === 'check')
  assert.equal(out.length, 4)
  assert.ok(out.some((s) => s.name.startsWith('창동교버스정류쇼')), 'a wind tent is not a room')
})

test('hours that pass midnight count for the day they started', () => {
  const night: Shelter = { ...shelters[0], hours: [{ d: [5], o: 22 * 60, c: 33 * 60 }] }
  assert.equal(openUntil(night, seoulMinuteOf('2027-01-09', '08:59'), holidays, false), seoulMinuteOf('2027-01-09', '09:00'))
  assert.equal(openUntil(night, seoulMinuteOf('2027-01-10', '08:59'), holidays, false), null)
})

test('weekday numbers', () => {
  assert.equal(weekday(seoulMinuteOf('2026-12-28') / 1440), 1)
  assert.equal(weekday(seoulMinuteOf('2027-01-10') / 1440), 7)
})
