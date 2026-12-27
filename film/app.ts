/** Films the real app: it runs in a frame of its own, and steps press its real controls at given seconds. */
import { add, ease, path, TALL, WIDE } from './kit.ts'

/** x, y, width, height in the app's own pixels */
export type Box = [number, number, number, number]
export type Step = { at: number; do: (app: AppView) => void; /** ms for the app to answer */ rest?: number }

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export class AppView {
  readonly box: HTMLElement
  readonly page: Window & typeof globalThis
  private next = 0
  private steps: Step[]
  private hand: HTMLElement
  private press: HTMLElement
  private shades: SVGPathElement[]
  private zoom = 1

  private constructor(box: HTMLElement, frame: HTMLIFrameElement, steps: Step[]) {
    this.box = box
    this.page = frame.contentWindow as Window & typeof globalThis
    this.steps = steps
    const svg = box.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'))
    svg.innerHTML = '<path fill="#0b2c49" fill-rule="evenodd"/>'.repeat(2)
    this.shades = [...svg.children] as SVGPathElement[]
    this.press = add(box, '<i class="press"></i>')
    this.hand = add(box, '<svg class="hand" viewBox="0 0 26 38"><path d="M2 2v29l7-6 5 11 6-3-5-10h9z" fill="#fff" stroke="#13293d" stroke-width="2.5" stroke-linejoin="round"/></svg>')
    this.point([], 0)
  }

  /** Lets the page run on to both sides, as it does in a wide window. */
  bleed() {
    const [, , , h] = this.where(this.find('header'))
    const page = `linear-gradient(#0f3a5f ${h}px, #fff ${h}px)`
    // Two pixels over the page itself, or a white seam shows at its edge.
    for (const side of ['right', 'left']) {
      this.box.firstElementChild!.after(add(this.box, `<i class="bleed" style="${side}:calc(100% - 2px);background:${page}"></i>`))
    }
  }

  /** `setup` runs once before filming, to choose the day and hour the scene starts with. */
  static async open(stage: HTMLElement, o: { hash?: string; width: number; height: number; setup?: (app: AppView) => void; steps?: Step[] }) {
    const box = add(stage, `<div class="app" style="width:${o.width}px;height:${o.height}px"><iframe src="/index.html${o.hash ?? ''}"></iframe></div>`)
    const frame = box.firstElementChild as HTMLIFrameElement
    await new Promise((r) => (frame.onload = r))
    const app = new AppView(box, frame, o.steps ?? [])
    for (let i = 0; i < 100 && !app.all('.answer, .gap, .road').length; i++) await wait(100)
    await wait(1500)
    o.setup?.(app)
    await wait(3000) // the planner, the map and the check against the server
    return app
  }

  all(what: string) {
    return [...this.page.document.querySelectorAll<HTMLElement>(what)]
  }

  /** The element that carries these words. */
  find(what: string, text = '') {
    const hit = this.all(what).find((e) => e.textContent!.includes(text))
    if (!hit) throw new Error(`the app shows no ${what} with "${text}"`)
    return hit
  }

  /** Where an element is, in the app's own pixels: x, y, width, height. */
  where(e: HTMLElement): Box {
    const r = e.getBoundingClientRect()
    return [r.left, r.top, r.width, r.height]
  }

  /** Changes a control the way a person's hand would, so React hears it. */
  set(e: HTMLElement, value: string) {
    const kind = e.tagName === 'SELECT' ? this.page.HTMLSelectElement : this.page.HTMLInputElement
    Object.getOwnPropertyDescriptor(kind.prototype, 'value')!.set!.call(e, value)
    e.dispatchEvent(new this.page.Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
  }

  pickDay(text: string) {
    const select = this.find('.ask select') as HTMLSelectElement
    this.set(select, [...select.options].find((o) => o.textContent!.includes(text))!.value)
  }

  /** Does every step due by `t`, in order, and gives the app time to answer. */
  async run(t: number) {
    while (this.next < this.steps.length && this.steps[this.next].at <= t + 1e-6) {
      const step = this.steps[this.next++]
      step.do(this)
      await wait(step.rest ?? 1500)
    }
  }

  /** Puts the app's point (x, y) in the middle of the picture. Keys: [second, x, y, zoom]. */
  camera(keys: number[][], t: number, middle: [number, number] = [WIDE / 2, TALL / 2]) {
    const [x, y, zoom] = path(keys, t)
    this.zoom = zoom
    this.box.style.transform = `translate(${middle[0] - x * zoom}px, ${middle[1] - y * zoom}px) scale(${zoom})`
  }

  /** Shows only this part of the app, like a card. Keys: [second, x, y, width, height]. */
  clip(keys: number[][], t: number) {
    const [x, y, w, h] = path(keys, t)
    this.box.style.clipPath = `inset(${y}px ${this.box.offsetWidth - x - w}px ${this.box.offsetHeight - y - h}px ${x}px round ${14 / this.zoom}px)`
  }

  /** The pointer. Keys: [second, x, y]; it is hidden outside them. */
  point(keys: number[][], t: number, presses: number[] = []) {
    const on = keys.length > 0 && t >= keys[0][0] && t <= keys[keys.length - 1][0] + 0.5
    this.hand.style.opacity = on ? '1' : '0'
    this.press.style.opacity = '0'
    if (!on) return
    const [x, y] = path(keys, t)
    const size = 1.9 / this.zoom
    const hit = presses.find((p) => t >= p - 0.12 && t < p + 0.5)
    this.hand.style.transform = `translate(${x}px, ${y}px) scale(${size * (hit !== undefined && t < hit + 0.12 ? 0.86 : 1)})`
    if (hit !== undefined && t >= hit) {
      const k = ease(t, hit, hit + 0.5)
      this.press.style.opacity = String(1 - k)
      this.press.style.transform = `translate(${x}px, ${y}px) scale(${size * (0.4 + k)})`
    }
  }

  /** Darkens everything but these places. Each set fades into the next. Keys: [second, places]. */
  spot(keys: [number, Box[]][], t: number, margin = 8) {
    const [w, h] = [this.box.offsetWidth, this.box.offsetHeight]
    const now = keys.findLastIndex(([s]) => t >= s)
    const k = now < 0 ? 0 : ease(t, keys[now][0], keys[now][0] + 0.35)
    this.shades.forEach((shade, i) => {
      const holes = keys[now - i]?.[1]
      shade.setAttribute('opacity', String(holes ? 0.72 * (i ? 1 - k : k) : 0))
      if (!holes) return
      const cut = holes.map(([x, y, a, b]) => `M${x - margin} ${y - margin}h${a + 2 * margin}v${b + 2 * margin}h${-a - 2 * margin}z`)
      shade.setAttribute('d', `M-3000 -3000h${w + 6000}v${h + 6000}h${-w - 6000}z${cut.join('')}`)
    })
  }
}
