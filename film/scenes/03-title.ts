import { AppView } from '../app.ts'
import { add, ease, type Scene } from '../kit.ts'

const scene: Scene = async (stage) => {
  const app = await AppView.open(stage, { width: 1200, height: 1900, setup: (a) => a.pickDay('Dec 29') })
  const words = add(stage, `<div class="beside" style="left:96px;top:236px;width:860px">
    <h1>Warm Route<br>Seoul</h1>
    <p style="margin-top:34px;font-size:40px">Walks past doors that are open<br>when you get there</p>
    <p class="glow" style="margin-top:54px;font-size:34px;font-weight:600">Made for the AWS Amplify<br>Your Ideas Competition</p>
  </div>`)
  const made = words.lastElementChild as HTMLElement
  return (t) => {
    const up = 1 - ease(t, 0, 0.9)
    app.camera([[0, 600, 560, 0.74], [6.2, 600, 640, 0.74]], t, [1420, 474 + up * 90])
    app.clip([[0, 0, 0, 1200, 1320]], t)
    made.style.opacity = String(ease(t, 2.2, 2.7))
  }
}
export default scene
