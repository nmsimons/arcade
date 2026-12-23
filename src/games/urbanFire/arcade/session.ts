import { advanceFinale, createFinale, drawFinale, finaleView, type Finale } from '../finale'
import { syncGarageHints } from '../garageHints'
import { AdaptiveLighting } from '../../jumping/adaptiveLighting'
import { createControllerReader } from '../../hardVacuum/controllerInput'
import { controllerDialog, controlDialog, dialogControllers } from '../../hardVacuum/controllerUi'
import type { ArmorSoundSystem } from '../sound'
import { vehiclePose } from '../appearance'
import { camera } from '../crossing/camera'
import { serviceSeconds } from '../crossing/garages'
import { vehicleMeshes } from '../crossing/landscape'
import { resolutionKey, renderSize, type Resolution } from '../crossing/resolution'
import { createBattleRenderer } from '../crossing/webgl'
import { createDistrict } from './district'
import { fire, startBattle, stepBattle, stepSeconds } from './battle'
import { districtLandscape } from './landscape'
import { drawArcade } from './display'

type Mode = 'menu' | 'playing' | 'finale' | 'paused' | 'gameOver' | 'victory' | 'unsupported' | 'lost'
const fireReleaseMs = 500
export type Screen = {
  device?: string
  mode: Mode
  score: number
  wave: number
  armor: number
  elapsed: number
  graphics: string
  garageHints: boolean
}
export function mountArcade(
  root: HTMLDivElement,
  terrain: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  sounds: ArmorSoundSystem,
  report: (s: Screen) => void,
  exit: () => void,
) {
  const controller = createControllerReader(),
    buttons = controller.layout.buttons
  let finale: Finale | undefined
  const keys = new Set<string>()
  let dpr = 1
  const adaptive = new AdaptiveLighting()
  let resolution: Resolution = 'Auto'
  try {
    const value = localStorage.getItem(resolutionKey)
    if (value === 'Performance' || value === 'Full') resolution = value
  } catch {
    /* Settings can stay in memory. */
  }
  const reduced = () => resolution === 'Performance' || (resolution === 'Auto' && adaptive.reduced)
  const region = createDistrict()
  const c = overlay.getContext('2d')!
  let renderer: ReturnType<typeof createBattleRenderer> | undefined
  let s = startBattle(region, overlay),
    mode: Mode = 'menu',
    beforeLoss: Mode = 'menu'
  let accumulator = 0,
    resultConfirmAfter = 0,
    last = performance.now(),
    frame = 0,
    tap = false,
    device: string | undefined,
    dirty = true

  function updateMenu() {
    syncGarageHints(s)
    const { wave, points: score, elapsed } = s.progress
    report({
      garageHints: s.garageHints,
      mode,
      wave,
      score,
      elapsed,
      armor: s.jeep.health,
      device,
      graphics: resolution + (resolution === 'Auto' && adaptive.reduced ? ' (reduced)' : ''),
    })
  }
  function resize() {
    adaptive.suspend()
    dpr = window.devicePixelRatio || 1
    if (overlay.width !== root.clientWidth) overlay.width = root.clientWidth
    if (overlay.height !== root.clientHeight) overlay.height = root.clientHeight
    const size = renderSize(overlay.width, overlay.height, reduced(), dpr)
    if (terrain.width !== size.width) terrain.width = size.width
    if (terrain.height !== size.height) terrain.height = size.height
    renderer?.resizeShadow(size.shadow)
    dirty = true
  }
  function cycleResolution() {
    resolution = resolution === 'Auto' ? 'Performance' : resolution === 'Performance' ? 'Full' : 'Auto'
    try {
      localStorage.setItem(resolutionKey, resolution)
    } catch {
      /* Session only. */
    }
    adaptive.reset()
    resize()
    updateMenu()
  }
  function command(next: Mode | 'start') {
    keys.clear()
    controller.reset()
    tap = false
    accumulator = 0
    last = performance.now()
    adaptive.suspend()
    if (next === 'start') {
      adaptive.reset()
      resize()
      finale = undefined
      s = startBattle(region, overlay)
      next = 'playing'
    }
    mode = next
    resultConfirmAfter = mode === 'gameOver' || mode === 'victory' ? last + fireReleaseMs : 0
    if (mode === 'playing') {
      overlay.focus({ preventScroll: true })
      sounds.init()
      sounds.startEngine()
    } else if (mode !== 'finale') sounds.stopEngine()
    dirty = true
    updateMenu()
  }
  function lost(e: Event) {
    e.preventDefault()
    if (mode !== 'lost' && mode !== 'unsupported') beforeLoss = mode === 'playing' ? 'paused' : mode
    renderer = undefined
    command('lost')
  }
  function retry() {
    try {
      const gl = terrain.getContext('webgl2', { alpha: false, antialias: true })
      if (gl && !gl.isContextLost()) {
        renderer = createBattleRenderer(gl, districtLandscape(region), vehicleMeshes(region), reduced() ? 1024 : 2048)
      }
    } catch (error) {
      console.warn('Urban Fire graphics unavailable', error)
    }
    command(renderer ? beforeLoss : 'unsupported')
  }
  function blur() {
    if (mode === 'finale') sounds.stopEngine()
    if (mode === 'playing') command('paused')
  }
  function visibility() {
    if (document.hidden) blur()
  }
  function down(e: KeyboardEvent) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
    const k = e.key.toLowerCase()
    if (k === 'p' && mode === 'paused') {
      const dialog = controllerDialog(root)
      if (dialog?.dataset.dialogScreen === 'driving-controls') controlDialog(dialog, 'back')
      else command('playing')
    } else if (mode !== 'playing') return
    else if (k === 'escape') exit()
    else if (k === 'p') command('paused')
    else if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's', ' '].includes(k)) {
      keys.add(k)
      if (k === ' ') fire(s)
    } else return
    e.preventDefault()
  }
  // Space fires and also clicks the focused result action. Intercept it
  // before KeyboardDialog and restart the quiet period on every release.
  function guardResult(e: KeyboardEvent) {
    if (e.key !== ' ' || performance.now() >= resultConfirmAfter) return
    e.preventDefault()
    e.stopPropagation()
  }
  function up(e: KeyboardEvent) {
    if (resultConfirmAfter && e.key === ' ') resultConfirmAfter = performance.now() + fireReleaseMs
    keys.delete(e.key.toLowerCase())
  }
  function animate(now: number) {
    const delta = Math.max(0, Math.min(0.1, (now - last) / 1000))
    last = now
    const focused = document.hasFocus() && !document.hidden
    let pads: (Gamepad | null)[] = []
    try {
      pads = [...(navigator.getGamepads?.() ?? [])]
    } catch {
      /* Keyboard remains available. */
    }
    const dialog = mode === 'playing' || mode === 'finale' ? null : controllerDialog(root)
    const control = dialog && dialogControllers.get(dialog)
    const pad = controller.sample(
      pads,
      mode === 'playing' ? 'flight' : 'menu:urban:' + (dialog?.dataset.dialogScreen ?? mode),
      now,
      focused,
      'spatial',
    )
    if (device !== controller.device) {
      device = controller.device
      updateMenu()
    }
    const pressed = (i: number) => pad.pressed.includes(i)
    const canConfirm = now >= resultConfirmAfter
    // The reader hides buttons held across a screen change. Count that
    // initial hold too, so releasing into another burst cannot redeploy.
    if (
      resultConfirmAfter &&
      pads.some((p) => {
        const fire = p?.buttons[buttons.confirm]
        return p?.connected && p.mapping === 'standard' && fire && (fire.pressed || fire.value >= 0.55)
      })
    ) {
      resultConfirmAfter = now + fireReleaseMs
    }
    if (mode === 'finale' && finale) {
      if (focused) {
        dirty = true
        if (advanceFinale(finale, delta, sounds)) command('victory')
      }
    } else if (pad.disconnected) blur()
    else if (mode === 'playing' && focused) {
      if (pressed(buttons.pause)) command('paused')
      else {
        tap ||= pressed(buttons.confirm)
        const input = {
          turn:
            Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft')) ||
            pad.flight.turn,
          forward: keys.has('w') || keys.has('arrowup') ? 1 : pad.flight.thrust,
          reverse: keys.has('s') || keys.has('arrowdown') ? 1 : pad.flight.reverse,
          shoot: keys.has(' ') || pad.held.includes(buttons.confirm),
          tap,
        }
        accumulator += delta
        while (accumulator >= stepSeconds && mode === 'playing') {
          accumulator -= stepSeconds
          stepBattle(s, input)
          if (s.savePending) {
            syncGarageHints(s)
            s.savePending = false
          }
          input.tap = tap = false
          dirty = true
          if (s.impact) sounds.jeepCollision(s.impact.material, s.impact.strength)
          for (const cue of s.cues) {
            if (typeof cue === 'string') sounds.play(cue)
            else sounds.play(cue.sound, cue.point, s.jeep.pos)
            if (cue === 'death') sounds.stopEngine()
          }
          s.cues.length = 0
          if (s.jeep.state === 'dead') command('gameOver')
          else if (s.progress.phase === 'victory') {
            finale = createFinale(s, 0, window.matchMedia('(prefers-reduced-motion: reduce)').matches)
            command('finale')
          }
        }
        if (s.jeep.state === 'active' && mode === 'playing') {
          sounds.setEngineSpeed(s.speed, input.forward || input.reverse, vehiclePose(s.visuals, s.jeep).roughness)
          sounds.surroundings(s.jeep.pos, s.helicopters, s.serviceTime > 0 && s.serviceTime < serviceSeconds)
          sounds.setTireSqueal(s.visuals.tires.squeal)
        }
      }
    } else if (focused && pad.connected && dialog) {
      if (pressed(buttons.pause) && (mode === 'paused' || dialog.dataset.dialogScreen === 'driving-controls'))
        controlDialog(dialog, 'back')
      // Respect the post-battle fire lockout when handing input to the shared menu.
      else if (control && (canConfirm || !pressed(buttons.confirm))) control(pad, now)
    }
    if (dpr !== (window.devicePixelRatio || 1)) resize()
    if (mode !== 'playing' || !focused) adaptive.suspend()
    else if (resolution === 'Auto' && !adaptive.reduced && adaptive.observe(now)) resize()
    if (dirty && renderer && mode !== 'menu') {
      if (finale && (mode === 'finale' || mode === 'victory')) {
        const { view } = finaleView(finale, overlay.width, overlay.height, terrain)
        renderer.draw(view, s, s.visuals)
        drawFinale(c, finale, view)
      } else {
        const view = camera(s.jeep.pos, overlay.width, overlay.height, undefined, terrain)
        renderer.draw(view, s, s.visuals)
        drawArcade(c, s, view)
      }
      dirty = false
    }
    frame = requestAnimationFrame(animate)
  }
  terrain.addEventListener('webglcontextlost', lost)
  terrain.addEventListener('webglcontextrestored', retry)
  window.addEventListener('resize', resize)
  window.addEventListener('blur', blur)
  root.addEventListener('keydown', guardResult, true)
  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  document.addEventListener('visibilitychange', visibility)
  resize()
  retry()
  frame = requestAnimationFrame(animate)
  return {
    command,
    cycleResolution,
    retry,
    dispose() {
      cancelAnimationFrame(frame)
      terrain.removeEventListener('webglcontextlost', lost)
      terrain.removeEventListener('webglcontextrestored', retry)
      window.removeEventListener('resize', resize)
      window.removeEventListener('blur', blur)
      root.removeEventListener('keydown', guardResult, true)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      document.removeEventListener('visibilitychange', visibility)
      renderer?.dispose()
      sounds.stopEngine()
    },
  }
}
