import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { DAY, dayString, seoulMinute } from './core/hours.ts'
import { clock, placeName, shelterDetail, shelterName, words, type Lang, type Words } from './i18n.ts'
import type { DaySlot, Place } from './protocol.ts'
import { SAMPLE_FROM, SAMPLE_TO } from './samples.ts'
import { Bar } from './ui/Bar.tsx'
import { Choice } from './ui/Choice.tsx'
import { DayStrip } from './ui/DayStrip.tsx'
import { PlacePicker } from './ui/PlacePicker.tsx'
import { RouteStrips } from './ui/RouteStrips.tsx'
import { SendSheet } from './ui/SendSheet.tsx'
import { useLang } from './useLang.ts'
import { useLiveCheck } from './useLiveCheck.ts'
import { asDate, firstWeekday } from './days.ts'
import { usePlanner, type Answer } from './usePlanner.ts'
import { useWeather } from './useWeather.ts'

const MapView = lazy(() => import('./ui/MapView.tsx'))

const LIMITS = [300, 400, 500, 600, 700, 800, 1000, 1200]
const FIRST = 5 * 60
const TIMES = Array.from({ length: 109 }, (_, i) => FIRST + i * 10)
const DAYS_AHEAD = 28
const START = 15 * 60

const value = (s: DaySlot) => s.longest ?? s.shortest

/** The departure time worth offering: nearest one within the limit, or else the best of the day. */
function better(answer: Answer): DaySlot | null {
  const { slots, ask, plan } = answer
  const now = plan.warm?.longest ?? plan.shortest.longest
  if (now <= ask.limit + 0.5) return null
  const far = (s: DaySlot) => Math.abs(s.minute - ask.minute)
  const fit = slots.filter((s) => value(s) <= ask.limit + 0.5)
  const pool = fit.length ? fit : slots.filter((s) => value(s) < now - 50 && value(s) <= Math.min(...slots.map(value)) + 1)
  return pool.reduce<DaySlot | null>((a, s) => (!a || far(s) < far(a) ? s : a), null)
}

/** The next departure time, within the hour, at which the walk gets clearly worse. */
function worse({ slots, ask, plan }: Answer): DaySlot | null {
  if (!plan.warm) return null
  const next = slots.find((s) => s.minute > ask.minute && value(s) > plan.warm!.longest + 25)
  return next && next.minute - ask.minute <= 60 ? next : null
}

function Verdict({ answer, onMinute, onSend, w }: { answer: Answer; onMinute: (m: number) => void; onSend: () => void; w: Words }) {
  const { plan, ask, slots } = answer
  const { shortest, warm } = plan
  const start = ask.midnight + ask.minute
  const short = w.m(shortest.longest)
  const offer = better(answer)
  const next = worse(answer)
  let head = w.none(short)
  if (warm && warm.longest > ask.limit + 0.5) head = w.over(w.m(ask.limit), w.m(warm.longest))
  else if (shortest.longest <= ask.limit + 0.5) head = w.already(short)
  else if (warm) head = w.better(short, w.m(warm.longest))
  const extra = warm ? warm.total - shortest.total : 0
  const minutes = warm ? Math.round(warm.arrive - start) : 0
  return (
    <section className="verdict" aria-live="polite">
      <h2>{head}</h2>
      {warm && <p>{extra >= 10 ? w.cost(w.m(extra), minutes, warm.stops.length) : w.costSame(minutes, warm.stops.length)}</p>}
      {next && <p className="later">{next.longest === null ? w.laterNone(clock(next.minute)) : w.later(clock(next.minute), w.m(next.longest))}</p>}
      {offer && (
        <button type="button" className="solid" onClick={() => onMinute(offer.minute)}>
          {w.tryTime(clock(offer.minute), w.m(value(offer)))}
        </button>
      )}
      {!warm && slots.every((s) => s.longest === null) && shortest.longest > ask.limit && <p>{w.noneToday}</p>}
      <button type="button" className="send" onClick={onSend}>{w.send.open}</button>
    </section>
  )
}

function Stops({ answer, received, w, lang }: { answer: Answer; received: string; w: Words; lang: Lang }) {
  const { stops } = answer.plan.warm ?? answer.plan.shortest
  const live = useLiveCheck(stops, answer.ask.advisory)
  if (!stops.length) return null
  return (
    <section className="stops">
      <h2>{w.stops}</h2>
      <ol>
        {stops.map((s) => (
          <li key={s.shelter.id}>
            <h3>{shelterName(s.shelter, lang)}</h3>
            <p className="when">
              {w.arriveAt(clock(s.arrive))}, {s.closes - s.arrive > 12 * 60 ? w.always : w.closesAt(clock(s.closes))}
            </p>
            <p>{shelterDetail(s.shelter, lang)}</p>
            {s.shelter.remark && <p>{w.remark}: <span lang="ko">{s.shelter.remark}</span></p>}
            {s.shelter.fix && <p><a href={s.shelter.fix} target="_blank" rel="noreferrer">{w.reported}</a></p>}
          </li>
        ))}
      </ol>
      <p className="live" role="status">
        {live?.state === 'same' && w.live.same}
        {live?.state === 'differs' && w.live.differs(live.stops.map((s) => shelterName(s.shelter, lang)).join(', '))}
        {live?.state === 'offline' && w.live.offline(received)}
      </p>
      <p className="note">{w.before}</p>
    </section>
  )
}

export default function App() {
  const [lang, setLang] = useLang()
  const w = words[lang]
  const [now] = useState(() => seoulMinute(new Date()))
  const today = Math.floor(now / DAY)
  const [from, setFrom] = useState<Place>(SAMPLE_FROM)
  const [to, setTo] = useState<Place>(SAMPLE_TO)
  const [day, setDay] = useState(() => firstWeekday(now, START))
  const [minute, setMinute] = useState(START)
  const [limit, setLimit] = useState(600)
  const [speed, setSpeed] = useState(0.7)
  const [rest, setRest] = useState(5)
  const [advisory, setAdvisory] = useState(false)
  const [choosing, setChoosing] = useState<'from' | 'to' | null>(null)
  const [picking, setPicking] = useState<'from' | 'to' | null>(null)
  const [mapFailed, setMapFailed] = useState(false)
  const [sending, setSending] = useState(false)
  const weather = useWeather()

  const { ready, answer, problem } = usePlanner({
    from: [from.lon, from.lat], to: [to.lon, to.lat], midnight: day * DAY, minute, limit, speed, rest, advisory,
  })

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = w.title
  }, [lang, w])

  const set = useCallback((which: 'from' | 'to', p: Place) => {
    if (which === 'from') setFrom(p)
    else setTo(p)
    setChoosing(null)
    setPicking(null)
  }, [])
  const onPick = useCallback(
    (lon: number, lat: number) =>
      picking && set(picking, { name: words.ko.point, en: words.en.point, lon, lat, group: 'point' }),
    [picking, set],
  )
  const onFail = useCallback(() => setMapFailed(true), [])
  const places = useMemo(() => [SAMPLE_FROM, SAMPLE_TO, ...(ready?.places ?? []).filter((p) => p.name !== SAMPLE_FROM.name)], [ready])

  const degrees = (t: number) => `${t.toFixed(1).replace('-', '−')}°C`
  const isSample = from === SAMPLE_FROM && to === SAMPLE_TO
  const received = ready ? w.day(new Date(`${ready.received.slice(0, 10)}T00:00:00Z`)) : ''

  return (
    <>
      <header>
        <Bar page="walk" lang={lang} onLang={setLang} />
        <p className="first">
          {w.first}{' '}
          {weather && (weather.feels === null ? w.weatherPlain(degrees(weather.temperature)) : w.weather(degrees(weather.temperature), degrees(weather.feels)))}
        </p>
        <div className="ask">
          <span>{w.s1[0]}<button type="button" className="blank" aria-label={`${w.from}: ${placeName(from, lang)}`} onClick={() => setChoosing('from')}>{placeName(from, lang)}</button>{w.s1[1]}</span>{' '}
          <span>{w.s2[0]}<button type="button" className="blank" aria-label={`${w.to}: ${placeName(to, lang)}`} onClick={() => setChoosing('to')}>{placeName(to, lang)}</button>{w.s2[1]}</span>{' '}
          <span>{w.s3[0]}
            <Choice label={w.date} value={day} onChange={setDay}>
              {Array.from({ length: DAYS_AHEAD }, (_, i) => today + i).map((d) => (
                <option key={d} value={d}>
                  {w.day(asDate(d))}{ready?.holidays.includes(dayString(d)) ? `, ${w.holiday}` : ''}
                </option>
              ))}
            </Choice>{w.s3[1]}
          </span>{' '}
          <span>{w.s4[0]}
            <Choice label={w.time} value={minute} onChange={setMinute}>
              {TIMES.map((t) => <option key={t} value={t}>{clock(t)}</option>)}
            </Choice>{w.s4[1]}
          </span>{' '}
          <span>{w.s5[0]}
            <Choice label={w.limit} value={limit} onChange={setLimit}>
              {LIMITS.map((l) => <option key={l} value={l}>{w.m(l)}</option>)}
            </Choice>{w.s5[1]}
          </span>
        </div>
        <label className="switch">
          <input type="checkbox" role="switch" checked={advisory} onChange={(e) => setAdvisory(e.target.checked)} />
          <span>{w.advisory}<small>{w.advisoryHint}</small></span>
        </label>
        <details className="more">
          <summary>{w.more}</summary>
          <label>{w.speed}
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
              {[0.5, 0.7, 0.9, 1.1].map((s) => <option key={s} value={s}>{w.speeds[s]}</option>)}
            </select>
          </label>
          <label>{w.rest}
            <select value={rest} onChange={(e) => setRest(Number(e.target.value))}>
              {[0, 5, 10].map((r) => <option key={r} value={r}>{w.rests[r]}</option>)}
            </select>
          </label>
        </details>
        {isSample && <p className="sample">{w.sample}</p>}
      </header>

      <main>
        {problem && <p className="problem" role="alert">{w.problems[problem]}</p>}
        {!answer && !problem && <p role="status">{w.loading}</p>}
        {answer && problem !== 'load' && (
          <div className={problem ? 'answer stale' : 'answer'}>
            <div className="words">
              <Verdict answer={answer} onMinute={setMinute} onSend={() => setSending(true)} w={w} />
              <RouteStrips shortest={answer.plan.shortest} warm={answer.plan.warm} limit={answer.ask.limit} depart={answer.ask.midnight + answer.ask.minute} w={w} />
              <DayStrip slots={answer.slots} minute={minute} limit={answer.ask.limit} onMinute={setMinute} w={w} />
            </div>
            <div className="places">
              <section className="where" id="map">
                <h2>{w.map}</h2>
                {picking && (
                  <p className="picking" role="status">
                    {w.pickOn(picking === 'from' ? w.from : w.to)}{' '}
                    <button type="button" className="plain" onClick={() => setPicking(null)}>{w.cancel}</button>
                  </p>
                )}
                {mapFailed ? (
                  <p>{w.mapFail}</p>
                ) : (
                  <Suspense fallback={<div className="map" />}>
                    <MapView
                      shortest={answer.plan.shortest} warm={answer.plan.warm} from={from} to={to}
                      picking={picking !== null} onPick={onPick} onFail={onFail}
                      names={{ from: placeName(from, lang), to: placeName(to, lang) }}
                    />
                  </Suspense>
                )}
              </section>
              <Stops answer={answer} received={received} w={w} lang={lang} />
            </div>
          </div>
        )}
      </main>

      <footer>
        {ready && <p>{w.data(received)}</p>}
        <p>
          {w.sources}:{' '}
          <a href="https://data.seoul.go.kr/dataList/OA-21066/S/1/datasetView.do">{w.shelterSource}</a>,{' '}
          <a href="https://data.seoul.go.kr/dataList/OA-21208/S/1/datasetView.do">{w.walkSource}</a>,{' '}
          <a href="https://www.openstreetmap.org/copyright">{w.osm}</a>,{' '}
          <a href="https://openfreemap.org/">OpenFreeMap</a>,{' '}
          <a href="https://open-meteo.com/">{w.weatherSource}</a>
        </p>
      </footer>

      {sending && answer && ready && (
        <SendSheet
          answer={answer} from={from} to={to} received={ready.received.slice(0, 10)} today={today} lang={lang}
          onClose={() => setSending(false)}
        />
      )}
      {choosing && (
        <PlacePicker
          key={choosing} which={choosing} places={places} w={w} lang={lang}
          onPick={(p) => set(choosing, p)}
          onClose={() => setChoosing(null)}
          onMap={() => {
            setPicking(choosing)
            setChoosing(null)
            document.getElementById('map')?.scrollIntoView({ behavior: 'smooth' })
          }}
        />
      )}
    </>
  )
}
