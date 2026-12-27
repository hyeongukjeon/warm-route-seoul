/**
 * Plans 2,000 random walks in Jongno and counts how often the shelters help.
 *   node scripts/evaluate.ts            runs 6 processes and prints docs/evaluation.json
 * The random pairs come from a fixed seed, so every run gives the same numbers.
 */
import { execFile } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { metres, type Point } from '../src/core/graph.ts'
import { seoulMinuteOf } from '../src/core/hours.ts'
import { graph, planner } from '../tests/data.ts'

const WALKS = 2000
const PARTS = 6
const CAPS = [400, 600, 800]
const TIMES = [
  ['Tue 10:00', '2027-01-05', '10:00'],
  ['Tue 15:40', '2027-01-05', '15:40'],
  ['Tue 19:00', '2027-01-05', '19:00'],
  ['Sat 10:00', '2027-01-09', '10:00'],
  ['Sun 14:00', '2027-01-10', '14:00'],
] as const

/** mulberry32 */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pairs(): [Point, Point][] {
  const next = random(20270116)
  const pick = () => graph.points[Math.floor(next() * graph.points.length)]
  const list: [Point, Point][] = []
  while (list.length < WALKS) {
    const a = pick()
    const b = pick()
    const d = metres(a, b)
    if (d >= 800 && d <= 2000) list.push([a, b])
  }
  return list
}

type Row = [time: number, advisory: number, shortest: number, warm: number | null, total: number, warmTotal: number | null]

const part = process.argv[2]
if (part !== undefined) {
  const rows: Row[] = []
  pairs().forEach(([a, b], i) => {
    if (i % PARTS !== Number(part)) return
    const trip = planner.trip(a, b)
    TIMES.forEach(([, day, clock], t) => {
      for (const advisory of [false, true]) {
        const o = { depart: seoulMinuteOf(day, clock), limit: 0, speed: 0.7, rest: 5, advisory }
        const s = trip.slot(o)
        rows.push([t, Number(advisory), s.shortest, s.longest, trip.shortest(o).total, s.total])
      }
    })
  })
  process.stdout.write(JSON.stringify(rows))
} else {
  const self = fileURLToPath(import.meta.url)
  const out = await Promise.all(
    Array.from({ length: PARTS }, (_, i) => promisify(execFile)(process.execPath, [self, String(i)], { maxBuffer: 1 << 28 })),
  )
  const rows = out.flatMap((o) => JSON.parse(o.stdout) as Row[])
  const median = (l: number[]) => l.sort((x, y) => x - y)[l.length >> 1]
  const share = (n: number, of: number) => Math.round((n / of) * 1000) / 10
  const result = TIMES.flatMap(([name], t) =>
    [0, 1].map((advisory) => {
      const set = rows.filter((r) => r[0] === t && r[1] === advisory)
      const helped = set.filter((r) => r[3] !== null)
      return {
        time: name,
        advisory: !!advisory,
        walks: set.length,
        shorterStretchPercent: share(helped.length, set.length),
        cutByAThirdPercent: share(helped.filter((r) => r[3]! <= r[2] * (2 / 3)).length, set.length),
        medianBefore: Math.round(median(helped.map((r) => r[2])) ?? 0),
        medianAfter: Math.round(median(helped.map((r) => r[3]!)) ?? 0),
        medianExtraWalk: Math.round(median(helped.map((r) => r[5]! - r[4])) ?? 0),
        within: Object.fromEntries(
          CAPS.map((c) => [c, [share(set.filter((r) => r[2] <= c).length, set.length), share(set.filter((r) => Math.min(r[2], r[3] ?? Infinity) <= c).length, set.length)]]),
        ),
      }
    }),
  )
  writeFileSync(new URL('../docs/evaluation.json', import.meta.url), JSON.stringify(result, null, 1) + '\n')
  for (const r of result) console.log(JSON.stringify(r))
}
