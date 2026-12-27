/** The walking network: loading, snapping and walks between two points. */

export type WalkFile = {
  received: string
  surveyed: number
  gu: string
  nodes: number[]
  links: number[][]
}

/** total: metres walked. outside: the part of it that is not marked as inside a building. */
export type Walk = { total: number; outside: number }
export type Point = [lon: number, lat: number]

const EPS = 1e-6

export function metres(a: Point, b: Point): number {
  const k = Math.PI / 180
  const x = (b[0] - a[0]) * k * Math.cos(((a[1] + b[1]) / 2) * k)
  const y = (b[1] - a[1]) * k
  return Math.hypot(x, y) * 6371008.8
}

class Heap {
  private key: number[] = []
  private val: number[] = []
  get size() {
    return this.key.length
  }
  push(k: number, v: number) {
    const { key, val } = this
    let i = key.length
    key.push(k)
    val.push(v)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (key[p] <= k) break
      key[i] = key[p]
      val[i] = val[p]
      i = p
    }
    key[i] = k
    val[i] = v
  }
  pop(): number {
    const { key, val } = this
    const top = val[0]
    const k = key.pop()!
    const v = val.pop()!
    const n = key.length
    if (n > 0) {
      let i = 0
      for (;;) {
        let c = 2 * i + 1
        if (c >= n) break
        if (c + 1 < n && key[c + 1] < key[c]) c++
        if (key[c] >= k) break
        key[i] = key[c]
        val[i] = val[c]
        i = c
      }
      key[i] = k
      val[i] = v
    }
    return top
  }
}

export class WalkGraph {
  readonly count: number
  readonly points: Point[] = []
  private head: Int32Array
  private to: Int32Array
  private via: Int32Array
  private length: Float64Array
  private indoor: Uint8Array
  private links: number[][]

  constructor(file: WalkFile) {
    const n = file.nodes.length / 2
    this.count = n
    let x = 0
    let y = 0
    for (let i = 0; i < n; i++) {
      x += file.nodes[2 * i]
      y += file.nodes[2 * i + 1]
      this.points.push([x / 1e6, y / 1e6])
    }
    const m = file.links.length
    this.links = file.links
    this.length = new Float64Array(m)
    this.indoor = new Uint8Array(m)
    this.head = new Int32Array(n + 1)
    this.to = new Int32Array(2 * m)
    this.via = new Int32Array(2 * m)
    for (const [a, b] of file.links) {
      this.head[a + 1]++
      this.head[b + 1]++
    }
    for (let i = 0; i < n; i++) this.head[i + 1] += this.head[i]
    const at = this.head.slice()
    file.links.forEach(([a, b, dm, indoor], l) => {
      this.length[l] = dm / 10
      this.indoor[l] = indoor
      this.to[at[a]] = b
      this.via[at[a]++] = l
      this.to[at[b]] = a
      this.via[at[b]++] = l
    })
  }

  nearest(p: Point, within: number): { node: number; away: number } | null {
    let node = -1
    let away = within
    for (let i = 0; i < this.count; i++) {
      const q = this.points[i]
      if (Math.abs(q[1] - p[1]) * 110000 > away) continue
      const d = metres(p, q)
      if (d <= away) {
        away = d
        node = i
      }
    }
    return node < 0 ? null : { node, away }
  }

  /**
   * Best walks from one node. A walk is kept when no other walk is both shorter and
   * less outside, so a place can have more than one. `visit` sees them by length.
   */
  private explore(
    from: number,
    limit: number,
    visit: (node: number, label: number) => void,
    done: (node: number, total: number) => boolean = () => false,
  ) {
    const node = [from]
    const total = [0]
    const outside = [0]
    const parent = [-1]
    const link = [-1]
    const least = new Float64Array(this.count).fill(Infinity)
    const heap = new Heap()
    heap.push(0, 0)
    const read = { node, total, outside, parent, link }
    while (heap.size) {
      const l = heap.pop()
      const u = node[l]
      if (outside[l] >= least[u] - EPS) continue
      least[u] = outside[l]
      visit(u, l)
      if (done(u, total[l])) break
      for (let e = this.head[u]; e < this.head[u + 1]; e++) {
        const v = this.to[e]
        const w = this.via[e]
        const t = total[l] + this.length[w]
        const o = outside[l] + (this.indoor[w] ? 0 : this.length[w])
        if (t > limit || o >= least[v] - EPS) continue
        node.push(v)
        total.push(t)
        outside.push(o)
        parent.push(l)
        link.push(w)
        heap.push(t, node.length - 1)
      }
    }
    return read
  }

  /** Every kept walk from `from` to each of the wanted nodes. */
  walks(from: number, wanted: Set<number>, limit = Infinity): Map<number, Walk[]> {
    const found: [number, number][] = []
    const read = this.explore(from, limit, (n, l) => {
      if (wanted.has(n)) found.push([n, l])
    })
    const result = new Map<number, Walk[]>()
    for (const [n, l] of found) {
      const walk = { total: read.total[l], outside: read.outside[l] }
      const list = result.get(n)
      if (list) list.push(walk)
      else result.set(n, [walk])
    }
    return result
  }

  /** The steps of one walk found by `walks`: each link with its shape. */
  trace(from: number, to: number, walk: Walk): Step[] {
    let hit = -1
    const read = this.explore(
      from,
      walk.total + 1,
      (n, l) => {
        if (n === to) hit = l
      },
      (n, total) => n === to && Math.abs(total - walk.total) < 0.01,
    )
    const steps: Step[] = []
    for (let l = hit; l > 0; l = read.parent[l]) {
      const w = read.link[l]
      const a = read.node[read.parent[l]]
      const b = read.node[l]
      steps.push({ from: a, to: b, metres: this.length[w], indoor: this.indoor[w] === 1, shape: this.shape(w, a) })
    }
    return steps.reverse()
  }

  private shape(link: number, start: number): Point[] {
    const raw = this.links[link]
    const [a, b] = raw
    const origin = this.points[a]
    let x = Math.round(origin[0] * 1e6)
    let y = Math.round(origin[1] * 1e6)
    const line: Point[] = [origin]
    for (let i = 4; i < raw.length; i += 2) {
      x += raw[i]
      y += raw[i + 1]
      line.push([x / 1e6, y / 1e6])
    }
    line.push(this.points[b])
    return start === a ? line : line.reverse()
  }
}

export type Step = { from: number; to: number; metres: number; indoor: boolean; shape: Point[] }
