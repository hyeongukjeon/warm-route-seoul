import { useEffect, useMemo, useRef, useState } from 'react'
import { DAY } from '../core/hours.ts'
import { placeName, spoken, words, type Lang } from '../i18n.ts'
import type { Place } from '../protocol.ts'
import { encodeSent, MARK, NAME_LENGTH, place, routeCheck, tidy } from '../share.ts'
import type { Answer } from '../usePlanner.ts'
import { Letter } from './Letter.tsx'

/** Shows the page a parent will get, and sends or prints exactly that. */
export function SendSheet({ answer, from, to, received, today, lang, onClose }: {
  answer: Answer
  from: Place
  to: Place
  received: string
  today: number
  lang: Lang
  onClose: () => void
}) {
  const w = words[lang]
  const box = useRef<HTMLDialogElement>(null)
  const [theirs, setTheirs] = useState<Lang>(lang)
  // null: nobody has typed here, so the name follows the language.
  const [typed, setTyped] = useState<{ from: string | null; to: string | null }>({ from: null, to: null })
  const [done, setDone] = useState<'copied' | 'failed' | null>(null)
  useEffect(() => {
    box.current?.showModal()
  }, [])

  const { ask, plan } = answer
  const route = plan.warm ?? plan.shortest
  // "Point on the map" means nothing to the person who walks there.
  const known = (p: Place) => (p.group === 'point' ? '' : placeName(p, theirs))
  const shown = { from: typed.from ?? known(from), to: typed.to ?? known(to) }
  const names = { from: tidy(shown.from), to: tidy(shown.to) }
  const link = useMemo(
    () =>
      location.origin + location.pathname + MARK +
      encodeSent({
        lang: theirs, from: place(names.from, ask.from), to: place(names.to, ask.to),
        day: ask.midnight / DAY, minute: ask.minute, limit: ask.limit, speed: ask.speed, rest: ask.rest,
        advisory: ask.advisory, check: routeCheck(route),
      }),
    [theirs, names.from, names.to, ask, route],
  )
  const depart = ask.midnight + ask.minute
  const l = words[theirs].letter

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setDone('copied')
    } catch {
      setDone('failed')
    }
  }
  const share = async () => {
    try {
      await navigator.share({ title: l.page(names.to), text: l.shareText(names.to, spoken(depart, theirs)), url: link })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') await copy()
    }
  }
  const change = (which: 'from' | 'to') => (e: React.ChangeEvent<HTMLInputElement>) => {
    setTyped((t) => ({ ...t, [which]: e.target.value }))
    setDone(null)
  }

  return (
    <dialog ref={box} className="sheet" onClose={onClose} aria-label={w.send.open}>
      <div className="sheet-top">
        <h2>{w.send.open}</h2>
        <button type="button" className="plain" onClick={() => box.current?.close()}>{w.close}</button>
      </div>
      <div className="sheet-body">
        <div className="sheet-tools">
          {route.longest > ask.limit + 0.5 && <p className="problem">{w.send.over(w.m(ask.limit), w.m(route.longest))}</p>}
          <p>{w.send.names}</p>
          <label>{w.from}
            <input value={shown.from} maxLength={NAME_LENGTH} placeholder={w.send.fromHint} onChange={change('from')} autoComplete="off" />
          </label>
          <label>{w.to}
            <input value={shown.to} maxLength={NAME_LENGTH} placeholder={w.send.toHint} onChange={change('to')} autoComplete="off" />
          </label>
          <fieldset>
            <legend>{w.send.language}</legend>
            {(['ko', 'en'] as const).map((x) => (
              <label key={x} lang={x}>
                <input type="radio" name="theirs" checked={theirs === x} onChange={() => { setTheirs(x); setDone(null) }} />
                {x === 'ko' ? '한국어' : 'English'}
              </label>
            ))}
          </fieldset>
          <div className="sheet-actions">
            {'share' in navigator && <button type="button" className="solid" onClick={share}>{w.send.share}</button>}
            <button type="button" className={'share' in navigator ? 'outline' : 'solid'} onClick={copy}>{w.send.copy}</button>
            <button type="button" className="outline" onClick={() => window.print()}>{w.send.print}</button>
          </div>
          <p role="status">{done === 'copied' && w.send.copied}{done === 'failed' && w.send.copyFail}</p>
          {done === 'failed' && <input readOnly value={link} aria-label={w.send.link} onFocus={(e) => e.target.select()} />}
          <p className="hint">{w.send.privacy}</p>
        </div>
        <div className="sheet-preview">
          <h3>{w.send.preview}</h3>
          <Letter route={route} depart={depart} from={names.from} to={names.to} received={received} today={today} lang={theirs} />
        </div>
      </div>
    </dialog>
  )
}
