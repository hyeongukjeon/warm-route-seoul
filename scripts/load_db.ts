/**
 * Copies public/data/shelters.json into the deployed database.
 *   node --env-file=.env.local scripts/load_db.ts
 * It signs requests with your AWS credentials (aws login), which no browser has.
 */
import { readFileSync } from 'node:fs'
import { createClient } from '@aws-amplifygen3/backend-client-js'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'
import type { Shelter } from '../src/core/hours.ts'

const read = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'))
const file = read('../public/data/shelters.json') as { received: string; shelters: Shelter[] }
const holidays = read('../data/holidays.json') as Record<string, string>

const db = createClient(process.env.AMPLIFY_BACKEND_URL!, { awsCredentialsProvider: fromNodeProviderChain() })
const check = ({ error }: { error: { message: string; code?: string } | null }) => {
  if (error) throw new Error(`${error.code}: ${error.message}`)
}
const chunks = <T>(list: T[], n: number) =>
  Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n))

const shelters = file.shelters.map((s) => ({
  id: s.id, name: s.name, kind: s.kind, gu: s.gu, address: s.addr, lat: s.lat, lon: s.lon, use: s.use,
  closed_nth: (s.nth ?? []).map(([day, n]) => day * 10 + n),
  remark: s.remark ?? null, fix_source: s.fix ?? null, received_at: file.received,
}))
const hours = file.shelters.flatMap((s) =>
  s.hours.map((p) => ({
    shelter_id: s.id, days: p.d, open_min: p.o, close_min: p.c, advisory_only: !!p.a, holiday_only: !!p.h,
  })),
)

check(await db.from('shelters').delete().gte('id', 0)) // hours go with them
check(await db.from('holidays').delete().gte('day', '1970-01-01'))
check(await db.from('holidays').insert(Object.entries(holidays).map(([day, name]) => ({ day, name }))))
for (const part of chunks(shelters, 800)) check(await db.from('shelters').insert(part))
for (const part of chunks(hours, 1500)) check(await db.from('shelter_hours').insert(part))
console.log(`loaded ${shelters.length} shelters, ${hours.length} opening periods, ${Object.keys(holidays).length} holidays`)
