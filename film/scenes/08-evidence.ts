import results from '../../docs/evaluation.json'
import { add, ease, number, type Scene } from '../kit.ts'

const COLUMNS = 50
const ROWS = 40
const GAP = 21.4

/** Share of the 2,000 walks that stay under 800 m, from the test in scripts/evaluate.ts. */
const share = (time: string, route: 0 | 1) => results.find((r) => r.time === time && !r.advisory)!.within['800'][route]
const STATES: [second: number, hour: string, way: string, percent: number][] = [
  [5.35, 'Tuesday 10:00', 'Shortest walk', share('Tue 10:00', 0)],
  [10.75, 'Tuesday 10:00', 'Warm route', share('Tue 10:00', 1)],
  [13.1, 'Tuesday 19:00', 'Warm route', share('Tue 19:00', 1)],
]

const scene: Scene = async (stage) => {
  const canvas = add<HTMLCanvasElement>(stage, '<canvas width="3840" height="1896" style="position:absolute;inset:0;width:1920px;height:948px"></canvas>')
  const ink = canvas.getContext('2d')!
  const words = add(stage, `<div class="beside" style="left:1220px;top:190px;width:690px"><h2></h2><p class="way" style="font:400 50px/1.3 'Do Hyeon'"></p>
    <p class="big" style="margin-top:44px;font-size:230px"></p><p class="what" style="margin-top:14px;font-size:38px"></p></div>`)
  const part = (s: string) => words.querySelector<HTMLElement>(s)!
  const walks = COLUMNS * ROWS

  return (t) => {
    const now = STATES.findLastIndex(([s]) => t >= s)
    const shown = Math.round(walks * ease(t, 0.15, 3.6))
    ink.setTransform(2, 0, 0, 2, 0, 0)
    ink.clearRect(0, 0, 1920, 948)
    for (let i = 0; i < shown; i++) {
      const x = 96 + Math.floor(i / ROWS) * GAP
      // Fills column by column from the left, so it reads like a bar.
      const lit = STATES.reduce((v, [s, , , percent]) => {
        const from = s + (i / walks) * 0.9
        return i < (percent / 100) * walks ? Math.max(v, ease(t, from, from + 0.25)) : Math.min(v, 1 - ease(t, from, from + 0.25))
      }, 0)
      ink.beginPath()
      ink.arc(x + 8, 60 + (i % ROWS) * GAP, 7.6, 0, 7)
      ink.fillStyle = '#2b6196'
      ink.fill()
      if (lit) {
        ink.globalAlpha = lit
        ink.fillStyle = '#ffd166'
        ink.fill()
        ink.globalAlpha = 1
      }
    }
    const since = now < 0 ? 0.1 : STATES[now][0]
    words.style.opacity = String(ease(t, since, since + 0.3))
    part('h2').textContent = now < 0 ? 'Random walks in Jongno,' : STATES[now][1]
    part('.way').textContent = now < 0 ? 'the old center of Seoul' : STATES[now][2]
    part('.big').textContent = now < 0 ? number(shown) : `${Math.round(STATES[now][3])}%`
    part('.what').innerHTML = now < 0 ? 'One dot is one walk of<br>0.8 to 2 km in a straight line' : 'of the walks keep the longest<br>stretch outside within 800 m'
  }
}
export default scene
