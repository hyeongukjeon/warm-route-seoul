/** The walk of the story, worked out by the app's own planner, and drawn over the app's own map. */
import { WalkGraph, type WalkFile } from '../src/core/graph.ts'
import { seoulMinuteOf } from '../src/core/hours.ts'
import { Planner, type Route } from '../src/core/planner.ts'
import { SAMPLE_FROM, SAMPLE_TO } from '../src/samples.ts'
import type { AppView } from './app.ts'
import { add, get, number, path } from './kit.ts'

export const PACE = 0.7 // metres a second, the app's "older adult"
export const TUESDAY = '2026-12-29'

export async function planWalk(date: string, time: string) {
  const [walk, city] = await Promise.all([get('walk-jongno.json') as Promise<WalkFile>, get('shelters.json')])
  const planner = new Planner(new WalkGraph(walk), city.shelters, city.holidays)
  const depart = seoulMinuteOf(date, time)
  const plan = planner.trip([SAMPLE_FROM.lon, SAMPLE_FROM.lat], [SAMPLE_TO.lon, SAMPLE_TO.lat])
    .plan({ depart, limit: 600, speed: PACE, rest: 5, advisory: false })
  return { ...plan, midnight: seoulMinuteOf(date) }
}

const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))

/** Places on the app's map, read from where the app itself has put the two name tags. */
function onMap(app: AppView) {
  const [left, top] = app.where(app.find('.map'))
  const [a, b] = app.all('.map .end').map((e, i) => {
    const [, x, y] = e.style.transform.match(/translate\((-?[\d.]+)px, (-?[\d.]+)px\)/)!
    return [Number(x) + left, Number(y) + top + (i ? -6 : 6)] // the tags stand 6 px off their points
  })
  const scale = (b[1] - a[1]) / (mercator(SAMPLE_FROM.lat) - mercator(SAMPLE_TO.lat))
  return ([lon, lat]: [number, number]) => [
    (a[0] + b[0]) / 2 + ((lon - (SAMPLE_FROM.lon + SAMPLE_TO.lon) / 2) * Math.PI / 180) * scale,
    a[1] + (mercator(SAMPLE_FROM.lat) - mercator(lat)) * scale,
  ]
}

type Dot = { x: number; y: number; total: number; outside: number; stretch: number }

/** A walker who follows a route on the app's map and counts the metres since the last door. */
export function walker(app: AppView, route: Route, colour: string, numbered = false) {
  const to = onMap(app)
  const dots: Dot[] = []
  let total = 0
  route.stretches.forEach((s, stretch) => {
    let outside = 0
    for (const step of s.steps) {
      const shape = step.shape.map(to)
      const long = shape.slice(1).map((p, i) => Math.hypot(p[0] - shape[i][0], p[1] - shape[i][1]))
      const all = long.reduce((a, b) => a + b, 0) || 1
      let done = 0
      shape.forEach((p, i) => {
        if (i) done += long[i - 1]
        const part = (step.metres * done) / all
        dots.push({ x: p[0], y: p[1], total: total + part, outside: outside + (step.indoor ? 0 : part), stretch })
      })
      total += step.metres
      if (!step.indoor) outside += step.metres
    }
  })
  const svg = app.box.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'))
  svg.innerHTML = `<path fill="none" stroke="#fff" stroke-width="13" stroke-linejoin="round"/><path fill="none" stroke="${colour}" stroke-width="8" stroke-linejoin="round"/><circle r="12" fill="${colour}" stroke="#fff" stroke-width="4"/>`
  const [edge, line, head] = svg.children
  // The app's door signs again, so that the line does not run over them.
  const signs = numbered ? app.all('.map .lamp').map((e, i) => {
    const [x, y, w, h] = app.where(e)
    const sign = add(app.box, `<b class="mark">${i + 1}</b>`)
    sign.style.transform = `translate(${x + w / 2}px, ${y + h / 2}px)`
    return sign
  }) : []
  const tag = add(app.box, '<p class="count"></p>')
  /** Metres along the route at which each stretch ends. */
  const ends = route.stretches.map((_, i) => dots.findLast((d) => d.stretch === i)!.total)
  return {
    ends,
    /** `keys`: [second, metres along the route]. `say` turns the metres since the last door into words. */
    draw(keys: number[][], t: number, say: (outside: number, stretch: number) => string, show = 1) {
      for (const e of [svg, tag, ...signs]) e.style.opacity = String(show)
      if (!show) return
      const [at] = path(keys, t)
      const k = Math.max(1, dots.findIndex((d) => d.total >= at - 1e-6))
      const [p, q] = [dots[k - 1], dots[k] ?? dots[dots.length - 1]]
      const part = q.total > p.total ? Math.min(1, (at - p.total) / (q.total - p.total)) : 1
      const x = p.x + (q.x - p.x) * part
      const y = p.y + (q.y - p.y) * part
      const d = `M${[...dots.slice(0, k), { x, y }].map((o) => `${o.x.toFixed(1)} ${o.y.toFixed(1)}`).join('L')}`
      edge.setAttribute('d', d)
      line.setAttribute('d', d)
      head.setAttribute('cx', String(x))
      head.setAttribute('cy', String(y))
      const outside = q.stretch === p.stretch ? p.outside + (q.outside - p.outside) * part : p.outside
      tag.textContent = say(outside, q.stretch === p.stretch ? q.stretch : p.stretch)
      tag.style.transform = `translate(${x - 26}px, ${y}px) translate(-100%, ${-15 - 70 * (at / total)}%)` // clear of the name tags at both ends
    },
  }
}

export const metres = (n: number) => `${number(n)} m`
