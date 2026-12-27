import { AppView } from '../app.ts'
import { add, clock, ease, type Scene } from '../kit.ts'
import { metres, planWalk, TUESDAY } from '../walk.ts'

const LATER = 40

/** The same walk to the bank on a time axis, twice: leaving at 15:00 and forty minutes later. */
function axis(stage: HTMLElement, plan: Awaited<ReturnType<typeof planWalk>>) {
  const [center, bank] = plan.warm!.stops
  const minute = (m: number) => m - plan.midnight
  const x = (m: number) => 470 + (m - 900) * 16.6
  const shut = minute(bank.closes)
  const row = (y: number, late: number) => {
    const [a, b, c] = [center.arrive, center.leave, bank.arrive].map((m) => minute(m) + late)
    const open = c < shut
    return `<g class="row">
      <text x="96" y="${y - 12}" class="name">Leave</text><text x="96" y="${y + 46}" class="time">${clock(900 + late)}</text>
      <g class="go">
        <rect x="${x(900 + late)}" y="${y - 22}" width="${x(a) - x(900 + late)}" height="44" fill="#4c92cb"/>
        <rect x="${x(a)}" y="${y - 22}" width="${x(b) - x(a)}" height="44" fill="#ffd166"/>
        <rect x="${x(b)}" y="${y - 22}" width="${x(c) - x(b)}" height="44" fill="#4c92cb"/>
      </g>
      <g class="end">
        <path d="M${x(c)} ${y + 40}v-52a26 26 0 0 1 52 0v52z" fill="${open ? '#e3a008' : '#0b2c49'}" stroke="${open ? '#e3a008' : '#c8d6e1'}" stroke-width="4"/>
        <text x="${x(c) + 68}" y="${y - 2}" class="say">arrives ${clock(Math.floor(c))}</text>
        <text x="${x(c) + 68}" y="${y + 38}" class="say ${open ? 'yes' : ''}">${open ? 'open' : `${Math.floor(c) - shut} min too late`}</text>
      </g>
    </g>`
  }
  const board = add(stage, `<div style="position:absolute;inset:0;background:#0b2c49"><svg width="1920" height="948" viewBox="0 0 1920 948" class="axis">
    <rect x="${x(900)}" y="190" width="${x(shut) - x(900)}" height="560" fill="#164a76"/>
    <line x1="${x(shut)}" x2="${x(shut)}" y1="150" y2="750" stroke="#ffd166" stroke-width="5"/>
    <text x="${x(shut) - 18}" y="172" text-anchor="end" class="say yes">Bank branch open</text><text x="${x(shut) + 18}" y="172" class="say">closed from ${clock(shut)}</text>
    ${[900, 920, 940, 960, 980].map((m) => `<text x="${x(m)}" y="800" text-anchor="middle" class="hour">${clock(m)}</text>`).join('')}
    ${row(330, 0)}${row(590, LATER)}
    <g class="key"><rect x="470" y="852" width="34" height="24" fill="#4c92cb"/><text x="518" y="874" class="hour">walking</text><rect x="680" y="852" width="34" height="24" fill="#ffd166"/><text x="728" y="874" class="hour">resting in the community center</text></g>
  </svg></div>`)
  const rows = [...board.querySelectorAll<SVGGElement>('.row')]
  return (t: number) => {
    board.style.opacity = String(ease(t, 7.95, 8.2))
    rows.forEach((r, i) => {
      const [from, to] = i ? [9.0, 10.1] : [8.15, 8.9]
      r.style.opacity = String(ease(t, from - 0.2, from))
      const go = r.querySelector<SVGGElement>('.go')!
      const start = x(900 + i * LATER)
      go.style.clipPath = `inset(0 ${(1 - ease(t, from, to)) * 100}% 0 0)`
      go.style.transformOrigin = `${start}px 0`
      r.querySelector<SVGGElement>('.end')!.style.opacity = String(ease(t, to - 0.05, to + 0.2))
      const leaving = r.querySelectorAll<SVGTextElement>('.name, .time')
      leaving.forEach((e) => (e.style.opacity = String(1 - 0.7 * ease(t, 14.2, 14.8))))
    })
  }
}

const scene: Scene = async (stage) => {
  const plan = await planWalk(TUESDAY, '15:00')
  const at = (m: number) => (a: AppView) => a.set(a.find('.day input'), String(m))
  const app = await AppView.open(stage, {
    width: 1200, height: 1900, setup: (a) => a.pickDay('Dec 29'),
    steps: [[5.35, 910], [5.7, 920], [6.05, 930], [6.4, 940]].map(([s, m]) => ({ at: s, do: at(m), rest: 700 })),
  })
  const words = add(stage, `<div class="beside" style="left:1310px;top:250px;width:600px"><h2></h2><p class="big" style="font-size:150px"></p><p style="margin-top:20px;font-size:36px">without a break outside</p></div>`)
  const later = await planWalk(TUESDAY, '15:40')
  const drawAxis = axis(stage, plan)
  const x = (m: number) => 20 + ((m - 300) / 1090) * 587

  return async (t) => {
    await app.run(t)
    const top = app.where(app.find('.day'))[1]
    const plot = app.where(app.find('.day .plot'))[1]
    app.camera([[0, 316, top + 190, 1.78], [8, 316, top + 190, 1.84]], t, [680, 474])
    app.clip([[0, 0, top - 8, 632, 372]], t)
    const now = t < 5.35 ? 900 : t < 5.7 ? 910 : t < 6.05 ? 920 : t < 6.4 ? 930 : 940
    const hand = plot + 84
    app.point([[2.6, x(840), hand + 130], [4.4, x(904), hand], [5.2, x(904), hand], [6.45, x(945), hand], [8, x(945), hand]], t, [5.1])
    const late = now === 940
    words.style.opacity = String(late ? ease(t, 6.4, 6.6) : ease(t, 1.9, 2.3) * (1 - ease(t, 5.1, 5.35)))
    words.querySelector('h2')!.textContent = `Leave at ${late ? '15:40' : '15:00'}`
    words.querySelector('.big')!.textContent = metres(late ? later.warm!.longest : plan.warm!.longest)
    drawAxis(t)
  }
}
export default scene
