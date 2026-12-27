/**
 * Finds the walk whose longest unbroken stretch outside stays under a limit, using
 * only shelters that are open at the minute you would arrive.
 *
 * The network is first boiled down to the origin, the destination and the shelters
 * between them, with the best walks between each pair. Opening hours only matter at
 * those places, so one departure time costs well under a millisecond and a whole day
 * of departure times can be drawn while the page is open.
 */
import { DAY, openSpans, openUntil, spanAt, type Shelter } from './hours.ts'
import { WalkGraph, type Step, type Walk } from './graph.ts'

/** The route may be at most this much longer than the shortest walk. */
export const MAX_DETOUR = 1.3
/** A shelter counts as reached at the nearest network point within this distance. */
export const SHELTER_REACH = 80
export const LIMIT_STEP = 50
const PLACE_REACH = 300

export type Options = {
  /** Seoul minutes, see hours.ts */
  depart: number
  /** Longest stretch outside, in metres */
  limit: number
  /** metres per second */
  speed: number
  /** minutes spent in each shelter on the route */
  rest: number
  advisory: boolean
}

export type Stop = {
  shelter: Shelter
  arrive: number
  leave: number
  opens: number
  closes: number
  away: number
  /** Would be shut, or shut too soon, without a cold-wave advisory. */
  advisoryOnly: boolean
}
export type Stretch = { metres: number; outside: number; indoor: number; steps: Step[] }
export type Route = {
  total: number
  /** Longest unbroken stretch outside, in metres */
  longest: number
  arrive: number
  stretches: Stretch[]
  stops: Stop[]
}
export type Plan = {
  shortest: Route
  /** Shortest route within the asked limit, or else within the lowest limit that has one. */
  warm: Route | null
  /** The limit the warm route was found with */
  warmLimit: number | null
}
export type Slot = { depart: number; longest: number | null; total: number | null; shortest: number }

type Arc = { to: number; total: number; outside: number }
type Label = { at: number; total: number; time: number; prev: number; walk: Walk | null }

export class PlaceError extends Error {
  readonly why: 'far' | 'same' | 'cut off'
  constructor(why: PlaceError['why']) {
    super(why)
    this.why = why
  }
}

export class Planner {
  private graph: WalkGraph
  private holidays: Set<string>
  /** Usable shelters by network node. Several can share one node. */
  private byNode = new Map<number, { shelter: Shelter; away: number }[]>()
  private shelterNodes: Set<number>
  private cache = new Map<number, Map<number, Walk[]>>()
  readonly unreachable: Shelter[] = []

  constructor(graph: WalkGraph, shelters: Shelter[], holidays: Iterable<string>) {
    this.graph = graph
    this.holidays = new Set(holidays)
    for (const shelter of shelters) {
      if (shelter.use !== 'ok') continue
      const snap = graph.nearest([shelter.lon, shelter.lat], SHELTER_REACH)
      if (!snap) {
        this.unreachable.push(shelter)
        continue
      }
      const list = this.byNode.get(snap.node) ?? []
      list.push({ shelter, away: snap.away })
      this.byNode.set(snap.node, list)
    }
    this.shelterNodes = new Set(this.byNode.keys())
  }

  snap(lon: number, lat: number): number {
    const hit = this.graph.nearest([lon, lat], PLACE_REACH)
    if (!hit) throw new PlaceError('far')
    return hit.node
  }

  /** Prepares one pair of places. Every departure time after that is cheap. */
  trip(from: [number, number], to: [number, number]): Trip {
    const a = this.snap(...from)
    const b = this.snap(...to)
    if (a === b) throw new PlaceError('same')
    const wanted = new Set(this.shelterNodes).add(a).add(b)
    const fromA = this.graph.walks(a, wanted)
    const fromB = this.graph.walks(b, wanted)
    const direct = fromA.get(b)
    if (!direct) throw new PlaceError('cut off')
    const bound = direct[0].total * MAX_DETOUR
    // Only shelters that fit inside the longest allowed route can be on it.
    const near = [...this.shelterNodes].filter(
      (n) => n !== a && n !== b && (fromA.get(n)?.[0].total ?? Infinity) + (fromB.get(n)?.[0].total ?? Infinity) <= bound,
    )
    const nodes = [a, b, ...near]
    const index = new Map(nodes.map((n, i) => [n, i]))
    const arcs = nodes.map((n, i): Arc[] => {
      if (i === 1) return []
      const walks = i === 0 ? fromA : this.between(n)
      const list: Arc[] = []
      for (const [m, options] of walks) {
        const to = index.get(m)
        if (to === undefined || to === 0 || to === i) continue
        for (const w of options) if (w.total <= bound) list.push({ to, ...w })
      }
      if (i > 1) for (const w of fromB.get(n) ?? []) if (w.total <= bound) list.push({ to: 1, ...w })
      return list
    })
    const places = nodes.map((n) => this.byNode.get(n) ?? [])
    return new Trip(this.graph, this.holidays, this.byNode, nodes, places, arcs, direct[0], bound)
  }

  private between(node: number): Map<number, Walk[]> {
    let hit = this.cache.get(node)
    if (!hit) {
      hit = this.graph.walks(node, this.shelterNodes)
      this.cache.set(node, hit)
    }
    return hit
  }
}

export class Trip {
  private graph: WalkGraph
  private holidays: Set<string>
  private byNode: Map<number, { shelter: Shelter; away: number }[]>
  private nodes: number[]
  private places: { shelter: Shelter; away: number }[][]
  private arcs: Arc[][]
  private direct: Walk
  private bound: number
  private directSteps: Step[]
  private spans = new Map<string, [number, number][][]>()

  constructor(
    graph: WalkGraph,
    holidays: Set<string>,
    byNode: Map<number, { shelter: Shelter; away: number }[]>,
    nodes: number[],
    places: { shelter: Shelter; away: number }[][],
    arcs: Arc[][],
    direct: Walk,
    bound: number,
  ) {
    this.graph = graph
    this.holidays = holidays
    this.byNode = byNode
    this.nodes = nodes
    this.places = places
    this.arcs = arcs
    this.direct = direct
    this.bound = bound
    this.directSteps = graph.trace(nodes[0], nodes[1], direct)
  }

  /** Latest closing time among the shelters at place i that are open at t. */
  private closes(i: number, t: number, advisory: boolean): number | null {
    const day = Math.floor(t / DAY)
    const key = `${day}${advisory}`
    let table = this.spans.get(key)
    if (!table) {
      table = this.places.map((list) =>
        list.flatMap(({ shelter }) => openSpans(shelter, day, day + 1, this.holidays, advisory)),
      )
      this.spans.set(key, table)
    }
    let best: number | null = null
    for (const [from, to] of table[i]) if (from <= t && t < to && (best === null || to > best)) best = to
    return best
  }

  /** Shortest route whose stretches all stay within `limit`. Never wanders to kill time. */
  private search(o: Options, limit: number): Label[] | null {
    const labels: Label[] = [{ at: 0, total: 0, time: o.depart, prev: -1, walk: null }]
    const open = [0]
    const earliest = new Float64Array(this.nodes.length).fill(Infinity)
    while (open.length) {
      let pick = 0
      for (let i = 1; i < open.length; i++) if (labels[open[i]].total < labels[open[pick]].total) pick = i
      const id = open[pick]
      open[pick] = open[open.length - 1]
      open.pop()
      const l = labels[id]
      if (l.time >= earliest[l.at] - 1e-9) continue
      earliest[l.at] = l.time
      if (l.at === 1) {
        const chain: Label[] = []
        for (let k = id; k >= 0; k = labels[k].prev) chain.push(labels[k])
        return chain.reverse()
      }
      for (const arc of this.arcs[l.at]) {
        const total = l.total + arc.total
        if (arc.outside > limit || total > this.bound) continue
        const arrive = l.time + arc.total / o.speed / 60
        let leave = arrive
        if (arc.to !== 1) {
          const closes = this.closes(arc.to, arrive, o.advisory)
          leave = arrive + o.rest
          if (closes === null || leave > closes) continue
        }
        if (leave >= earliest[arc.to] - 1e-9) continue
        open.push(labels.push({ at: arc.to, total, time: leave, prev: id, walk: arc }) - 1)
      }
    }
    return null
  }

  /** Longest stretch outside on the shortest walk, counting open shelters it happens to pass. */
  private shortestStretches(o: Options): { stretches: Stretch[]; stops: Stop[]; longest: number; arrive: number } {
    const stretches: Stretch[] = []
    const stops: Stop[] = []
    let steps: Step[] = []
    let time = o.depart
    const end = this.nodes[1]
    for (const step of this.directSteps) {
      steps.push(step)
      time += step.metres / o.speed / 60
      const stop = step.to === end ? null : this.stopAt(step.to, time, o)
      if (!stop) continue
      stretches.push(stretch(steps))
      stops.push(stop)
      steps = []
      time = stop.leave
    }
    stretches.push(stretch(steps))
    return { stretches, stops, longest: Math.max(...stretches.map((s) => s.outside)), arrive: time }
  }

  private stopAt(node: number, arrive: number, o: Options): Stop | null {
    let best: Stop | null = null
    for (const { shelter, away } of this.byNode.get(node) ?? []) {
      const span = spanAt(shelter, arrive, this.holidays, o.advisory)
      const leave = arrive + o.rest
      if (!span || leave > span[1] || (best && span[1] <= best.closes)) continue
      const advisoryOnly = o.advisory && (openUntil(shelter, arrive, this.holidays, false) ?? 0) < leave
      best = { shelter, arrive, leave, opens: span[0], closes: span[1], away, advisoryOnly }
    }
    return best
  }

  shortest(o: Options): Route {
    return { total: this.direct.total, ...this.shortestStretches(o) }
  }

  /** Lowest limit, in steps of 50 m, that has a route and beats the shortest walk. */
  private lowest(o: Options, longest: number): { limit: number; chain: Label[] } | null {
    let low = 1
    let high = Math.ceil(longest / LIMIT_STEP) - 1
    let best: { limit: number; chain: Label[] } | null = null
    while (low <= high) {
      const mid = (low + high) >> 1
      const chain = this.search(o, mid * LIMIT_STEP)
      if (chain) {
        best = { limit: mid * LIMIT_STEP, chain }
        high = mid - 1
      } else low = mid + 1
    }
    return best
  }

  plan(o: Options): Plan {
    const shortest = this.shortest(o)
    let found: { limit: number; chain: Label[] } | null = null
    if (o.limit < shortest.longest) {
      const chain = this.search(o, o.limit)
      found = chain ? { limit: o.limit, chain } : this.lowest(o, shortest.longest)
    } else found = this.lowest(o, shortest.longest)
    const warm = found && this.route(found.chain, o)
    if (!warm || warm.longest >= shortest.longest) return { shortest, warm: null, warmLimit: null }
    return { shortest, warm, warmLimit: found!.limit }
  }

  /** The lowest longest-stretch for one departure time, for the departure strip. */
  slot(o: Options): Slot {
    const shortest = this.shortestStretches(o).longest
    const found = this.lowest(o, shortest)
    const total = found ? found.chain[found.chain.length - 1].total : null
    const longest = found ? Math.max(...found.chain.map((l) => l.walk?.outside ?? 0)) : null
    const better = longest !== null && longest < shortest
    return { depart: o.depart, longest: better ? longest : null, total: better ? total : null, shortest }
  }

  private route(chain: Label[], o: Options): Route {
    const stretches: Stretch[] = []
    const stops: Stop[] = []
    let time = o.depart
    for (let k = 1; k < chain.length; k++) {
      const { at, walk } = chain[k]
      const steps = this.graph.trace(this.nodes[chain[k - 1].at], this.nodes[at], walk!)
      stretches.push(stretch(steps))
      time += walk!.total / o.speed / 60
      if (at === 1) break
      const stop = this.stopAt(this.nodes[at], time, o)!
      stops.push(stop)
      time = stop.leave
    }
    const end = chain[chain.length - 1]
    return { total: end.total, longest: Math.max(...stretches.map((s) => s.outside)), arrive: time, stretches, stops }
  }
}

function stretch(steps: Step[]): Stretch {
  let metres = 0
  let indoor = 0
  for (const s of steps) {
    metres += s.metres
    if (s.indoor) indoor += s.metres
  }
  return { metres, outside: metres - indoor, indoor, steps }
}

/**
 * How far the departure can slip, in minutes, before a door on this route is shut:
 * `late` until one has closed, `early` until one has not opened yet.
 */
export function margins(route: Route): { late: { minutes: number; stop: Stop }; early: { minutes: number; stop: Stop } } | null {
  if (!route.stops.length) return null
  const least = (of: (s: Stop) => number) =>
    route.stops.map((stop) => ({ minutes: of(stop), stop })).reduce((a, b) => (b.minutes < a.minutes ? b : a))
  return { late: least((s) => s.closes - s.leave), early: least((s) => s.arrive - s.opens) }
}
