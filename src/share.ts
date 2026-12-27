/**
 * The link a walk is sent with. Everything sits after the `#`, which browsers never
 * send to a server, so neither end of the walk reaches the host or its logs.
 *
 * The link holds the question, not the answer: the receiving phone works the route out
 * again from the opening hours it has by then. `check` tells it whether the shelters
 * are still the ones the sender saw.
 */
import type { Route } from './core/planner.ts'
import type { Lang } from './i18n.ts'

export type SentPlace = { name: string; lat: number; lon: number }
export type Sent = {
  lang: Lang
  from: SentPlace
  to: SentPlace
  /** Days since 1970-01-01 */
  day: number
  /** Minutes from midnight */
  minute: number
  limit: number
  speed: number
  rest: number
  advisory: boolean
  check: string
}

export const MARK = '#go='
/** Long enough for every place the app offers, in both languages (tests/share.test.ts). */
export const NAME_LENGTH = 48
const VERSION = 1

/** No control or direction-changing characters, and short enough for the large type. */
export const tidy = (name: string) =>
  Array.from(name.replace(/\p{C}/gu, '').trim()).slice(0, NAME_LENGTH).join('')

export const place = (name: string, [lon, lat]: [number, number]): SentPlace => ({
  name: tidy(name), lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)),
})

/** A short fingerprint of the shelters on a route, in order. */
export function routeCheck(route: Route): string {
  let h = 0x811c9dc5
  for (const c of new TextEncoder().encode(route.stops.map((s) => s.shelter.name).join('\n'))) h = Math.imul(h ^ c, 0x01000193)
  return (h >>> 0).toString(36)
}

export function encodeSent(s: Sent): string {
  const list = [
    VERSION, s.lang, s.from.name, s.from.lat, s.from.lon, s.to.name, s.to.lat, s.to.lon,
    s.day, s.minute, s.limit, s.speed, s.rest, s.advisory ? 1 : 0, s.check,
  ]
  const bytes = new TextEncoder().encode(JSON.stringify(list))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

/** null for anything this app did not write: a link can be cut short or altered on the way. */
export function decodeSent(code: string): Sent | null {
  try {
    const raw = atob(code.replaceAll('-', '+').replaceAll('_', '/'))
    const list: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))))
    if (!Array.isArray(list) || list.length !== 15 || list[0] !== VERSION) return null
    const text = (i: number) => {
      if (typeof list[i] !== 'string') throw new TypeError()
      return list[i]
    }
    const number = (i: number, low: number, high: number, whole = false) => {
      const n: unknown = list[i]
      if (typeof n !== 'number' || !(n >= low && n <= high) || (whole && !Number.isInteger(n))) throw new RangeError()
      return n
    }
    const lang = text(1)
    if (lang !== 'ko' && lang !== 'en') return null
    return {
      lang,
      from: { name: tidy(text(2)), lat: number(3, 37, 38), lon: number(4, 126, 128) },
      to: { name: tidy(text(5)), lat: number(6, 37, 38), lon: number(7, 126, 128) },
      day: number(8, 20000, 40000, true),
      minute: number(9, 0, 1439, true),
      limit: number(10, 50, 5000),
      speed: number(11, 0.3, 2),
      rest: number(12, 0, 60, true),
      advisory: number(13, 0, 1, true) === 1,
      check: text(14),
    }
  } catch {
    return null
  }
}
