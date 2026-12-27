import { useEffect, useRef, useState } from 'react'
import type { DaySlot } from '../protocol.ts'
import { clock, type Words } from '../i18n.ts'

const TOP = 34
const PLOT = 132
const BAND = 26
const AXIS = 24
const HEIGHT = TOP + PLOT + BAND + AXIS

type Run = { from: number; to: number; value: number | null; total: number | null }

/** Neighbouring departure times with the same answer become one step. */
function runsOf(slots: DaySlot[], same: (a: DaySlot, b: DaySlot) => boolean): Run[] {
  const runs: (Run & { last: DaySlot })[] = []
  for (const s of slots) {
    const top = runs[runs.length - 1]
    if (top && same(top.last, s)) {
      top.to = s.minute
      top.last = s
    } else runs.push({ from: s.minute, to: s.minute, value: s.longest, total: s.total, last: s })
  }
  return runs
}

export function DayStrip({ slots, minute, limit, onMinute, w }: {
  slots: DaySlot[]
  minute: number
  limit: number
  onMinute: (m: number) => void
  w: Words
}) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(343)
  useEffect(() => {
    const seen = new ResizeObserver(([e]) => setWidth(Math.max(260, e.contentRect.width)))
    seen.observe(box.current!)
    return () => seen.disconnect()
  }, [])

  const first = slots[0].minute
  const last = slots[slots.length - 1].minute
  const step = slots[1].minute - first
  const x = (m: number) => ((m - first) / (last - first + step)) * width
  const top = Math.max(...slots.map((s) => s.shortest), limit) * 1.04
  const y = (v: number) => TOP + PLOT * (1 - v / top)
  const base = TOP + PLOT

  const steps = runsOf(slots, (a, b) => Math.round(a.longest ?? -1) === Math.round(b.longest ?? -1) && (a.longest !== null || Math.round(a.shortest) === Math.round(b.shortest)))
  const fits = (s: DaySlot) => (s.longest ?? s.shortest) <= limit + 0.5
  const good = runsOf(slots, (a, b) => fits(a) === fits(b)).filter((r) => fits(slots.find((s) => s.minute === r.from)!))
  const now = slots.reduce((a, s) => (Math.abs(s.minute - minute) < Math.abs(a.minute - minute) ? s : a))
  const say = (s: DaySlot) => (s.longest === null ? (fits(s) ? w.m(s.shortest) : w.noRoute) : w.m(s.longest))
  const label = w.slot(clock(now.minute), say(now))
  const at = x(now.minute) + (step / 2 / (last - first + step)) * width
  const nowTop = y(now.longest ?? now.shortest)
  const tag = `${clock(now.minute)}  ${say(now)}`
  const tagWidth = tag.length * 9 + 22
  const tagX = Math.min(Math.max(at - tagWidth / 2, 0), width - tagWidth)

  return (
    <section className="day">
      <h2>{w.when}</h2>
      <p className="hint">{w.whenHint}</p>
      <div className="plot" ref={box}>
        <svg width={width} height={HEIGHT} aria-hidden="true">
          <defs>
            <pattern id="over" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="7" height="7" className="fill-out" />
              <rect width="3" height="7" className="fill-deep" />
            </pattern>
            <pattern id="none" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="1.5" height="7" className="fill-none" />
            </pattern>
          </defs>
          {steps.map((r) => {
            const slot = slots.find((s) => s.minute === r.from)!
            const v = r.value ?? slot.shortest
            const left = x(r.from)
            const wide = x(r.to + step) - left
            const fill = fits(slot) ? 'var(--out)' : r.value === null ? 'url(#none)' : 'url(#over)'
            return (
              <g key={r.from}>
                <rect x={left} y={y(v)} width={Math.max(wide - 1.5, 1)} height={base - y(v)} fill={fill} />
                {r.value === null && !fits(slot) && wide > 78 && (
                  <text x={left + wide / 2} y={base - 14} className="none" textAnchor="middle">{w.noRoute}</text>
                )}
                {r.value !== null && wide > 62 && (
                  <text x={left + wide / 2} y={y(v) + 22} className="on" textAnchor="middle">{w.m(v)}</text>
                )}
              </g>
            )
          })}
          <line x1="0" x2={width} y1={y(limit)} y2={y(limit)} className="limit" />
          <text x={width} y={y(limit) - 6} textAnchor="end" className="limit-name">{w.m(limit)}</text>
          <line x1="0" x2={width} y1={base} y2={base} className="base" />
          {good.map((r) => {
            const left = x(r.from)
            const wide = x(r.to + step) - left
            const range = `${clock(r.from)}–${clock(r.to)}`
            return (
              <g key={r.from}>
                <rect x={left} y={base + 3} width={Math.max(wide - 1.5, 2)} height={BAND - 4} className="good" />
                {wide > 100 && (
                  <text x={left + wide / 2} y={base + BAND - 7} textAnchor="middle" className="range">
                    {wide > 190 ? `${range}, ${w.within(w.m(limit))}` : range}
                  </text>
                )}
              </g>
            )
          })}
          {[6, 9, 12, 15, 18, 21].map((h) => (
            <text key={h} x={x(h * 60)} y={HEIGHT - 5} textAnchor="middle" className="hour">{clock(h * 60)}</text>
          ))}
          <line x1={at} x2={at} y1={TOP - 6} y2={base + BAND} className="now" />
          <circle cx={at} cy={nowTop} r="6" className="dot" />
          <rect x={tagX} y="0" width={tagWidth} height={TOP - 6} className="now-tag" />
          <text x={tagX + tagWidth / 2} y={TOP - 14} textAnchor="middle" className="now-text">{tag}</text>
        </svg>
        <input
          type="range" min={first} max={last} step={step} value={now.minute}
          aria-label={w.time} aria-valuetext={label}
          onChange={(e) => onMinute(Number(e.target.value))}
        />
      </div>
      <details>
        <summary>{w.table}</summary>
        <table>
          <thead><tr><th>{w.tTime}</th><th>{w.tLongest}</th><th>{w.tTotal}</th></tr></thead>
          <tbody>
            {steps.map((r) => (
              <tr key={r.from}>
                <td>{r.from === r.to ? clock(r.from) : `${clock(r.from)}–${clock(r.to)}`}</td>
                <td>{r.value === null ? w.noRoute : w.m(r.value)}</td>
                <td>{r.total === null ? '' : w.m(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}
