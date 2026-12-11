import { useEffect, useState } from 'react'
import type { ClipState, MusicEngine } from '../music/musicEngine'

/** What the engine plays, polled: only the grid or the arrangement redraws as the clips go round. */
export function useClipStates(engine: () => MusicEngine | null) {
  const [states, setStates] = useState<ClipState[]>([])
  useEffect(() => {
    let last = ''
    const timer = setInterval(() => {
      const next = engine()?.clipStates() ?? [], key = JSON.stringify(next.map(s => [s.slot, s.queued, s.arranged, s.region, s.returning, Math.floor(s.step)]))
      if (key !== last) { last = key; setStates(next) }
    }, 60)
    return () => clearInterval(timer)
  }, [engine])
  return states
}
