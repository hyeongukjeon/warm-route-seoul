import { Fragment } from 'react'
import type { Route, Stretch } from '../core/planner.ts'
import type { Words } from '../i18n.ts'

/** Neighbouring links of the same kind become one piece. */
function runs(stretch: Stretch) {
  const list: { indoor: boolean; metres: number }[] = []
  for (const { indoor, metres } of stretch.steps) {
    const last = list[list.length - 1]
    if (last?.indoor === indoor) last.metres += metres
    else list.push({ indoor, metres })
  }
  return list
}

/** The walk rolled out flat: each stretch outside, then the shelter that ends it. */
function Strip({ route, scale, limit, numbered, w }: { route: Route; scale: number; limit: number; numbered: boolean; w: Words }) {
  return (
    <div className="strip" style={{ width: `${(route.total / scale) * 100}%` }} aria-hidden="true">
      {route.stretches.map((s, i) => (
        <Fragment key={i}>
          <span className="stretch" style={{ flexGrow: s.metres }}>
            {runs(s).map((r, k) => (
              <span key={k} className={`run ${r.indoor ? 'in' : s.outside > limit + 0.5 ? 'over' : 'out'}`} style={{ flexGrow: r.metres }} />
            ))}
            {s.metres / scale > 0.17 && <span className="tag">{w.m(s.outside)}</span>}
          </span>
          {route.stops[i] && <span className="stop"><b>{numbered && i + 1}</b></span>}
        </Fragment>
      ))}
    </div>
  )
}

export function RouteStrips({ shortest, warm, limit, depart, w }: {
  shortest: Route
  warm: Route | null
  limit: number
  depart: number
  w: Words
}) {
  const scale = Math.max(shortest.total, warm?.total ?? 0)
  const indoor = [shortest, warm].some((r) => r?.stretches.some((s) => s.indoor > 0))
  const over = [shortest, warm].some((r) => r && r.longest > limit + 0.5)
  const row = (name: string, route: Route | null) => (
    <div className="way">
      <h3>{name}</h3>
      {route ? (
        <>
          <p className="far"><span>{w.longest}</span> <strong>{w.m(route.longest)}</strong></p>
          <Strip route={route} scale={scale} limit={limit} numbered={route === (warm ?? shortest)} w={w} />
          <p className="sum">{w.walk(w.m(route.total), Math.round(route.arrive - depart))}</p>
        </>
      ) : (
        <p className="sum">{w.noWarm}</p>
      )}
    </div>
  )
  return (
    <section className="ways">
      <h2>{w.compare}</h2>
      {row(w.shortest, shortest)}
      {row(w.warm, warm)}
      <ul className="key" aria-hidden="true">
        <li><i className="run out" />{w.outside}</li>
        {over && <li><i className="run over" />{w.overLimit}</li>}
        <li><i className="stop" />{w.shelter}</li>
        {indoor && <li><i className="run in" />{w.indoor}</li>}
      </ul>
    </section>
  )
}
