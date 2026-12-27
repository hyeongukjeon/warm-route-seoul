import { AppView } from '../app.ts'
import type { Scene } from '../kit.ts'

const scene: Scene = async (stage) => {
  let button: [number, number, number, number] = [0, 0, 0, 0]
  const app = await AppView.open(stage, {
    width: 1200, height: 1900,
    setup: (a) => {
      a.pickDay('Jan 9')
      a.set(a.find('.day input'), '540')
    },
    steps: [
      { at: 1.8, do: (a) => a.find('.switch input').click() },
      { at: 2.2, do: (a) => { button = a.where(a.find('.verdict button', '09:50')) }, rest: 0 },
      { at: 7.0, do: (a) => a.find('.verdict button', '09:50').click() },
    ],
  })
  app.bleed()
  const [sx, sy] = app.where(app.find('.switch input'))
  return async (t) => {
    await app.run(t)
    app.camera([[0, 600, 316, 1.5], [2.6, 600, 316, 1.53], [3.4, 600, 830, 1.4], [10, 600, 822, 1.43]], t)
    const verdict = app.where(app.find('.verdict'))
    app.spot([[3.1, [verdict]], [7.1, [verdict, app.where(app.find('.map'))]]], t)
    const press = [button[0] + 150, button[1] + 30]
    if (t < 3) app.point([[0.7, 420, 470], [1.6, sx + 34, sy + 18], [2.3, sx + 34, sy + 18]], t, [1.75])
    else app.point([[5.5, 520, 960], [6.6, press[0], press[1]], [7.05, press[0], press[1]]], t, [6.95])
  }
}
export default scene
