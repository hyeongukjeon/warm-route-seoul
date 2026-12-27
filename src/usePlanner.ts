import { useEffect, useRef, useState } from 'react'
import type { Ask, DaySlot, Ready, Reply } from './protocol.ts'
import type { Plan } from './core/planner.ts'

export type Answer = { plan: Plan; slots: DaySlot[]; ask: Omit<Ask, 'id'> }

/** Keeps the last good answer on screen while a new one is worked out. */
export function usePlanner(ask: Omit<Ask, 'id'>) {
  const worker = useRef<Worker | null>(null)
  const latest = useRef(0)
  const asked = useRef(new Map<number, Omit<Ask, 'id'>>())
  const [ready, setReady] = useState<Ready | null>(null)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [problem, setProblem] = useState<'far' | 'same' | 'error' | 'load' | null>(null)

  useEffect(() => {
    const w = new Worker(new URL('./planner.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    w.onerror = () => setProblem('load')
    w.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type === 'ready') return setReady(data)
      if (data.type === 'broken') return setProblem('load')
      const question = asked.current.get(data.id)
      asked.current.delete(data.id)
      if (data.id !== latest.current || !question) return
      if (data.type === 'refused') return setProblem(data.reason)
      setProblem(null)
      setAnswer({ plan: data.plan, slots: data.slots, ask: question })
    }
    return () => w.terminate()
  }, [])

  const key = JSON.stringify(ask)
  useEffect(() => {
    const id = ++latest.current
    const question = JSON.parse(key) as Omit<Ask, 'id'>
    asked.current.set(id, question)
    worker.current?.postMessage({ ...question, id })
  }, [key])

  return { ready, answer, problem }
}
