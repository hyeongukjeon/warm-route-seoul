import { readFileSync } from 'node:fs'
import { Gaps, type GapFile } from '../src/core/gaps.ts'
import { WalkGraph, type WalkFile } from '../src/core/graph.ts'
import type { Shelter } from '../src/core/hours.ts'
import { Planner } from '../src/core/planner.ts'

const read = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'))

const file = read('shelters.json') as { shelters: Shelter[]; holidays: string[] }
export const shelters = file.shelters
export const holidays = new Set(file.holidays)
export const graph = new WalkGraph(read('walk-jongno.json') as WalkFile)
export const planner = new Planner(graph, shelters, holidays)
export const gaps = new Gaps(read('gaps.json') as GapFile, shelters)
export const stations = read('stations.json').stations as { name: string; en: string; lat: number; lon: number }[]
export const byName = (name: string) => shelters.find((s) => s.name === name)!
