import { AppView } from '../app.ts'
import { add, clock, ease, type Scene } from '../kit.ts'

const FROM = 6 * 60
const TO = 14 * 60

const scene: Scene = async (stage) => {
  const hours = Array.from({ length: (TO - FROM) / 10 }, (_, i) => FROM + (i + 1) * 10)
  let now = FROM
  const app = await AppView.open(stage, {
    width: 1200, height: 1900,
    steps: [
      { at: 1.1, do: (a) => a.find('.pages a', 'Gap map').click(), rest: 6000 },
      { at: 1.1, do: (a) => a.pickDay('Jan 2'), rest: 500 },
      { at: 1.1, do: (a) => a.set(a.find('.gap .plot input'), String(FROM)) },
      ...hours.map((m, i) => ({ at: 3.4 + (i / hours.length) * 4.1, do: (a: AppView) => { now = m; a.set(a.find('.gap .plot input'), String(m)) }, rest: 160 })),
      { at: 7.6, do: () => {} },
    ],
  })
  const tab = app.where(app.find('.pages a', 'Gap map'))
  const words = add(stage, `<div class="beside" style="left:1130px;top:200px;width:720px"><h2>Saturday, January 2</h2>
    <p class="sign hour" style="font-size:150px"></p><p class="big" style="margin-top:40px"></p><p style="font-size:38px">of the streets have nothing open<br>within a 400 m walk</p></div>`)
  const more = add(stage, `<div class="beside" style="left:96px;top:240px;width:720px"><h2>If one more door<br>were open</h2>
    <p class="big" style="margin-top:40px;font-size:150px"></p><p style="font-size:38px">less street without a shelter,<br>from one community center</p></div>`)

  return async (t) => {
    await app.run(t)
    if (t < 2.6) {
      app.camera([[0, 600, 296, 1.6]], t)
      app.clip([[0, 0, 0, 1200, 1900]], t)
      app.point([[0, 330, 190], [0.95, tab[0] + 40, tab[1] + 24], [1.6, tab[0] + 40, tab[1] + 24]], t, [1.05])
    } else if (t < 10.85) {
      const [x, y, w] = app.where(app.find('.night-box'))
      const top = app.where(app.find('.gap-picture h2'))[1]
      app.camera([[0, x + w / 2, (top + y + 612) / 2, 1.2]], t, [500, 474])
      app.clip([[0, x - 12, top - 14, w + 24, y + 612 - top + 26]], t)
      app.point([], t)
    } else {
      const list = app.find('.offers')
      const [x, y, w, h] = app.where(list.parentElement!)
      app.camera([[10.85, x + w / 2, y + h / 2, 1.6], [15, x + w / 2, y + h / 2, 1.64]], t, [1390, 474])
      app.clip([[0, x - 22, y + 6, w + 44, h - 4]], t)
    }
    const share = t < 2.6 ? '' : app.find('.gap-picture h2').textContent!.split(' ')[0]
    words.style.opacity = String(t < 2.6 || t >= 10.85 ? 0 : ease(t, 2.7, 3.1))
    words.querySelector('.hour')!.textContent = clock(now)
    words.querySelector('.big')!.textContent = share
    more.style.opacity = String(t < 10.85 ? 0 : ease(t, 11, 11.5))
    if (t >= 10.85) more.querySelector('.big')!.textContent = app.find('.offers li > span:last-child').textContent!.split(' less')[0]
    // A short dip where the picture changes places.
    app.box.style.opacity = String(Math.min(1, Math.max(ease(t, 2.6, 2.8), 1 - ease(t, 2.45, 2.6)), Math.max(ease(t, 10.85, 11.05), 1 - ease(t, 10.7, 10.85))))
  }
}
export default scene
