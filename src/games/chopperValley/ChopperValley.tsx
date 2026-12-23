import { lazy } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { MainMenu } from './MainMenu'

// A direct flight can return to the title immediately. Only destinations
// need the chart, terrain, story and simulation.
const Dispatch = lazy(() => import('./Dispatch'))

export default function ChopperValley({ onExit }: { onExit: () => void }) {
  const { valley } = useParams()
  if (!valley) return <MainMenu onExit={onExit} />
  if (valley === 'blackwood' || valley === 'training' || valley === 'riverside') {
    return <Dispatch valley={valley} />
  }
  return <Navigate to="/chopper-valley" replace />
}
