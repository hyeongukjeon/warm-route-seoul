/**
 * Asks the deployed database and the browser code the same question for every shelter
 * at many times, and fails on the first difference.
 *   node --env-file=.env.local scripts/check_db_parity.ts
 */
import { readFileSync } from 'node:fs'
import { createClient } from '@aws-amplifygen3/backend-client-js'
import { openUntil, seoulMinuteOf, type Shelter } from '../src/core/hours.ts'

const file = JSON.parse(readFileSync(new URL('../public/data/shelters.json', import.meta.url), 'utf8')) as {
  shelters: Shelter[]
  holidays: string[]
}
const holidays = new Set(file.holidays)
const db = createClient(process.env.AMPLIFY_BACKEND_URL!, process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!)

const days = ['2026-12-29', '2027-01-01', '2027-01-09', '2027-01-10', '2027-01-11', '2027-02-05', '2027-02-08', '2027-02-10']
const clocks = ['00:00', '01:30', '08:59', '09:00', '15:59', '16:00', '17:59', '18:00', '21:00', '23:59']
const jobs = days.flatMap((day) => clocks.flatMap((clock) => [false, true].map((advisory) => ({ day, clock, advisory }))))
let compared = 0
let wrong = 0
const worker = async () => {
  for (let job = jobs.pop(); job; job = jobs.pop()) {
    const { data, error } = await db.rpc('open_shelters', { p_at: `${job.day}T${job.clock}:00`, p_advisory: job.advisory })
    if (error) throw new Error(`${error.code}: ${error.message}`)
    const at = seoulMinuteOf(job.day, job.clock)
    for (const s of file.shelters) {
      const here = openUntil(s, at, holidays, job.advisory)
      const there = (data as Record<string, number>)[s.id] ?? null
      compared++
      if (here !== there && wrong++ < 10) console.log('differs', s.id, s.name, job, { here, there })
    }
  }
}
await Promise.all(Array.from({ length: 6 }, worker))
console.log(`${compared} answers compared, ${wrong} differ`)
process.exit(wrong ? 1 : 0)
