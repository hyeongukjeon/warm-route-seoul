import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Gaps, type Area, type GapFile } from './core/gaps.ts'
import { DAY, dayString, nextOpening, openUntil, seoulMinute, type Shelter } from './core/hours.ts'
import { asDate, firstWeekday } from './days.ts'
import { clock, shelterName, words, type Lang, type Words } from './i18n.ts'
import { Bar } from './ui/Bar.tsx'
import { Choice } from './ui/Choice.tsx'
import { LightStrip } from './ui/LightStrip.tsx'
import { useLang } from './useLang.ts'
import { openAt } from './useLiveCheck.ts'

const GapMap = lazy(() => import('./ui/GapMap.tsx'))

const STEP = 10
const START = 15 * 60
const DAYS_AHEAD = 45
const FEW = 6

type Data = { gaps: Gaps; holidays: Set<string>; received: string }

let loading: Promise<Data> | null = null

function load(): Promise<Data> {
  const get = async (name: string) => {
    const answer = await fetch(`/data/${name}`)
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`)
    return answer.json()
  }
  loading ??= Promise.all([get('shelters.json'), get('gaps.json')]).then(([city, file]) => ({
    gaps: new Gaps(file as GapFile, city.shelters as Shelter[]),
    holidays: new Set<string>(city.holidays),
    received: city.received as string,
  }))
  loading.catch(() => { loading = null })
  return loading
}

/** 0.484 -> "48%". The ends keep a decimal, so "100%" means every street and "0%" none. */
function percent(share: number): string {
  const p = share * 100
  if (p <= 0 || p >= 100) return `${Math.round(p)}%`
  if (p < 1) return `${Math.max(p, 0.1).toFixed(1)}%`
  if (p > 99) return `${Math.min(p, 99.9).toFixed(1)}%`
  return `${Math.round(p)}%`
}

const km = (metres: number, lang: Lang) => `${(metres / 1000).toFixed(1)}${lang === 'ko' ? '' : '\u00a0'}km`

type Live = { key: string; open: Uint8Array | null }

/** Asks the database which shelters are open at `t`, once the clock rests. */
function useServer(data: Data | null, t: number, advisory: boolean, resting: boolean): Live | null {
  const [live, setLive] = useState<Live | null>(null)
  const key = `${t} ${advisory}`
  useEffect(() => {
    if (!data || !resting) return
    let current = true
    const timer = setTimeout(async () => {
      try {
        const answer = await openAt(t, advisory)
        if (current) setLive({ key, open: data.gaps.openFrom(answer) })
      } catch {
        if (current) setLive({ key, open: null })
      }
    }, 700)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [data, key, t, advisory, resting])
  return live?.key === key ? live : null
}

function Spot({ data, square, t, advisory, w, lang }: {
  data: Data
  square: number | null
  t: number
  advisory: boolean
  w: Words
  lang: Lang
}) {
  if (square === null) return <p>{w.gap.noStreet}</p>
  const { gaps, holidays } = data
  const [gu, ...dong] = gaps.file.dongs[gaps.file.dong[square]]
  const guName = gaps.file.gus[gu]
  const where = lang === 'ko' ? `${guName[0]} ${dong[0]}` : `${dong[1]}, ${guName[1]}`
  const list = gaps.around(square)
    .map((s) => ({ s, until: openUntil(s, t, holidays, advisory) }))
    .sort((a, b) => (b.until ?? 0) - (a.until ?? 0))
  const say = ({ s, until }: (typeof list)[number]) => {
    if (until !== null) return until - t > 12 * 60 ? w.gap.allDay : w.gap.until(clock(until))
    const next = nextOpening(s, t, holidays, advisory)
    return next === null ? w.gap.shut : w.gap.opens(w.day(asDate(Math.floor(next / DAY))), clock(next))
  }
  return (
    <>
      <h3>{w.gap.spot(where)}</h3>
      {!list.length && <p>{w.gap.noneAround}</p>}
      <ul>
        {list.map((x) => (
          <li key={x.s.id} className={x.until === null ? 'shut' : 'open'}>
            <strong>{shelterName(x.s, lang)}</strong> <span>{say(x)}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function Areas({ areas, name, onPick }: { areas: Area[]; name: (index: number) => string; onPick?: (index: number) => void }) {
  return (
    <ul className="areas">
      {areas.map((a) => {
        const share = a.without / a.street
        const row = (
          <>
            <span className="area-name">{name(a.index)}</span>
            <span className="area-bar" aria-hidden="true"><i style={{ width: `${share * 100}%` }} /></span>
            <span className="area-share">{percent(share)}</span>
          </>
        )
        return <li key={a.index}>{onPick ? <button type="button" onClick={() => onPick(a.index)}>{row}</button> : <div>{row}</div>}</li>
      })}
    </ul>
  )
}

export default function GapPage() {
  const [lang, setLang] = useLang()
  const w = words[lang]
  const [now] = useState(() => seoulMinute(new Date()))
  const today = Math.floor(now / DAY)
  const [data, setData] = useState<Data | null>(null)
  const [failed, setFailed] = useState(false)
  const [mapFailed, setMapFailed] = useState(false)
  const [day, setDay] = useState(() => firstWeekday(now, START))
  const [minute, setMinute] = useState(START)
  const [advisory, setAdvisory] = useState(false)
  const [gu, setGu] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [spot, setSpot] = useState<[number, number] | null>(null)

  useEffect(() => {
    scrollTo(0, 0)
    let current = true
    load().then((d) => current && setData(d), () => current && setFailed(true))
    return () => { current = false }
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
    document.title = `${w.gap.title}, ${w.title}`
  }, [lang, w])
  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => setMinute((m) => Math.min(m + STEP, DAY - STEP)), 90)
    return () => clearInterval(timer)
  }, [playing])
  const running = playing && minute < DAY - STEP

  const t = day * DAY + minute
  const live = useServer(data, t, advisory, !running)
  const copy = useMemo(() => data?.gaps.open(t, data.holidays, advisory) ?? null, [data, t, advisory])
  const differ = live?.open && copy ? copy.reduce((n, yes, i) => n + (yes === live.open![i] ? 0 : 1), 0) : 0
  const open = differ ? live!.open : copy
  // Most steps of the clock open and close nothing, and then nothing is drawn again.
  const doors = open ? open.join('') : ''
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `doors` stands for open
  const lit = useMemo(() => (data && open ? data.gaps.lit(open) : null), [data, doors])
  const curve = useMemo(() => data?.gaps.day(day * DAY, STEP, data.holidays, advisory, gu) ?? null, [data, day, advisory, gu])
  const gus = useMemo(() => (data && lit ? data.gaps.byGu(lit) : []), [data, lit])
  const dongs = useMemo(() => (data && lit && gu !== null ? data.gaps.byDong(lit, gu).filter((a) => a.street >= 2000) : []), [data, lit, gu])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `lit` changes whenever open does
  const offers = useMemo(() => (data && lit && open ? data.gaps.offers(open, lit, gu, 3) : []), [data, lit, gu])

  const onFail = useCallback(() => setMapFailed(true), [])
  const onSpot = useCallback((lon: number, lat: number) => setSpot([lon, lat]), [])
  const play = () => {
    if (!running && minute >= DAY - STEP) setMinute(5 * 60)
    setPlaying(!running)
  }
  const pickMinute = (m: number) => {
    setPlaying(false)
    setMinute(m)
  }
  const pickGu = (index: number | null) => {
    setGu(index)
    setSpot(null)
  }

  const side = lang === 'ko' ? 0 : 1
  const byShare = (a: Area, b: Area) => b.without / b.street - a.without / a.street || b.street - a.street
  const rows = [...(gu === null ? gus : dongs)].sort(byShare)
  const name = (index: number) => (gu === null ? data!.gaps.file.gus[index][side] : data!.gaps.file.dongs[index][side + 1] as string)
  const whole = gu === null
    ? gus.reduce((a, g) => ({ index: 0, street: a.street + g.street, without: a.without + g.without }), { index: 0, street: 0, without: 0 })
    : gus[gu]
  const doorsOpen = open && data ? open.reduce((n, yes, i) => n + (yes && (gu === null || data.gaps.file.dongs[data.gaps.file.home[i]][0] === gu) ? 1 : 0), 0) : 0
  const order = data ? data.gaps.file.gus.map((g, i) => [g[side], i] as const).sort((a, b) => a[0].localeCompare(b[0], lang)) : []

  return (
    <>
      <header className="gap-head">
        <Bar page="gaps" lang={lang} onLang={setLang} />
        <div className="ask">
          <span>{w.gap.s1[0]}
            <Choice label={w.date} value={day} onChange={setDay}>
              {Array.from({ length: DAYS_AHEAD }, (_, i) => today + i).map((d) => (
                <option key={d} value={d}>{w.day(asDate(d))}{data?.holidays.has(dayString(d)) ? `, ${w.holiday}` : ''}</option>
              ))}
            </Choice>{w.gap.s1[1]}
          </span>{' '}
          <span className="time">{w.gap.s2[0]}<b>{clock(minute)}</b>{w.gap.s2[1]}</span>{' '}
          <span>{w.gap.s3[0]}
            <Choice label={w.gap.area} value={gu ?? -1} onChange={(v) => pickGu(v < 0 ? null : v)}>
              <option value={-1}>{w.gap.city}</option>
              {order.map(([label, i]) => <option key={i} value={i}>{label}</option>)}
            </Choice>{w.gap.s3[1]}
          </span>
        </div>
        <label className="switch">
          <input type="checkbox" role="switch" checked={advisory} onChange={(e) => setAdvisory(e.target.checked)} />
          <span>{w.advisory}<small>{w.advisoryHint}</small></span>
        </label>
      </header>

      <main>
        {failed && <p className="problem" role="alert">{w.problems.load}</p>}
        {!data && !failed && <p role="status">{w.gap.loading}</p>}
        {data && lit && curve && whole && (
          <div className="gap">
            <div className="gap-picture">
              <section>
                <h2 aria-live={running ? 'off' : 'polite'}>{whole.without >= whole.street ? w.gap.headAll : w.gap.head(percent(whole.without / whole.street))}</h2>
                <p>{w.gap.open(doorsOpen)}</p>
              </section>
              {mapFailed ? <p className="problem">{w.gap.mapFail}</p> : (
                <div className="night-box">
                  <Suspense fallback={<div className="map night" />}>
                    <GapMap gaps={data.gaps} lit={lit} gu={gu} spot={spot} onSpot={onSpot} onFail={onFail} label={w.gap.map} side={lang === 'ko' ? 0 : 1} />
                  </Suspense>
                  <p className="night-clock" aria-hidden="true">{clock(minute)}</p>
                </div>
              )}
              <ul className="gap-key">
                <li><i className="near" />{w.gap.near}</li>
                <li><i className="none" />{w.gap.none}</li>
              </ul>
              <section className="gap-day">
                <div className="gap-day-top">
                  <h2>{w.gap.strip}</h2>
                  <button type="button" className="solid" onClick={play}>{running ? w.gap.pause : w.gap.play}</button>
                </div>
                <p className="hint">{w.gap.stripHint}</p>
                <LightStrip day={curve} step={STEP} minute={minute} onMinute={pickMinute} percent={percent} w={w} />
                <p className="live" role="status">
                  {live && (live.open === null ? w.gap.live.offline(w.day(new Date(`${data.received.slice(0, 10)}T00:00:00Z`))) : differ ? w.gap.live.differs(differ) : w.gap.live.same)}
                </p>
              </section>
            </div>
            <div className="gap-words">
              <section className="spot" aria-live="polite">
                {spot ? <Spot data={data} square={data.gaps.square(...spot)} t={t} advisory={advisory} w={w} lang={lang} /> : <p>{w.gap.tap}</p>}
              </section>
              <section>
                <h2>{w.gap.more}</h2>
                <p className="hint">{offers.length ? w.gap.moreHint : w.gap.noMore}</p>
                <ol className="offers">
                  {offers.map(({ shelter, dong, metres }) => {
                    const [g, ko, en] = data.gaps.file.dongs[dong]
                    return (
                      <li key={shelter.id}>
                        <strong>{shelterName(shelter, lang)}</strong>
                        <span>{lang === 'ko' ? `${data.gaps.file.gus[g][0]} ${ko}` : <>{en}, {data.gaps.file.gus[g][1]} <span lang="ko">({shelter.name})</span></>}</span>
                        <span>{w.gap.gain(km(metres, lang))}</span>
                      </li>
                    )
                  })}
                </ol>
              </section>
              <section>
                <h2>{gu === null ? w.gap.gus : w.gap.dongs(data.gaps.file.gus[gu][side])}</h2>
                <p className="hint">{gu === null ? w.gap.gusHint : w.gap.dongsHint}</p>
                {gu !== null && <button type="button" className="plain" onClick={() => pickGu(null)}>{w.gap.back}</button>}
                <Areas areas={rows.slice(0, FEW)} name={name} onPick={gu === null ? pickGu : undefined} />
                {rows.length > FEW && (
                  <details key={gu}>
                    <summary>{w.gap.all}</summary>
                    <Areas areas={rows.slice(FEW)} name={name} onPick={gu === null ? pickGu : undefined} />
                  </details>
                )}
              </section>
              <section>
                <h2>{w.gap.how}</h2>
                {w.gap.howText.map((p) => <p key={p} className="how">{p}</p>)}
              </section>
            </div>
          </div>
        )}
      </main>

      <footer>
        {data && <p>{w.data(w.day(new Date(`${data.received.slice(0, 10)}T00:00:00Z`)))}</p>}
        <p>
          {w.sources}:{' '}
          <a href="https://data.seoul.go.kr/dataList/OA-21066/S/1/datasetView.do">{w.shelterSource}</a>,{' '}
          <a href="https://data.seoul.go.kr/dataList/OA-21208/S/1/datasetView.do">{w.walkSource}</a>,{' '}
          <a href="https://www.openstreetmap.org/copyright">{w.osm}</a>,{' '}
          <a href="https://openfreemap.org/">OpenFreeMap</a>
        </p>
      </footer>
    </>
  )
}
