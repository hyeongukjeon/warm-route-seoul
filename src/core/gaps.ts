/**
 * The gap map: on which streets of Seoul is there no open shelter within a 400 m walk?
 *
 * scripts/build_gaps.py measured the walks once and stored, for every 100 m square with a
 * street in it, the shelters within reach. What is left for the browser is to ask which of
 * those shelters are open, with the same rules as the route planner (hours.ts).
 */
import { DAY, openSpans, spanAt, type Shelter } from './hours.ts'

export type GapFile = {
  received: string
  surveyed: number
  metres: number
  /** Web Mercator metres of the north-west corner, and the size of a square. */
  grid: { left: number; top: number; size: number; width: number; height: number }
  /** [Korean, English] */
  gus: [string, string][]
  /** [index of the district, Korean, English] */
  dongs: [number, string, string][]
  /** Shelter ids; `near` holds positions in this list. */
  shelters: number[]
  /** The neighbourhood each shelter stands in. */
  home: number[]
  /** Places in the grid, row by row, as differences. */
  cells: number[]
  /** Metres of outdoor street in each square. */
  street: number[]
  dong: number[]
  count: number[]
  near: number[]
}

/** Metres of street, and how many of them have no open shelter in reach. */
export type Area = { index: number; street: number; without: number }

/** A closed place, and the metres of street that would gain a shelter if it were open. */
export type Offer = { shelter: Shelter; dong: number; metres: number }

/** What a district runs itself, so what it could decide to keep open. */
const PUBLIC = new Set(['office', 'culture'])

export class Gaps {
  readonly file: GapFile
  readonly shelters: Shelter[]
  /** Position of each square in the grid. */
  readonly at: Int32Array
  readonly gu: Uint8Array
  readonly total: number
  private start: Int32Array
  private index = new Map<number, number>()
  private reach: number[][]

  constructor(file: GapFile, shelters: Shelter[]) {
    this.file = file
    const byId = new Map(shelters.map((s) => [s.id, s]))
    this.shelters = file.shelters.map((id) => byId.get(id)!)
    this.reach = file.shelters.map(() => [])
    this.at = new Int32Array(file.cells.length)
    this.gu = new Uint8Array(file.cells.length)
    this.start = new Int32Array(file.cells.length + 1)
    let place = 0
    let total = 0
    file.cells.forEach((step, c) => {
      place += step
      this.at[c] = place
      this.index.set(place, c)
      this.gu[c] = file.dongs[file.dong[c]][0]
      this.start[c + 1] = this.start[c] + file.count[c]
      total += file.street[c]
      for (let k = this.start[c]; k < this.start[c + 1]; k++) this.reach[file.near[k]].push(c)
    })
    this.total = total
  }

  /** Which shelters are open at `t`. Unclear and members-only places never count. */
  open(t: number, holidays: Set<string>, advisory: boolean): Uint8Array {
    return Uint8Array.from(this.shelters, (s) => (s?.use === 'ok' && spanAt(s, t, holidays, advisory) ? 1 : 0))
  }

  /** The same list from an answer of the database function open_shelters. */
  openFrom(answer: Record<string, number>): Uint8Array {
    return Uint8Array.from(this.shelters, (s) => (s?.use === 'ok' && answer[s.id] !== undefined ? 1 : 0))
  }

  /** 1 for every square with an open shelter in reach. */
  lit(open: Uint8Array): Uint8Array {
    const lit = new Uint8Array(this.at.length)
    open.forEach((yes, i) => {
      if (yes) for (const c of this.reach[i]) lit[c] = 1
    })
    return lit
  }

  private sum(lit: Uint8Array, size: number, of: (c: number) => number): Area[] {
    const areas = Array.from({ length: size }, (_, index): Area => ({ index, street: 0, without: 0 }))
    for (let c = 0; c < lit.length; c++) {
      const area = areas[of(c)]
      area.street += this.file.street[c]
      if (!lit[c]) area.without += this.file.street[c]
    }
    return areas
  }

  byGu(lit: Uint8Array): Area[] {
    return this.sum(lit, this.file.gus.length, (c) => this.gu[c])
  }

  byDong(lit: Uint8Array, gu: number): Area[] {
    return this.sum(lit, this.file.dongs.length, (c) => this.file.dong[c]).filter((a) => this.file.dongs[a.index][0] === gu)
  }

  /** The share of street with an open shelter in reach, for every `step` minutes of a day. */
  day(midnight: number, step: number, holidays: Set<string>, advisory: boolean, gu: number | null): number[] {
    const slots = Math.ceil(DAY / step)
    const change = Array.from({ length: slots }, () => [] as [number, 1 | -1][])
    this.shelters.forEach((s, i) => {
      if (s?.use !== 'ok') return
      const today = midnight / DAY
      for (const [from, to] of openSpans(s, today, today, holidays, advisory)) {
        const a = Math.max(0, Math.ceil((from - midnight) / step))
        const b = Math.ceil((to - midnight) / step)
        if (a >= slots || b <= a) continue
        change[a].push([i, 1])
        if (b < slots) change[b].push([i, -1])
      }
    })
    let street = 0
    for (let c = 0; c < this.at.length; c++) if (gu === null || this.gu[c] === gu) street += this.file.street[c]
    const doors = new Int16Array(this.at.length)
    let lit = 0
    return change.map((list) => {
      for (const [i, by] of list)
        for (const c of this.reach[i]) {
          const before = doors[c]
          doors[c] += by
          if (gu !== null && this.gu[c] !== gu) continue
          if (!before && doors[c]) lit += this.file.street[c]
          else if (before && !doors[c]) lit -= this.file.street[c]
        }
      return street ? lit / street : 0
    })
  }

  /** The closed public places that would close the largest gap by opening, best first. */
  offers(open: Uint8Array, lit: Uint8Array, gu: number | null, most: number): Offer[] {
    const offers: Offer[] = []
    this.shelters.forEach((shelter, i) => {
      if (open[i] || shelter?.use !== 'ok' || !PUBLIC.has(shelter.kind)) return
      let metres = 0
      for (const c of this.reach[i]) if (!lit[c] && (gu === null || this.gu[c] === gu)) metres += this.file.street[c]
      if (metres) offers.push({ shelter, dong: this.file.home[i], metres })
    })
    return offers.sort((a, b) => b.metres - a.metres || a.shelter.id - b.shelter.id).slice(0, most)
  }

  /** The nearest square with a street, at most two squares away: a fingertip is wide, and so is a plaza. */
  square(lon: number, lat: number): number | null {
    const { left, top, size, width } = this.file.grid
    const [x, y] = mercator(lon, lat)
    const col = (x - left) / size - 0.5
    const row = (top - y) / size - 0.5
    let best: number | null = null
    let away = 2.5
    for (let r = Math.round(row) - 2; r <= Math.round(row) + 2; r++) {
      for (let q = Math.max(0, Math.round(col) - 2); q <= Math.min(width - 1, Math.round(col) + 2); q++) {
        const c = this.index.get(r * width + q)
        const d = Math.hypot(q - col, r - row)
        if (c === undefined || d >= away) continue
        best = c
        away = d
      }
    }
    return best
  }

  /** Usable shelters within reach of a square. */
  around(c: number): Shelter[] {
    return this.file.near.slice(this.start[c], this.start[c + 1]).map((i) => this.shelters[i]).filter((s) => s?.use === 'ok')
  }

  /** The middle of each district's streets. */
  centres(): [number, number][] {
    const { left, top, size, width } = this.file.grid
    const sums = this.file.gus.map(() => [0, 0, 0])
    this.at.forEach((place, c) => {
      const sum = sums[this.gu[c]]
      sum[0] += (place % width) * this.file.street[c]
      sum[1] += Math.floor(place / width) * this.file.street[c]
      sum[2] += this.file.street[c]
    })
    return sums.map(([x, y, n]) => degrees(left + (x / n + 0.5) * size, top - (y / n + 0.5) * size))
  }

  /** West, south, east, north of the whole grid or of one district. */
  bounds(gu: number | null): [number, number, number, number] {
    const { left, top, size, width, height } = this.file.grid
    let [w, n, e, s] = [0, 0, width, height]
    if (gu !== null) {
      ;[w, n, e, s] = [width, height, 0, 0]
      this.at.forEach((place, c) => {
        if (this.gu[c] !== gu) return
        const col = place % width
        const row = Math.floor(place / width)
        w = Math.min(w, col)
        e = Math.max(e, col + 1)
        n = Math.min(n, row)
        s = Math.max(s, row + 1)
      })
    }
    return [...degrees(left + w * size, top - s * size), ...degrees(left + e * size, top - n * size)]
  }
}

const R = 6378137

function mercator(lon: number, lat: number): [number, number] {
  return [(R * lon * Math.PI) / 180, R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))]
}

function degrees(x: number, y: number): [number, number] {
  return [(x / R) * (180 / Math.PI), (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * (180 / Math.PI)]
}
