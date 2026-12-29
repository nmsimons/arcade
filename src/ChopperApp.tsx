import { Suspense } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { MenuControls } from './MenuControls'
import { GameLoadBoundary, GameViewport } from './GameRoute'
import { GameLoading } from './arcade/GameLoading'
import ChopperValley from './games/chopperValley/ChopperValley'
import { getPlatform } from './platform/runtime'

export function ChopperApp() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const quit = () => void getPlatform().quit?.()
  const back = pathname === '/chopper-valley' ? quit : () => navigate('/chopper-valley', { replace: true })
  return <MenuControls>
    <GameLoadBoundary key={pathname} onExit={back}>
      <Suspense fallback={<GameLoading onExit={back} />}>
        <Routes>
          <Route path="/chopper-valley/:valley?" element={<GameViewport><ChopperValley onExit={quit} /></GameViewport>} />
          <Route path="*" element={<Navigate to="/chopper-valley" replace />} />
        </Routes>
      </Suspense>
    </GameLoadBoundary>
  </MenuControls>
}
