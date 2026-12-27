import { add, ease, number, type Scene } from '../kit.ts'

/** Lines of the first deploy, as they stand in docs/agent-toolkit/02-first-deploy.log. */
const COMMAND = 'aws amplifygen3 deploy --prebuilt'
const LOG = ['Files uploaded in 1.1s', 'Migrations applied in 21s (1 applied)', 'Built in 0.3s', 'Deployed in 1.8s', 'Deployment succeeded! (26s)']
/** Answers compared by scripts/check_db_parity.ts. */
const COMPARED = 404_960

const scene: Scene = async (stage) => {
  const board = add(stage, `<div style="position:absolute;inset:0">
    <h2 class="sign free" style="position:absolute;left:96px;top:64px;font-size:84px">Runs on the Amplify free plan</h2>
    <div class="panel shell" style="left:96px;width:830px"><p class="typed"></p>${LOG.map((l) => `<p class="log"><b class="glow">OK</b> ${l}</p>`).join('')}</div>
    <div class="panel pair" style="left:994px;width:830px">
      <div class="sides"><p><b class="sign">Browser</b><br>works out the hours</p><p><b class="sign">Postgres</b><br>works them out again</p></div>
      <p class="sign answers"></p><p class="label">answers compared</p><p class="sign glow none">0 different</p>
    </div>
    <div class="fact" style="left:96px"><b class="sign">AI coding agent</b><br>with the Amplify skill</div>
    <div class="fact cost" style="left:994px"><b class="sign glow">$0</b><br>to run, so far</div>
  </div>`)
  const part = (s: string) => board.querySelector<HTMLElement>(s)!
  const show = (s: string, from: number, t: number) => (part(s).style.opacity = String(ease(t, from, from + 0.35)))
  const logs = [...board.querySelectorAll<HTMLElement>('.log')]
  const facts = [...board.querySelectorAll<HTMLElement>('.fact')]

  return (t) => {
    show('.free', 0.05, t)
    show('.shell', 2.2, t)
    const typed = Math.floor(COMMAND.length * Math.min(1, Math.max(0, (t - 2.5) / 1.1)))
    part('.typed').textContent = `$ ${COMMAND.slice(0, typed)}${t < 3.9 && t % 0.6 < 0.35 ? '▌' : ''}`
    logs.forEach((l, i) => (l.style.opacity = String(ease(t, 3.85 + i * 0.38, 3.95 + i * 0.38))))
    show('.pair', 6.1, t)
    show('.answers', 9.2, t)
    show('.label', 9.2, t)
    part('.answers').textContent = number(COMPARED * ease(t, 9.3, 12.4))
    show('.none', 12.85, t)
    facts.forEach((f, i) => (f.style.opacity = String(ease(t, [14.6, 18.6][i], [15, 19][i]))))
  }
}
export default scene
