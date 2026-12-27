/** Writes docs/gaps.json: the gap at a few times that an article or a video can quote. */
import { readFileSync, writeFileSync } from 'node:fs'
import { Gaps, type GapFile } from '../src/core/gaps.ts'
import { DAY, seoulMinuteOf, type Shelter } from '../src/core/hours.ts'

const read = <T>(name: string) => JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), 'utf8')) as T
const city = read<{ holidays: string[]; shelters: Shelter[] }>('shelters.json')
const gaps = new Gaps(read<GapFile>('gaps.json'), city.shelters)
const holidays = new Set(city.holidays)
const percent = (x: number) => Math.round(x * 1000) / 10

const times: [string, string, boolean][] = [
  ['2026-12-29', '10:00', false], ['2026-12-29', '15:50', false], ['2026-12-29', '16:10', false], ['2026-12-29', '18:10', false],
  ['2026-12-29', '18:10', true], ['2026-12-29', '22:00', true], ['2026-12-29', '03:00', false], ['2026-12-29', '03:00', true],
  ['2027-01-02', '14:00', false], ['2027-01-02', '14:00', true], ['2027-01-03', '14:00', false], ['2027-01-03', '14:00', true],
  ['2027-02-07', '14:00', false], ['2027-02-07', '14:00', true],
]
const start = performance.now()
const rows = times.map(([day, clock, advisory]) => {
  const open = gaps.open(seoulMinuteOf(day, clock), holidays, advisory)
  const lit = gaps.lit(open)
  const areas = gaps.byGu(lit)
  const without = areas.reduce((a, g) => a + g.without, 0)
  const sorted = areas.map((g) => [gaps.file.gus[g.index][0], percent(g.without / g.street)] as const).sort((a, b) => b[1] - a[1])
  return {
    day, clock, advisory, openShelters: open.reduce((a, b) => a + b, 0), withoutPercent: percent(without / gaps.total),
    worst: sorted.slice(0, 3), best: sorted.slice(-3),
    oneMore: gaps.offers(open, lit, null, 3).map((o) => [`${o.shelter.gu} ${o.shelter.name}`, o.metres]),
  }
})
for (const r of rows) console.log(r.day, r.clock, r.advisory ? 'advisory' : '', '| open', r.openShelters, '| without', r.withoutPercent, '%', '|', r.worst.join(' '), '|', r.best.join(' '), '|', r.oneMore.join(' '))
const day = gaps.day(seoulMinuteOf('2026-12-29'), 10, holidays, false, null)
console.log('Tuesday', day.map((v, i) => (i % 3 ? '' : `${String(i / 6)}h ${percent(v)}`)).filter(Boolean).join(', '))
console.log('took', Math.round(performance.now() - start), 'ms,', DAY / 10, 'slots')
writeFileSync(new URL('../docs/gaps.json', import.meta.url), `${JSON.stringify({
  received: gaps.file.received, metres: gaps.file.metres, streetKm: Math.round(gaps.total / 1000), times: rows,
}, null, 2)}\n`)
