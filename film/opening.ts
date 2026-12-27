/**
 * The first ten seconds of the film: one ordinary Tuesday on the gap map.
 *
 * It asks the app's own code (src/core/gaps.ts) which streets have an open shelter, so every
 * resting state is the picture the app shows. Only the way light spreads from a door and draws
 * back into it is made for the film. Nothing here is part of the app's build.
 *
 * `seek(frame)` draws one frame; film/capture.mjs photographs all of them.
 */
import '@fontsource/do-hyeon/400.css'
import '@fontsource/ibm-plex-sans-kr/400.css'
import { seoulMinuteOf } from '../src/core/hours.ts'
import { FPS, smooth } from './kit.ts'
import { loadCity, openNight, playDay, STEP, type Pace } from './night.ts'

const DATE = '2026-12-29'
export const FRAMES = 300

/** Film seconds and the clock at that moment. The clock slows down where doors open and close. */
const PACE: Pace = [
  [0, 300], [0.35, 310], [1.55, 530], [1.75, 540], [2.9, 580], [4.5, 950], [4.7, 960], [5.7, 990], [6.4, 1070], [6.6, 1080],
  [7.5, 1110], [8.9, 1430],
]
const SAYS: [number, number, string][] = [
  [1.75, 4.55, 'Banks and public offices open.'],
  [4.7, 6.45, 'The banks close.'],
  [6.6, 7.85, 'The public offices close.'],
  [7.95, 99, 'Almost nothing opens again until 09:00.'],
]
const el = (id: string) => document.getElementById(id)!

const city = await loadCity()
const { gaps, holidays } = city
const day = gaps.day(seoulMinuteOf(DATE), STEP, holidays, false, null)
const { minute: minuteAt, light } = playDay(city, DATE, PACE)
const night = await openNight(gaps, el('map'), el('lights') as HTMLCanvasElement, { left: 800, right: 40, top: 40, bottom: 70 })
await Promise.all([document.fonts.load("100px 'Do Hyeon'", '09:%Aa'), document.fonts.load("34px 'IBM Plex Sans KR'", 'Aa©')])
await document.fonts.ready

const strip = (el('strip') as HTMLCanvasElement).getContext('2d')!

function percent(share: number): string {
  const p = share * 100
  return p < 1 ? `${Math.max(p, 0.1).toFixed(1)}%` : `${Math.round(p)}%`
}

function seek(frame: number) {
  const t = frame / FPS
  const minute = minuteAt(t)
  night.paint((c) => light(c, t))
  el('camera').style.transform = `scale(${1 + 0.05 * smooth(t / 10)})`

  const clock = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
  el('clock').innerHTML = [...clock].map((ch) => `<span${ch === ':' ? ' class="colon"' : ''}>${ch}</span>`).join('')
  el('share').querySelector('b')!.textContent = percent(day[minute / STEP]) // true for the clock beside it, while the light still travels

  // The day so far, on the same band as in the app.
  const x = (m: number) => (m / 1440) * 1320
  strip.clearRect(0, 0, 1320, 184)
  strip.fillStyle = '#1b6ca8'
  strip.globalAlpha = 0.45
  strip.fillRect(0, 0, 1320, 184)
  strip.globalAlpha = 1
  strip.fillRect(0, 0, x(minute + STEP), 184)
  strip.fillStyle = '#ffd166'
  for (let i = 0; i <= minute / STEP; i++) strip.fillRect(x(i * STEP), 184 * (1 - day[i]), x(STEP) + 1, 184 * day[i])
  strip.fillStyle = '#fff'
  strip.fillRect(x(minute + STEP) - 3, 0, 6, 184)

  el('says').innerHTML = SAYS.filter(([a, b]) => t >= a - 1e-6 && t < b)
    .map(([a, b, text]) => `<p style="opacity:${Math.min(smooth((t - a) / 0.2 + 0.15), smooth((b - t) / 0.15))}">${text}</p>`).join('')
  document.body.dataset.drawn = String(frame)
  return { t, clock, share: percent(day[minute / STEP]) }
}

Object.assign(window, { seek, frames: FRAMES })
seek(0)
document.body.dataset.ready = 'yes'
