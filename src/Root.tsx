import { lazy, Suspense, useSyncExternalStore } from 'react'
import App from './App.tsx'
import { MARK } from './share.ts'
import { WalkPage } from './WalkPage.tsx'

const GapPage = lazy(() => import('./GapPage.tsx'))

const onHash = (change: () => void) => {
  addEventListener('hashchange', change)
  return () => removeEventListener('hashchange', change)
}

/** A link with a walk in it opens that walk, #gaps the gap map, and anything else the planner. */
export function Root() {
  const hash = useSyncExternalStore(onHash, () => location.hash)
  if (hash.startsWith(MARK)) return <WalkPage key={hash} code={hash.slice(MARK.length)} />
  if (hash === '#gaps') return <Suspense fallback={null}><GapPage /></Suspense>
  return <App />
}
