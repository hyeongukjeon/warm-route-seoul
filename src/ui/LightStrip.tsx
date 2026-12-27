import { useEffect, useRef, useState } from 'react'
import { clock, type Words } from '../i18n.ts'

const TOP = 34
const PLOT = 96
const AXIS = 24

/** One day as a band of street: yellow from the ground up for the share with an open shelter nearby. */
export function LightStrip({ day, step, minute, onMinute, percent, w }: {
  day: number[]
  step: number
  minute: number
  onMinute: (m: number) => void
  percent: (share: number) => string
  w: Words
}) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(343)
  useEffect(() => {
    const seen = new ResizeObserver(([e]) => setWidth(Math.max(260, e.contentRect.width)))
    seen.observe(box.current!)
    return () => seen.disconnect()
  }, [])

  const x = (m: number) => (m / 1440) * width
  const y = (share: number) => TOP + PLOT * (1 - share)
  const runs: { from: number; to: number; share: number }[] = []
  day.forEach((share, i) => {
    const last = runs[runs.length - 1]
    if (last && Math.abs(last.share - share) < 1e-9) last.to = (i + 1) * step
    else runs.push({ from: i * step, to: (i + 1) * step, share })
  })
  const now = day[minute / step]
  // One label, on the longest stretch near the top of the day.
  const best = Math.max(...day)
  const flat = day.map((v) => v > best * 0.97)
  const from = flat.indexOf(true)
  let to = from
  while (flat[to + 1]) to++
  const tag = `${clock(minute)}  ${percent(now)}`
  const tagWidth = tag.length * 9 + 22
  const at = x(minute + step / 2)
  const tagX = Math.min(Math.max(at - tagWidth / 2, 0), width - tagWidth)

  return (
    <div className="plot" ref={box}>
      <svg width={width} height={TOP + PLOT + AXIS} aria-hidden="true">
        <rect x="0" y={TOP} width={width} height={PLOT} className="cold" />
        <path
          className="light"
          d={`M0 ${TOP + PLOT}${runs.map((r) => `V${y(r.share).toFixed(1)}H${x(r.to).toFixed(1)}`).join('')}V${TOP + PLOT}Z`}
        />
        {best > 0.2 && x((to - from + 1) * step) > 90 && (
          <text x={x(((from + to + 1) / 2) * step)} y={y(best) + 22} textAnchor="middle" className="lit">{percent(best)}</text>
        )}
        {[0, 6, 12, 18, 24].map((h) => (
          <text key={h} x={x(h * 60)} y={TOP + PLOT + 19} textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'} className="hour">
            {h === 24 ? '24:00' : clock(h * 60)}
          </text>
        ))}
        <line x1={at} x2={at} y1={TOP - 6} y2={TOP + PLOT} className="now halo" />
        <line x1={at} x2={at} y1={TOP - 6} y2={TOP + PLOT} className="now" />
        <circle cx={at} cy={y(now)} r="6" className="dot" />
        <rect x={tagX} y="0" width={tagWidth} height={TOP - 6} className="now-tag" />
        <text x={tagX + tagWidth / 2} y={TOP - 14} textAnchor="middle" className="now-text">{tag}</text>
      </svg>
      <input
        type="range" min={0} max={1440 - step} step={step} value={minute}
        aria-label={w.gap.strip} aria-valuetext={w.gap.slot(clock(minute), percent(now))}
        onChange={(e) => onMinute(Number(e.target.value))}
      />
    </div>
  )
}
