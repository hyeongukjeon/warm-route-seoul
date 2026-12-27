import { useEffect, useState } from 'react'
import { backend } from './backend.ts'
import type { Stop } from './core/planner.ts'

export type Live = { state: 'same' } | { state: 'differs'; stops: Stop[] } | { state: 'offline' } | null

const known = new Map<string, Record<string, number>>()

/**
 * Asks the database for the opening hours it has now. The question holds only a time
 * and the advisory switch, so the server never learns where anyone walks.
 */
export async function openAt(minute: number, advisory: boolean): Promise<Record<string, number>> {
  const at = new Date(minute * 60_000).toISOString().slice(0, 16)
  const key = `${at}${advisory}`
  const hit = known.get(key)
  if (hit) return hit
  if (!backend) throw new Error('no backend in this build')
  const { data, error } = await backend.rpc('open_shelters', { p_at: at, p_advisory: advisory })
  if (error || !data) throw new Error(error?.code ?? 'empty answer')
  known.set(key, data as Record<string, number>)
  return data as Record<string, number>
}

export function useLiveCheck(stops: Stop[], advisory: boolean): Live {
  const [answer, setAnswer] = useState<{ key: string; live: Live } | null>(null)
  const key = JSON.stringify([advisory, stops.map((s) => [s.shelter.id, Math.floor(s.arrive), s.closes])])
  useEffect(() => {
    let current = true
    if (!stops.length) return
    // Waits until the slider rests.
    const timer = setTimeout(async () => {
      try {
        const open = await Promise.all(stops.map((s) => openAt(Math.floor(s.arrive), advisory)))
        if (!current) return
        const wrong = stops.filter((s, i) => open[i][s.shelter.id] !== s.closes)
        setAnswer({ key, live: wrong.length ? { state: 'differs', stops: wrong } : { state: 'same' } })
      } catch {
        if (current) setAnswer({ key, live: { state: 'offline' } })
      }
    }, 700)
    return () => {
      current = false
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for stops and advisory
  }, [key])
  return answer?.key === key ? answer.live : null
}
