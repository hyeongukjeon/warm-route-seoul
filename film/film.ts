/**
 * Every scene after the opening. /film/film.html?04-two-ways shows one; `seek(frame)` draws a frame of it
 * and film/capture.mjs photographs them. The words and their times come from film/cues.json (film/narrate.py).
 */
import cues from './cues.json'
import { ease, FPS, type Scene } from './kit.ts'
import { subtitles } from './subtitles.ts'

const scenes = import.meta.glob<{ default: Scene }>('./scenes/*.ts')
const name = location.search.slice(1)
const cue = cues.find((c) => c.id === name)
if (!cue) throw new Error(`no scene called "${name}"`)

const says = cue.lines.flatMap(([a, b, line]) => subtitles(String(line), Number(a) - cue.start, Number(b) - cue.start))

const el = (id: string) => document.getElementById(id)!
await Promise.all([['400 100px "Do Hyeon"', 'Aa09:%'], ['400 34px "IBM Plex Sans KR"', 'Aa'], ['600 34px "IBM Plex Sans KR"', 'Aa']].map(([f, s]) => document.fonts.load(f, s)))
const draw = await (await scenes[`./scenes/${name}.ts`]()).default(el('stage'))

async function seek(frame: number) {
  const t = frame / FPS
  await draw(t)
  el('veil').style.opacity = String(Math.max(name === '02-problem' ? 0 : 1 - ease(t, 0, 0.25), ease(t, cue!.length - 0.2, cue!.length)))
  // A subtitle stays until just before the next one, so none flashes by.
  const i = says.findLastIndex(([from]) => t >= from - 0.02)
  const until = i < 0 ? 0 : Math.min(says[i][1] + 0.6, says[i + 1]?.[0] ?? 99)
  el('says').textContent = i >= 0 && t < until ? says[i][2] : ''
  document.body.dataset.drawn = String(frame)
  return { t }
}

Object.assign(window, { seek, // from the film's own clock, so that rounding never adds up
  frames: Math.round((cue.start + cue.length) * FPS) - Math.round(cue.start * FPS) })
await seek(0)
document.body.dataset.ready = 'yes'
