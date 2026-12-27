/** Small tools the scenes share. Everything drawn is a function of film time, so any frame can be drawn on its own. */
export const FPS = 30
export const WIDE = 1920
/** The picture ends here; the subtitles have the band below to themselves. */
export const TALL = 948

export const clamp = (x: number) => Math.min(1, Math.max(0, x))
export const smooth = (x: number) => { const v = clamp(x); return v * v * (3 - 2 * v) }
/** 0 before `a`, 1 after `b`, eased between. */
export const ease = (t: number, a: number, b: number) => smooth((t - a) / (b - a))
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
export const number = (n: number) => Math.round(n).toLocaleString('en-US')
export const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** Values at film seconds, eased from one to the next: [second, ...values]. */
export function path(keys: number[][], t: number): number[] {
  if (t <= keys[0][0]) return keys[0].slice(1)
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const k = ease(t, keys[i - 1][0], keys[i][0])
      return keys[i].slice(1).map((v, j) => lerp(keys[i - 1][j + 1], v, k))
    }
  }
  return keys[keys.length - 1].slice(1)
}

export function add<T extends HTMLElement>(parent: HTMLElement, html: string): T {
  const box = document.createElement('template')
  box.innerHTML = html.trim()
  return parent.appendChild(box.content.firstElementChild as T)
}

export const get = async (name: string) => (await fetch(`/data/${name}`)).json()

export type Draw = (t: number) => void | Promise<void>
/** Builds a scene in `stage` and returns the function that draws it `t` seconds in. */
export type Scene = (stage: HTMLElement) => Promise<Draw>
