import { lazy, Suspense, useEffect, useState } from 'react'
import { DAY, seoulMinute } from './core/hours.ts'
import { shelterName, spoken, words } from './i18n.ts'
import { lastMinute, legs } from './itinerary.ts'
import { decodeSent, routeCheck, type Sent } from './share.ts'
import { Letter } from './ui/Letter.tsx'
import { useLiveCheck } from './useLiveCheck.ts'
import { usePlanner } from './usePlanner.ts'

const MapView = lazy(() => import('./ui/MapView.tsx'))

/** Time to put a coat on before a walk that starts "now". */
const COAT = 3

function useNow(): number {
  const [now, setNow] = useState(() => seoulMinute(new Date()))
  useEffect(() => {
    const tick = () => setNow(seoulMinute(new Date()))
    const timer = setInterval(tick, 20_000)
    // Phones stop timers while the screen is off.
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return now
}

/** What a parent sees when they open the link. */
export function WalkPage({ code }: { code: string }) {
  const [sent] = useState(() => decodeSent(code))
  const lang = sent?.lang ?? (navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en')
  useEffect(() => {
    document.documentElement.lang = lang
    document.title = sent ? words[lang].letter.page(sent.to.name) : words[lang].title
  }, [lang, sent])
  if (!sent) return <main className="letter-page letter"><p className="letter-note" role="alert">{words[lang].letter.broken}</p></main>
  return <Walk sent={sent} />
}

function Walk({ sent }: { sent: Sent }) {
  const { lang, from, to, limit, speed, rest, advisory } = sent
  const w = words[lang].letter
  const now = useNow()
  const [minute, setMinute] = useState(sent.minute)
  const [map, setMap] = useState<'shut' | 'open' | 'failed'>('shut')
  const { ready, answer, problem } = usePlanner({
    from: [from.lon, from.lat], to: [to.lon, to.lat], midnight: sent.day * DAY, minute, limit, speed, rest, advisory,
  })
  const route = answer && (answer.plan.warm ?? answer.plan.shortest)
  const live = useLiveCheck(route?.stops ?? [], advisory)

  if (problem) return <main className="letter-page letter"><p className="letter-note" role="alert">{w.fail}</p></main>
  if (!answer || !route || !ready) return <main className="letter-page letter"><p className="letter-note" role="status">{w.loading}</p></main>

  const depart = answer.ask.midnight + answer.ask.minute
  const again = answer.ask.minute !== sent.minute
  const last = lastMinute(route, depart)
  const past = now > route.arrive + 30
  const late = !past && last !== null && now > last + 1
  const notice = !past && (
    <>
      {late && (
        <div className="letter-note" role="alert">
          <p>{w.late(spoken(last, lang))}</p>
          <button type="button" className="solid" onClick={() => setMinute(Math.ceil((now + COAT) / 5) * 5 - answer.ask.midnight)}>{w.again}</button>
        </div>
      )}
      {again && route.longest > limit + 0.5 && <p className="letter-note" role="alert">{w.againOver(Math.max(...legs(route, depart).map((l) => l.walk)))}</p>}
      {!again && routeCheck(route) !== sent.check && <p className="letter-note" role="alert">{w.changed}</p>}
      {live?.state === 'differs' && (
        <p className="letter-note" role="alert">{w.differs(live.stops.map((s) => shelterName(s.shelter, lang)).join(', '))}</p>
      )}
    </>
  )
  return (
    <main className="letter-page">
      <Letter
        route={route} depart={depart} from={from.name} to={to.name} received={ready.received.slice(0, 10)}
        today={Math.floor(now / DAY)} lang={lang}
        state={past ? 'past' : late ? 'late' : 'ahead'} notice={notice} offline={live?.state === 'offline'}
        map={
          map === 'shut' ? (
            <button type="button" className="outline letter-map" onClick={() => setMap('open')}>{w.map}</button>
          ) : map === 'failed' ? (
            <p className="letter-note">{words[lang].mapFail}</p>
          ) : (
            <Suspense fallback={<div className="map" />}>
              <MapView
                shortest={null} warm={route} from={from} to={to} onFail={() => setMap('failed')}
                names={{ from: from.name || words[lang].start, to: to.name || words[lang].arrive }}
              />
            </Suspense>
          )
        }
      />
    </main>
  )
}
