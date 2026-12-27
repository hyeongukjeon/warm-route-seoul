import { seoulMinuteOf } from '../../src/core/hours.ts'
import { SAMPLE_FROM, SAMPLE_TO } from '../../src/samples.ts'
import { encodeSent, MARK, place, routeCheck } from '../../src/share.ts'
import { AppView, type Box } from '../app.ts'
import { add, ease, path, type Scene } from '../kit.ts'
import { PACE, planWalk, TUESDAY } from '../walk.ts'

const HOME = 'the senior center'
const LINES: [number, string][] = [
  [6.06, 'When to leave'], [7.12, 'Which door to go in'], [8.58, 'When to set off again'], [9.96, 'The latest she can leave'],
]

const scene: Scene = async (stage) => {
  // The same link the send screen makes for this walk.
  const plan = await planWalk(TUESDAY, '15:00')
  const code = encodeSent({
    lang: 'en', from: place(HOME, [SAMPLE_FROM.lon, SAMPLE_FROM.lat]), to: place(SAMPLE_TO.en!, [SAMPLE_TO.lon, SAMPLE_TO.lat]),
    day: seoulMinuteOf(TUESDAY) / 1440, minute: 900, limit: 600, speed: PACE, rest: 5, advisory: false, check: routeCheck(plan.warm!),
  })

  const app = await AppView.open(stage, {
    width: 1200, height: 1000,
    setup: (a) => {
      a.pickDay('Dec 29')
      Object.defineProperty(a.page.navigator, 'share', { value: async () => {} }) // nothing leaves this computer
    },
    steps: [
      { at: 0.55, do: (a) => a.find('button', 'Send to my parent').click(), rest: 800 },
      ...[...HOME].map((_, i) => ({ at: 0.95 + i * 0.045, do: (a: AppView) => a.set(a.find('.sheet-tools input'), HOME.slice(0, i + 1)), rest: 40 })),
      { at: 2.45, do: (a) => a.find('.sheet button', 'Send as a message').click(), rest: 200 },
    ],
  })
  const send = app.where(app.find('button', 'Send to my parent'))

  const phone = await AppView.open(stage, { hash: MARK + code, width: 430, height: 2500 })
  const body = add(stage, '<div class="phone" style="left:1157px;top:16px;width:526px;height:918px"></div>')
  stage.insertBefore(body, phone.box)
  const [head, latest, door] = ['.letter h1', '.letter-note strong', '.door'].map((s) => phone.where(phone.find(s)))
  const again = phone.where(phone.find('.door .do'))
  const room = ([x, y, w, h]: Box): Box => [x - 6, y - 6, w + 12, h + 12]
  const places: Box[] = [room(head), [door[0], door[1], door[2], again[1] - door[1] - 4], room(again), room(latest)]
  const list = add(stage, `<div class="beside" style="left:150px;top:190px;width:900px">
    <h2>What she gets</h2>${LINES.map(([, l]) => `<p style="margin-top:34px;font:400 74px/1.1 'Do Hyeon'">${l}</p>`).join('')}</div>`)
  const link = add(stage, `<div style="position:absolute;inset:0;background:#0b2c49">
    <p style="position:absolute;left:0;right:0;top:300px;text-align:center;font-size:54px;white-space:nowrap"><span class="site">warm-route-seoul…/</span><b class="glow" style="font-weight:600">${MARK}${code.slice(0, 30)}…</b></p>
    <div class="part" style="left:168px;width:470px"><h2>The server gets</h2><p>a request for the page, and the times to check</p></div>
    <div class="part kept" style="left:676px;width:1080px"><h2 class="glow">Only the link holds</h2><p>where she starts and where she is going. Browsers do not send the part after #.</p></div>
  </div>`)
  const parts = [...link.querySelectorAll<HTMLElement>('.part')]
  const rows = [...list.querySelectorAll('p')]

  return async (t) => {
    await app.run(t)
    app.box.style.opacity = String(1 - ease(t, 2.7, 2.88))
    app.camera([[0, 340, 640, 1.6], [0.55, 340, 640, 1.6], [0.9, 600, 300, 1.6]], t)
    app.point([[0, send[0] + 260, send[1] + 90], [0.45, send[0] + 110, send[1] + 30], [0.75, send[0] + 110, send[1] + 30], [1.7, 420, 470], [2.4, 400, 432], [2.8, 400, 432]], t, [0.5, 2.4])

    const zoom = 1.12
    const seen = 780 // of the phone's height, in the app's pixels
    const [scroll] = path([[6.8, 0], [7.3, door[1] - 250], [9.6, door[1] - 250], [10.1, 0]], t)
    const up = 1 - ease(t, 2.95, 3.6)
    phone.box.style.opacity = body.style.opacity = String(ease(t, 2.92, 3.1))
    body.style.transform = `translateY(${up * 120}px)`
    phone.camera([[0, 215, 0, zoom]], t, [1420, 38 + up * 120 - scroll * zoom])
    phone.clip([[0, 0, scroll, 430, seen]], t)
    const now = LINES.findLastIndex(([s]) => t >= s)
    phone.spot(LINES.map(([s], i) => [s, [places[i]]]), t, 0)
    list.style.opacity = String(ease(t, 3.3, 3.8))
    rows.forEach((r, i) => {
      r.style.opacity = String(ease(t, LINES[i][0] - 0.1, LINES[i][0] + 0.15))
      r.style.color = i === now ? '#ffd166' : '#fff'
    })

    link.style.opacity = String(ease(t, 11.45, 11.7))
    parts[1].style.opacity = String(ease(t, 11.9, 12.4))
    parts[0].style.opacity = String(ease(t, 14.5, 14.9))
  }
}
export default scene
