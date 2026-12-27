/** The city at night, drawn from the app's own answers: which streets have an open shelter within a 400 m walk. */
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Gaps, type GapFile } from '../src/core/gaps.ts'
import { seoulMinuteOf, type Shelter } from '../src/core/hours.ts'
import { get, smooth } from './kit.ts'

maplibregl.setWorkerUrl(workerUrl)

export const STEP = 10
/** Seconds for light to cross 400 m, and for one square to change. */
const SPREAD = 0.45
const FADE = 0.25
/** Six pixels to a square, so the squares stay even when the picture is scaled. */
const SIDE = 6
const R = 6378137

export async function loadCity() {
  const [city, file] = await Promise.all([get('shelters.json'), get('gaps.json') as Promise<GapFile>])
  return { shelters: city.shelters as Shelter[], holidays: new Set<string>(city.holidays), gaps: new Gaps(file, city.shelters as Shelter[]) }
}
export type City = Awaited<ReturnType<typeof loadCity>>

/** Film seconds and the minute of the day at that moment. */
export type Pace = [second: number, minute: number][]

function follow(pace: Pace, x: number, from: 0 | 1): number {
  const to = from === 0 ? 1 : 0
  if (x <= pace[0][from]) return pace[0][to]
  for (let i = 1; i < pace.length; i++) {
    if (x <= pace[i][from]) {
      const [a, b] = [pace[i - 1], pace[i]]
      return a[to] + ((x - a[from]) / (b[from] - a[from])) * (b[to] - a[to])
    }
  }
  return pace[pace.length - 1][to]
}

/**
 * Part of one day. Every resting state is the picture the app shows;
 * only the way light spreads from a door and draws back into it is made for the film.
 */
export function playDay({ gaps, holidays }: City, date: string, pace: Pace) {
  const { width, left, top, size } = gaps.file.grid
  const { count, near: list } = gaps.file
  const midnight = seoulMinuteOf(date)
  const spots = gaps.shelters.map((s) => [
    ((R * s.lon * Math.PI) / 180 - left) / size - 0.5,
    (top - R * Math.log(Math.tan(Math.PI / 4 + (s.lat * Math.PI) / 360))) / size - 0.5,
  ])
  const first = new Int32Array(count.length)
  for (let c = 1; c < first.length; c++) first[c] = first[c - 1] + count[c - 1]

  /** Each square: when its light starts to change, and to what. */
  const turns: { at: number; on: boolean }[][] = count.map(() => [])
  let open = gaps.open(midnight + pace[0][1], holidays, false)
  let lit = gaps.lit(open)
  lit.forEach((v, c) => { if (v) turns[c].push({ at: -9, on: true }) })
  for (let m = pace[0][1] + STEP; m <= pace[pace.length - 1][1]; m += STEP) {
    const nextOpen = gaps.open(midnight + m, holidays, false)
    const nextLit = gaps.lit(nextOpen)
    const at = follow(pace, m, 1)
    for (let c = 0; c < lit.length; c++) {
      if (lit[c] === nextLit[c]) continue
      const on = nextLit[c] === 1
      let near = Infinity
      for (let k = first[c]; k < first[c] + count[c]; k++) {
        const i = list[k]
        if (!(on ? nextOpen : open)[i]) continue
        near = Math.min(near, Math.hypot(spots[i][0] - (gaps.at[c] % width), spots[i][1] - Math.floor(gaps.at[c] / width)))
      }
      const far = Math.min(1, near / 4)
      turns[c].push({ at: at + SPREAD * (on ? far : 1 - far), on })
    }
    open = nextOpen
    lit = nextLit
  }
  return {
    minute: (t: number) => Math.floor(follow(pace, t, 0) / STEP + 1e-6) * STEP,
    light(c: number, t: number) {
      let v = 0
      for (const turn of turns[c]) {
        if (turn.at > t) break
        const k = smooth((t - turn.at) / FADE)
        v = turn.on ? Math.max(v, k) : Math.min(v, 1 - k)
      }
      return v
    },
  }
}

/** The dark map, in the app's own style and without names, with the lights on a canvas above it. */
export async function openNight(gaps: Gaps, box: HTMLElement, canvas: HTMLCanvasElement, padding: maplibregl.PaddingOptions) {
  const map = new maplibregl.Map({
    container: box, style: 'https://tiles.openfreemap.org/styles/fiord', interactive: false, attributionControl: false,
    pixelRatio: 2, fadeDuration: 0, canvasContextAttributes: { preserveDrawingBuffer: true },
    bounds: gaps.bounds(null), fitBoundsOptions: { padding },
  })
  // `box` may be wider than the picture: the view stays the same while the map goes on past its edge.
  await new Promise<void>((done) => map.once('load', () => {
    for (const l of map.getStyle().layers) if (l.type === 'symbol') map.setLayoutProperty(l.id, 'visibility', 'none')
    map.addLayer({ id: 'night', type: 'background', paint: { 'background-color': '#0b2c49', 'background-opacity': 0.6 } })
    map.once('idle', () => done())
  }))
  const { width, height } = gaps.file.grid
  const [w, s, e, n] = gaps.bounds(null)
  const nw = map.project([w, n])
  const se = map.project([e, s])
  const sheet = new OffscreenCanvas(width * SIDE, height * SIDE)
  const ink = sheet.getContext('2d')!
  const glow = new OffscreenCanvas(width, height)
  const glowInk = glow.getContext('2d')!
  const lights = canvas.getContext('2d')!

  return {
    lights,
    project: (lon: number, lat: number) => map.project([lon, lat]),
    /** `light` says how bright each square is, from 0 to 1. */
    paint(light: (square: number) => number, strength = 1) {
      const image = ink.createImageData(width * SIDE, height * SIDE)
      const pixels = new Uint32Array(image.data.buffer)
      const soft = glowInk.createImageData(width, height)
      gaps.at.forEach((place, c) => {
        const v = light(c)
        const mix = (a: number, b: number) => Math.round(a + (b - a) * v)
        // cold #2b6196, darker than in the app so that night looks like night, to lamp #ffd166
        const colour = ((255 << 24) | (mix(150, 102) << 16) | (mix(97, 209) << 8) | mix(43, 255)) >>> 0
        const corner = Math.floor(place / width) * SIDE * width * SIDE + (place % width) * SIDE
        for (let y = 0; y < SIDE; y++) pixels.fill(colour, corner + y * width * SIDE, corner + y * width * SIDE + SIDE)
        soft.data.set([255, 190, 80, Math.round(v * 255)], place * 4)
      })
      ink.putImageData(image, 0, 0)
      glowInk.putImageData(soft, 0, 0)
      lights.setTransform(2, 0, 0, 2, 0, 0)
      lights.clearRect(0, 0, 1920, 1080)
      lights.imageSmoothingQuality = 'high'
      lights.globalAlpha = 0.45 * strength
      lights.filter = 'blur(22px)'
      lights.drawImage(glow, nw.x, nw.y, se.x - nw.x, se.y - nw.y)
      lights.filter = 'none'
      lights.globalAlpha = strength
      lights.drawImage(sheet, nw.x, nw.y, se.x - nw.x, se.y - nw.y)
      lights.globalAlpha = 1
    },
  }
}
