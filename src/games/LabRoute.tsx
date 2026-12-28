import { useEffect, useState } from 'react'
import { GameLoading } from '../arcade/GameLoading'
import { GameViewport } from '../GameRoute'

type Lab = typeof import('./UntitledJumpingGame')

/** The module and the level catalog use the same loading screen. Mount the
 * game as soon as its module arrives so the catalog fetch doesn't wait for
 * Suspense to reveal a second copy of that screen. */
export function LabRoute({ onExit }: { onExit: () => void }) {
  const [loaded, setLoaded] = useState<Lab | { error: unknown }>()
  useEffect(() => {
    let active = true
    import('./UntitledJumpingGame').then(
      module => { if (active) setLoaded(module) },
      error => { if (active) setLoaded({ error }) },
    )
    return () => { active = false }
  }, [])
  if (!loaded) return <GameLoading onExit={onExit} />
  // Keep the shared error boundary's recovery screen and initial Reload focus.
  if ('error' in loaded) throw loaded.error
  const { UntitledJumpingGame } = loaded
  return <GameViewport><UntitledJumpingGame onExit={onExit} /></GameViewport>
}
