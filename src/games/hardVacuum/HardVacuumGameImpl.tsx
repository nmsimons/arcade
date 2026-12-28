import { useEffect, useEffectEvent, useRef, useState, useCallback } from 'react'
import type { ButtonHTMLAttributes, PointerEvent } from 'react'
import type { HardVacuumGameProps, Vector2 } from './types'
import type { BerthId } from './campaignWorld'
import { BERTHS } from './campaignWorld'
import type { ShipUpgrade } from './upgrades'
import { blasterCapacity } from './upgrades'
import { sounds } from './sound'
import { EnableSound } from '../EnableSound'
import { ExpeditionHud, ExpeditionOverlay, StationSurveyControls } from './expeditionUi'
import { DevelopmentPanel } from './DevelopmentPanel'
import { havenPosition, regionForRoom } from './campaign'
import { interaction, newExpedition, sectorAt, type Expedition } from './expedition'
import { GL_DOCK_LABEL_OFFSET, havenDockStencilVisible } from './campaignFloor'
import { createExpeditionSaveSession } from './expeditionSave'
import { createGameSession } from './gameSession'
import type { GameCommand } from './gameSession'
import { playSessionAudio } from './sessionAudio'
import { surveyView } from './surveyView'
import { RED_ROCK_DETONATION_DELAY } from './tuning'
import { FLIGHT_KEYS, flightInput } from './flightInput'
import { drawHardVacuumFrame } from './render'
import { FlightScene } from './webgl/scene'
import { KeyboardDialog } from './KeyboardDialog'
import { FlightMotion } from './flightMotion'
import { flightCameraZoom } from './flightCamera'
import { stepShipAppearance, stepHullSparks } from './shipRender'
import { controllerHavenAction, createControllerReader } from './controllerInput'
import { controllerFlightHelp, controllerButtonLabel, controllerTurnLabel } from './controllerLayouts'
import { ControllerHelp } from './ControllerHelp'
import { controllerDialog, controlDialog, dialogControllers } from './controllerUi'
import { ControlHintsContext, controlHint } from './controlHints'
import { ControlPrompt } from './ControlPrompt'
import { TrainingHud, TrainingOverlay } from './TrainingUi'
import { useGameMusic } from '../../music/useGameMusic'
import type { MusicMood } from '../../music/musicChannel'

/** The song Hard Vacuum plays (docs/music.md), a file in public/music/songs, or null for none yet. It plays in flight,
 * turned down in menus and fading out at a checkpoint, where the store's own music takes over. */
const HARD_VACUUM_SONG: string | null = null
const CONTROLLER_PROMPT = 'Best with a controller. Connect one and press any button.'

/** Browser adapter: focus, input, menus, snapshots, audio, storage and presentation only. */
export function HardVacuumGame({ onExit }: HardVacuumGameProps) {
  const [trainingFrom,setTrainingFrom]=useState<'menu' | 'paused' | null>(null)
  // The expedition's music, in the game's audio context; flight training plays under it, turned down.
  const music = useGameMusic('hard-vacuum', HARD_VACUUM_SONG)
  useEffect(() => { sounds.setMusic(music.channel); return () => sounds.setMusic(null) }, [music.channel])
  useEffect(() => () => sounds.shutdown(), [])
  // Keep the live expedition (including velocity, tether and world objects),
  // not just its save. Only the visible flight owns input, audio and animation.
  return <>
    <HardVacuumFlight active={trainingFrom===null} onExit={onExit} training={false} onTraining={fromPause=>setTrainingFrom(fromPause ? 'paused' : 'menu')} music={music} />
    {trainingFrom!==null && <HardVacuumFlight onExit={()=>setTrainingFrom(null)} training returnToExpedition={trainingFrom==='paused'} />}
  </>
}

export function HardVacuumFlight({ onExit, preview, training, active: visible = true, returnToExpedition = false, onTraining, music }: HardVacuumGameProps & {
  preview?:Expedition;training:boolean;active?:boolean;returnToExpedition?:boolean;onTraining?:(fromPause:boolean)=>void
  music?:ReturnType<typeof useGameMusic>
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [graphicsFailed,setGraphicsFailed]=useState(false)
  const active=visible && !graphicsFailed
  const [controller] = useState(createControllerReader)
  const CONTROLLER = controller.layout.buttons
  const [controllerConnected, setControllerConnected] = useState(false)
  const [device, setDevice] = useState<string>()
  const [controllerStatus, setControllerStatus] = useState(CONTROLLER_PROMPT)
  const controllerWasConnectedRef = useRef(false)
  const controllerConnectedRef = useRef(false)
  const focusedRef = useRef(true)
  const drawnCenter = useRef<Vector2 | undefined>(undefined)
  const canvasSizeRef = useRef({ width: 800, height: 600 })
  // A Studio test never opens a pilot's save, including the backup and
  // recovery paths. The temporary world dies with its iframe.
  const [saveSession] = useState(()=>preview || training
    ? createExpeditionSaveSession(()=>({getItem:()=>null,setItem:()=>{}}))
    : createExpeditionSaveSession())
  const [session] = useState(() => {
    const initial = preview ?? (saveSession.load.status === 'valid' ? saveSession.load.expedition : newExpedition())
    const game = createGameSession(initial, { seed: preview ? 713 : Date.now() >>> 0, training })
    if(preview)game.command({type:'start'})
    return game
  })
  const [view, setView] = useState(() => session.snapshot())
  const { gameState, expedition, shields, hud, lostCredits } = view
  const [hasSave, setHasSave] = useState(saveSession.load.status === 'valid')
  const [saveIssue, setSaveIssue] = useState('')
  const [exitSaveFailed, setExitSaveFailed] = useState(false)
  const [loadBlocked, setLoadBlocked] = useState(!['valid', 'missing'].includes(saveSession.load.status) || (saveSession.load.status === 'missing' && saveSession.backup.status === 'valid'))
  const mapOpenRef = useRef(false)
  const [mapOpen, setMapOpen] = useState(false)
  const mapOverviewRef = useRef(false)
  const [mapOverview, setMapOverview] = useState(false)
  const [mapZoom, setMapZoom] = useState(1)
  const mapZoomRef = useRef(1)
  const mapFocusRef = useRef<Vector2 | undefined>(undefined)
  const [journalOpen, setJournalOpen] = useState(false)
  const [devOpen, setDevOpen] = useState(false)
  const devOpenRef = useRef(false)
  const [devMapRevealed, setDevMapRevealed] = useState(false)
  const persistExpedition = useCallback((state = session.expedition) => {
    if (training || preview) return true
    const result = saveSession.save(state)
    if (result.status === 'saved') {
      setSaveIssue(''); setExitSaveFailed(false); setHasSave(true)
    } else if ('message' in result) setSaveIssue(result.message)
    return result.status === 'saved' || result.status === 'inactive'
  }, [saveSession, session, training, preview])
  const flushEvents = useCallback(() => {
    let publish = false, persist = false
    for (const event of session.drainEvents()) {
      if (event.type === 'audio') playSessionAudio(event)
      else if (event.type === 'persist') persist = true
      else publish = true
    }
    if (publish || persist) {
      // A committed transition must never leave the HUD on an older snapshot,
      // even if it falls between the ordinary HUD refresh ticks.
      const next = session.snapshot()
      setView(next)
      if (persist) persistExpedition(next.expedition)
    }
  }, [session, persistExpedition])
  const dispatch = useCallback((command: GameCommand) => {
    session.command(command)
    flushEvents()
  }, [session, flushEvents])
  const startGame = (fresh = false) => {
    if (fresh) saveSession.startNew()
    else if (!saveSession.activate()) return
    setLoadBlocked(false); setHasSave(true); setExitSaveFailed(false)
    mapOpenRef.current = false; setMapOpen(false)
    dispatch({ type: 'start', fresh })
  }
  const recoverSave = () => {
    const result = saveSession.recoverBackup()
    if (result.status === 'failed') { setSaveIssue(result.message); return }
    setLoadBlocked(false); setHasSave(true); setExitSaveFailed(false)
    dispatch({ type: 'load', expedition: result.expedition })
  }
  const resumeFlight = () => { setJournalOpen(false); dispatch({ type: 'resume' }) }
  const shootBlaster = () => dispatch({ type: 'blaster' })
  const teleportHome = () => dispatch({ type: 'teleport' })
  const interactWithFloor = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 || training || session.mode !== 'playing' || mapOpenRef.current || devOpenRef.current) return
    const state = session.expedition, ship = session.refs.shipRef.current
    const action = interaction(state, ship)
    if (!action?.ready || (action.kind === 'dock' && !havenDockStencilVisible(state, session.refs.runtimeRef.current))) return
    const target = action.kind === 'dock' ? havenPosition(state) : BERTHS.find(berth => berth.id === action.id)?.pos
    if (!target) return
    const bounds = event.currentTarget.getBoundingClientRect(), { width, height } = canvasSizeRef.current
    const zoom = flightCameraZoom(width, height)
    const center = drawnCenter.current ?? ship.pos
    const x = center.x + ((event.clientX - bounds.left) * width / bounds.width - width / 2) / zoom
    const y = center.y + ((event.clientY - bounds.top) * height / bounds.height - height / 2) / zoom
    // Keep the original centre hit area as well as the lettering below
    // the ship on the recessed WebGL deck.
    const offset=action.kind==='dock' ? GL_DOCK_LABEL_OFFSET : 0
    if (Math.abs(x - target.x) <= 75 && y >= target.y - 24 / zoom && y <= target.y + offset + 24 / zoom) {
      event.currentTarget.focus({ preventScroll: true })
      dispatch({ type: 'interact' })
    }
  }
  const buyUpgrade = (id: ShipUpgrade) => dispatch({ type: 'upgrade', id })
  const relocateHaven = (berth: BerthId) => dispatch({ type: 'relocate', berth })
  const setDevelopmentOpen = useCallback((open: boolean) => {
    if (training) return
    devOpenRef.current = open; setDevOpen(open)
    dispatch({ type: 'suspend', suspended: open || mapOpenRef.current })
  }, [dispatch, training])
  const jumpToDevelopmentLevel = (berth: BerthId) => {
    if (!import.meta.env.DEV || !saveSession.activate()) return
    setJournalOpen(false); mapOpenRef.current = false; setMapOpen(false)
    dispatch({ type: 'jump', berth }); setDevelopmentOpen(false)
  }
  const grantDevelopmentCredits = () => {
    if (import.meta.env.DEV) dispatch({ type: 'credits' })
  }
  const toggleOverview = useCallback(() => {
    mapFocusRef.current = undefined
    mapOverviewRef.current = !mapOverviewRef.current
    setMapOverview(mapOverviewRef.current)
  }, [])
  const setSurveyOpen = useCallback((open: boolean) => {
    if (training) return
    mapOpenRef.current = open; setMapOpen(open)
    dispatch({ type: 'suspend', suspended: open || devOpenRef.current })
    if (open) {
      mapFocusRef.current = undefined
      if (import.meta.env.DEV && devMapRevealed) { mapOverviewRef.current = true; setMapOverview(true) }
      sounds.stopThrust(); sounds.stopPhaser(); sounds.stopRepairHum(); sounds.stopRadiation()
    }
  }, [dispatch, devMapRevealed, training])
  const toggleMapZoom = useCallback(() => {
    mapZoomRef.current = mapZoomRef.current === 1 ? 2 : 1
    mapFocusRef.current = undefined; setMapZoom(mapZoomRef.current)
  }, [])
  const panSurvey = (dx: number, dy: number) => {
    if (mapZoomRef.current === 1 || (!dx && !dy)) return
    const pos = session.mode === 'menu' ? session.expedition.position : session.refs.shipRef.current.pos
    const { width, height } = canvasSizeRef.current
    const survey = surveyView(pos, width, height, mapOverviewRef.current, mapZoomRef.current, mapFocusRef.current)
    mapFocusRef.current = { x: survey.center.x + dx / survey.scale, y: survey.center.y + dy / survey.scale }
  }
  const toggleDevelopmentMap = () => {
    if (!import.meta.env.DEV) return
    const revealed = !devMapRevealed; setDevMapRevealed(revealed)
    if (revealed) {
      mapOverviewRef.current = true; setMapOverview(true)
      setSurveyOpen(true); setDevelopmentOpen(false)
    }
  }
  const pollController = useEffectEvent((timestamp: number, dt: number) => {
    let pads: (Gamepad | null)[] = [], available = true
    try { if (navigator.getGamepads) pads = [...navigator.getGamepads()]; else available = false }
    catch { available = false }
    const dialog = session.mode === 'playing' && !mapOpenRef.current && !devOpenRef.current && !graphicsFailed
      ? undefined : controllerDialog(rootRef.current)
    const isMap = dialog?.dataset.controllerMode === 'map'
    const screen = dialog ? `${isMap ? 'map' : 'menu'}:${dialog.dataset.dialogScreen}`
      : mapOpenRef.current ? 'inactive:map'
      : session.mode === 'playing' && !devOpenRef.current ? 'flight' : `inactive:${session.mode}`
    const focused = focusedRef.current && document.hasFocus() && document.visibilityState !== 'hidden'
    const control = dialog && dialogControllers.get(dialog)
    const input = controller.sample(pads, screen, timestamp, focused, control ? 'spatial' : undefined)
    if (controller.device !== device) setDevice(controller.device)
    if (input.connected !== controllerConnected) setControllerConnected(input.connected)
    controllerConnectedRef.current=input.connected
    if (input.connected) controllerWasConnectedRef.current = true
    const status = !available ? 'Controller access unavailable. Keyboard controls still work.'
      : input.unsupported ? 'Controller detected without a standard layout. Use keyboard controls.'
      : input.connected ? 'Controller connected'
      : controllerWasConnectedRef.current ? 'Controller disconnected. Reconnect or use keyboard controls.'
      : CONTROLLER_PROMPT
    if (status !== controllerStatus) setControllerStatus(status)
    session.command({ type: 'controller', input: input.flight })
    if (input.disconnected && session.mode === 'playing') {
      if (mapOpenRef.current) setSurveyOpen(false)
      dispatch({ type: 'pause' }); return
    }
    if (!focused) return
    const pressed = (button: number) => input.pressed.includes(button)
    if (isMap && dialog) {
      if (pressed(CONTROLLER.back) || pressed(CONTROLLER.map) || pressed(CONTROLLER.pause)) {
        setSurveyOpen(false)
        if (pressed(CONTROLLER.pause) && session.mode === 'playing') dispatch({ type: 'pause' })
      } else {
        if (pressed(CONTROLLER.confirm)) controlDialog(dialog, 'confirm')
        else if (input.navigation) controlDialog(dialog, input.navigation)
        if (pressed(CONTROLLER.mapZoom)) toggleMapZoom()
        if (pressed(CONTROLLER.mapOverview)) toggleOverview()
        panSurvey(input.direction.x * 300 * dt, input.direction.y * 300 * dt)
      }
    } else if (dialog) {
      if (pressed(CONTROLLER.pause) && screen.startsWith('menu:paused-')) controlDialog(dialog, 'back')
      else if (control) control(input, timestamp)
      else if (pressed(CONTROLLER.back)) controlDialog(dialog, 'back')
      else if (pressed(CONTROLLER.confirm)) controlDialog(dialog, 'confirm')
      else if (input.navigation) controlDialog(dialog, input.navigation)
    } else if (screen === 'flight') {
      if (pressed(CONTROLLER.pause)) dispatch({ type: 'pause' })
      else if (pressed(CONTROLLER.map)) setSurveyOpen(true)
      else if (pressed(CONTROLLER.journal)) { setJournalOpen(true); dispatch({ type: 'pause' }) }
      else {
        if (pressed(CONTROLLER.interact) || pressed(CONTROLLER.teleport)) {
          const nearby = !!interaction(session.expedition, session.refs.shipRef.current)
          const action = controllerHavenAction(input.pressed, nearby, controller.layout)
          if (action) dispatch({ type: action })
        }
        if (pressed(CONTROLLER.tether)) dispatch({ type: 'tether' })
        if (pressed(CONTROLLER.blaster)) dispatch({ type: 'blaster' })
      }
    }
  })
  useEffect(() => {
    if (!active || !import.meta.env.DEV) return
    const toggle = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.code !== 'Backquote' && event.key !== String.fromCharCode(96) && event.key !== '~') return
      event.preventDefault(); event.stopImmediatePropagation()
      if (!event.repeat) setDevelopmentOpen(!devOpenRef.current)
    }
    window.addEventListener('keydown', toggle, true)
    return () => window.removeEventListener('keydown', toggle, true)
  }, [active, setDevelopmentOpen])
  useEffect(() => {
    if (!active) return
    controller.reset()
    focusedRef.current = document.hasFocus()
    const handleKeyDown = (e: KeyboardEvent) => {
      if (devOpenRef.current || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const key = e.code === 'Semicolon' ? ';' : e.key.toLowerCase()
      const mode = session.mode
      if (mapOpenRef.current) {
        if (['o', 'z', 'm', 'escape', 'p'].includes(key)) {
          e.preventDefault(); if (e.repeat) return
          if (key === 'o') toggleOverview()
          else if (key === 'z') toggleMapZoom()
          else { setSurveyOpen(false); if (key === 'p' && mode === 'playing') dispatch({ type: 'pause' }) }
        }
        return
      }
      // Shortcuts belong to the visible screen, not the paused flight behind
      // a recorder, confirmation, or failed-save dialog.
      const dialog = controllerDialog(rootRef.current)
      if (dialog && !['paused-false', 'docked-false', ...(import.meta.env.DEV ? ['menu-false'] : [])].includes(dialog.dataset.dialogScreen ?? '')) return
      if (key === 'escape' || key === 'p') {
        if (mode !== 'playing' && mode !== 'paused') return
        e.preventDefault(); if (!e.repeat) dispatch({ type: mode === 'playing' ? 'pause' : 'resume' }); return
      }
      if (key === 'g' && ['playing', 'paused', 'docked'].includes(mode)) {
        e.preventDefault(); if (e.repeat) return
        setJournalOpen(true); if (mode === 'playing') dispatch({ type: 'pause' }); return
      }
      if (key === 'm' && (mode === 'playing' || (import.meta.env.DEV && devMapRevealed))) {
        e.preventDefault(); if (!e.repeat) setSurveyOpen(true); return
      }
      if (mode !== 'playing' || session.expedition.campaign.journey?.riding) return
      if (e.target instanceof HTMLElement && e.target.closest('button, input, a') && ['enter',' ','tab','arrowup','arrowdown','arrowleft','arrowright','home','end'].includes(key)) return
      const actions = { e: 'interact', b: 'blaster', t: 'teleport', f: 'tether' } as const
      if (key in actions) {
        e.preventDefault(); if (!e.repeat) dispatch({ type: actions[key as keyof typeof actions] }); return
      }
      if ([...FLIGHT_KEYS, ' '].includes(key)) { e.preventDefault(); dispatch({ type: 'key', key, pressed: true }) }
    }
    const handleKeyUp = (e: KeyboardEvent) => dispatch({ type: 'key', key: e.code === 'Semicolon' ? ';' : e.key.toLowerCase(), pressed: false })
    const handleBlur = () => { focusedRef.current = false; controller.reset(); if (session.mode === 'playing') dispatch({ type: 'pause' }) }
    const handleFocus = () => { focusedRef.current = true; controller.reset() }
    const handleVisibility = () => { if (document.visibilityState === 'hidden') handleBlur(); else handleFocus() }
    window.addEventListener('blur', handleBlur)
    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('blur', handleBlur); window.removeEventListener('keydown', handleKeyDown); window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('focus', handleFocus); document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [active, session, dispatch, controller, devMapRevealed, toggleOverview, toggleMapZoom, setSurveyOpen])
  const channel = music?.channel
  useEffect(() => {
    if (!channel) return
    // Full in flight, turned down in menus and training, and out at a checkpoint under the store's music.
    const mood: MusicMood = !active ? 'paused' : gameState === 'docked' ? 'ending' : ['playing', 'dying', 'docking'].includes(gameState) ? 'playing' : 'paused'
    channel.setMood(mood)
  }, [channel, active, gameState])
  useEffect(() => {
    if (!active) return
    if (gameState !== 'playing' || devOpen || mapOpen) { sounds.stopThrust(); sounds.stopRepairHum(); sounds.stopPhaser(); sounds.stopRadiation() }
    if (gameState === 'docked' && !devOpen && !mapOpen) sounds.startStoreMusic()
    else sounds.stopStoreMusic()
    return () => { sounds.stopThrust(); sounds.stopStoreMusic(); sounds.stopRepairHum(); sounds.stopPhaser(true); sounds.stopRadiation() }
  }, [active, gameState, devOpen, mapOpen])
  useEffect(() => {
    if (!visible) return
    if (graphicsFailed) {
      // The recovery dialog still needs gamepad navigation, but the
      // simulation must not advance while there is no drawable surface.
      let id=requestAnimationFrame(poll)
      function poll(time:number) {
        pollController(time,0)
        id=requestAnimationFrame(poll)
      }
      return ()=>cancelAnimationFrame(id)
    }
    const canvas = canvasRef.current
    if (!canvas) return
    let rafId=0, lastTime=0
    const fail = () => {
      cancelAnimationFrame(rafId)
      session.clock.reset()
      if (session.mode==='playing') {
        setSurveyOpen(false)
        dispatch({type:'pause'})
      }
      setGraphicsFailed(true)
    }
    let scene:FlightScene
    try { scene=new FlightScene(canvas) }
    catch (error) {
      console.warn('Hard Vacuum could not start WebGL 2.',error)
      fail()
      return
    }
    canvas.addEventListener('webglcontextlost',fail)
    // The backing store retains the paused view. Poll input and advance the
    // clock on every RAF, but only repaint a frozen frame after a change.
    let frozen: { mode: string; map: boolean; overview: boolean; zoom: number; focus?: Vector2; controller: boolean } | undefined
    const invalidate = () => { frozen = undefined }
    const resize = () => { invalidate(); canvasSizeRef.current = { width: window.innerWidth, height: window.innerHeight } }
    resize(); window.addEventListener('resize', resize)
    const motion = new FlightMotion()
    const refs = session.refs
    const flying = () => session.mode === 'playing' && !mapOpenRef.current && !devOpenRef.current && !session.expedition.campaign.journey?.riding
    const moving = () => !mapOpenRef.current && !devOpenRef.current && (session.mode === 'playing' || session.mode === 'docking')
    const sample = () => motion.beforeStep(refs.shipRef.current, refs.rocksRef.current, refs.runtimeRef.current.objects,
      session.expedition.campaign.haven, refs.botsRef.current.units)
    const noKeys = new Set<string>()
    const animate = (timestamp: number) => {
      const dt = Math.min(lastTime ? (timestamp - lastTime) / 1000 : 0, 1 / 30); lastTime = timestamp
      pollController(timestamp, dt)
      // The cover hides the entire demo. Keep one frame for confirmation
      // dialogs and resize, without animating or publishing a hidden HUD.
      const title = session.mode === 'menu' && !mapOpenRef.current
      const interpolate = moving()
      if (!interpolate) motion.reset()
      if (!title) {
        session.advance(timestamp, interpolate ? sample : undefined)
        flushEvents()
      }
      const appearance = refs.shipAppearanceRef.current
      if (flying()) {
        stepShipAppearance(appearance, refs.keysRef.current, dt, refs.shipRef.current.angularVelocity, refs.controllerRef.current)
        const controls = flightInput(refs.keysRef.current, refs.controllerRef.current)
        const thrustLevel = Math.max(controls.forward, controls.reverse, Math.abs(controls.strafe) * .5, Math.abs(appearance.turn) * .25)
        if (thrustLevel > 0) sounds.startThrust(thrustLevel)
        else sounds.stopThrust()
        refs.debrisRef.current.push(...stepHullSparks(appearance, refs.shipRef.current, session.expedition.shields, dt, session.expedition.impactShieldInstalled))
      } else { appearance.turn = 0; sounds.stopThrust(); stepShipAppearance(appearance, noKeys, dt); appearance.sparkDelay = 0 }
      if (title || devOpenRef.current || mapOpenRef.current || session.mode === 'paused' || session.mode === 'complete') {
        if (frozen && frozen.mode === session.mode && frozen.map === mapOpenRef.current &&
            frozen.overview === mapOverviewRef.current && frozen.zoom === mapZoomRef.current &&
            frozen.focus === mapFocusRef.current && frozen.controller === controllerConnectedRef.current) {
          rafId = requestAnimationFrame(animate)
          return
        }
        frozen = { mode: session.mode, map: mapOpenRef.current, overview: mapOverviewRef.current,
          zoom: mapZoomRef.current, focus: mapFocusRef.current, controller: controllerConnectedRef.current }
      } else invalidate()
      const substep = session.clock.substepSeconds
      const smooth = interpolate && moving()
      const ship = smooth ? motion.ship(refs.shipRef.current, substep) : refs.shipRef.current
      drawnCenter.current = ship.pos
      const state = session.expedition
      const haven = smooth && state.campaign.journey ? motion.havenPosition(state.campaign.haven) : state.campaign.haven
      const frame: Parameters<typeof drawHardVacuumFrame>[0] = {
        ...refs, scene, gameState: session.mode, nowMs: session.timeMs,
        shipRef: { current: ship },
        motion: smooth ? motion : undefined,
        expedition: haven === state.campaign.haven ? state : { ...state, campaign: { ...state.campaign, haven } },
        expeditionRuntime: { ...refs.runtimeRef.current,
          elapsed: refs.runtimeRef.current.elapsed + substep },
        training: session.training, floorHint: (action,key)=>controlHint(controllerConnectedRef.current,action,key,controller.layout),
        mapOpen: mapOpenRef.current, mapOverview: mapOverviewRef.current, mapZoom: mapZoomRef.current, mapFocus: mapFocusRef.current,
        mapRevealed: import.meta.env.DEV && devMapRevealed, canvasSizeRef, RED_ROCK_DETONATION_DELAY,
        bots: refs.botsRef.current, shipAppearance: appearance, shields: session.expedition.shields,
      }
      try { drawHardVacuumFrame(frame) }
      catch (error) {
        console.warn('Hard Vacuum lost its WebGL surface.',error)
        fail()
        return
      }
      rafId = requestAnimationFrame(animate)
    }
    rafId = requestAnimationFrame(animate)
    return () => {
      canvas.removeEventListener('webglcontextlost',fail)
      scene.dispose()
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      sounds.stopRepairHum(true)
    }
  }, [visible, graphicsFailed, session, flushEvents, devMapRevealed, controller, dispatch, setSurveyOpen])
  useEffect(() => {
    if (active && gameState === 'playing' && !mapOpen && !devOpen) canvasRef.current?.focus({ preventScroll: true })
  }, [active, gameState, mapOpen, devOpen])

  const leaveGame = () => {
    sounds.stopThrust()
    sounds.stopStoreMusic()
    sounds.stopRadiation()
    onExit()
  }

  const exitToGameSelect = () => {
    if (!persistExpedition()) { setExitSaveFailed(true); return }
    leaveGame()
  }

  const setVirtualKey = (key: string, pressed: boolean) => dispatch({ type: 'key', key, pressed })

  const tapVirtualKey = (key: string) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key }))
    window.dispatchEvent(new KeyboardEvent('keyup', { key }))
  }

  const holdControl = (key: string): ButtonHTMLAttributes<HTMLButtonElement> => ({
    onPointerDown: event => {
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      setVirtualKey(key, true)
    },
    onPointerUp: () => setVirtualKey(key, false),
    onPointerCancel: () => setVirtualKey(key, false),
    onLostPointerCapture: () => setVirtualKey(key, false),
    onKeyDown: event => {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      setVirtualKey(key, true)
    },
    onKeyUp: event => {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      setVirtualKey(key, false)
    },
    onBlur: () => setVirtualKey(key, false),
  })

  const holdButtonClass =
    'touch-none select-none min-w-12 w-12 h-12 sm:min-w-16 sm:w-16 sm:h-16 rounded-full border-2 border-white/45 bg-black/65 text-white text-xl font-bold active:border-[#00ff88] active:bg-[#00ff88]/30'

  if (!visible) return null
  const hints = { connected: controllerConnected, layout: controller.layout, device }
  if (graphicsFailed) {
    const retry=()=>{setExitSaveFailed(false);setGraphicsFailed(false)}
    const exit=training ? leaveGame : exitToGameSelect
    return <ControlHintsContext.Provider value={hints}><div ref={rootRef} className="hard-vacuum relative w-screen h-screen bg-[#050808] font-mono">
      <KeyboardDialog label="WebGL unavailable" focusKey="graphics-error" onClose={exit}>
        <div className="menu-surface max-w-lg">
          <p className="text-xs text-[#00ff88] tracking-widest">HARD VACUUM</p>
          <h2 className="mt-3 text-2xl">WebGL 2 required</h2>
          <p className="mt-4 text-sm text-white/70 leading-relaxed">
            {gameState==='menu' ? 'The game couldn’t start its graphics.' : 'Your flight is paused.'}
            {' '}Try again or check that hardware acceleration is enabled in your browser.
          </p>
          {exitSaveFailed && <p role="alert" className="mt-4 text-sm text-[#ffbd69]">{saveIssue}</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            <button className="menu-button" onClick={retry} data-initial-focus>Retry graphics</button>
            <button className="menu-button" onClick={exit}>{training ? 'Leave training' : gameState==='menu' ? 'Back to game selector' : 'Save & exit'}</button>
            {exitSaveFailed && <button className="menu-button" onClick={leaveGame}>Exit without saving</button>}
          </div>
          <ControllerHelp back="Exit" />
        </div>
      </KeyboardDialog>
    </div></ControlHintsContext.Provider>
  }

  return (
    <ControlHintsContext.Provider value={hints}>
    <div ref={rootRef} data-controller-connected={controllerConnected} className="hard-vacuum relative w-screen h-screen overflow-hidden font-mono"
      onPointerDownCapture={event => { if (event.nativeEvent.isTrusted) sounds.init() }}
      onKeyDownCapture={event => { if (event.nativeEvent.isTrusted) sounds.init() }}>
      {active && gameState === 'playing' && !mapOpen && !devOpen && <EnableSound playback={sounds.playback} target={canvasRef} />}
      <canvas ref={canvasRef} data-vacuum-scene="webgl" tabIndex={-1} onPointerDown={interactWithFloor} aria-label={`Hard Vacuum flight controls. Best with a controller. ${controllerTurnLabel(controller.layout)}. ${controllerFlightHelp(controller.layout).map(({action,label}) => `${controllerButtonLabel(CONTROLLER[action])}: ${label}`).join('. ')}. On a keyboard, use WASD or arrows to fly.`} className="absolute inset-0 outline-none" />


      <div hidden={devOpen} inert={devOpen}>
      {training ? gameState==='playing' && <TrainingHud credits={expedition.credits+expedition.banked} connected={!!hud.radio} onPause={()=>tapVirtualKey('p')} onLog={()=>tapVirtualKey('g')} /> : <ExpeditionHud state={expedition} gameState={gameState} shields={shields} hud={hud} mapOpen={mapOpen} saveIssue={saveIssue} onJournal={() => tapVirtualKey('g')} onMap={() => setSurveyOpen(!mapOpenRef.current)} onBlaster={shootBlaster} onTeleport={teleportHome} onPause={() => tapVirtualKey('p')} />}

      {gameState === 'playing' && !mapOpen && (
        <div className="hv-thumbs absolute inset-x-0 bottom-4 z-30 flex items-end justify-between px-4 lg:hidden pointer-events-none">
          <div className="flex items-end gap-2 pointer-events-auto">
            <button
              type="button"
              aria-label="Rotate left"
              aria-keyshortcuts="A K ArrowLeft"
              className={holdButtonClass}
              {...holdControl('arrowleft')}
            >
              ↶<kbd className="block text-[9px] leading-3 font-normal"><ControlPrompt action="turnLeft" keyboard="A" /></kbd>
            </button>
            <div className="flex flex-col gap-2">
            <button
              type="button"
              aria-label="Thrust"
              aria-keyshortcuts="W O ArrowUp"
              className={holdButtonClass}
              {...holdControl('arrowup')}
            >
              ↑<kbd className="block text-[9px] leading-3 font-normal"><ControlPrompt action="thrust" keyboard="W" /></kbd>
            </button>
            <button
              type="button"
              aria-label="Nose thruster / brake"
              aria-keyshortcuts="S L ArrowDown"
              className={`${holdButtonClass} text-xs`}
              {...holdControl('arrowdown')}
            >
              ↓<kbd className="block text-[9px] leading-3 font-normal"><ControlPrompt action="reverse" keyboard="S" /></kbd>
            </button>
            </div>
            <button
              type="button"
              aria-label="Rotate right"
              aria-keyshortcuts="D ; ArrowRight"
              className={holdButtonClass}
              {...holdControl('arrowright')}
            >
              ↷<kbd className="block text-[9px] leading-3 font-normal"><ControlPrompt action="turnRight" keyboard="D" /></kbd>
            </button>
          </div>

          <div className="flex items-end gap-3 pointer-events-auto">
            {expedition.blasterInstalled && <button type="button" aria-label={`Fire blaster, ${expedition.blasterCharges} of ${blasterCapacity(expedition)} charges`} aria-keyshortcuts="B" className={`${holdButtonClass} text-[10px] text-[#ff665e] border-[#ff665e]/70`} onClick={shootBlaster}>
              BLAST<br /><ControlPrompt action="blaster" keyboard="B" /> · {expedition.blasterCharges}/{blasterCapacity(expedition)}
            </button>}
            <button
              type="button"
              aria-label="Fire harpoon"
              aria-keyshortcuts="F"
              className={`${holdButtonClass} text-xs text-[#00ff88]`}
              onClick={() => tapVirtualKey('f')}
            >
              HOOK<kbd className="block text-[9px] leading-3 font-normal"><ControlPrompt action="tether" keyboard="F" /></kbd>
            </button>
            <button
              type="button"
              aria-label="Fire laser"
              aria-keyshortcuts="Space"
              className={`${holdButtonClass} mb-12 text-xs text-[#44aaff]`}
              {...holdControl(' ')}
            >
              LASER<kbd className="block text-[9px] leading-3 font-normal"><ControlPrompt action="laser" keyboard="Space" /></kbd>
            </button>
          </div>
        </div>
      )}

      <div hidden={mapOpen} inert={mapOpen}>
      {training ? <TrainingOverlay mode={gameState} training={session.training!} journalOpen={journalOpen} onJournal={()=>setJournalOpen(true)} onCloseJournal={()=>setJournalOpen(false)} onResume={resumeFlight} onReset={()=>dispatch({type:'start'})} onExit={leaveGame} returnToExpedition={returnToExpedition} /> : <ExpeditionOverlay
        gameState={gameState} state={expedition} hasSave={hasSave} saveIssue={saveIssue}
        controllerStatus={controllerStatus} controllerLayout={controller.layout}
        loadStatus={saveSession.load.status} loadBlocked={loadBlocked} hasBackup={saveSession.backup.status === 'valid'} onRecover={recoverSave}
        exitSaveFailed={exitSaveFailed} onCancelExit={() => setExitSaveFailed(false)} onExitWithoutSaving={leaveGame}
        lostCredits={lostCredits}
        onStart={() => startGame(false)} onNew={() => startGame(true)} onBuy={buyUpgrade} onTraining={()=>onTraining?.(gameState==='paused')}
        onRelocate={relocateHaven}
        onLaunch={() => dispatch({ type:'launch' })}
        launchBusy={!!session.refs.runtimeRef.current.recovery}
        journalOpen={journalOpen} onJournal={() => setJournalOpen(true)} onCloseJournal={() => setJournalOpen(false)}
        onResume={resumeFlight}
        onMenu={() => dispatch({ type: 'menu' })} onExit={exitToGameSelect} music={music?.controls}
      />}
      </div>
      {mapOpen && <StationSurveyControls controllerLayout={controller.layout} overview={mapOverview} zoom={mapZoom} onZoom={toggleMapZoom} onPan={panSurvey} onOverview={toggleOverview} onClose={() => setSurveyOpen(false)} />}
      </div>
      {import.meta.env.DEV && devOpen && <DevelopmentPanel current={regionForRoom(sectorAt(expedition.position)?.id)?.id} banked={expedition.banked} mapRevealed={devMapRevealed}
        onLevel={jumpToDevelopmentLevel} onCredits={grantDevelopmentCredits} onRevealMap={toggleDevelopmentMap} onClose={() => setDevelopmentOpen(false)} />}
    </div>
    </ControlHintsContext.Provider>
  )
}
