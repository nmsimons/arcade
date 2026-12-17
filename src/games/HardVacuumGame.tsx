import { lazy, Suspense } from 'react'
import type { HardVacuumGameProps } from './hardVacuum/types'

const StationStudio = import.meta.env.DEV ? lazy(()=>import('./hardVacuum/studio/StationStudio')) : null
const Flight = lazy(()=>import('./hardVacuum/HardVacuumGameImpl').then(m=>({default:m.HardVacuumGame})))

export function HardVacuumGame(props:HardVacuumGameProps) {
  if(StationStudio && new URLSearchParams(location.search).has('studio')) {
    return <Suspense><StationStudio /></Suspense>
  }
  return <Flight {...props} />
}
