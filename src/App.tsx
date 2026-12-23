import { lazy, Suspense, useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react'
import { currentProfile, subscribeProfile } from './accounts/profileStorage'
import type { ReactNode } from 'react'
import { getAccountGameRevision, subscribeAccountRuntime } from './accounts/runtime'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { GameLoading } from './arcade/GameLoading'
import { GameLoadBoundary, GameViewport } from './GameRoute'
import { createControllerReader } from './games/hardVacuum/controllerInput'
import { topDialog } from './games/hardVacuum/dialogNavigation'
import { controlDialog, dialogControllers, scrollDialog } from './games/hardVacuum/controllerUi'
import { createKeyboardGate } from './games/hardVacuum/keyboardGate'
import { ControlHintsContext } from './games/hardVacuum/controlHints'
import { ArcadeMenu } from './arcade/ArcadeMenu'
import { LAB_PATH } from './branding/lab'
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
const UntitledJumpingGame = lazy(() => import('./games/UntitledJumpingGame').then(m => ({ default: m.UntitledJumpingGame })))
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
  const [controller] = useState(createControllerReader)
  const [keyboard] = useState(createKeyboardGate)
  const [controllerDevice, setControllerDevice] = useState<string>()

  const pollMenuController = useEffectEvent((now: number, dialogs: HTMLCollectionOf<Element>) => {
    // Each game handles its own menus. The live collection lets us skip the
    // second layout read, but a held key must still see screen transitions.
    const gameOwnsMenu = dialogs.length === 1 && !dialogs[0].hasAttribute('data-global-menu')
    if (!keyboard.hasHeldKeys && (!dialogs.length || gameOwnsMenu)) {
      controller.reset()
      return
    }
    const dialog = dialogs.length ? topDialog() : undefined
    keyboard.enter(`${pathname}:${dialog?.dataset.dialogScreen ?? 'game'}`)
    if (!dialog?.dataset.globalMenu) { controller.reset(); return }
    let pads: (Gamepad | null)[] = []
    try { pads = [...navigator.getGamepads?.() ?? []] } catch { /* Keyboard remains available. */ }
    const control = dialogControllers.get(dialog)
    const focused = document.hasFocus() && document.visibilityState !== 'hidden'
    const input = controller.sample(pads, `menu:${dialog.dataset.dialogScreen}`, now, focused, control ? 'spatial' : undefined)
    if (controller.device !== controllerDevice) setControllerDevice(controller.device)
    if (control) return control(input, now)
    if (input.pressed.includes(controller.layout.buttons.back)) controlDialog(dialog, 'back')
    else if (input.pressed.includes(controller.layout.buttons.confirm)) controlDialog(dialog, 'confirm')
    else if (input.navigation) controlDialog(dialog, input.navigation)
    scrollDialog(dialog, input.scroll * 8)
  })
  useEffect(() => {
    controller.reset()
    let frame: number
    const dialogs = document.getElementsByClassName('game-dialog')
    const poll = (now: number) => { pollMenuController(now, dialogs); frame = requestAnimationFrame(poll) }
    const reset = () => { controller.reset(); keyboard.reset() }
    const keyDown = (event: KeyboardEvent) => {
      // Controller-generated Escape events have no keyup and are not physical keys.
      if (!event.isTrusted || event.altKey || event.ctrlKey || event.metaKey) return
      const screen = `${window.location.pathname}:${topDialog()?.dataset.dialogScreen ?? 'game'}`
      if (!keyboard.press(event.code || event.key, screen, event.repeat)) {
        event.preventDefault(); event.stopImmediatePropagation()
      }
    }
    const keyUp = (event: KeyboardEvent) => { if (event.isTrusted) keyboard.release(event.code || event.key) }
    window.addEventListener('keydown', keyDown, true); window.addEventListener('keyup', keyUp, true)
    window.addEventListener('blur', reset); window.addEventListener('focus', reset)
    document.addEventListener('visibilitychange', reset)
    frame = requestAnimationFrame(poll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('blur', reset); window.removeEventListener('focus', reset)
      document.removeEventListener('visibilitychange', reset)
      window.removeEventListener('keydown', keyDown, true); window.removeEventListener('keyup', keyUp, true)
    }
  }, [controller, keyboard])
  const onExit = () => navigate('/', { replace: true })

  return (
    <ControlHintsContext.Provider value={{ connected: !!controllerDevice, device: controllerDevice, layout: controller.layout }}>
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
      <Route path={`${LAB_PATH}/*`} element={<GameViewport><UntitledJumpingGame onExit={onExit} /></GameViewport>} />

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
    </ControlHintsContext.Provider>
  )
}
