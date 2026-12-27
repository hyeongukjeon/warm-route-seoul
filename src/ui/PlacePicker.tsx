import { useEffect, useRef, useState } from 'react'
import { placeName, type Lang, type Words } from '../i18n.ts'
import type { Place } from '../protocol.ts'

const GROUPS = ['sample', 'station', 'office', 'senior'] as const

export function PlacePicker({ which, places, onPick, onMap, onClose, w, lang }: {
  which: 'from' | 'to'
  places: Place[]
  onPick: (p: Place) => void
  onMap: () => void
  onClose: () => void
  w: Words
  lang: Lang
}) {
  const box = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  useEffect(() => {
    box.current?.showModal()
  }, [])
  const q = query.trim().toLowerCase()
  const found = places.filter((p) => !q || p.name.toLowerCase().includes(q) || placeName(p, lang).toLowerCase().includes(q))
  return (
    <dialog ref={box} className="picker" onClose={onClose} aria-label={w.pick[which]}>
      <div className="picker-top">
        <h2>{w.pick[which]}</h2>
        <button type="button" className="plain" onClick={() => box.current?.close()}>{w.close}</button>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={w.search} aria-label={w.search} />
        <button type="button" className="solid" onClick={onMap}>{w.onMap}</button>
      </div>
      {!found.length && <p>{w.nothing}</p>}
      {GROUPS.map((group) => {
        const list = found.filter((p) => p.group === group)
        if (!list.length) return null
        return (
          <section key={group}>
            <h3>{w.groups[group]}</h3>
            <ul>
              {list.map((p) => (
                <li key={`${p.name}${p.lat}`}>
                  <button type="button" onClick={() => onPick(p)}>{placeName(p, lang)}</button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </dialog>
  )
}
