import { seoulMinuteOf } from '../../src/core/hours.ts'
import { add, clock, ease, lerp, number, type Scene } from '../kit.ts'
import { loadCity, openNight } from '../night.ts'

const TUESDAY = '2026-12-29'
const KINDS: [second: number, label: string, is: (s: { kind: string; name: string }) => boolean][] = [
  [6.15, 'Community centers and public offices', (s) => s.kind === 'office'],
  [7.1, 'Bank branches', (s) => s.kind === 'bank'],
  [8.05, 'Libraries', (s) => s.name.includes('도서관')],
]

const scene: Scene = async (stage) => {
  const city = await loadCity()
  const { gaps, holidays, shelters } = city
  const midnight = seoulMinuteOf(TUESDAY)
  const night = add(stage, '<div class="night"><div class="wide"></div><canvas width="3840" height="2160"></canvas><canvas width="3840" height="2160"></canvas></div>')
  const [box, lights, top] = [...night.children] as [HTMLElement, HTMLCanvasElement, HTMLCanvasElement]
  // The same view as the last picture of the opening, so the cut goes unnoticed.
  const map = await openNight(gaps, box, lights, { left: 800, right: 360, top: 40, bottom: 70 })
  add(stage, '<div class="shade"></div>')
  const words = add(stage, `<div class="beside" style="left:96px;top:96px;width:800px">
    <div class="one" style="padding-top:120px"><h2>One yellow patch:<br>streets within a 400 m walk<br>of an open shelter</h2></div>
    <div class="two" style="position:absolute;top:0"><p class="big"></p><p style="font-size:38px">shelters on the city’s list</p>
      ${KINDS.map(([, label]) => `<p class="kind" style="margin-top:34px;width:800px"><b class="sign" style="display:inline-block;width:150px;font-size:70px"></b>${label}</p>`).join('')}</div>
    <div class="three" style="position:absolute;top:0;width:800px"><p style="font-size:38px">Tuesday</p><p class="sign hour" style="font-size:190px"></p><p class="big" style="margin-top:50px"></p><p style="font-size:38px">shelters open to anyone</p></div>
  </div>`)
  const part = (s: string) => words.querySelector<HTMLElement>(s)!
  const kinds = [...words.querySelectorAll<HTMLElement>('.kind')]
  const ink = top.getContext('2d')!

  const spots = shelters.map((s) => map.project(s.lon, s.lat))
  // Appear in a mixed but fixed order.
  const order = shelters.map((s) => ((s.id * 2654435761) >>> 0) / 4294967296)
  const lit = gaps.lit(gaps.open(midnight + 840, holidays, false))
  const inGaps = new Map(gaps.shelters.map((s, i) => [s.id, i]))
  const openAt = (m: number) => {
    const open = gaps.open(midnight + m, holidays, false)
    return shelters.map((s) => open[inGaps.get(s.id) ?? -1] === 1)
  }
  const states = new Map(Array.from({ length: 15 }, (_, i) => 950 + i * 10).map((m) => [m, openAt(m)]))
  const late = gaps.lit(gaps.open(midnight + 1430, holidays, false)) // what the opening ends with
  let painted = -1

  return (t) => {
    const bright = ease(t, 0.1, 0.9)
    const out = 1 - ease(t, 3.4, 4)
    if (bright + out !== painted) map.paint((c) => out * (late[c] ? 1 : lit[c] ? bright : 0))
    painted = bright + out
    const pull = ease(t, 0, 1.4)
    night.style.transformOrigin = '1330px 560px'
    night.style.transform = `translateY(${-62 * pull}px) scale(${lerp(1.05, 0.9, pull)})`

    const minute = Math.round(lerp(95, 109, ease(t, 13.45, 15.2))) * 10
    const open = states.get(minute)!
    const kind = KINDS.findLastIndex(([s]) => t >= s && t < 9.1)
    ink.setTransform(2, 0, 0, 2, 0, 0)
    ink.clearRect(0, 0, 1920, 1080)
    for (const front of [false, true]) {
      shelters.forEach((s, i) => {
        const seen = ease(t, 3.75 + order[i] * 1.7, 3.95 + order[i] * 1.7)
        if (!seen) return
        const on = t >= 13.4 ? open[i] : kind < 0 ? t >= 9.1 : KINDS[kind][2](s)
        if (on !== front) return
        ink.globalAlpha = seen
        ink.beginPath()
        ink.arc(spots[i].x, spots[i].y, on ? 5 : 3.4, 0, 7)
        ink.fillStyle = on ? '#ffd166' : t >= 13.4 ? '#13293d' : '#c8d6e1'
        ink.fill()
        if (on) {
          ink.lineWidth = 1.2
          ink.strokeStyle = '#0b2c49'
          ink.stroke()
        }
      })
    }
    ink.globalAlpha = 1

    part('.one').style.opacity = String(ease(t, 0.5, 1) * (1 - ease(t, 3.3, 3.6)))
    part('.two').style.opacity = String(ease(t, 3.7, 3.9) * (1 - ease(t, 12.9, 13.2)))
    part('.two .big').textContent = number(order.filter((o) => 3.75 + o * 1.7 <= t).length)
    kinds.forEach((k, i) => {
      k.style.opacity = String(ease(t, KINDS[i][0] - 0.05, KINDS[i][0] + 0.2))
      k.style.color = i === kind ? '#ffd166' : '#fff'
      k.firstElementChild!.textContent = number(shelters.filter(KINDS[i][2]).length)
    })
    part('.three').style.opacity = String(ease(t, 13.2, 13.45))
    part('.hour').textContent = clock(minute)
    part('.three .big').textContent = number(open.filter(Boolean).length)
  }
}
export default scene
