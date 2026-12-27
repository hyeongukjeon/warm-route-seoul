/** Loads the static data and answers planning questions away from the main thread. */
import { WalkGraph, type WalkFile } from './core/graph.ts'
import type { Shelter } from './core/hours.ts'
import { Planner, PlaceError, type Options, type Trip } from './core/planner.ts'
import type { Ask, Place, Ready, Reply } from './protocol.ts'

const FIRST = 5 * 60
const LAST = 23 * 60
const STEP = 10

const load = async (name: string) => {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${name}`)
  if (!res.ok) throw new Error(`${name}: ${res.status}`)
  return res.json()
}

type ShelterFile = { received: string; holidays: string[]; shelters: Shelter[] }
type StationFile = { stations: { name: string; en: string; lat: number; lon: number }[] }

const started = (async () => {
  const [walk, file, rail] = (await Promise.all([
    load('walk-jongno.json'),
    load('shelters.json'),
    load('stations.json'),
  ])) as [WalkFile, ShelterFile, StationFile]
  const planner = new Planner(new WalkGraph(walk), file.shelters, file.holidays)
  const reachable = (lon: number, lat: number) => {
    try {
      planner.snap(lon, lat)
      return true
    } catch {
      return false
    }
  }
  const places: Place[] = [
    ...rail.stations.map((s) => ({ ...s, group: 'station' as const })),
    ...file.shelters
      .filter((s) => s.gu === walk.gu && (s.kind === 'office' || (s.kind === 'members' && s.name.endsWith('경로당'))))
      .map((s) => ({
        name: s.name, lat: s.lat, lon: s.lon, group: s.kind === 'office' ? ('office' as const) : ('senior' as const),
      })),
  ].filter((p) => reachable(p.lon, p.lat))
  const ready: Ready = { type: 'ready', places, holidays: file.holidays, received: file.received, walkReceived: walk.received }
  postMessage(ready)
  return planner
})()

started.catch((e) => postMessage({ type: 'broken', reason: String(e) } satisfies Reply))

let key = ''
let trip: Trip | null = null

onmessage = async ({ data }: MessageEvent<Ask>) => {
  const planner = await started
  const { id, from, to, midnight, minute, ...rest } = data
  try {
    const k = [from, to].join()
    if (k !== key || !trip) {
      trip = planner.trip(from, to)
      key = k
    }
    const o: Options = { ...rest, depart: midnight + minute }
    const slots = []
    for (let m = FIRST; m <= LAST; m += STEP) slots.push({ ...trip.slot({ ...o, depart: midnight + m }), minute: m })
    postMessage({ type: 'plan', id, plan: trip.plan(o), slots } satisfies Reply)
  } catch (e) {
    key = ''
    trip = null
    postMessage({ type: 'refused', id, reason: e instanceof PlaceError && e.why !== 'cut off' ? e.why : 'error' } satisfies Reply)
  }
}
