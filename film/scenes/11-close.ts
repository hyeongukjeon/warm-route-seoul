import { add, clock, ease, lerp, type Scene } from '../kit.ts'
import { loadCity, openNight, playDay } from '../night.ts'

const scene: Scene = async (stage) => {
  const city = await loadCity()
  const day = playDay(city, '2026-12-29', [[7.1, 480], [7.7, 530], [7.9, 540], [9.2, 600]])
  const night = add(stage, '<div class="night"><div class="wide"></div><canvas width="3840" height="2160"></canvas><canvas width="3840" height="2160"></canvas></div>')
  const [box, lights, top] = [...night.children] as [HTMLElement, HTMLCanvasElement, HTMLCanvasElement]
  const map = await openNight(city.gaps, box, lights, { left: 800, right: 360, top: 40, bottom: 70 })
  const spots = city.shelters.map((s) => map.project(s.lon, s.lat))
  const ink = top.getContext('2d')!
  add(stage, '<div class="shade"></div>')
  const words = add(stage, `<div class="beside" style="left:96px;top:0;width:900px">
    <div style="position:absolute;top:230px;width:760px"><h2>Published hours only</h2><p style="margin-top:26px;font-size:42px">Nobody visited the doors for this app.<br>Call before you go.</p></div>
    <div style="position:absolute;top:300px;width:760px"><h2 style="font-size:96px">A map of places</h2></div>
    <div style="position:absolute;top:300px;width:760px"><h2 style="font-size:96px">A question of time</h2><p class="sign glow hour" style="font-size:230px;margin-top:20px"></p></div>
    <div style="position:absolute;top:170px;width:900px"><h1>Warm Route<br>Seoul</h1><p class="glow" style="margin-top:44px;font-weight:600">Made for the AWS Amplify<br>Your Ideas Competition</p>
      <p style="margin-top:44px;font-size:24px;color:#c8d6e1">Opening hours and walking network: Seoul Open Data.<br>Map: OpenFreeMap © OpenMapTiles, data from OpenStreetMap.<br>Weather: Open-Meteo.<br>Built with an AI coding agent. The voice is synthetic.</p></div>
  </div>`)
  const pages = [...words.children] as HTMLElement[]
  const TIMES = [[0.05, 4.8], [5.0, 7.0], [7.2, 9.2], [9.35, 99]]

  return (t) => {
    map.paint((c) => day.light(c, t))
    night.style.transformOrigin = '1330px 560px'
    night.style.transform = `translateY(-62px) scale(${lerp(0.9, 0.93, ease(t, 0, 13))})`
    ink.setTransform(2, 0, 0, 2, 0, 0)
    ink.clearRect(0, 0, 1920, 1080)
    ink.globalAlpha = ease(t, 5, 5.5) * (1 - ease(t, 7.2, 7.8))
    ink.fillStyle = '#c8d6e1'
    if (ink.globalAlpha) for (const p of spots) {
      ink.beginPath()
      ink.arc(p.x, p.y, 3.8, 0, 7)
      ink.fill()
    }
    pages.forEach((p, i) => (p.style.opacity = String(ease(t, TIMES[i][0], TIMES[i][0] + 0.3) * (1 - ease(t, TIMES[i][1] - 0.2, TIMES[i][1])))))
    words.querySelector('.hour')!.textContent = clock(day.minute(t))
  }
}
export default scene
