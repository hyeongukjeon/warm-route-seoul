import { Fragment, type ReactNode } from 'react'
import { DAY } from '../core/hours.ts'
import { margins, type Route } from '../core/planner.ts'
import { shelterDoor, shelterName, spoken, words, type Lang } from '../i18n.ts'
import { lastMinute, legs, TIGHT } from '../itinerary.ts'

const TOO_EARLY = 20
/** Room a name takes in a line: a Korean letter is as wide as two Latin ones. */
const wide = (name: string) => Array.from(name).reduce((n, c) => n + (c >= '\u1100' ? 2 : 1), 0)

/** The walk as one large column: when to leave, which door to enter, when to leave again. */
export function Letter({ route, depart, from, to, received, today, lang, state = 'ahead', notice, map, offline }: {
  route: Route
  /** Seoul minutes */
  depart: number
  from: string
  to: string
  /** The day the city data was received, YYYY-MM-DD */
  received: string
  /** Day number of the reader's today */
  today: number
  lang: Lang
  /** late: the last minute to leave has gone by. past: the whole walk has. */
  state?: 'ahead' | 'late' | 'past'
  notice?: ReactNode
  map?: ReactNode
  offline?: boolean
}) {
  const w = words[lang].letter
  const say = (m: number) => spoken(m, lang)
  const day = Math.floor(depart / DAY)
  const near = w.relative[day - today]
  const room = margins(route)
  const last = lastMinute(route, depart)
  // Names that need a second line take smaller type on paper, so the walk still fits one sheet.
  const long = wide(from) + wide(to) > 34 || wide(to) > 22
  return (
    <article className={long ? 'letter long' : 'letter'} lang={lang}>
      <div className="letter-top">
        <p>{near && <span className="near">{near} </span>}{w.day(new Date(day * 86_400_000))}</p>
        <h1>{state === 'past' ? w.past : w.leave(say(depart))}</h1>
        <p>{state === 'past' ? w.pastAsk : w.takes(from, to, Math.round(route.arrive) - Math.round(depart))}</p>
      </div>
      {notice}
      {state === 'ahead' && room && last !== null && (
        <p className="letter-note">
          <strong>{last > depart ? w.latest(say(last)) : w.exact(say(last))}</strong>{' '}
          {w.shuts(shelterName(room.late.stop.shelter, lang), say(room.late.stop.closes))}
        </p>
      )}
      {state === 'ahead' && room && room.early.minutes < TOO_EARLY && (
        <p className="letter-note">{w.early(shelterName(room.early.stop.shelter, lang), say(room.early.stop.opens))}</p>
      )}
      {route.stops.some((s) => s.advisoryOnly) && <p className="letter-note">{w.onlyAdvisory}</p>}
      <ol className="road">
        {legs(route, depart).map(({ stop, arrive, walk, rest, leave }, i) => (
          <Fragment key={i}>
            <li className="leg" style={{ '--minutes': walk } as React.CSSProperties}>{w.walk(walk)}</li>
            {stop ? (
              <li className="door">
                <p className="at">{w.about(say(arrive))}</p>
                <h2>{shelterName(stop.shelter, lang)}</h2>
                <p>{shelterDoor(stop.shelter, lang)}</p>
                <p className="do">{rest ? w.rest(rest, say(leave)) : w.pass}</p>
                {stop.closes - stop.leave <= TIGHT && <p>{w.closes(say(stop.closes))}</p>}
              </li>
            ) : (
              <li className="goal">
                <p className="at">{w.about(say(arrive))}</p>
                <h2>{w.arrive(to)}</h2>
              </li>
            )}
          </Fragment>
        ))}
      </ol>
      {map}
      <div className="letter-care">
        {w.care.map((line) => <p key={line}>{line}</p>)}
        <p className="basis">{w.basis(w.date(new Date(`${received}T00:00:00Z`)))}{offline && ` ${w.offline}`}</p>
      </div>
    </article>
  )
}
