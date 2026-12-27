import { AppView, type Box } from '../app.ts'
import { ease, type Scene } from '../kit.ts'
import { metres, PACE, planWalk, TUESDAY, walker } from '../walk.ts'

const scene: Scene = async (stage) => {
  const plan = await planWalk(TUESDAY, '15:00')
  const app = await AppView.open(stage, { width: 1200, height: 1900, setup: (a) => a.pickDay('Dec 29') })
  const map = app.where(app.find('.map'))
  const [first, second] = app.all('.way').map((e) => app.where(e))
  app.bleed()
  const [vx, vy, vw] = app.where(app.find('.verdict h2'))
  const verdict: Box = [vx, vy, vw, app.where(app.find('.verdict button'))[1] - vy - 18]
  const trim = ([x, y, w, h]: Box, bottom = y + h): Box => [x, y + 16, w, bottom - y - 16]
  const both = trim(first, second[1] + second[3])
  const short = walker(app, plan.shortest, '#0b2c49')
  const warm = walker(app, plan.warm!, '#1b6ca8', true)
  const doors = warm.ends

  return (t) => {
    app.camera([[0, 600, 316, 1.5], [3.5, 600, 316, 1.54], [4.5, 600, 845, 1.4], [18.2, 600, 845, 1.4], [22.1, 600, 838, 1.43]], t)
    app.spot([[3.7, [trim(first), map]], [12.9, [trim(second), map]], [18.2, [verdict, both]]], t)

    const minutes = ease(t, 9.24, 9.3)
    short.draw([[4.7, 0], [8.7, short.ends[0]]], t, (m) => (minutes ? `${Math.round(m / PACE / 60)} min outside` : `${metres(m)} outside`), t >= 4.5 && t < 12.9 ? 1 : 0)
    warm.draw(
      [[13.1, 0], [14.2, doors[0]], [14.7, doors[0]], [15.6, doors[1]], [16.1, doors[1]], [17.2, doors[2]], [17.6, doors[2]], [18.2, doors[3]]], t,
      (m) => `${metres(m)} outside`, t >= 12.9 && t < 18.3 ? 1 : 0,
    )
  }
}
export default scene
