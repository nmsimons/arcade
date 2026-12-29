import { lazy, Suspense, useState, useSyncExternalStore } from 'react'
import { currentProfile, subscribeProfile } from './accounts/profileStorage'
import type { ReactNode } from 'react'
import { getAccountGameRevision, subscribeAccountRuntime } from './accounts/runtime'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { GameLoading } from './arcade/GameLoading'
import { GameLoadBoundary, GameViewport } from './GameRoute'
import { MenuControls } from './MenuControls'
import { ArcadeMenu } from './arcade/ArcadeMenu'
import { LAB_PATH } from './branding/lab'
import { LabRoute } from './games/LabRoute'
import { MUSIC_APP_PATH } from './arcade/games'

const HardVacuumGame = lazy(() => import('./games/HardVacuumGame').then(m => ({ default: m.HardVacuumGame })))
const HelloWorldGame = lazy(() => import('./games/HelloWorldGame').then(m => ({ default: m.HelloWorldGame })))
const KickballGame = lazy(() => import('./games/KickballGame').then(m => ({ default: m.KickballGame })))
const DishJamGame = lazy(() => import('./games/DishJamGame').then(m => ({ default: m.DishJamGame })))
const FinalApproachGame = lazy(() => import('./games/FinalApproachGame').then(m => ({ default: m.FinalApproachGame })))
const NoExitGame = lazy(() => import('./games/NoExitGame').then(m => ({ default: m.NoExitGame })))
const SlingLoadGame = lazy(() => import('./games/SlingLoadGame').then(m => ({ default: m.SlingLoadGame })))
const ChopperValley = lazy(() => import('./games/chopperValley/ChopperValley'))
const UrbanFireGame = lazy(() => import('./games/UrbanFireGame').then(m => ({ default: m.UrbanFireGame })))
const LightingLab = import.meta.env.DEV ? lazy(() => import('./games/jumping/LightingLab')) : null
const ModelReview = import.meta.env.DEV ? lazy(() => import('./games/jumping/PlayerModelReview')) : null
const EndingReview = import.meta.env.DEV ? lazy(() => import('./games/jumping/EndingReview')) : null
/** The arcade's music studio (docs/music.md): development-only, as saving songs needs the dev server. */
const MusicApp = import.meta.env.DEV ? lazy(() => import('./musicApp/MusicApp')) : null
const StoryEditor = import.meta.env.DEV ? lazy(() => import('./games/chopperValley/story/StoryEditor')) : null

export default function App({ accountControls }: { accountControls?: ReactNode }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const profile = useSyncExternalStore(subscribeProfile, currentProfile)
  const accountGameRevision = useSyncExternalStore(subscribeAccountRuntime, getAccountGameRevision)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const onExit = () => navigate('/', { replace: true })

  return (
    <MenuControls>
    {accountControls}
    <GameLoadBoundary key={`${profile}:${accountGameRevision}:${pathname === LAB_PATH || pathname.startsWith(`${LAB_PATH}/`) ? LAB_PATH : pathname}`} onExit={onExit}>
    <Suspense fallback={<GameLoading onExit={onExit} />}>
    <Routes>
      <Route
        path="/"
        element={
          <ArcadeMenu selectedIndex={selectedIndex} onSelection={setSelectedIndex} onPlay={navigate} />
        }
      />

      <Route path="/hard-vacuum" element={<GameViewport><HardVacuumGame onExit={() => navigate('/', { replace: true })} /></GameViewport>} />
      <Route path="/final-approach" element={<GameViewport><FinalApproachGame onExit={() => navigate('/', { replace: true })} /></GameViewport>} />
      <Route path="/no-exit" element={<GameViewport><NoExitGame onExit={() => navigate('/', { replace: true })} /></GameViewport>} />
      <Route path="/urban-fire" element={<GameViewport><UrbanFireGame onExit={() => navigate('/', { replace: true })} /></GameViewport>} />
      <Route path="/bumper-ball" element={<GameViewport><KickballGame onExit={() => navigate('/', { replace: true })} /></GameViewport>} />
      <Route path="/dish-jam" element={<GameViewport><DishJamGame onExit={onExit} /></GameViewport>} />
      <Route path="/sling-load" element={<GameViewport><SlingLoadGame onExit={() => navigate('/', { replace: true })} /></GameViewport>} />
      {StoryEditor && <Route path="/chopper-valley/story" element={<StoryEditor />} />}
      <Route path="/chopper-valley/:valley?" element={<GameViewport><ChopperValley onExit={onExit} /></GameViewport>} />
      <Route path="/hello-world" element={<GameViewport><HelloWorldGame onExit={() => navigate('/', { replace: true })} /></GameViewport>} />
      {MusicApp && <Route path={MUSIC_APP_PATH} element={<MusicApp />} />}
      {/* The studio was L.A.B.'s music lab until December 11, 2026. */}
      {MusicApp && <Route path={`${LAB_PATH}/music`} element={<Navigate to={MUSIC_APP_PATH} replace />} />}
      {LightingLab && <Route path={`${LAB_PATH}/lighting-lab`} element={<LightingLab />} />}
      {ModelReview && <Route path={`${LAB_PATH}/model-review`} element={<ModelReview />} />}
      {EndingReview && <Route path={`${LAB_PATH}/ending-review`} element={<EndingReview />} />}
      <Route path={`${LAB_PATH}/*`} element={<LabRoute onExit={onExit} />} />

      {/* Back-compat redirects */}
      <Route path="/games/hard-vacuum" element={<Navigate to="/hard-vacuum" replace />} />
      <Route path="/games/final-approach" element={<Navigate to="/final-approach" replace />} />
      <Route path="/games/no-exit" element={<Navigate to="/no-exit" replace />} />
      <Route path="/games/urban-fire" element={<Navigate to="/urban-fire" replace />} />
      <Route path="/games/bumper-ball" element={<Navigate to="/bumper-ball" replace />} />
      <Route path="/games/dish-jam" element={<Navigate to="/dish-jam" replace />} />
      <Route path="/games/sling-load" element={<Navigate to="/sling-load" replace />} />
      <Route path="/games/hello-world" element={<Navigate to="/hello-world" replace />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
    </GameLoadBoundary>
    </MenuControls>
  )
}
